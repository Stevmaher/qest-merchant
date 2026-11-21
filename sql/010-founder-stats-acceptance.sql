begin;
select set_config('request.jwt.claim.sub','4343abd4-2886-44f5-9d74-7aa710187dd8',true);
set local role authenticated;
do $$ declare s jsonb;begin
 s:=public.admin_platform_stats();
 if (s->>'registered_merchants')::integer<1 or (s->>'active_contracts')::integer<0 then raise exception 'Invalid stats';end if;
end $$;
reset role;
select set_config('request.jwt.claim.sub','77777777-7777-4777-8777-777777777777',true);
set local role authenticated;
do $$begin
 begin perform public.admin_platform_stats();raise exception 'Unauthorized stats allowed';exception when raise_exception then if SQLERRM='Unauthorized stats allowed' then raise;end if;end;
end$$;
reset role;
set local role anon;
do $$begin
 begin perform public.admin_platform_stats();raise exception 'Anonymous stats allowed';exception when insufficient_privilege then null;end;
end$$;
reset role;
rollback;
