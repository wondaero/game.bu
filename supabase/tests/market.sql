begin;
do $$
declare
 u uuid:=gen_random_uuid(); v uuid:=gen_random_uuid(); rev uuid; k text; result jsonb;
begin
 insert into auth.users(id) values(u),(v);
 perform set_config('request.jwt.claim.sub',u::text,true);
 insert into public.pocket_backups(snapshot) values('{}') returning revision into rev;
 k:=(public.pocket_market()->>'round')||'-1';
 begin
 perform public.pocket_market(k,gen_random_uuid(),'{}');
 raise exception 'accepted stale';
 exception when others then if sqlerrm<>'stale' then raise;end if;end;
 result:=public.pocket_market(k,rev,'{"test":true}');
 if not (result->'lanes'->1->>'joined')::boolean then raise exception 'missing';end if;
 perform set_config('request.jwt.claim.sub',v::text,true);
 insert into public.pocket_backups(snapshot) values('{}') returning revision into rev;
 begin
 perform public.pocket_market(k,rev,'{}');
 raise exception 'overfilled';
 exception when others then if sqlerrm<>'closed' then raise;end if;end;
 k:=(public.pocket_market()->>'round')||'-0';
 result:=public.pocket_market(k,rev,'{}');
 begin
 perform public.pocket_market(k,(result->>'revision')::uuid,'{}');
 raise exception 'duplicate';
 exception when unique_violation then null;end;
 if jsonb_array_length(result->'lanes') <> 28 then raise exception 'wrong size'; end if;
 k := (result->>'round') || '-27';
 result := public.pocket_market(k,(result->>'revision')::uuid,'{}');
 assert (result->'lanes'->27->>'joined')::boolean;
 begin
 perform public.pocket_market((result->>'round') || '-28',(result->>'revision')::uuid,'{}');
 raise exception 'accepted unknown lane';
 exception when others then if sqlerrm <> 'closed' then raise; end if; end;
end $$;
rollback;
