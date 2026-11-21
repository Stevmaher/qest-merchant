-- Bind the existing founder to its verified immutable Auth identity.
-- This migration is specific to this deployed project; fresh installations need
-- their own owner-approved UUID. Never use editable user_metadata for this role.
begin;
do $$ begin
 if not exists(select 1 from auth.users where id='4343abd4-2886-44f5-9d74-7aa710187dd8' and lower(email)='estevanmaher8@gmail.com' and email_confirmed_at is not null) then
  raise exception 'Founder identity verification failed';
 end if;
 if exists(select 1 from public.platform_admins where user_id<>'4343abd4-2886-44f5-9d74-7aa710187dd8') then
  raise exception 'Conflicting platform owner';
 end if;
 insert into public.platform_admins(user_id) values('4343abd4-2886-44f5-9d74-7aa710187dd8') on conflict do nothing;
end $$;
create or replace function public.claim_platform_admin() returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select auth.uid()='4343abd4-2886-44f5-9d74-7aa710187dd8'::uuid and public.is_platform_admin();
$$;
revoke all on function public.claim_platform_admin() from public,anon;
grant execute on function public.claim_platform_admin() to authenticated;
commit;
