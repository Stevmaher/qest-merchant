begin;
create function public.admin_platform_stats() returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
 if not public.is_platform_admin() then raise exception 'صلاحية إدارة المنصة مطلوبة';end if;
 return jsonb_build_object(
 'registered_merchants',(select count(*) from public.merchants m where not exists(select 1 from public.staff_members s where s.user_id=m.id and s.active)),
 'active_contracts',(select count(*) from public.installment_contracts where status='active'),
 'current_pro_merchants',(select count(*) from public.merchants m where public.has_current_pro(m.id) and not exists(select 1 from public.staff_members s where s.user_id=m.id and s.active)),
 'as_of',now());
end;$$;
revoke all on function public.admin_platform_stats() from public,anon;
grant execute on function public.admin_platform_stats() to authenticated;
commit;
