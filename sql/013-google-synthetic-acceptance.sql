-- Synthetic Google-provider account defaults and isolation. Not a real OAuth callback test.
begin;
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values('11111111-bbbb-4000-8000-000000000001','google-acceptance@example.test',now(),'{"provider":"google","providers":["google"]}','{"role":"admin","plan_tier":"pro","shop_name":"Synthetic Google acceptance"}');
set local role authenticated;
set local request.jwt.claim.sub='11111111-bbbb-4000-8000-000000000001';
do $$declare d jsonb;begin
 d:=export_merchant_backup();
 if d->'merchant'->>'plan_tier'<>'free' or d->>'role'<>'owner' or jsonb_array_length(d->'contracts')<>0 then raise exception 'FAILED new account defaults';end if;
 if is_platform_admin() or claim_platform_admin() then raise exception 'FAILED forged admin';end if;
 if (select count(*) from merchants)<>1 then raise exception 'FAILED tenant isolation';end if;
 begin perform admin_merchants();raise exception 'FAILED merchant admin access';exception when others then if sqlerrm='FAILED merchant admin access' then raise;end if;end;
 begin perform admin_platform_stats();raise exception 'FAILED merchant stats access';exception when others then if sqlerrm='FAILED merchant stats access' then raise;end if;end;
end;$$;
reset role;
select 'PASS synthetic Google-provider merchant: free defaults, no forged admin/Pro, isolated empty data. Real first-time OAuth remains untested.' as result;
rollback;
