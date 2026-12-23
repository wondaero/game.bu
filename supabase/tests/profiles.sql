begin;
select set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
insert into auth.users(id) values(auth.uid());
select set_config('test.uid',gen_random_uuid()::text,true);
insert into auth.users(id) values(current_setting('test.uid')::uuid);
set local role authenticated;
insert into public.pocket_profiles(nickname) values('알뜰한 돼지');
select set_config('test.tag',right(nickname,5),true) from public.pocket_profiles;
update public.pocket_profiles set nickname='용감한 토끼' where owner=auth.uid();
do $$begin
 if not exists(select 1 from public.pocket_profiles where nickname='용감한 토끼'||current_setting('test.tag')) then raise exception 'tag changed';end if;
end $$;
select set_config('request.jwt.claim.sub',current_setting('test.uid'),true);
do $$
begin
 if exists(select 1 from public.pocket_profiles) then raise exception 'rls';end if;
 insert into public.pocket_profiles(nickname) values('용감한 토끼');
 if exists(select 1 from public.pocket_profiles where right(nickname,5)=current_setting('test.tag')) then raise exception 'duplicate';end if;
 begin
 update public.pocket_profiles set nickname='직접입력';
 raise exception 'invalid';exception when check_violation then null;end;
end $$;
rollback;
