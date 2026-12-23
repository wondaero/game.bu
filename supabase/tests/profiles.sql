begin;
select set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
insert into auth.users(id) values(auth.uid());
select set_config('test.uid',gen_random_uuid()::text,true);
insert into auth.users(id) values(current_setting('test.uid')::uuid);
set local role authenticated;
insert into public.pocket_profiles(nickname) values('테스트Ab123');
update public.pocket_profiles set nickname='별빛ABC123' where owner=auth.uid();
select set_config('request.jwt.claim.sub',current_setting('test.uid'),true);
do $$
begin
 if exists(select 1 from public.pocket_profiles) then raise exception 'rls';end if;
 begin
 insert into public.pocket_profiles(nickname) values('별빛abc123');
 raise exception 'duplicate';exception when unique_violation then null;end;
 begin
 insert into public.pocket_profiles(nickname) values('a');
 raise exception 'invalid';exception when check_violation then null;end;
end $$;
rollback;
