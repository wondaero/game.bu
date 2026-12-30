-- Apply after 008 and rechecking deployed callers. Never cascade.
begin;
do $$
begin
  if exists (
    select from pg_proc
    where prosrc ~* 'pocket_(registration_limits|allow_registration)'
      and oid <> 'public.pocket_allow_registration(text)'::regprocedure
  ) or exists (
    select from cron.job where command ~* 'pocket_(registration_limits|allow_registration)'
  ) then
    raise exception 'Legacy signup references remain';
  end if;
end $$;
drop function public.pocket_allow_registration(text) restrict;
drop table public.pocket_registration_limits restrict;
notify pgrst, 'reload schema';
commit;
