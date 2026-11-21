begin;
insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
('f4000000-0000-4000-8000-000000000001','estevanmaher8@gmail.com',now(),'{}'),
('f4000000-0000-4000-8000-000000000002','merchant-test@example.test',now(),'{"role":"platform_admin","email":"estevanmaher8@gmail.com"}');
create function pg_temp.ensure(ok boolean,msg text) returns void language plpgsql as $$begin if ok is not true then raise exception 'TEST FAILED %',msg;end if;end;$$;
create function pg_temp.deny(statement text) returns void language plpgsql as $$begin begin execute statement;exception when others then return;end;raise exception 'TEST FAILED action allowed';end;$$;
set local role authenticated;
select set_config('request.jwt.claim.sub','f4000000-0000-4000-8000-000000000002',true);
select pg_temp.ensure(not claim_platform_admin(),'unrelated merchant cannot claim admin');
select pg_temp.deny('select admin_merchants()');
select pg_temp.deny($q$select admin_set_subscription(gen_random_uuid(),auth.uid(),'pro',current_date+30,'forged')$q$);
select pg_temp.deny($q$update merchants set plan_tier='pro',pro_until=now()+interval '1 year'$q$);
select set_config('request.jwt.claim.sub','f4000000-0000-4000-8000-000000000001',true);
select pg_temp.ensure(claim_platform_admin(),'verified founder email binds once');
select pg_temp.ensure(jsonb_array_length(admin_merchants())=2,'admin sees merchant list');
select admin_set_subscription('f5000000-0000-4000-8000-000000000001','f4000000-0000-4000-8000-000000000002','pro',current_date+30,'synthetic payment confirmed');
select admin_set_subscription('f5000000-0000-4000-8000-000000000001','f4000000-0000-4000-8000-000000000002','pro',current_date+30,'synthetic payment confirmed');
select pg_temp.deny($q$select admin_set_subscription('f5000000-0000-4000-8000-000000000001','f4000000-0000-4000-8000-000000000002','free',null,'different retry')$q$);
reset role;
select pg_temp.ensure(has_current_pro('f4000000-0000-4000-8000-000000000002'),'active pro recognized');
update merchants set pro_until=now()-interval '1 second' where id='f4000000-0000-4000-8000-000000000002';
select pg_temp.ensure(not has_current_pro('f4000000-0000-4000-8000-000000000002'),'expired pro denied');
select pg_temp.ensure((select count(*) from subscription_events)=1,'subscription retry not duplicated');
select pg_temp.ensure(not exists(select 1 from pg_tables where schemaname='public' and not rowsecurity),'all tables RLS');
rollback;
select 'PASS: live platform admin isolation, verified founder binding, no self-upgrade, expiry, audit and retry safety; rolled back' as result;
