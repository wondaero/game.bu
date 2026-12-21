begin;
create table if not exists public.pocket_backups (
  owner uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'object' and octet_length(snapshot::text) <= 524288),
  revision uuid not null default gen_random_uuid(),
  saved_at timestamptz not null default now()
);
alter table public.pocket_backups enable row level security;
revoke all on public.pocket_backups from public, anon, authenticated;
grant select, insert(snapshot), update(snapshot) on public.pocket_backups to authenticated;
drop policy if exists own_backup on public.pocket_backups;
create policy own_backup on public.pocket_backups for all to authenticated
using (owner = (select auth.uid())) with check (owner = (select auth.uid()));

create or replace function public.pocket_stamp() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.revision := gen_random_uuid();
  new.saved_at := now();
  return new;
end;
$$;
revoke execute on function public.pocket_stamp() from public, anon, authenticated;
drop trigger if exists pocket_stamp on public.pocket_backups;
create trigger pocket_stamp before update on public.pocket_backups
for each row execute function public.pocket_stamp();
commit;
