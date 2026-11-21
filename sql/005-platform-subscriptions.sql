-- Platform administration is separate from merchant ownership.
begin;
alter table public.merchants add column pro_until timestamptz;
create table public.platform_admins(user_id uuid primary key references auth.users(id),created_at timestamptz not null default now());
alter table public.platform_admins enable row level security;
revoke all on public.platform_admins from public,anon,authenticated;
create function public.is_platform_admin() returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from platform_admins where user_id=auth.uid()); $$;
create function public.claim_platform_admin() returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if not public.is_merchant_owner() then return false; end if;
 if not exists(select 1 from auth.users where id=auth.uid() and lower(email)='estevanmaher8@gmail.com' and email_confirmed_at is not null) then return false; end if;
 perform pg_advisory_xact_lock(73402026);
 if exists(select 1 from platform_admins where user_id<>auth.uid()) then return false; end if;
 insert into platform_admins(user_id) values(auth.uid()) on conflict do nothing; return true;
end; $$;
create function public.admin_merchants() returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
begin if not public.is_platform_admin() then raise exception 'صلاحية إدارة المنصة مطلوبة'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'shop_name',m.shop_name,'email',u.email,'plan_tier',m.plan_tier,'pro_until',m.pro_until,'created_at',m.created_at) order by m.created_at desc) from merchants m join auth.users u on u.id=m.id where not exists(select 1 from staff_members s where s.user_id=m.id and s.active)),'[]'::jsonb);
end; $$;
create table public.subscription_events (
 id uuid primary key,merchant_id uuid not null references public.merchants(id),actor_id uuid not null references auth.users(id),
 plan_tier text not null check(plan_tier in ('free','pro')),pro_until timestamptz,note text not null,created_at timestamptz not null default now()
);
alter table public.subscription_events enable row level security;
revoke all on public.subscription_events from public,anon,authenticated;
create function public.admin_set_subscription(p_id uuid,p_merchant_id uuid,p_plan text,p_until date,p_note text) returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare old subscription_events%rowtype; expires timestamptz:=((p_until+1)::timestamp at time zone 'Africa/Cairo'); begin
 if not public.is_platform_admin() then raise exception 'صلاحية إدارة المنصة مطلوبة'; end if;
 if p_id is null or p_plan not in ('free','pro') or p_plan is null or nullif(trim(p_note),'') is null or length(p_note)>1000 then raise exception 'راجع بيانات التفعيل'; end if;
 if p_plan='pro' and (p_until is null or expires<=now()) then raise exception 'حدد تاريخ انتهاء مستقبلي'; end if;
 select * into old from subscription_events where id=p_id;
 if found then
 if old.merchant_id is distinct from p_merchant_id or old.plan_tier is distinct from p_plan or old.pro_until is distinct from expires or old.note is distinct from trim(p_note) then raise exception 'رقم الطلب مستخدم'; end if;return;
 end if;
 perform 1 from merchants where id=p_merchant_id for update;
 if not found then raise exception 'المحل غير موجود'; end if;
 update merchants set plan_tier=p_plan,pro_until=case when p_plan='pro' then expires else null end where id=p_merchant_id;
 insert into subscription_events values(p_id,p_merchant_id,auth.uid(),p_plan,expires,trim(p_note),now());
end; $$;
revoke all on function public.is_platform_admin(),public.claim_platform_admin(),public.admin_merchants(),public.admin_set_subscription(uuid,uuid,text,date,text) from public;
grant execute on function public.is_platform_admin(),public.claim_platform_admin(),public.admin_merchants(),public.admin_set_subscription(uuid,uuid,text,date,text) to authenticated;
-- Effective entitlements are time checked by the database, not the device clock.
create function public.has_current_pro(owner_id uuid) returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from merchants where id=owner_id and plan_tier='pro' and pro_until>now()); $$;
revoke all on function public.has_current_pro(uuid) from public,anon,authenticated;
-- Replace only plan-limit predicates in existing functions. Financial math stays unchanged.
do $$ declare r record; body text; begin
 for r in select p.oid from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('create_installment_contract','reverse_payment','manage_contract') loop
 body:=pg_get_functiondef(r.oid);
 body:=replace(body,'m.plan_tier=''free''','not public.has_current_pro(owner_id)');
 body:=replace(body,'exists(select 1 from merchants where id=owner_id and plan_tier=''free'')','not public.has_current_pro(owner_id)');
 execute body;
 end loop;
end $$;
commit;
