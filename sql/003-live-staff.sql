-- v2: server-side collector access. No original financial formulas are changed.
begin;
create table public.staff_members (
 user_id uuid primary key references auth.users(id) on delete cascade,
 merchant_id uuid not null references public.merchants(id) on delete cascade,
 email text not null, active boolean not null default true,
 created_at timestamptz not null default now(), check(user_id<>merchant_id)
);
create table public.staff_invitations (
 id uuid primary key default gen_random_uuid(), merchant_id uuid not null references public.merchants(id) on delete cascade,
 email text not null check(length(email) between 3 and 254), created_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '7 days', unique(merchant_id,email)
);
alter table public.staff_members enable row level security;
alter table public.staff_invitations enable row level security;
revoke all on public.staff_members,public.staff_invitations from public,anon,authenticated;
create function public.current_merchant_id() returns uuid language sql stable security definer set search_path=public,pg_temp as $$
 select coalesce((select merchant_id from staff_members where user_id=auth.uid() and active),auth.uid()); $$;
create function public.is_merchant_owner() returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select auth.uid() is not null and public.current_merchant_id()=auth.uid(); $$;
revoke all on function public.current_merchant_id(),public.is_merchant_owner() from public;
grant execute on function public.current_merchant_id(),public.is_merchant_owner() to authenticated;
-- Staff cannot read base tables, change roles, self-upgrade, or alter ledger rows.
-- They read a reduced collection-only projection through the export RPC.
create function public.staff_invite(p_email text) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare result uuid; begin
 if not public.is_merchant_owner() then raise exception 'صلاحية صاحب المحل مطلوبة'; end if;
 if p_email is null or length(trim(p_email))>254 or trim(p_email)!~'^[^ @]+@[^ @]+[.][^ @]+$' then raise exception 'راجع البريد الإلكتروني'; end if;
 if (select count(*) from staff_invitations where merchant_id=auth.uid())>=20 then raise exception 'الحد الأقصى 20 دعوة'; end if;
 insert into staff_invitations(merchant_id,email) values(auth.uid(),lower(trim(p_email)))
 on conflict(merchant_id,email) do update set expires_at=now()+interval '7 days' returning id into result; return result;
end; $$;
create function public.pending_staff_invitations() returns jsonb language sql stable security definer set search_path=public,pg_temp as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'shop_name',m.shop_name)),'[]'::jsonb)
 from staff_invitations i join merchants m on m.id=i.merchant_id join auth.users u on u.id=auth.uid()
 where i.email=lower(u.email) and u.email_confirmed_at is not null and i.expires_at>now(); $$;
create function public.accept_staff_invitation(p_id uuid) returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare inv staff_invitations%rowtype; mail text; begin
 if auth.uid() is null then raise exception 'سجل الدخول أولاً'; end if;
 perform 1 from merchants where id=auth.uid() for update;
 select lower(email) into mail from auth.users where id=auth.uid() and email_confirmed_at is not null;
 select * into inv from staff_invitations where id=p_id and email=mail and expires_at>now() for update;
 if not found or inv.merchant_id=auth.uid() then raise exception 'دعوة غير صالحة'; end if;
 if exists(select 1 from customers where merchant_id=auth.uid()) or exists(select 1 from installment_contracts where merchant_id=auth.uid()) then raise exception 'استخدم حساب موظف مستقل لا يحتوي بيانات محل'; end if;
 if exists(select 1 from staff_members where user_id=auth.uid() and active and merchant_id<>inv.merchant_id) then raise exception 'الحساب مرتبط بمحل آخر'; end if;
 insert into staff_members(user_id,merchant_id,email) values(auth.uid(),inv.merchant_id,mail)
 on conflict(user_id) do update set merchant_id=excluded.merchant_id,email=excluded.email,active=true;
 delete from staff_invitations where id=p_id;
end; $$;
create function public.staff_list() returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
begin if not public.is_merchant_owner() then raise exception 'صلاحية صاحب المحل مطلوبة'; end if;
 return jsonb_build_object('members',coalesce((select jsonb_agg(to_jsonb(s)) from staff_members s where merchant_id=auth.uid()),'[]'::jsonb),'invitations',coalesce((select jsonb_agg(to_jsonb(i)) from staff_invitations i where merchant_id=auth.uid()),'[]'::jsonb)); end; $$;
create function public.staff_revoke(p_user_id uuid,p_invitation_id uuid default null) returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin if not public.is_merchant_owner() then raise exception 'صلاحية صاحب المحل مطلوبة'; end if;
 update staff_members set active=false where user_id=p_user_id and merchant_id=auth.uid();
 delete from staff_invitations where id=p_invitation_id and merchant_id=auth.uid(); end; $$;
create or replace function public.create_installment_contract(
 p_contract_id uuid,p_customer_id uuid,p_full_name text,p_phone text,p_note text,
 p_item_description text,p_total_amount numeric,p_down_payment numeric,
 p_installments_count integer,p_start_date date
) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare
 owner_id uuid:=auth.uid(); m public.merchants%rowtype; c public.installment_contracts%rowtype;
 customer_uuid uuid; financed numeric; base_cents bigint; due numeric; idx integer; due_on date;
begin
 if not public.is_merchant_owner() then raise exception 'صلاحية صاحب المحل مطلوبة'; end if;
 if owner_id is null then raise exception 'سجل الدخول أولاً'; end if;
 select * into m from public.merchants where id=owner_id for update;
 if not found then raise exception 'حساب المحل غير موجود'; end if;
 select * into c from public.installment_contracts where id=p_contract_id;
 if found then
  if c.merchant_id<>owner_id then raise exception 'طلب غير مسموح'; end if;
  if c.item_description is distinct from trim(p_item_description) or c.total_amount is distinct from round(p_total_amount,2) or c.down_payment is distinct from round(p_down_payment,2) or c.installments_count is distinct from p_installments_count or c.start_date is distinct from p_start_date or (p_customer_id is not null and c.customer_id<>p_customer_id) then raise exception 'تم حفظ الطلب السابق بالفعل. أغلق النافذة ثم أعد تحميل البيانات'; end if;
  return c.id; -- retry of same submitted request, no duplicated contract
 end if;
 if p_contract_id is null or p_start_date is null or p_total_amount is null or p_down_payment is null or p_installments_count is null then raise exception 'أكمل البيانات المطلوبة'; end if;
 if p_total_amount::text in ('NaN','Infinity','-Infinity') or p_down_payment::text in ('NaN','Infinity','-Infinity') then raise exception 'مبالغ غير صحيحة'; end if;
 if round(p_total_amount,2)<=0 or p_down_payment<0 or round(p_down_payment,2)>=round(p_total_amount,2) then raise exception 'المقدم يجب أن يكون أقل من الإجمالي'; end if;
 if p_installments_count<1 or p_installments_count>600 then raise exception 'عدد الأقساط من 1 إلى 600'; end if;
 if nullif(trim(p_item_description),'') is null then raise exception 'أدخل وصف السلعة'; end if;
 if m.plan_tier='free' and (select count(*) from public.installment_contracts where merchant_id=owner_id and status='active')>=10 then raise exception 'وصلت إلى حد الباقة المجانية: 10 عقود نشطة'; end if;
 financed:=round(p_total_amount,2)-round(p_down_payment,2);
 base_cents:=floor(financed*100/p_installments_count);
 if base_cents<1 then raise exception 'المبلغ الممول لا يكفي لأقساط موجبة'; end if;
 if p_customer_id is not null then
  select id into customer_uuid from public.customers where id=p_customer_id and merchant_id=owner_id;
  if not found then raise exception 'العميل غير موجود في حسابك'; end if;
 else
  if nullif(trim(p_full_name),'') is null or p_phone !~ '^201[0125][0-9]{8}$' or p_phone is null then raise exception 'أدخل اسم العميل ورقم موبايل مصري صحيحاً'; end if;
  insert into public.customers(merchant_id,full_name,phone,national_id_or_note) values(owner_id,trim(p_full_name),p_phone,nullif(trim(p_note),'')) returning id into customer_uuid;
 end if;
 insert into public.installment_contracts(id,merchant_id,customer_id,item_description,total_amount,down_payment,installments_count,start_date)
 values(p_contract_id,owner_id,customer_uuid,trim(p_item_description),round(p_total_amount,2),round(p_down_payment,2),p_installments_count,p_start_date);
 for idx in 0..p_installments_count-1 loop
  due:=case when idx=p_installments_count-1 then financed-(base_cents/100.0)*(p_installments_count-1) else base_cents/100.0 end;
  due_on:=(p_start_date+make_interval(months=>idx))::date;
  insert into public.installments(contract_id,merchant_id,installment_number,due_date,amount_due,status)
  values(p_contract_id,owner_id,idx+1,due_on,due,case when due_on<(now() at time zone 'Africa/Cairo')::date then 'overdue' else 'pending' end);
 end loop;
 return p_contract_id;
end; $$;

create or replace function public.reverse_payment(p_id uuid,p_payment_id uuid,p_reason text) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare owner_id uuid:=auth.uid(); p payments%rowtype; i installments%rowtype; c installment_contracts%rowtype; prev payment_reversals%rowtype; updated_paid numeric;
begin
 if not public.is_merchant_owner() then raise exception 'صلاحية صاحب المحل مطلوبة'; end if;
 if owner_id is null then raise exception 'سجل الدخول أولاً'; end if;
 perform 1 from merchants where id=owner_id for update;
 select * into prev from payment_reversals where id=p_id;
 if found then
 if prev.merchant_id<>owner_id or prev.payment_id<>p_payment_id or prev.reason<>trim(p_reason) then raise exception 'رقم الطلب مستخدم'; end if; return p_id; end if;
 select * into p from payments where id=p_payment_id and merchant_id=owner_id;
 if not found then raise exception 'الدفعة غير موجودة'; end if;
 select * into i from installments where id=p.installment_id;
 select * into c from installment_contracts where id=i.contract_id for update;
 select * into i from installments where id=p.installment_id for update;
 if i.superseded_at is not null then raise exception 'دفعة تخص جدولاً سابقاً. يلزم مراجعة محاسبية قبل عكسها بعد إعادة الجدولة'; end if;
 if p_reason is null or length(trim(p_reason)) not between 3 and 1000 then raise exception 'اكتب سبب التصحيح (3 أحرف على الأقل)'; end if;
 if exists(select 1 from payment_reversals where payment_id=p_payment_id) then raise exception 'تم عكس هذه الدفعة بالفعل'; end if;
 -- Reopening a completed contract must respect the original active-contract limit.
 if c.status='completed' and exists(select 1 from merchants where id=owner_id and plan_tier='free') and (select count(*) from installment_contracts where merchant_id=owner_id and status='active')>=10 then raise exception 'إعادة فتح العقد تتجاوز حد الباقة. وفر مكاناً أو فعّل PRO إدارياً'; end if;
 insert into payment_reversals(id,merchant_id,payment_id,reason) values(p_id,owner_id,p_payment_id,trim(p_reason));
 updated_paid:=i.amount_paid-p.amount;
 update installments set amount_paid=updated_paid,status=case when updated_paid>=amount_due then 'paid' when updated_paid>0 then 'partial' when due_date<(now() at time zone 'Africa/Cairo')::date then 'overdue' else 'pending' end where id=i.id;
 update installment_contracts set status=case when status='completed' then 'active' else status end where id=c.id;
 perform public.issue_receipt(owner_id,'reversal',p_id,c.id,-p.amount);
 return p_id;
end; $$;

create or replace function public.save_follow_up(p_id uuid,p_customer_id uuid,p_promise_date date,p_outcome text,p_notes text) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare old follow_ups%rowtype; begin
 if not public.is_merchant_owner() then raise exception 'صلاحية صاحب المحل مطلوبة'; end if;
 if auth.uid() is null or not exists(select 1 from customers where id=p_customer_id and merchant_id=auth.uid()) then raise exception 'العميل غير موجود'; end if;
 if p_outcome='promised' and p_promise_date is null then raise exception 'حدد تاريخ وعد السداد'; end if;
 if length(coalesce(p_notes,''))>2000 then raise exception 'الملاحظة طويلة'; end if;
 select * into old from follow_ups where id=p_id;
 if found then
 if old.merchant_id<>auth.uid() or old.customer_id<>p_customer_id or old.promise_date is distinct from p_promise_date or old.outcome is distinct from p_outcome or old.notes is distinct from nullif(trim(p_notes),'') then raise exception 'رقم الطلب مستخدم'; end if; return p_id; end if;
 insert into follow_ups(id,merchant_id,customer_id,promise_date,outcome,notes) values(p_id,auth.uid(),p_customer_id,p_promise_date,p_outcome,nullif(trim(p_notes),'')); return p_id;
end; $$;

create or replace function public.manage_contract(p_id uuid,p_contract_id uuid,p_kind text,p_reason text,p_count integer default null,p_start date default null) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare owner_id uuid:=auth.uid(); c installment_contracts%rowtype; old contract_events%rowtype; balance numeric; base bigint; idx integer; next_number integer; revision integer; target text;
begin
 if not public.is_merchant_owner() then raise exception 'صلاحية صاحب المحل مطلوبة'; end if;
 if owner_id is null then raise exception 'سجل الدخول أولاً'; end if;
 perform 1 from merchants where id=owner_id for update;
 select * into c from installment_contracts where id=p_contract_id and merchant_id=owner_id for update;
 if not found then raise exception 'العقد غير موجود'; end if;
 select * into old from contract_events where id=p_id;
 if found then
 if old.merchant_id<>owner_id or old.contract_id<>p_contract_id or old.kind<>p_kind or old.reason<>trim(p_reason) or old.details<>jsonb_build_object('count',p_count,'start',p_start) then raise exception 'رقم الطلب مستخدم'; end if; return p_id; end if;
 if p_reason is null or length(trim(p_reason)) not between 3 and 1000 then raise exception 'اكتب سبب الإجراء'; end if;
 select coalesce(sum(amount_due-amount_paid),0) into balance from installments where contract_id=c.id and superseded_at is null;
 if balance<=0 then raise exception 'العقد مسدد بالكامل'; end if;
 if p_kind not in ('defaulted','reactivated','rescheduled') or p_kind is null then raise exception 'إجراء غير صحيح'; end if;
 target:=case when p_kind='defaulted' then 'defaulted' else 'active' end;
 if c.status<>'active' and target='active' and exists(select 1 from merchants where id=owner_id and plan_tier='free') and (select count(*) from installment_contracts where merchant_id=owner_id and status='active')>=10 then raise exception 'وصلت لحد 10 عقود نشطة'; end if;
 if p_kind='rescheduled' then
 if p_count is null or p_count not between 1 and 600 or p_start is null or floor(balance*100/p_count)<1 then raise exception 'راجع عدد الأقساط وتاريخ البداية'; end if;
 select coalesce(max(installment_number),0),coalesce(max(schedule_revision),1)+1 into next_number,revision from installments where contract_id=c.id;
 update installments set superseded_at=now() where contract_id=c.id and superseded_at is null and amount_paid<amount_due;
 base:=floor(balance*100/p_count);
 for idx in 0..p_count-1 loop
 insert into installments(merchant_id,contract_id,installment_number,due_date,amount_due,schedule_revision) values(owner_id,c.id,next_number+idx+1,(p_start+make_interval(months=>idx))::date,case when idx=p_count-1 then balance-base/100.0*(p_count-1) else base/100.0 end,revision);
 end loop;
 end if;
 update installment_contracts set status=target where id=c.id;
 insert into contract_events(id,merchant_id,contract_id,kind,reason,details) values(p_id,owner_id,c.id,p_kind,trim(p_reason),jsonb_build_object('count',p_count,'start',p_start)); return p_id;
end; $$;

create or replace function public.import_customers(p_rows jsonb) returns integer language plpgsql security definer set search_path=public,pg_temp as $$
declare r jsonb; n integer:=0; customer_uuid uuid;
begin
 if not public.is_merchant_owner() then raise exception 'صلاحية صاحب المحل مطلوبة'; end if;
 if auth.uid() is null or jsonb_typeof(p_rows)<>'array' or jsonb_array_length(p_rows) not between 1 and 500 then raise exception 'الاستيراد من 1 إلى 500 عميل'; end if;
 perform 1 from merchants where id=auth.uid() for update;
 for r in select value from jsonb_array_elements(p_rows) loop
 if nullif(trim(r->>'full_name'),'') is null or length(r->>'full_name')>120 or (r->>'phone') is null or (r->>'phone')!~'^201[0125][0-9]{8}$' or length(coalesce(r->>'national_id_or_note',''))>2000 then raise exception 'سطر غير صحيح. لم يتم استيراد أي بيانات'; end if;
 customer_uuid:=(r->>'id')::uuid;
 if exists(select 1 from customers where id=customer_uuid and merchant_id=auth.uid() and full_name=trim(r->>'full_name') and phone=r->>'phone' and coalesce(national_id_or_note,'')=coalesce(r->>'national_id_or_note','')) then continue; end if;
 if exists(select 1 from customers where merchant_id=auth.uid() and phone=r->>'phone') then raise exception 'رقم عميل موجود مسبقاً. ألغيت الدفعة كاملة'; end if;
 insert into customers(id,merchant_id,full_name,phone,national_id_or_note) values(customer_uuid,auth.uid(),trim(r->>'full_name'),r->>'phone',nullif(r->>'national_id_or_note','')); n:=n+1;
 end loop; return n;
end; $$;

create or replace function public.record_installment_payment(p_installment_id uuid,p_amount numeric,p_payment_method text,p_notes text,p_payment_id uuid)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare
 owner_id uuid:=public.current_merchant_id(); entry public.installments%rowtype; previous public.payments%rowtype; contract_uuid uuid;
 new_paid numeric; today_date date:=(now() at time zone 'Africa/Cairo')::date;
begin
 if owner_id is null then raise exception 'سجل الدخول أولاً'; end if;
 -- Lock the parent first: two payments on different installments must not miss completion.
 select contract_id into contract_uuid from public.installments where id=p_installment_id and merchant_id=owner_id;
 if not found then raise exception 'القسط غير موجود في حسابك'; end if;
 perform 1 from public.installment_contracts where id=contract_uuid and merchant_id=owner_id for update;
 select * into entry from public.installments where id=p_installment_id and merchant_id=owner_id for update;
 select * into previous from public.payments where id=p_payment_id;
 if found then
  if previous.merchant_id<>owner_id or previous.installment_id<>p_installment_id or previous.amount<>round(p_amount,2) or previous.payment_method<>p_payment_method or coalesce(previous.notes,'')<>coalesce(trim(p_notes),'') then raise exception 'رقم طلب الدفع مستخدم بالفعل'; end if;
  return previous.id;
 end if;
 if entry.superseded_at is not null then raise exception 'هذا القسط من جدول سابق، افتح الجدول الحالي'; end if;
 if p_payment_id is null or p_amount is null or p_amount::text in ('NaN','Infinity','-Infinity') or round(p_amount,2)<=0 then raise exception 'المبلغ يجب أن يكون أكبر من صفر'; end if;
 if p_payment_method is null or p_payment_method not in ('cash','instapay','vodafone_cash','bank') then raise exception 'طريقة دفع غير صحيحة'; end if;
 new_paid:=entry.amount_paid+round(p_amount,2);
 if new_paid>entry.amount_due then raise exception 'المبلغ أكبر من المتبقي على القسط'; end if;
 insert into public.payments(id,merchant_id,installment_id,amount,payment_method,notes) values(p_payment_id,owner_id,p_installment_id,round(p_amount,2),p_payment_method,nullif(trim(p_notes),''));
 update public.installments set amount_paid=new_paid,status=case when new_paid>=amount_due then 'paid' when new_paid>0 then 'partial' when due_date<today_date then 'overdue' else 'pending' end where id=entry.id;
 update public.installment_contracts set status='completed' where id=contract_uuid and status<>'defaulted' and not exists(select 1 from public.installments where contract_id=contract_uuid and superseded_at is null and amount_paid<amount_due);
 return p_payment_id;
end; $$;

create or replace function public.create_contract_with_cash(
 p_contract_id uuid,p_customer_id uuid,p_full_name text,p_phone text,p_note text,
 p_item_description text,p_total_amount numeric,p_down_payment numeric,p_installments_count integer,p_start_date date,
 p_cash_date date,p_cash_method text
) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare previous boolean; result uuid; old cash_entries%rowtype;
begin
 if not public.is_merchant_owner() then raise exception 'صلاحية صاحب المحل مطلوبة'; end if;
 if auth.uid() is null then raise exception 'سجل الدخول أولاً'; end if;
 perform 1 from merchants where id=auth.uid() for update;
 previous:=exists(select 1 from installment_contracts where id=p_contract_id);
 if p_down_payment>0 and (p_cash_date is null or p_cash_date>(now() at time zone 'Africa/Cairo')::date or p_cash_method is null or p_cash_method not in ('cash','instapay','vodafone_cash','bank')) then raise exception 'راجع تاريخ وطريقة استلام المقدم'; end if;
 result:=public.create_installment_contract(p_contract_id,p_customer_id,p_full_name,p_phone,p_note,p_item_description,p_total_amount,p_down_payment,p_installments_count,p_start_date);
 if p_down_payment>0 then
 if previous then
 select * into old from cash_entries where contract_id=result and merchant_id=auth.uid();
 if old.payment_method is distinct from p_cash_method or (old.paid_at at time zone 'Africa/Cairo')::date is distinct from p_cash_date then raise exception 'طلب محفوظ بتفاصيل مقدم مختلفة. أعد تحميل البيانات'; end if;
 else
 update cash_entries set payment_method=p_cash_method,paid_at=p_cash_date::timestamp at time zone 'Africa/Cairo' where contract_id=result and merchant_id=auth.uid();
 end if;
 end if;return result;
end; $$;
create function public.owner_merchant_backup() returns jsonb language sql stable security definer set search_path=public,pg_temp as $$
select jsonb_build_object('merchant',(select to_jsonb(m) from merchants m where id=auth.uid()),
'customers',coalesce((select jsonb_agg(to_jsonb(t) order by id) from customers t where merchant_id=auth.uid()),'[]'::jsonb),
'contracts',coalesce((select jsonb_agg(to_jsonb(t) order by id) from installment_contracts t where merchant_id=auth.uid()),'[]'::jsonb),
'installments',coalesce((select jsonb_agg(to_jsonb(t) order by id) from installments t where merchant_id=auth.uid()),'[]'::jsonb),
'payments',coalesce((select jsonb_agg(to_jsonb(t) order by id) from payments t where merchant_id=auth.uid()),'[]'::jsonb),
'reversals',coalesce((select jsonb_agg(to_jsonb(t) order by id) from payment_reversals t where merchant_id=auth.uid()),'[]'::jsonb),
'cashEntries',coalesce((select jsonb_agg(to_jsonb(t) order by id) from cash_entries t where merchant_id=auth.uid()),'[]'::jsonb),
'receipts',coalesce((select jsonb_agg(to_jsonb(t) order by id) from receipts t where merchant_id=auth.uid()),'[]'::jsonb),
'followUps',coalesce((select jsonb_agg(to_jsonb(t) order by id) from follow_ups t where merchant_id=auth.uid()),'[]'::jsonb),
'contractEvents',coalesce((select jsonb_agg(to_jsonb(t) order by id) from contract_events t where merchant_id=auth.uid()),'[]'::jsonb),
'receiptCounters',coalesce((select jsonb_agg(to_jsonb(t) order by merchant_id) from receipt_counters t where merchant_id=auth.uid()),'[]'::jsonb)
) where auth.uid() is not null;
$$;

revoke all on function public.owner_merchant_backup() from public,anon,authenticated;
create or replace function public.export_merchant_backup() returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare mid uuid:=public.current_merchant_id(); begin
 if auth.uid() is null then raise exception 'سجل الدخول أولاً'; end if;
 if public.is_merchant_owner() then return public.owner_merchant_backup()||jsonb_build_object('role','owner'); end if;
 return jsonb_build_object('role','collector',
 'merchant',(select jsonb_build_object('id',id,'shop_name',shop_name,'plan_tier','free') from merchants where id=mid),
 'customers',coalesce((select jsonb_agg(jsonb_build_object('id',id,'full_name',full_name,'phone',phone)) from customers where merchant_id=mid),'[]'::jsonb),
 'contracts',coalesce((select jsonb_agg(jsonb_build_object('id',id,'customer_id',customer_id,'item_description',item_description,'status',status)) from installment_contracts where merchant_id=mid),'[]'::jsonb),
 'installments',coalesce((select jsonb_agg(to_jsonb(i)) from installments i where merchant_id=mid and superseded_at is null),'[]'::jsonb),
 'payments','[]'::jsonb,'reversals','[]'::jsonb,'cashEntries','[]'::jsonb,'receipts','[]'::jsonb,'followUps','[]'::jsonb,'contractEvents','[]'::jsonb,'receiptCounters','[]'::jsonb);
end; $$;
-- Actor audit is supplied by the server, never by user metadata or submitted role.
create function public.set_financial_actor() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin new.actor_id:=auth.uid(); return new; end; $$;
revoke all on function public.set_financial_actor() from public;
do $$ declare t text; begin foreach t in array array['payments','payment_reversals','cash_entries','contract_events','follow_ups','installment_contracts'] loop
 execute format('alter table public.%I add column actor_id uuid references auth.users(id)',t);
 execute format('create trigger financial_actor before insert on public.%I for each row execute function public.set_financial_actor()',t);
end loop; end $$;
revoke all on function public.staff_invite(text),public.pending_staff_invitations(),public.accept_staff_invitation(uuid),public.staff_list(),public.staff_revoke(uuid,uuid) from public;
grant execute on function public.staff_invite(text),public.pending_staff_invitations(),public.accept_staff_invitation(uuid),public.staff_list(),public.staff_revoke(uuid,uuid) to authenticated;
-- RLS helper use never gives collectors a base-table select grant through policies.
commit;
