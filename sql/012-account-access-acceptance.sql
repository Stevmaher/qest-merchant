-- Transactional hosted/local acceptance. Every synthetic identity is rolled back.
begin;
insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
('11111111-aaaa-4000-8000-000000000011','access-owner@example.test',now(),'{}'),
('11111111-aaaa-4000-8000-000000000012','access-staff@example.test',now(),'{}'),
('11111111-aaaa-4000-8000-000000000013','access-other@example.test',now(),'{}');
insert into staff_members(user_id,merchant_id,email) values('11111111-aaaa-4000-8000-000000000012','11111111-aaaa-4000-8000-000000000011','access-staff@example.test');
set local role authenticated;
set local request.jwt.claim.sub='11111111-aaaa-4000-8000-000000000011';
select create_contract_with_cash('11111111-aaaa-4000-8000-000000000021',null,'Acceptance','201012345678',null,'Item',100,20,2,'2026-12-01','2026-11-20','cash');
do $$begin
 begin perform admin_set_account_access(gen_random_uuid(),'11111111-aaaa-4000-8000-000000000013',true,'denied');raise exception 'FAILED ordinary user admin';exception when others then if sqlerrm='FAILED ordinary user admin' then raise;end if;end;
end;$$;
set local request.jwt.claim.sub='4343abd4-2886-44f5-9d74-7aa710187dd8';
select admin_set_account_access('11111111-aaaa-4000-8000-000000000031','11111111-aaaa-4000-8000-000000000011',true,'acceptance suspend');
select admin_set_account_access('11111111-aaaa-4000-8000-000000000031','11111111-aaaa-4000-8000-000000000011',true,'acceptance suspend');
do $$begin
 begin perform admin_set_account_access('11111111-aaaa-4000-8000-000000000031','11111111-aaaa-4000-8000-000000000011',false,'acceptance suspend');raise exception 'FAILED changed retry';exception when others then if sqlerrm='FAILED changed retry' then raise;end if;end;
 begin perform admin_set_account_access(gen_random_uuid(),'4343abd4-2886-44f5-9d74-7aa710187dd8',true,'prevent lockout');raise exception 'FAILED founder disabled';exception when others then if sqlerrm='FAILED founder disabled' then raise;end if;end;
end;$$;
set local request.jwt.claim.sub='11111111-aaaa-4000-8000-000000000011';
do $$declare n integer;begin
 if account_access_allowed() then raise exception 'FAILED suspended owner';end if;
 select count(*) into n from merchants;if n<>0 then raise exception 'FAILED merchant direct read';end if;
 select count(*) into n from customers;if n<>0 then raise exception 'FAILED customer direct read';end if;
 update merchants set shop_name='not allowed' where id=auth.uid();get diagnostics n=row_count;if n<>0 then raise exception 'FAILED settings update';end if;
 begin perform export_merchant_backup();raise exception 'FAILED export';exception when others then if position('[ACCOUNT_DISABLED]' in sqlerrm)=0 then raise;end if;end;
 begin perform create_contract_with_cash(gen_random_uuid(),null,'Denied','201012345678',null,'Item',100,0,2,'2026-12-01','2026-11-20','cash');raise exception 'FAILED create';exception when others then if position('[ACCOUNT_DISABLED]' in sqlerrm)=0 then raise;end if;end;
 begin perform staff_invite('denied@example.test');raise exception 'FAILED invite';exception when others then if position('[ACCOUNT_DISABLED]' in sqlerrm)=0 then raise;end if;end;
 begin insert into customers(merchant_id,full_name,phone) values(auth.uid(),'Denied','201012345679');raise exception 'FAILED direct insert';exception when insufficient_privilege then null;end;
end;$$;
set local request.jwt.claim.sub='11111111-aaaa-4000-8000-000000000012';
do $$declare iid uuid;begin
 if account_access_allowed() then raise exception 'FAILED staff inherited suspension';end if;
 begin perform export_merchant_backup();raise exception 'FAILED staff export';exception when others then if position('[ACCOUNT_DISABLED]' in sqlerrm)=0 then raise;end if;end;
 begin perform record_installment_payment(gen_random_uuid(),1,'cash',null,gen_random_uuid());raise exception 'FAILED staff payment';exception when others then if position('[ACCOUNT_DISABLED]' in sqlerrm)=0 then raise;end if;end;
end;$$;
set local request.jwt.claim.sub='11111111-aaaa-4000-8000-000000000013';
do $$begin if not account_access_allowed() then raise exception 'FAILED unaffected tenant';end if;perform export_merchant_backup();end;$$;
set local request.jwt.claim.sub='4343abd4-2886-44f5-9d74-7aa710187dd8';
select admin_set_account_access('11111111-aaaa-4000-8000-000000000032','11111111-aaaa-4000-8000-000000000011',false,'acceptance restore');
set local request.jwt.claim.sub='11111111-aaaa-4000-8000-000000000011';
do $$declare d jsonb;begin d:=export_merchant_backup();if jsonb_array_length(d->'contracts')<>1 then raise exception 'FAILED restore/data preservation';end if;end;$$;
reset role;
do $$begin if(select count(*) from account_access_events where id='11111111-aaaa-4000-8000-000000000031')<>1 then raise exception 'FAILED idempotency';end if;end;$$;
set local role anon;
set local request.jwt.claim.sub='';
do $$begin
 begin perform admin_set_account_access(gen_random_uuid(),'11111111-aaaa-4000-8000-000000000011',true,'denied');raise exception 'FAILED anon';exception when insufficient_privilege then null;end;
end;$$;
reset role;
select 'PASS account suspension, staff inheritance, RLS, RPC denial, restoration, tenant isolation, founder protection, audit and retries' as result;
rollback;
