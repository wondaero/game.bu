begin;
create table public.pocket_entries (
  round_id bigint not null,
  lane integer not null check (lane between 0 and 9),
  player uuid not null references auth.users on delete cascade,
  primary key(round_id,lane,player)
);
alter table public.pocket_entries enable row level security;
revoke all on public.pocket_entries from public,anon,authenticated;

-- Offer attributes are deterministic from round and lane. Only server counts decide admission.
create function public.pocket_market(
  ticket text default null, expected uuid default null, progress jsonb default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  uid uuid := auth.uid();
  epoch_ms bigint := floor(extract(epoch from clock_timestamp())*1000);
  rid bigint := epoch_ms / 7200000;
  caps integer[] := array[0,1,3,5,10,30,5,10,30,0];
  pos integer;
  rev uuid;
  lanes jsonb;
begin
  if uid is null then raise exception 'login required'; end if;
  if ticket is not null then
    pos := right(ticket,1)::integer;
    if ticket <> rid::text || '-' || pos::text then raise exception 'closed'; end if;
    perform pg_advisory_xact_lock(714021,pos);
    if floor(extract(epoch from clock_timestamp())/7200) <> rid or
      (caps[pos+1]>0 and (select count(*) from public.pocket_entries
       where round_id=rid and lane=pos)>=caps[pos+1]) then raise exception 'closed'; end if;
    insert into public.pocket_entries values(rid,pos,uid);
    update public.pocket_backups set snapshot=progress where owner=uid and revision=expected
      returning revision into rev;
    if not found then raise exception 'stale'; end if;
    delete from public.pocket_entries where round_id<rid-1;
  end if;
  select jsonb_agg(jsonb_build_object('capacity',caps[i+1],'taken',n,'joined',mine)
    order by i) into lanes from (
      select i,count(e.player) n,coalesce(bool_or(e.player=uid),false) mine
      from generate_series(0,9) i left join public.pocket_entries e
        on e.round_id=rid and e.lane=i group by i
    ) a;
  return jsonb_build_object('round',rid,'now',epoch_ms,'lanes',lanes,'revision',rev);
end $$;
revoke all on function public.pocket_market(text,uuid,jsonb) from public,anon;
grant execute on function public.pocket_market(text,uuid,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
