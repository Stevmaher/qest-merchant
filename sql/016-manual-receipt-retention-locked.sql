-- LOCAL ONLY, inert until receipt retention and release are explicitly approved.
-- A separate scheduled server job is required. Never delete rows in storage.objects directly.
begin;
alter table public.manual_receipt_uploads add column deleted_at timestamptz;
create table public.manual_receipt_deletion_audit(object_key text primary key,request_id uuid not null,deleted_at timestamptz not null default now());
alter table public.manual_receipt_deletion_audit enable row level security;
revoke all on public.manual_receipt_deletion_audit from public,anon,authenticated;
create function public.manual_receipts_due_for_deletion() returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare s manual_payment_settings%rowtype;begin
 select * into s from manual_payment_settings where singleton;
 if not coalesce(s.release_approved and s.receipt_policy_approved and s.receipt_retention_days is not null and s.orphan_retention_hours is not null,false) then return '[]'::jsonb;end if;
 return coalesce((select jsonb_agg(jsonb_build_object('key',object_key,'request_id',request_id)) from (
 select u.object_key,u.request_id from manual_receipt_uploads u join manual_subscription_requests r on r.id=u.request_id where u.deleted_at is null and
 ((u.attached_at is null and u.created_at<now()-make_interval(hours=>s.orphan_retention_hours)) or
 (u.attached_at is not null and r.status in ('approved','rejected') and r.reviewed_at<now()-make_interval(days=>s.receipt_retention_days)))
 order by u.created_at limit 100) due),'[]'::jsonb);
end;$$;
create function public.manual_receipt_deleted(p_key text) returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare u manual_receipt_uploads%rowtype;begin
 select * into u from manual_receipt_uploads where object_key=p_key for update;
 if not found then raise exception 'ملف غير معروف';end if;
 if exists(select 1 from storage.objects where bucket_id='manual-receipts' and name=p_key) then raise exception 'لم يتم تأكيد حذف الملف من التخزين';end if;
 update manual_receipt_uploads set deleted_at=coalesce(deleted_at,now()) where object_key=p_key;
 insert into manual_receipt_deletion_audit(object_key,request_id) values(p_key,u.request_id) on conflict do nothing;
end;$$;
revoke all on function public.manual_receipts_due_for_deletion(),public.manual_receipt_deleted(text) from public,anon,authenticated;
grant execute on function public.manual_receipts_due_for_deletion(),public.manual_receipt_deleted(text) to service_role;
create or replace function public.manual_receipt_keys(p_request_id uuid) returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
 if auth.uid() is null or not public.account_access_allowed() or not (public.is_platform_admin() or (public.is_merchant_owner() and exists(select 1 from manual_subscription_requests where id=p_request_id and merchant_id=auth.uid()))) then raise exception 'لا توجد صلاحية';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('key',object_key,'uploaded_at',attached_at) order by attached_at desc) from manual_receipt_uploads where request_id=p_request_id and attached_at is not null and deleted_at is null),'[]'::jsonb);
end;$$;
-- Once cleanup selects a stale unattached upload, it cannot become attached after its reservation expires.
-- Submission must complete inside the reservation window; a new attempt gets a new immutable key.
commit;
