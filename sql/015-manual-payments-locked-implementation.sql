-- LOCAL ONLY: apply only after owner review. This migration does NOT open sales.
-- Requires 014. Supabase Storage exists on the actual platform.
begin;
alter table public.manual_payment_settings add column release_approved boolean not null default false;
alter table public.manual_payment_settings add column review_policy_approved boolean not null default false;
alter table public.manual_payment_settings add column policy_text text;
alter table public.manual_payment_settings add column support_contact text;
alter table public.manual_payment_settings add column receipt_retention_days integer check(receipt_retention_days between 1 and 3650);
alter table public.manual_payment_settings add column orphan_retention_hours integer check(orphan_retention_hours between 1 and 720);
alter table public.manual_payment_settings add column duration_policy text check(duration_policy='calendar_months_from_activation_or_expiry');
alter table public.manual_subscription_requests drop constraint manual_subscription_requests_status_check;
alter table public.manual_subscription_requests add constraint manual_subscription_requests_status_check check(status in ('draft','pending','clarification','approved','rejected'));
alter table public.manual_subscription_requests add column sender_name text;
alter table public.manual_subscription_requests add column submitted_at timestamptz;
alter table public.manual_subscription_requests add column client_note text;
alter table public.manual_subscription_requests add column policy_text text;
create table public.manual_payment_destinations(
 method text primary key check(method in ('instapay','vodafone_cash')),destination text not null,beneficiary_name text not null,enabled boolean not null default false
);
alter table public.manual_payment_destinations enable row level security;
revoke all on public.manual_payment_destinations from public,anon,authenticated;
-- Receiving identifiers intentionally not seeded. Provision them only after approval.
create index manual_requests_owner_created on public.manual_subscription_requests(merchant_id,created_at desc);
create index manual_requests_status_created on public.manual_subscription_requests(status,created_at);
create unique index manual_one_open_request_per_shop on public.manual_subscription_requests(merchant_id) where status in ('draft','pending','clarification');
create table public.manual_receipt_uploads(
 object_key text primary key,request_id uuid not null references public.manual_subscription_requests(id),merchant_id uuid not null references public.merchants(id),
 created_at timestamptz not null default now(),attached_at timestamptz,validated_at timestamptz
);
alter table public.manual_receipt_uploads enable row level security;
revoke all on public.manual_receipt_uploads from public,anon,authenticated;
create function public.manual_payments_open() returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select coalesce((select accepting_requests and receipt_upload_enabled and sale_terms_approved and duration_policy_approved and receipt_policy_approved and review_policy_approved and release_approved
 and length(trim(support_contact))>0 and length(trim(terms_revision))>0 and length(trim(policy_text))>0 and receipt_retention_days is not null and orphan_retention_hours is not null and duration_policy='calendar_months_from_activation_or_expiry' from manual_payment_settings where singleton),false);
$$;
revoke all on function public.manual_payments_open() from public,anon;
grant execute on function public.manual_payments_open() to authenticated;
create or replace function public.manual_payment_config() returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare s manual_payment_settings%rowtype;opened boolean;begin
 if auth.uid() is null or not public.is_merchant_owner() then raise exception 'حساب تاجر مطلوب';end if;
 select * into s from manual_payment_settings where singleton;opened:=public.manual_payments_open();
 return jsonb_build_object('enabled',opened,'receipt_upload_enabled',opened,'reason','البيع والتحويل مغلقان لحين الموافقة النهائية. لا تحوّل أي أموال.','terms_revision',case when opened then s.terms_revision end,'policy_text',case when opened then s.policy_text end,'support_contact',case when opened then s.support_contact end,
 'plans',jsonb_build_array(jsonb_build_object('code','monthly','amount',149,'currency','EGP','months',1),jsonb_build_object('code','annual','amount',1490,'currency','EGP','months',12)),
 'methods',case when opened then coalesce((select jsonb_agg(jsonb_build_object('method',method,'destination',destination,'beneficiary_name',beneficiary_name)) from manual_payment_destinations where enabled),'[]'::jsonb) else '[]'::jsonb end);
end;$$;
create function public.begin_manual_subscription(p_id uuid,p_plan text,p_method text,p_terms_revision text) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare r manual_subscription_requests%rowtype;s manual_payment_settings%rowtype;d manual_payment_destinations%rowtype;begin
 if auth.uid() is null or not public.is_merchant_owner() then raise exception 'حساب تاجر مطلوب';end if;
 select * into s from manual_payment_settings where singleton for share;
 if not public.manual_payments_open() then raise exception 'البيع والتحويل مغلقان';end if;
 if p_id is null or p_plan is null or p_plan not in ('monthly','annual') or p_terms_revision is distinct from s.terms_revision then raise exception 'راجع الباقة والشروط الحالية';end if;
 perform 1 from merchants where id=auth.uid() for update;
 select * into r from manual_subscription_requests where id=p_id;
 if found then
  if r.merchant_id<>auth.uid() or r.plan_code<>p_plan or r.receiving_method<>p_method then raise exception 'معرف طلب مستخدم';end if;
 else
  if exists(select 1 from manual_subscription_requests where merchant_id=auth.uid() and status in ('draft','pending','clarification')) then raise exception 'لديك طلب مفتوح. تابع نفس الطلب دون تحويل جديد';end if;
  select * into d from manual_payment_destinations where method=p_method and enabled;
  if not found then raise exception 'وسيلة استقبال غير متاحة';end if;
  insert into manual_subscription_requests(id,merchant_id,plan_code,amount,term_months,receiving_method,receiving_destination,beneficiary_name,terms_revision,policy_text,status)
  values(p_id,auth.uid(),p_plan,case when p_plan='monthly' then 149 else 1490 end,case when p_plan='monthly' then 1 else 12 end,d.method,d.destination,d.beneficiary_name,s.terms_revision,s.policy_text,'draft') returning * into r;
 end if;
 return jsonb_build_object('id',r.id,'plan_code',r.plan_code,'amount',r.amount,'currency',r.currency,'receiving_method',r.receiving_method,'receiving_destination',r.receiving_destination,'beneficiary_name',r.beneficiary_name,'status',r.status,'terms_revision',r.terms_revision,'policy_text',r.policy_text,'receiving_available',exists(select 1 from manual_payment_destinations where enabled and method=r.receiving_method and destination=r.receiving_destination and beneficiary_name=r.beneficiary_name));
end;$$;
create function public.reserve_manual_receipt(p_request_id uuid,p_upload_id uuid,p_extension text) returns text language plpgsql security definer set search_path=public,pg_temp as $$
declare r manual_subscription_requests%rowtype;k text;begin
 if auth.uid() is null or not public.is_merchant_owner() then raise exception 'حساب تاجر مطلوب';end if;
 perform 1 from manual_payment_settings where singleton for share;
 if not public.manual_payments_open() then raise exception 'رفع الإيصالات مغلق';end if;
 select * into r from manual_subscription_requests where id=p_request_id and merchant_id=auth.uid() for update;
 if not found or r.status not in ('draft','clarification') or p_upload_id is null or p_extension is null or p_extension not in ('png','jpg','webp') then raise exception 'رفع غير متاح لهذا الطلب';end if;
 if (select count(*) from manual_receipt_uploads where request_id=r.id)>=10 then raise exception 'وصلت لحد محاولات الرفع لهذا الطلب. تواصل مع الإدارة';end if;
 k:=auth.uid()::text||'/'||r.id::text||'/'||p_upload_id::text||'.'||p_extension;
 insert into manual_receipt_uploads(object_key,request_id,merchant_id) values(k,r.id,auth.uid()) on conflict do nothing;return k;
end;$$;
-- No service credentials in browser. Bucket is always private, upload is owner-scoped and immutable.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('manual-receipts','manual-receipts',false,5242880,array['image/png','image/jpeg','image/webp']);
create function public.can_upload_manual_receipt(p_key text) returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select auth.uid() is not null and public.account_access_allowed() and public.is_merchant_owner() and public.manual_payments_open() and exists(
 select 1 from manual_receipt_uploads u join manual_subscription_requests r on r.id=u.request_id
 where u.object_key=p_key and u.merchant_id=auth.uid() and r.status in ('draft','clarification') and u.attached_at is null and u.created_at>now()-interval '30 minutes');$$;
create function public.can_view_manual_receipt(p_key text) returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select auth.uid() is not null and public.account_access_allowed() and exists(select 1 from manual_receipt_uploads u join manual_subscription_requests r on r.id=u.request_id
 where u.object_key=p_key and u.attached_at is not null and (public.is_platform_admin() or (public.is_merchant_owner() and u.merchant_id=auth.uid())));$$;
revoke all on function public.can_upload_manual_receipt(text),public.can_view_manual_receipt(text) from public,anon;
grant execute on function public.can_upload_manual_receipt(text),public.can_view_manual_receipt(text) to authenticated;
create policy manual_receipt_insert on storage.objects for insert to authenticated with check(bucket_id='manual-receipts' and public.can_upload_manual_receipt(name));
create policy manual_receipt_select on storage.objects for select to authenticated using(bucket_id='manual-receipts' and public.can_view_manual_receipt(name));
-- No UPDATE/DELETE policies. Never use upsert or public URLs.
create function public.submit_manual_subscription(p_id uuid,p_reference text,p_transferred_at timestamptz,p_sender text,p_note text,p_object_key text) returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare r manual_subscription_requests%rowtype;u manual_receipt_uploads%rowtype;begin
 if auth.uid() is null or not public.is_merchant_owner() then raise exception 'حساب تاجر مطلوب';end if;
 perform 1 from manual_payment_settings where singleton for share;
 if not public.manual_payments_open() then raise exception 'البيع ورفع الإيصالات مغلقان';end if;
 select * into r from manual_subscription_requests where id=p_id and merchant_id=auth.uid() for update;
 if not found then raise exception 'الطلب غير موجود';end if;
 if r.status='pending' and r.proof_object_key is not distinct from p_object_key and r.claimed_reference is not distinct from trim(p_reference) and r.claimed_transferred_at is not distinct from p_transferred_at and r.sender_name is not distinct from trim(p_sender) and r.client_note is not distinct from trim(coalesce(p_note,'')) then return;end if;
 if r.status not in ('draft','clarification') then raise exception 'الطلب غير متاح للتعديل';end if;
 if length(trim(coalesce(p_reference,''))) not between 3 and 120 or length(trim(coalesce(p_sender,''))) not between 2 and 120 or length(coalesce(p_note,''))>1000 or p_transferred_at is null or p_transferred_at>now()+interval '5 minutes' then raise exception 'راجع المرجع والتاريخ واسم المحول';end if;
 select * into u from manual_receipt_uploads where object_key=p_object_key and request_id=r.id and merchant_id=auth.uid() for update;
 if found and u.created_at<=now()-interval '30 minutes' then raise exception '[RECEIPT_EXPIRED] انتهت صلاحية الرفع المؤقت';end if;
 if not found or u.validated_at is null or u.attached_at is not null or not exists(select 1 from storage.objects where bucket_id='manual-receipts' and name=p_object_key and metadata->>'mimetype' in ('image/png','image/jpeg','image/webp') and (metadata->>'size')::bigint between 1 and 5242880) then raise exception 'ارفع صورة إيصال صحيحة لهذا الطلب أولًا';end if;
 update manual_receipt_uploads set attached_at=now() where object_key=p_object_key;
 update manual_subscription_requests set claimed_reference=trim(p_reference),claimed_transferred_at=p_transferred_at,sender_name=trim(p_sender),client_note=trim(coalesce(p_note,'')),proof_object_key=p_object_key,status='pending',submitted_at=now(),updated_at=now() where id=r.id;
end;$$;
create or replace function public.my_manual_subscription_requests() returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
 if auth.uid() is null or not public.is_merchant_owner() then raise exception 'حساب تاجر مطلوب';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',id,'plan_code',plan_code,'amount',amount,'currency',currency,'term_months',term_months,'receiving_available',exists(select 1 from manual_payment_destinations d where d.enabled and d.method=manual_subscription_requests.receiving_method and d.destination=manual_subscription_requests.receiving_destination and d.beneficiary_name=manual_subscription_requests.beneficiary_name),'receiving_method',receiving_method,'receiving_destination',receiving_destination,'beneficiary_name',beneficiary_name,'terms_revision',terms_revision,'policy_text',policy_text,'claimed_reference',claimed_reference,'claimed_transferred_at',claimed_transferred_at,'sender_name',sender_name,'client_note',client_note,'status',status,'review_note',review_note,'subscription_start',subscription_start,'subscription_until',subscription_until,'created_at',created_at) order by created_at desc) from manual_subscription_requests where merchant_id=auth.uid()),'[]'::jsonb);
end;$$;
create function public.manual_receipt_keys(p_request_id uuid) returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
 if auth.uid() is null or not public.account_access_allowed() or not (public.is_platform_admin() or (public.is_merchant_owner() and exists(select 1 from manual_subscription_requests where id=p_request_id and merchant_id=auth.uid()))) then raise exception 'لا توجد صلاحية';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('key',object_key,'uploaded_at',attached_at) order by attached_at desc) from manual_receipt_uploads where request_id=p_request_id and attached_at is not null),'[]'::jsonb);
end;$$;
create or replace function public.admin_manual_subscription_requests() returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
 if not public.is_platform_admin() or not public.account_access_allowed() then raise exception 'صلاحية إدارة المنصة مطلوبة';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'merchant_id',r.merchant_id,'shop_name',m.shop_name,'plan_code',r.plan_code,'amount',r.amount,'currency',r.currency,'receiving_method',r.receiving_method,'receiving_destination',r.receiving_destination,'beneficiary_name',r.beneficiary_name,'terms_revision',r.terms_revision,'policy_text',r.policy_text,'claimed_reference',r.claimed_reference,'claimed_transferred_at',r.claimed_transferred_at,'sender_name',r.sender_name,'client_note',r.client_note,'status',r.status,'review_note',r.review_note,'created_at',r.created_at,'pro_until',m.pro_until,'subscription_start',r.subscription_start,'subscription_until',r.subscription_until,'reviews',(select coalesce(jsonb_agg(jsonb_build_object('action',v.action,'note',v.note,'reviewed_at',v.created_at,'reviewer_id',v.actor_id) order by v.created_at),'[]'::jsonb) from manual_subscription_reviews v where v.request_id=r.id)) order by r.created_at) from manual_subscription_requests r join merchants m on m.id=r.merchant_id where r.status<>'draft'),'[]'::jsonb);
end;$$;
-- Only the authenticated upload server can attest to validated bytes. A direct bucket upload cannot be submitted.
create function public.confirm_manual_receipt_bytes(p_key text) returns void language plpgsql security definer set search_path=public,pg_temp as $$begin
 if not exists(select 1 from storage.objects where bucket_id='manual-receipts' and name=p_key) then raise exception 'الملف غير موجود';end if;
 update manual_receipt_uploads set validated_at=now() where object_key=p_key and attached_at is null and created_at>now()-interval '30 minutes';
 if not found then raise exception 'انتهت صلاحية حجز الرفع';end if;
end;$$;
revoke all on function public.confirm_manual_receipt_bytes(text) from public,anon,authenticated;
grant execute on function public.confirm_manual_receipt_bytes(text) to service_role;
-- Final approval computes calendar-month dates on server. This policy is inert until explicitly approved.
create function public.admin_decide_manual_subscription(p_review_id uuid,p_request_id uuid,p_action text,p_note text,p_verified_reference text default null,p_verified_amount numeric default null,p_confirmed_received boolean default false) returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare r manual_subscription_requests%rowtype;prior manual_subscription_reviews%rowtype;v_ref text;starts date;ends date;current_expiry timestamptz;begin
 if not public.is_platform_admin() or not public.account_access_allowed() then raise exception 'صلاحية إدارة المنصة مطلوبة';end if;
 perform 1 from manual_payment_settings where singleton for share;
 if not public.manual_payments_open() then raise exception 'مراجعة الدفع والتفعيل مقفولان';end if;
 if p_review_id is null or p_action is null or p_action not in ('approved','clarification','rejected') or length(trim(coalesce(p_note,''))) not between 3 and 1000 then raise exception 'راجع بيانات المراجعة';end if;
 select * into r from manual_subscription_requests where id=p_request_id for update;
 if not found then raise exception 'الطلب غير موجود';end if;
 v_ref:=regexp_replace(upper(trim(coalesce(p_verified_reference,''))),'[^A-Z0-9]','','g');
 select * into prior from manual_subscription_reviews where id=p_review_id;
 if found then
  if prior.request_id is distinct from p_request_id or prior.action is distinct from p_action or prior.note is distinct from trim(p_note) or (p_action='approved' and (p_confirmed_received is distinct from true or r.verified_reference is distinct from v_ref or r.verified_amount is distinct from p_verified_amount)) then raise exception 'بيانات إعادة المحاولة مختلفة';end if;return;
 end if;
 if r.status not in ('pending','clarification') then raise exception 'الطلب غير قابل للمراجعة';end if;
 if p_action='approved' then
  if p_confirmed_received is distinct from true or length(v_ref) not between 3 and 120 or p_verified_amount is distinct from r.amount then raise exception 'طابق المبلغ والمرجع ووصول الأموال فعليًا';end if;
  if r.proof_object_key is null then raise exception 'لا يوجد إثبات';end if;
  select pro_until into current_expiry from merchants where id=r.merchant_id for update;
  starts:=greatest((now() at time zone 'Africa/Cairo')::date,coalesce((current_expiry at time zone 'Africa/Cairo')::date,(now() at time zone 'Africa/Cairo')::date));
  ends:=(starts+make_interval(months=>r.term_months))::date-1;
  update manual_subscription_requests set status='approved',review_note=trim(p_note),reviewer_id=auth.uid(),reviewed_at=now(),verified_reference=v_ref,verified_amount=p_verified_amount,subscription_start=starts,subscription_until=ends,subscription_event_id=p_review_id,updated_at=now() where id=r.id;
  perform public.admin_set_subscription(p_review_id,r.merchant_id,'pro',ends,trim(p_note));
 else
  if p_verified_reference is not null or p_verified_amount is not null or p_confirmed_received then raise exception 'بيانات تفعيل غير متوقعة';end if;
  update manual_subscription_requests set status=p_action,review_note=trim(p_note),reviewer_id=auth.uid(),reviewed_at=now(),updated_at=now() where id=r.id;
 end if;
 insert into manual_subscription_reviews(id,request_id,actor_id,action,note) values(p_review_id,r.id,auth.uid(),p_action,trim(p_note));
end;$$;
-- Disable obsolete explicit-date approval endpoint, preventing bypass of the approved duration policy.
create or replace function public.admin_review_manual_subscription(p_review_id uuid,p_request_id uuid,p_action text,p_note text,p_verified_reference text default null,p_verified_amount numeric default null,p_start date default null,p_until date default null) returns void language plpgsql security definer set search_path=public,pg_temp as $$begin raise exception 'استخدم شاشة مراجعة الدفع الجديدة';end;$$;
revoke all on function public.begin_manual_subscription(uuid,text,text,text),public.reserve_manual_receipt(uuid,uuid,text),public.submit_manual_subscription(uuid,text,timestamptz,text,text,text),public.manual_receipt_keys(uuid),public.admin_decide_manual_subscription(uuid,uuid,text,text,text,numeric,boolean) from public,anon;
grant execute on function public.begin_manual_subscription(uuid,text,text,text),public.reserve_manual_receipt(uuid,uuid,text),public.submit_manual_subscription(uuid,text,timestamptz,text,text,text),public.manual_receipt_keys(uuid),public.admin_decide_manual_subscription(uuid,uuid,text,text,text,numeric,boolean) to authenticated;
-- Restrictive guards also defeat unrelated permissive storage policies on this bucket.
create policy manual_receipt_insert_guard on storage.objects as restrictive for insert to authenticated with check(bucket_id<>'manual-receipts' or public.can_upload_manual_receipt(name));
create policy manual_receipt_select_guard on storage.objects as restrictive for select to authenticated using(bucket_id<>'manual-receipts' or public.can_view_manual_receipt(name));
create policy manual_receipt_update_guard on storage.objects as restrictive for update to authenticated using(bucket_id<>'manual-receipts') with check(bucket_id<>'manual-receipts');
create policy manual_receipt_delete_guard on storage.objects as restrictive for delete to authenticated using(bucket_id<>'manual-receipts');
commit;
