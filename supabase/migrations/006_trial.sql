begin;
-- Retain the first provider ID even if an identity is unlinked via the Auth API.
create table public.pocket_social_slots (
  player uuid references auth.users(id) on delete cascade,
  provider text,
  subject text not null,
  primary key(player,provider)
);
alter table public.pocket_social_slots enable row level security;
revoke all on public.pocket_social_slots from public,anon,authenticated;
insert into public.pocket_social_slots
  select user_id,provider,provider_id from auth.identities where provider in ('google','kakao');
create function public.pocket_lock_social() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  insert into public.pocket_social_slots as s values(new.user_id,new.provider,new.provider_id)
  on conflict (player,provider) do update set subject=excluded.subject where s.subject=excluded.subject;
  if not found then raise exception 'provider already assigned'; end if;
  return new;
end $$;
create trigger pocket_lock_social after insert or update of user_id,provider,provider_id on auth.identities
for each row when (new.provider in ('google','kakao')) execute function public.pocket_lock_social();
create table public.pocket_signups (
  ticket uuid primary key default gen_random_uuid(),
  device text not null,
  network text not null,
  created_at timestamptz not null default now(),
  player uuid references auth.users(id) on delete set null,
  withdrawn_at timestamptz
);
create index on public.pocket_signups(device);
create index on public.pocket_signups(network,created_at);
alter table public.pocket_signups enable row level security;
revoke all on public.pocket_signups from public,anon,authenticated;

create function public.pocket_withdrawal() returns trigger
language plpgsql set search_path='' as $$
begin
  if old.player is not null and new.player is null then
    new.withdrawn_at := now();
  end if;
  return new;
end $$;
create trigger pocket_withdrawal before update on public.pocket_signups
for each row execute function public.pocket_withdrawal();

create function public.pocket_reserve_signup(d text, ip text) returns uuid
language plpgsql security definer set search_path='' as $$
declare t uuid;
begin
  if coalesce(length(d),0)<32 or coalesce(length(ip),0)<32 then return null; end if;
  perform pg_advisory_xact_lock(611,hashtext(d));
  perform pg_advisory_xact_lock(612,hashtext(ip));
  delete from public.pocket_signups where player is null and
    coalesce(withdrawn_at + interval '7 days', created_at + interval '10 minutes') <= now();
  if exists(select from public.pocket_signups where device=d and
      (created_at > now()-interval '24 hours' or withdrawn_at is not null))
    or (select count(*) from public.pocket_signups where network=ip
      and created_at > now()-interval '24 hours') >= 5 then return null; end if;
  insert into public.pocket_signups(device,network) values(d,ip) returning ticket into t;
  return t;
end $$;
revoke all on function public.pocket_reserve_signup(text,text) from public,anon,authenticated;
grant execute on function public.pocket_reserve_signup(text,text) to service_role;

-- Bind a reservation in the same transaction as creation. Reject direct synthetic signups.
create function public.pocket_bind_signup() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  update public.pocket_signups set player=new.id
    where ticket=(new.raw_app_meta_data->>'signup_ticket')::uuid
    and player is null and withdrawn_at is null and created_at>now()-interval '10 minutes';
  if not found then raise exception 'invalid signup reservation'; end if;
  return new;
end $$;
create trigger pocket_bind_signup after insert on auth.users
for each row when (lower(new.email) like '%@players.invalid')
execute function public.pocket_bind_signup();

-- Check this inside ranking, purchase and trading RPCs before accepting any operation.
create function public.pocket_has_social() returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from auth.identities where user_id=auth.uid() and provider in ('google','kakao'));
$$;
revoke all on function public.pocket_has_social() from public,anon;
grant execute on function public.pocket_has_social() to authenticated;
notify pgrst,'reload schema';
commit;
