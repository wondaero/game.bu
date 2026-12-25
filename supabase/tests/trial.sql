begin;
do $$
declare
 d text := gen_random_uuid()::text;
 ip text := gen_random_uuid()::text;
 u uuid := gen_random_uuid();
 t uuid;
begin
 assert not has_function_privilege('authenticated','public.pocket_reserve_signup(text,text)','execute');
 t := public.pocket_reserve_signup(d,ip);
 assert t is not null;
 insert into auth.users(id,email,raw_app_meta_data) values(u,u::text||'@players.invalid',jsonb_build_object('signup_ticket',t));
 assert (select player=u from public.pocket_signups where ticket=t);
 assert public.pocket_reserve_signup(d,gen_random_uuid()::text) is null;
 for i in 1..4 loop
   assert public.pocket_reserve_signup(gen_random_uuid()::text,ip) is not null;
 end loop;
 assert public.pocket_reserve_signup(gen_random_uuid()::text,ip) is null;
 update public.pocket_signups set created_at=now()-interval '2 days' where ticket=t;
 assert public.pocket_reserve_signup(d,ip) is not null;
 delete from public.pocket_signups where device=d and ticket<>t;
 perform set_config('request.jwt.claim.sub',u::text,true);
 assert not public.pocket_has_social();
 insert into auth.identities(user_id,provider,provider_id,identity_data)
 values(u,'google',d,jsonb_build_object('sub',d));
 assert public.pocket_has_social();
 delete from auth.identities where user_id=u;
 begin
   insert into auth.identities(user_id,provider,provider_id,identity_data)
   values(u,'google',ip,jsonb_build_object('sub',ip));
   raise exception 'unexpected replacement';
 exception when raise_exception then
   if sqlerrm <> 'provider already assigned' then raise; end if;
 end;
 delete from auth.users where id=u;
 assert public.pocket_reserve_signup(d,ip) is null;
 update public.pocket_signups set withdrawn_at=now()-interval '7 days' where ticket=t;
 assert public.pocket_reserve_signup(d,ip) is not null;
end $$;
rollback;
