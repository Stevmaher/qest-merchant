-- Approved 90-day receipt deletion, counted from upload creation even for pending requests.
begin;
create table public.manual_cleanup_settings(singleton boolean primary key default true check(singleton),secret_hash text not null);
alter table public.manual_cleanup_settings enable row level security;
revoke all on public.manual_cleanup_settings from public,anon,authenticated;
create function public.manual_cleanup_authorized(p_secret text) returns boolean language sql stable security definer set search_path=public,extensions,pg_temp as $$select length(coalesce(p_secret,''))>=32 and exists(select 1 from manual_cleanup_settings where singleton and secret_hash=encode(sha256(convert_to(p_secret,'UTF8')),'hex'));$$;
revoke all on function public.manual_cleanup_authorized(text) from public,anon,authenticated;
grant execute on function public.manual_cleanup_authorized(text) to service_role;
create or replace function public.manual_receipts_due_for_deletion() returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare s manual_payment_settings%rowtype;begin
 select * into s from manual_payment_settings where singleton;
 if not coalesce(s.release_approved and s.receipt_policy_approved and s.receipt_retention_days is not null,false) then return '[]'::jsonb;end if;
 return coalesce((select jsonb_agg(jsonb_build_object('key',object_key,'request_id',request_id)) from (
 select u.object_key,u.request_id from manual_receipt_uploads u where u.deleted_at is null and u.created_at<now()-make_interval(days=>s.receipt_retention_days)
 order by u.created_at limit 100) due),'[]'::jsonb);
end;$$;
-- Expired bytes cannot be submitted/approved even before the scheduled storage removal completes.
create function public.manual_proof_within_retention(p_key text) returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from manual_receipt_uploads u cross join manual_payment_settings s where u.object_key=p_key and u.deleted_at is null and s.singleton and s.receipt_retention_days is not null and u.created_at>now()-make_interval(days=>s.receipt_retention_days));$$;
revoke all on function public.manual_proof_within_retention(text) from public,anon,authenticated;
create function public.enforce_manual_retention() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$begin
 if new.status='approved' and old.status is distinct from 'approved' and not public.manual_proof_within_retention(new.proof_object_key) then raise exception 'انتهت مدة حفظ صورة الإثبات. اطلب توضيحًا من العميل دون تحويل جديد';end if;return new;end;$$;
create trigger manual_approval_retention before update on public.manual_subscription_requests for each row execute function public.enforce_manual_retention();
-- The earlier unapproved orphan interval is no longer used. All images use 90 days from upload.
create or replace function public.manual_payments_open() returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select coalesce((select accepting_requests and receipt_upload_enabled and sale_terms_approved and duration_policy_approved and receipt_policy_approved and review_policy_approved and release_approved
 and length(trim(support_contact))>0 and length(trim(terms_revision))>0 and length(trim(policy_text))>0 and receipt_retention_days=90 and duration_policy='calendar_months_from_activation_or_expiry' from manual_payment_settings where singleton),false);
$$;
commit;
