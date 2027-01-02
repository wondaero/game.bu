// Run like check-privacy.mjs with PGlite installed beside this script.
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const db = new PGlite()
const sql = file => readFileSync('supabase/migrations/'+file+'.sql','utf8')
const one = async (query,args=[]) => (await db.query(query,args)).rows[0]
try {
  await db.exec(`
    create role anon; create role authenticated; create schema auth;
    create table auth.users(id uuid primary key);
    insert into auth.users values(gen_random_uuid()),(gen_random_uuid());
    create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
    select set_config('test.uid',(select id::text from auth.users limit 1),false);
    create schema cron;
    create function cron.schedule(text,text,text) returns int language sql as $$select 1$$;
  `)
  await db.exec(sql('001_pocket_backups'))
  await db.exec(sql('010_rush'))
  await db.exec(`insert into pocket_backups(snapshot) values
    ('{"now":0,"slots":[{"started":0,"end":30,"cut":0,"product":{"time":30,"limit":0.5}}]}')`)
  const {revision} = await one('select revision from pocket_backups')
  const rpc = async (rev, id=null, clicks=[], renew=false, slot=0) =>
    (await one('select pocket_rush($1,$2,$3,$4,$5) as r',[slot,rev,id,JSON.stringify(clicks),renew])).r
  await assert.rejects(rpc(revision,null,[],false,1),/invalid slot/)
  const a = await rpc(revision)
  assert.ok(a.startMs>0 && a.events.length>=10)
  const {uid} = await one('select auth.uid() as uid')
  await db.exec("select set_config('test.uid',(select id::text from auth.users where id<>auth.uid()),false)")
  await assert.rejects(rpc(revision,a.id),/stale/)
  await db.query("select set_config('test.uid',$1,false)",[uid])
  const ev = a.events[0]
  const hit = {seq:0,at:ev.at,cell:ev.minus}
  const shift = ms => db.query('update pocket_rush_sessions set start_ms=$1',[a.startMs-ms])
  await assert.rejects(rpc(revision,a.id,[{...hit,at:a.events[1].at,seq:1,cell:a.events[1].minus}]),/invalid click/)
  await shift(10000)
  await assert.rejects(rpc(revision,a.id,[hit,hit]),/invalid click/)
  await assert.rejects(rpc(revision,a.id,[{...hit,cell:12}]),/invalid click/)
  await assert.rejects(rpc(revision,a.id,[{...hit,at:ev.at+ev.life}]),/invalid click/)
  await assert.rejects(rpc(revision,a.id,[{...hit,seconds:999}]),/invalid click/)
  await assert.rejects(rpc(revision,a.id,[hit],true),/early renewal/)
  await assert.rejects(db.exec(`update pocket_backups set snapshot=jsonb_set(snapshot,'{slots,0,cut}','0.5')`),/unverified/)
  await assert.rejects(db.exec(`update pocket_backups set snapshot=jsonb_set(snapshot,'{slots,0,end}','1')`),/unverified/)
  await shift(300000)
  // Use a fixed small reward for the renewal test, independent of the draw.
  await db.exec(`update pocket_rush_sessions set events=jsonb_set(events,'{0,seconds}','10')`)
  const b = await rpc(revision,a.id,[hit],true)
  assert.ok(b.id && b.id!==a.id && b.revision!==revision)
  assert.equal(b.end,30-10/60)
  await assert.rejects(rpc(revision,a.id,[hit]),/stale/)
  await assert.rejects(rpc(b.revision,a.id,[hit]),/expired/)
  await rpc(b.revision,b.id)
  await assert.rejects(rpc(b.revision,b.id),/expired/)
  const c = await rpc(b.revision)
  await shift(361000)
  await assert.rejects(rpc(b.revision,c.id),/expired/)
  const d = await rpc(b.revision)
  await db.exec(`update pocket_rush_sessions set start_ms=start_ms-10000,
    events=jsonb_set(events,'{0,seconds}','1800')`)
  const capped = await rpc(b.revision,d.id,[{seq:0,at:d.events[0].at,cell:d.events[0].minus}])
  assert.equal(capped.end,15)
  assert.ok(Math.abs(capped.cut-0.5)<1e-9)
  console.log('PASS rush validation, atomic renewal, replay and expiry')
} finally {
  await db.close()
}
