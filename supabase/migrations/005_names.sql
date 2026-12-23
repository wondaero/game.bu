begin;
alter table public.pocket_profiles drop constraint pocket_profiles_nickname_check;
alter table public.pocket_profiles add constraint valid_game_name check (
 nickname ~ '^(알뜰한|용감한|느긋한|꼼꼼한|영리한|씩씩한|든든한|부지런한|대담한|차분한|엉뚱한|귀여운|당당한|신중한|명랑한|유쾌한|재빠른|행복한|당찬|배고픈) (돼지|다람쥐|토끼|고양이|강아지|여우|곰돌이|수달|펭귄|햄스터|부엉이|고래|너구리|오리|판다|사자|호랑이|거북이|병아리|카피바라)#[0-9]{4}$'
);
create function public.pocket_number() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  first_num integer := floor(random()*10000);
  suffix text;
begin
  if tg_op='UPDATE' then
    suffix := right(old.nickname,5);
  else
    perform pg_advisory_xact_lock(714022,hashtext(new.nickname));
    select candidate into suffix from (
      select '#' || lpad(((first_num+i)%10000)::text,4,'0') candidate
      from generate_series(0,9999) i
    ) options where not exists (
      select 1 from public.pocket_profiles p where lower(p.nickname collate "C")=new.nickname||candidate
    ) limit 1;
    if suffix is null then raise unique_violation; end if;
  end if;
  new.nickname := new.nickname || suffix;
  return new;
end $$;
revoke execute on function public.pocket_number() from public,anon,authenticated;
create trigger assign_number before insert or update of nickname on public.pocket_profiles
for each row execute function public.pocket_number();
commit;
