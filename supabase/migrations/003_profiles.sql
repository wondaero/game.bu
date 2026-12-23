begin;
create table public.pocket_profiles (
  owner uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  nickname text not null check (nickname collate "C" ~ '^[가-힣A-Za-z0-9_]{2,12}$')
);
create unique index pocket_nickname_unique on public.pocket_profiles(lower(nickname collate "C"));
alter table public.pocket_profiles enable row level security;
revoke all on public.pocket_profiles from public,anon,authenticated;
grant select, insert(nickname), update(nickname) on public.pocket_profiles to authenticated;
create policy own_profile on public.pocket_profiles for all to authenticated
using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
notify pgrst,'reload schema';
commit;
