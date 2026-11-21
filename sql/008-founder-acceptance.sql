begin;
select set_config('request.jwt.claim.sub','4343abd4-2886-44f5-9d74-7aa710187dd8',true);
set local role authenticated;
do $$ begin
 if public.claim_platform_admin() is distinct from true then raise exception 'Founder denied';end if;
 if jsonb_array_length(public.admin_merchants())<1 then raise exception 'Founder merchant list missing';end if;
end $$;
reset role;
select set_config('request.jwt.claim.sub','77777777-7777-4777-8777-777777777777',true);
set local role authenticated;
do $$ begin
 if public.claim_platform_admin() is distinct from false then raise exception 'Forged founder accepted';end if;
 begin perform public.admin_merchants();raise exception 'Unauthorized admin read allowed';exception when raise_exception then if SQLERRM='Unauthorized admin read allowed' then raise;end if;end;
end $$;
reset role;
select set_config('request.jwt.claim.sub','',true);
set local role anon;
do $$ begin
 begin perform public.claim_platform_admin();raise exception 'Anonymous claim allowed';exception when insufficient_privilege then null;end;
end $$;
reset role;
rollback;
