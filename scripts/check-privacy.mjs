// Run from the repository root with PGlite installed alongside this script.
// No DB URL or credentials. Only this process's in-memory database is used.
import { PGlite } from '@electric-sql/pglite'
import { readFileSync, readdirSync } from 'node:fs'
import assert from 'node:assert/strict'

const db = new PGlite()
const folder = 'supabase/migrations/'
const migrations = readdirSync(folder).filter(f => /^00[1-9]_.*\.sql$/.test(f)).sort()
assert.equal(migrations.length, 9)
const read = i => readFileSync(folder + migrations[i-1], 'utf8')
const scalar = async sql => Object.values((await db.query(sql)).rows[0])[0]
try {
  // Minimal Supabase Auth relations and a capture table in place of the scheduler.
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth;
    create table auth.users(id uuid primary key, email text, raw_app_meta_data jsonb);
    create table auth.identities(user_id uuid references auth.users on delete cascade,
      provider text, provider_id text);
    create function auth.uid() returns uuid language sql as $$select null::uuid$$;
    create schema cron;
    create table cron.job(name text, schedule text, command text);
    create function cron.schedule(text,text,text) returns void language sql
      as $$insert into cron.job values ($1,$2,$3)$$;
  `)
  for (let i = 1; i <= 7; i++) await db.exec(read(i))
  const reserve = "select public.pocket_reserve_signup(repeat('d',32),repeat('i',32))"
  const ticket = await scalar(reserve)
  assert.ok(ticket)
  await db.exec(`
    insert into auth.users values(gen_random_uuid(),'test@players.invalid',
      jsonb_build_object('signup_ticket','${ticket}'));
    insert into auth.identities select id,'google','test' from auth.users;
    insert into pocket_backups(owner,snapshot) select id,'{"cash":1234}' from auth.users;
    insert into pocket_profiles select id,'행복한 사자' from auth.users;
    insert into pocket_entries select 1,1,id from auth.users;
  `)
  await db.exec(read(8).replace('create extension if not exists pg_cron;', ''))
  assert.equal(await scalar('select schedule from cron.job'), '0 18 * * *')
  const cleanup = await scalar('select command from cron.job')
  await db.exec(read(9))
  assert.equal(await scalar("select to_regclass('public.pocket_registration_limits')"), null)
  assert.equal(await scalar("select snapshot->>'cash' from pocket_backups"), '1234')
  await db.exec(`
    update pocket_signups set created_at=now()-interval '25 hours';
    insert into pocket_signups(device, network, created_at) values
      ('expired','x',now()-interval '11 minutes'),('fresh','x',now()-interval '9 minutes');
  `)
  await db.exec(cleanup)
  assert.equal(await scalar('select count(*) from pocket_signups'),2)
  assert.equal(await scalar("select network from pocket_signups where device='fresh'"),'x')
  assert.equal(await scalar('select network from pocket_signups where player is not null'),null)
  await db.exec('delete from auth.users')
  for (const table of ['backups','profiles','entries','social_slots'])
    assert.equal(await scalar('select count(*) from pocket_'+table),0,table)
  assert.equal(await scalar('select count(*) from pocket_signups where player is null and withdrawn_at is not null'),1)
  await db.exec("update pocket_signups set withdrawn_at=now()-interval '6 days 23 hours' where withdrawn_at is not null")
  await db.exec(cleanup)
  assert.equal(await scalar(reserve),null)
  await db.exec("update pocket_signups set withdrawn_at=now()-interval '7 days' where withdrawn_at is not null")
  await db.exec(cleanup)
  assert.equal(await scalar('select count(*) from pocket_signups'),1)
  assert.ok(await scalar(reserve))
  console.log('PASS: existing save, retirement, retention, withdrawal cascade and re-registration')
} finally {
  await db.close()
}
