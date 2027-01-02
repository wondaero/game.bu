begin;
-- One short-lived schedule per authenticated player. No client table access.
create table public.pocket_rush_sessions (
  player uuid primary key references auth.users(id) on delete cascade,
  token uuid, rev uuid, slot int, start_ms bigint not null, events jsonb,
  game_min double precision, settling boolean not null default false
);
alter table public.pocket_rush_sessions enable row level security;
revoke all on public.pocket_rush_sessions from public,anon,authenticated;

-- Also covers writes through pocket_market. Only settlement can change manual cut.
create function public.pocket_check_cut() returns trigger
language plpgsql security definer set search_path='' as $$
declare i int; x jsonb; prev jsonb;
  coupon numeric; disc numeric; prev_disc numeric; permitted numeric;
begin
  if exists(select from public.pocket_rush_sessions where player=new.owner and settling) then
    return new;
  end if;
  for i in 0..jsonb_array_length(new.snapshot->'slots')-1 loop
    x := new.snapshot->'slots'->i;
    if x='null'::jsonb then continue; end if;
    prev := case when tg_op='UPDATE' then old.snapshot->'slots'->i end;
    if jsonb_typeof(x->'cut') is distinct from 'number'
       or (x->>'cut')::numeric <> coalesce((prev->>'cut')::numeric,0) then
      raise exception 'unverified manual cut';
    end if;
    if jsonb_typeof(x->'end') is distinct from 'number' then raise exception 'invalid end'; end if;
    if prev is not null and prev <> 'null'::jsonb then
      coupon := coalesce((x->>'couponMinutes')::numeric,0)-coalesce((prev->>'couponMinutes')::numeric,0);
      disc := coalesce((x->>'discount')::numeric,0);
      prev_disc := coalesce((prev->>'discount')::numeric,0);
      if coupon<0 or disc<prev_disc or disc not in (0,5,10,20)
         or (coupon>0 and new.snapshot->'wallet' is not distinct from old.snapshot->'wallet') then
        raise exception 'invalid adjustment';
      end if;
      permitted := coupon+greatest(0,(prev->>'end')::numeric-(old.snapshot->>'now')::numeric)
        *(disc-prev_disc)/(100-prev_disc);
      if (x->>'end')::numeric < (prev->>'end')::numeric-permitted-0.000000001 then
        raise exception 'unverified end';
      end if;
    end if;
  end loop;
  return new;
end $$;
create trigger pocket_check_cut before insert or update on public.pocket_backups
for each row execute function public.pocket_check_cut();

create function public.pocket_rush(idx int, expected uuid, session_id uuid default null,
  clicks jsonb default '[]', renew boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  uid uuid := auth.uid();
  b public.pocket_backups%rowtype;
  r public.pocket_rush_sessions%rowtype;
  ms bigint; elapsed int := 0; game_min float8;
  x jsonb; d float8; finish float8; started float8; cut float8; reserve_min float8;
  t float8; budget float8; delta float8;
  ev jsonb; c jsonb; seq int; cell int; at_ms int; last_seq int := -1; last_ms int := -120;
  events jsonb := '[]'; roll float8; grade int; minus int; gap int;
  offset_ms int := 0; token uuid; result jsonb;
begin
  if uid is null or idx is null or idx not between 0 and 31 or
     jsonb_typeof(clicks) is distinct from 'array' or jsonb_array_length(clicks)>60 then
    raise exception 'invalid request';
  end if;
  select * into b from public.pocket_backups where owner=uid for update;
  if not found or b.revision is distinct from expected then raise exception 'stale'; end if;
  select * into r from public.pocket_rush_sessions where player=uid;
  ms := floor(extract(epoch from clock_timestamp())*1000);
  x := b.snapshot->'slots'->idx;
  d := (x#>>'{product,time}')::float8;
  finish := (x->>'end')::float8;
  cut := (x->>'cut')::float8;
  started := coalesce((x->>'started')::float8,finish-d*(1-cut));
  reserve_min := greatest(0,d*0.15-coalesce((x->>'couponMinutes')::float8,0));
  game_min := (b.snapshot->>'now')::float8;
  if not coalesce(d>0 and finish>game_min and cut>=0 and (x#>>'{product,limit}')::float8>0,false)
    then raise exception 'invalid slot'; end if;

  if session_id is null then
    if clicks <> '[]'::jsonb then raise exception 'invalid request'; end if;
    -- Reopening never issues another immediate target within five seconds.
    if r.start_ms is not null then
      offset_ms := greatest(0,5000-(ms-r.start_ms));
      if r.token is not null and ms-r.start_ms<300000 then
        -- Do not let restarts sample a new instant pair.
        offset_ms := greatest(offset_ms,5000);
      end if;
    end if;
  else
    if r.token is distinct from session_id or r.rev<>expected or r.slot<>idx
       or ms-r.start_ms not between 0 and 360000 then raise exception 'expired'; end if;
    elapsed := least(300000,ms-r.start_ms);
    game_min := r.game_min;
    for c in select value from jsonb_array_elements(clicks) loop
      if jsonb_typeof(c)<>'object' or not (c ?& array['seq','cell','at'])
        or (c - array['seq','cell','at']) <> '{}'::jsonb then raise exception 'invalid click'; end if;
      seq := (c->>'seq')::int;
      cell := (c->>'cell')::int;
      at_ms := (c->>'at')::int;
      ev := r.events->seq;
      if seq is null or cell is null or at_ms is null or ev is null or seq<=last_seq
         or at_ms<last_ms+120 or r.start_ms + at_ms > ms or at_ms>=300000
         or at_ms<(ev->>'at')::int or at_ms>=(ev->>'at')::int+(ev->>'life')::int
         or cell not in ((ev->>'minus')::int,(ev->>'plus')::int) then
        raise exception 'invalid click';
      end if;
      last_ms := at_ms; last_seq := seq;
      t := game_min+at_ms/60000.0;
      budget := finish-greatest(t,started+d*0.35)-reserve_min;
      if budget<=1e-9 then raise exception 'limit'; end if;
      delta := (ev->>'seconds')::float8/60;
      delta := case when cell=(ev->>'minus')::int then least(delta,budget) else -least(delta,cut*d) end;
      finish := finish-delta;
      cut := greatest(0,cut+delta/d);
    end loop;
    game_min := game_min+elapsed/60000.0;
    update public.pocket_rush_sessions set settling=true where player=uid;
    if last_seq>=0 then
      x := x || jsonb_build_object('end',finish,'cut',cut);
      update public.pocket_backups set snapshot=jsonb_set(snapshot,array['slots',idx::text],x)
        where owner=uid returning * into b;
    end if;
    update public.pocket_rush_sessions set settling=false,token=null,events=null where player=uid;
    if renew and elapsed<300000 then raise exception 'early renewal'; end if;
  end if;

  result := jsonb_build_object('revision',b.revision,'end',finish,'cut',cut,'elapsed',elapsed);
  if finish-greatest(game_min,started+d*0.35)-reserve_min<=1e-9 or
     (session_id is not null and renew is not true) then return result; end if;
  while offset_ms<300000 loop
    roll := random()*100;
    grade := case when roll<34 then 0 when roll<64 then 1 when roll<84 then 2
      when roll<94 then 3 when roll<99 then 4 else 5 end;
    minus := floor(random()*12);
    events := events || jsonb_build_array(jsonb_build_object('at',offset_ms,'grade',grade,
      'minus',minus,'plus',(minus+1+floor(random()*11)::int)%12,
      'life',(array[1500,1200,1000,800,500,300])[grade+1],
      'seconds',(array[10,30,60,300,600,1800])[grade+1]));
    roll := random();
    gap := case when roll<0.4 then 5000+floor(random()*5000)
      when roll<0.7 then 10000+floor(random()*10000) else 20000+floor(random()*10000) end;
    offset_ms := offset_ms+gap;
  end loop;
  token := gen_random_uuid();
  ms := floor(extract(epoch from clock_timestamp())*1000);
  insert into public.pocket_rush_sessions(player,token,rev,slot,start_ms,events,game_min)
    values(uid,token,b.revision,idx,ms,events,game_min)
    on conflict(player) do update set token=excluded.token,rev=excluded.rev,slot=excluded.slot,
      start_ms=excluded.start_ms,events=excluded.events,game_min=excluded.game_min;
  return result || jsonb_build_object('id',token,'startMs',ms,'events',events);
end $$;
revoke all on function public.pocket_rush(int,uuid,uuid,jsonb,boolean) from public,anon;
grant execute on function public.pocket_rush(int,uuid,uuid,jsonb,boolean) to authenticated;
select cron.schedule('bu-rush-cleanup','15 18 * * *',$job$
 delete from public.pocket_rush_sessions where start_ms<extract(epoch from now())*1000-360000;
$job$);
notify pgrst,'reload schema';
commit;
