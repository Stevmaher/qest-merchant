-- Synthetic identities only. The complete test transaction rolls back.
begin;
insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
('f0000000-0000-4000-8000-000000000001','waad-test-owner-a@example.test',now(),'{"shop_name":"Test A"}'),
('f0000000-0000-4000-8000-000000000002','waad-test-owner-b@example.test',now(),'{"shop_name":"Test B"}'),
('f0000000-0000-4000-8000-000000000003','waad-test-collector@example.test',now(),'{"role":"owner"}');
create function pg_temp.assert_true(ok boolean,msg text) returns void language plpgsql as $$begin if ok is not true then raise exception 'TEST FAILED: %',msg; end if; end;$$;
create function pg_temp.must_deny(statement text) returns void language plpgsql as $$begin begin execute statement; exception when others then return; end; raise exception 'TEST FAILED: action was allowed: %',statement; end;$$;
set local role authenticated;
select set_config('request.jwt.claim.sub','f0000000-0000-4000-8000-000000000001',true);
select create_contract_with_cash('f1000000-0000-4000-8000-000000000001',null,'Synthetic Customer','201012345678','private test note','Synthetic Item',100,20,2,'2026-12-01','2026-11-20','cash');
select staff_invite('waad-test-collector@example.test');
select pg_temp.assert_true((export_merchant_backup()->'contracts'->0->>'actor_id')=auth.uid()::text,'owner audit actor');
select pg_temp.must_deny($q$update merchants set plan_tier='pro'$q$);
select set_config('request.jwt.claim.sub','f0000000-0000-4000-8000-000000000002',true);
select pg_temp.assert_true(jsonb_array_length(export_merchant_backup()->'contracts')=0,'merchant B isolation');
select pg_temp.must_deny($q$select create_installment_contract('f1000000-0000-4000-8000-000000000001',null,'Other','201012345678',null,'Other',100,0,2,'2026-12-01')$q$);
select set_config('request.jwt.claim.sub','f0000000-0000-4000-8000-000000000003',true);
select accept_staff_invitation((pending_staff_invitations()->0->>'id')::uuid);
select pg_temp.assert_true(export_merchant_backup()->>'role'='collector','server role ignores metadata');
select pg_temp.assert_true(export_merchant_backup()->'customers'->0->>'national_id_or_note' is null,'private customer note redacted');
select pg_temp.assert_true(export_merchant_backup()->'contracts'->0->>'total_amount' is null,'owner financial total redacted');
select pg_temp.assert_true((select count(*) from customers)=0,'collector base-table isolation');
select pg_temp.must_deny('select owner_merchant_backup()');
select pg_temp.must_deny('select staff_list()');
select pg_temp.must_deny($q$select staff_invite('other@example.test')$q$);
select pg_temp.must_deny($q$select create_installment_contract('f1000000-0000-4000-8000-000000000002',null,'No','201012345678',null,'No',100,0,2,'2026-12-01')$q$);
select record_installment_payment((export_merchant_backup()->'installments'->0->>'id')::uuid,10,'cash','Synthetic test','f2000000-0000-4000-8000-000000000001');
select record_installment_payment((export_merchant_backup()->'installments'->0->>'id')::uuid,10,'cash','Synthetic test','f2000000-0000-4000-8000-000000000001');
select pg_temp.must_deny($q$select reverse_payment('f3000000-0000-4000-8000-000000000001','f2000000-0000-4000-8000-000000000001','Not allowed')$q$);
select set_config('request.jwt.claim.sub','f0000000-0000-4000-8000-000000000001',true);
select pg_temp.assert_true(jsonb_array_length(export_merchant_backup()->'payments')=1,'idempotent payment');
select pg_temp.assert_true(export_merchant_backup()->'payments'->0->>'actor_id'='f0000000-0000-4000-8000-000000000003','collector actor audit');
select staff_revoke('f0000000-0000-4000-8000-000000000003',null);
select set_config('request.jwt.claim.sub','f0000000-0000-4000-8000-000000000003',true);
select pg_temp.assert_true(jsonb_array_length(export_merchant_backup()->'contracts')=0,'revocation');
reset role;
select pg_temp.assert_true(not exists(select 1 from pg_tables where schemaname='public' and not rowsecurity),'RLS on every public table');
set local role anon;
select pg_temp.must_deny('select export_merchant_backup()');
reset role;
rollback;
select 'PASS: live Postgres tenant isolation, role enforcement, redaction, audit, idempotency, revocation, RLS; synthetic data rolled back' as result;
