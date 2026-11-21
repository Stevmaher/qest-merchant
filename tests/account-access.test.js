import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
test('Account access: suspended owner and staff denied, other tenant unaffected, founder protected, restoration and retries',async()=>{
 const db=new PGlite();try{
 await db.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key,raw_user_meta_data jsonb,email text,email_confirmed_at timestamptz);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema public,auth to authenticated;grant execute on function auth.uid() to authenticated;`);
 for(const f of ['schema.sql','003-live-staff.sql','005-platform-subscriptions.sql'])await db.exec((await readFile(new URL('../sql/'+f,import.meta.url),'utf8')).replace('create extension if not exists pgcrypto;',''));
 await db.exec(`insert into auth.users(id,raw_user_meta_data,email,email_confirmed_at) values('4343abd4-2886-44f5-9d74-7aa710187dd8','{}','estevanmaher8@gmail.com',now());`);
 for(const f of ['007-bind-founder.sql','009-founder-stats.sql','011-account-access.sql','012-account-access-acceptance.sql'])await db.exec(await readFile(new URL('../sql/'+f,import.meta.url),'utf8'));
 }finally{await db.close();}
});
