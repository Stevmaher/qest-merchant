-- LOCAL PREPARATION ONLY. NOT APPLIED TO A LIVE DATABASE.
-- Receipt storage is deliberately not implemented. All release gates default to false.
begin;
create table public.manual_payment_settings(
 singleton boolean primary key default true check(singleton),
 accepting_requests boolean not null default false,
 receipt_upload_enabled boolean not null default false,
 sale_terms_approved boolean not null default false,
 duration_policy_approved boolean not null default false,
 receipt_policy_approved boolean not null default false,
 receiving_method text check(receiving_method in ('vodafone_cash','instapay')),
 receiving_destination text,beneficiary_name text,
 terms_revision text,updated_at timestamptz not null default now()
);
insert into public.manual_payment_settings(singleton) values(true);
alter table public.manual_payment_settings enable row level security;
revoke all on public.manual_payment_settings from public,anon,authenticated;
create table public.manual_subscription_requests(
 id uuid primary key,
 merchant_id uuid not null references public.merchants(id),
 plan_code text not null check(plan_code in ('monthly','annual')),
 amount numeric(12,2) not null,currency text not null default 'EGP' check(currency='EGP'),
 term_months integer not null check(term_months in (1,12)),
 receiving_method text not null check(receiving_method in ('vodafone_cash','instapay')),
 receiving_destination text not null,beneficiary_name text not null,terms_revision text not null,
 claimed_reference text,claimed_transferred_at timestamptz,
 proof_object_key text, -- not exposed by table reads; storage not yet available
 status text not null default 'pending' check(status in ('pending','clarification','approved','rejected')),
 review_note text,reviewer_id uuid references auth.users(id),reviewed_at timestamptz,
 verified_reference text,verified_amount numeric(12,2),
 subscription_start date,subscription_until date,subscription_event_id uuid unique,
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 check((plan_code='monthly' and amount=149 and term_months=1) or (plan_code='annual' and amount=1490 and term_months=12)),
 check(status<>'approved' or (verified_reference is not null and verified_amount=amount and subscription_start is not null and subscription_until is not null and subscription_event_id is not null))
);
alter table public.manual_subscription_requests enable row level security;
revoke all on public.manual_subscription_requests from public,anon,authenticated;
create unique index manual_subscription_unique_verified_transfer on public.manual_subscription_requests(receiving_method,receiving_destination,verified_reference) where status='approved';
create table public.manual_subscription_reviews(
 id uuid primary key,request_id uuid not null references public.manual_subscription_requests(id),
 actor_id uuid not null references auth.users(id),action text not null check(action in ('clarification','rejected','approved')),
 note text not null,created_at timestamptz not null default now()
);
alter table public.manual_subscription_reviews enable row level security;
revoke all on public.manual_subscription_reviews from public,anon,authenticated;
create function public.manual_payment_config() returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare s manual_payment_settings%rowtype;enabled boolean;begin
 if auth.uid() is null or not public.is_merchant_owner() then raise exception 'حساب تاجر مطلوب';end if;
 select * into s from manual_payment_settings where singleton;
 enabled:=coalesce(s.accepting_requests and s.receipt_upload_enabled and s.sale_terms_approved and s.duration_policy_approved and s.receipt_policy_approved and nullif(trim(s.receiving_destination),'') is not null and nullif(trim(s.beneficiary_name),'') is not null and nullif(trim(s.terms_revision),'') is not null,false);
 return jsonb_build_object('enabled',false,'preparation_flags_complete',enabled,'receipt_upload_enabled',false,'reason','الدفع ورفع الإثباتات مقفولان لحين اعتماد الإعدادات والسياسات','plans',jsonb_build_array(jsonb_build_object('code','monthly','amount',149,'currency','EGP','months',1),jsonb_build_object('code','annual','amount',1490,'currency','EGP','months',12)));
 -- Upload stays false even if DB flags are changed: no storage service exists yet.
end;$$;
create function public.create_manual_subscription_request(p_id uuid,p_plan text,p_reference text,p_transferred_at timestamptz,p_proof_object_key text) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if auth.uid() is null or not public.is_merchant_owner() then raise exception 'حساب تاجر مطلوب';end if;
 -- Fail closed until a separately reviewed private receipt-storage implementation exists.
 raise exception 'الدفع ورفع الإثباتات مقفولان. لم يتم إنشاء طلب أو استلام ملف';
end;$$;
create function public.my_manual_subscription_requests() returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
 if auth.uid() is null or not public.is_merchant_owner() then raise exception 'حساب تاجر مطلوب';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',id,'plan_code',plan_code,'amount',amount,'currency',currency,'term_months',term_months,'status',status,'review_note',review_note,'subscription_start',subscription_start,'subscription_until',subscription_until,'created_at',created_at) order by created_at desc) from manual_subscription_requests where merchant_id=auth.uid()),'[]'::jsonb);
end;$$;
create function public.admin_manual_subscription_requests() returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
 if not public.is_platform_admin() then raise exception 'صلاحية إدارة المنصة مطلوبة';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'merchant_id',r.merchant_id,'shop_name',m.shop_name,'plan_code',r.plan_code,'amount',r.amount,'currency',r.currency,'term_months',r.term_months,'receiving_method',r.receiving_method,'beneficiary_name',r.beneficiary_name,'claimed_reference',r.claimed_reference,'claimed_transferred_at',r.claimed_transferred_at,'status',r.status,'review_note',r.review_note,'created_at',r.created_at) order by r.created_at) from manual_subscription_requests r join merchants m on m.id=r.merchant_id),'[]'::jsonb);
 -- No proof key or permanent file URL is returned. Private signed viewing is unimplemented.
end;$$;
create function public.admin_review_manual_subscription(p_review_id uuid,p_request_id uuid,p_action text,p_note text,p_verified_reference text default null,p_verified_amount numeric default null,p_start date default null,p_until date default null) returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare r manual_subscription_requests%rowtype;s manual_payment_settings%rowtype;prior manual_subscription_reviews%rowtype;v_reference text;begin
 if not public.is_platform_admin() then raise exception 'صلاحية إدارة المنصة مطلوبة';end if;
 select * into s from manual_payment_settings where singleton for share;
 if not coalesce(s.accepting_requests and s.sale_terms_approved and s.duration_policy_approved and s.receipt_policy_approved and s.receipt_upload_enabled,false) then raise exception 'مراجعة الدفع والتفعيل مقفولان لحين اعتماد السياسات';end if;
 if p_review_id is null or p_request_id is null or p_action is null or p_action not in ('approved','clarification','rejected') or nullif(trim(p_note),'') is null or length(p_note)>1000 then raise exception 'راجع بيانات المراجعة';end if;
 select * into r from manual_subscription_requests where id=p_request_id for update;
 if not found then raise exception 'الطلب غير موجود';end if;
 v_reference:=regexp_replace(upper(trim(coalesce(p_verified_reference,''))),'[^A-Z0-9]','','g');
 select * into prior from manual_subscription_reviews where id=p_review_id;
 if found then
  if prior.request_id is distinct from p_request_id or prior.action is distinct from p_action or prior.note is distinct from trim(p_note) then raise exception 'معرف المراجعة مستخدم لعملية مختلفة';end if;
  if p_action='approved' and (r.verified_reference is distinct from v_reference or r.verified_amount is distinct from p_verified_amount or r.subscription_start is distinct from p_start or r.subscription_until is distinct from p_until) then raise exception 'بيانات إعادة المحاولة مختلفة';end if;
  return;
 end if;
 if r.status in ('approved','rejected') then raise exception 'الطلب مغلق. راجع سجل المراجعة';end if;
 if p_action='approved' then
  if length(v_reference)<3 or length(v_reference)>120 or p_verified_amount is distinct from r.amount or p_start is null or p_until is null or p_start>current_date or p_until<current_date or p_until<p_start then raise exception 'راجع المبلغ المستلم والمرجع وتواريخ الاشتراك الصريحة';end if;
  -- Dates are provided explicitly by an authorized admin under the owner-approved policy.
  -- No start or renewal policy is inferred, and no existing entitlement is shortened silently.
  perform 1 from merchants where id=r.merchant_id for update;
  if exists(select 1 from merchants where id=r.merchant_id and pro_until>((p_until+1)::timestamp at time zone 'Africa/Cairo')) then raise exception 'لا يمكن تقصير اشتراك قائم من طلب دفع';end if;
  update manual_subscription_requests set status='approved',review_note=trim(p_note),reviewer_id=auth.uid(),reviewed_at=now(),verified_reference=v_reference,verified_amount=p_verified_amount,subscription_start=p_start,subscription_until=p_until,subscription_event_id=p_review_id,updated_at=now() where id=r.id;
  perform public.admin_set_subscription(p_review_id,r.merchant_id,'pro',p_until,trim(p_note));
 else
  if p_verified_reference is not null or p_verified_amount is not null or p_start is not null or p_until is not null then raise exception 'بيانات تفعيل غير متوقعة';end if;
  update manual_subscription_requests set status=p_action,review_note=trim(p_note),reviewer_id=auth.uid(),reviewed_at=now(),updated_at=now() where id=r.id;
 end if;
 insert into manual_subscription_reviews(id,request_id,actor_id,action,note) values(p_review_id,r.id,auth.uid(),p_action,trim(p_note));
end;$$;
revoke all on function public.manual_payment_config(),public.create_manual_subscription_request(uuid,text,text,timestamptz,text),public.my_manual_subscription_requests(),public.admin_manual_subscription_requests(),public.admin_review_manual_subscription(uuid,uuid,text,text,text,numeric,date,date) from public,anon;
grant execute on function public.manual_payment_config(),public.create_manual_subscription_request(uuid,text,text,timestamptz,text),public.my_manual_subscription_requests(),public.admin_manual_subscription_requests(),public.admin_review_manual_subscription(uuid,uuid,text,text,text,numeric,date,date) to authenticated;
commit;
