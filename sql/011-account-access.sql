-- Account suspension is independent of subscription expiry and never deletes records.
begin;
create table public.account_suspensions(user_id uuid primary key references auth.users(id) on delete cascade,disabled boolean not null default false,updated_at timestamptz not null default now());
create table public.account_access_events(id uuid primary key,target_id uuid not null references auth.users(id),actor_id uuid not null references auth.users(id),disabled boolean not null,note text not null,created_at timestamptz not null default now());
alter table public.account_suspensions enable row level security;
alter table public.account_access_events enable row level security;
revoke all on public.account_suspensions,public.account_access_events from public,anon,authenticated;
create function public.account_access_allowed() returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select auth.uid() is not null and not exists(select 1 from account_suspensions a where a.disabled and (a.user_id=auth.uid() or a.user_id=(select merchant_id from staff_members where user_id=auth.uid() and active)));
$$;
revoke all on function public.account_access_allowed() from public,anon;
grant execute on function public.account_access_allowed() to authenticated;
create or replace function public.current_merchant_id() returns uuid language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
 if auth.uid() is null then return null;end if;
 if not public.account_access_allowed() then raise exception '[ACCOUNT_DISABLED] تم إيقاف الوصول لهذا الحساب. تواصل مع دعم وعد';end if;
 return coalesce((select merchant_id from staff_members where user_id=auth.uid() and active),auth.uid());
end;$$;
-- These restrictive policies combine with every existing ownership policy.
-- SECURITY DEFINER financial RPCs separately pass through current_merchant_id/is_merchant_owner.
do $$declare t text;begin
 foreach t in array array['merchants','customers','installment_contracts','installments','payments','payment_reversals','cash_entries','receipts','follow_ups','contract_events','receipt_counters'] loop
 execute format('create policy account_access_gate on public.%I as restrictive for all to authenticated using(public.account_access_allowed()) with check(public.account_access_allowed())',t);
 end loop;
end;$$;
create or replace function public.pending_staff_invitations() returns jsonb language sql stable security definer set search_path=public,pg_temp as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'shop_name',m.shop_name)),'[]'::jsonb)
 from staff_invitations i join merchants m on m.id=i.merchant_id join auth.users u on u.id=auth.uid()
 where public.account_access_allowed() and not exists(select 1 from account_suspensions a where a.user_id=i.merchant_id and a.disabled)
 and i.email=lower(u.email) and u.email_confirmed_at is not null and i.expires_at>now();$$;
create or replace function public.accept_staff_invitation(p_id uuid) returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare inv staff_invitations%rowtype; mail text;begin
 perform public.current_merchant_id();
 if auth.uid() is null then raise exception 'سجل الدخول أولاً';end if;
 perform 1 from merchants where id=auth.uid() for update;
 select lower(email) into mail from auth.users where id=auth.uid() and email_confirmed_at is not null;
 select * into inv from staff_invitations where id=p_id and email=mail and expires_at>now() for update;
 if not found or inv.merchant_id=auth.uid() then raise exception 'دعوة غير صالحة';end if;
 if exists(select 1 from account_suspensions where user_id=inv.merchant_id and disabled) then raise exception 'هذا المحل غير متاح';end if;
 if exists(select 1 from customers where merchant_id=auth.uid()) or exists(select 1 from installment_contracts where merchant_id=auth.uid()) then raise exception 'استخدم حساب موظف مستقل لا يحتوي بيانات محل';end if;
 if exists(select 1 from staff_members where user_id=auth.uid() and active and merchant_id<>inv.merchant_id) then raise exception 'الحساب مرتبط بمحل آخر';end if;
 insert into staff_members(user_id,merchant_id,email) values(auth.uid(),inv.merchant_id,mail) on conflict(user_id) do update set merchant_id=excluded.merchant_id,email=excluded.email,active=true;
 delete from staff_invitations where id=p_id;
end;$$;
create function public.admin_set_account_access(p_id uuid,p_target_id uuid,p_disabled boolean,p_note text) returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare old account_access_events%rowtype;begin
 if not public.is_platform_admin() then raise exception 'صلاحية إدارة المنصة مطلوبة';end if;
 if p_id is null or p_target_id is null or p_disabled is null or length(trim(coalesce(p_note,''))) not between 3 and 1000 then raise exception 'اكتب سبب التغيير (3 أحرف على الأقل)';end if;
 if exists(select 1 from platform_admins where user_id=p_target_id) then raise exception 'لا يمكن إيقاف حساب إدارة المنصة';end if;
 perform 1 from merchants where id=p_target_id for update;
 if not found then raise exception 'الحساب غير موجود';end if;
 select * into old from account_access_events where id=p_id;
 if found then
 if old.target_id is distinct from p_target_id or old.disabled is distinct from p_disabled or old.note is distinct from trim(p_note) then raise exception 'رقم الطلب مستخدم';end if;return;end if;
 insert into account_suspensions(user_id,disabled) values(p_target_id,p_disabled) on conflict(user_id) do update set disabled=excluded.disabled,updated_at=now();
 insert into account_access_events(id,target_id,actor_id,disabled,note) values(p_id,p_target_id,auth.uid(),p_disabled,trim(p_note));
end;$$;
revoke all on function public.admin_set_account_access(uuid,uuid,boolean,text) from public,anon;
grant execute on function public.admin_set_account_access(uuid,uuid,boolean,text) to authenticated;
create or replace function public.admin_merchants() returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
begin if not public.is_platform_admin() then raise exception 'صلاحية إدارة المنصة مطلوبة';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'shop_name',m.shop_name,'email',u.email,'plan_tier',m.plan_tier,'pro_until',m.pro_until,'created_at',m.created_at,'disabled',coalesce(a.disabled,false),'protected_admin',exists(select 1 from platform_admins where user_id=m.id)) order by m.created_at desc) from merchants m join auth.users u on u.id=m.id left join account_suspensions a on a.user_id=m.id where not exists(select 1 from staff_members s where s.user_id=m.id and s.active)),'[]'::jsonb);
end;$$;
commit;
