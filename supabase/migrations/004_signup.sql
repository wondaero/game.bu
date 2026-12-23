begin;
create table public.pocket_registration_limits (
  source text primary key,
  bucket bigint not null,
  attempts integer not null
);
alter table public.pocket_registration_limits enable row level security;
revoke all on public.pocket_registration_limits from public, anon, authenticated;
create function public.pocket_allow_registration(fingerprint text) returns boolean
language plpgsql security definer set search_path='' as $$
declare
  period bigint := floor(extract(epoch from now())/3600);
  n integer;
begin
  delete from public.pocket_registration_limits where bucket < period-1;
  insert into public.pocket_registration_limits as r values(fingerprint,period,1)
  on conflict (source) do update set bucket=period,
    attempts=case when r.bucket=period then r.attempts+1 else 1 end
  returning attempts into n;
  return n<=5;
end $$;
revoke all on function public.pocket_allow_registration(text) from public,anon,authenticated;
grant execute on function public.pocket_allow_registration(text) to service_role;
notify pgrst,'reload schema';
commit;
