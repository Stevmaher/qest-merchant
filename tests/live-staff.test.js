import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
const id=()=>crypto.randomUUID();
test('v2 live staff: verified-email join, server role, redaction, isolation, audit, retries, revocation',async()=>{
 const db=new PGlite();const [a,b,c,d]=[id(),id(),id(),id()];
 const login=async u=>db.exec(`reset role;set role authenticated;set request.jwt.claim.sub='${u}';`);
 try{
 await db.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key,raw_user_meta_data jsonb,email text,email_confirmed_at timestamptz);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema public,auth to authenticated;grant execute on function auth.uid() to authenticated;`);
 await db.exec((await readFile(new URL('../sql/schema.sql',import.meta.url),'utf8')).replace('create extension if not exists pgcrypto;',''));
 await db.exec(await readFile(new URL('../sql/003-live-staff.sql',import.meta.url),'utf8'));
 await db.query(`insert into auth.users values($1,'{"shop_name":"Owner A"}','a@example.test',now()),($2,'{"shop_name":"Owner B"}','b@example.test',now()),($3,'{"role":"owner","merchant_id":"forged"}','staff@example.test',now()),($4,'{}','unverified@example.test',null)`,[a,b,c,d]);
 await login(a);const contract=id();await db.query("select create_contract_with_cash($1,null,'Test customer','201012345678','private national note','Item',100,20,2,'2026-12-01','2026-11-20','cash')",[contract]);
 let data=(await db.query('select export_merchant_backup() as d')).rows[0].d;const inst=data.installments[0].id;
 assert.equal(data.role,'owner');assert.equal(data.contracts[0].actor_id,a);
 const invite=(await db.query("select staff_invite('staff@example.test') as id")).rows[0].id;
 const unver=(await db.query("select staff_invite('unverified@example.test') as id")).rows[0].id;
 await login(b);await assert.rejects(db.query('select accept_staff_invitation($1)',[invite]));assert.equal((await db.query('select export_merchant_backup() as d')).rows[0].d.contracts.length,0);
 await login(d);assert.deepEqual((await db.query('select pending_staff_invitations() as d')).rows[0].d,[]);await assert.rejects(db.query('select accept_staff_invitation($1)',[unver]));
 await login(c);assert.equal((await db.query('select pending_staff_invitations() as d')).rows[0].d.length,1);await db.query('select accept_staff_invitation($1)',[invite]);
 data=(await db.query('select export_merchant_backup() as d')).rows[0].d;
 assert.equal(data.role,'collector');assert.equal(data.merchant.id,a);assert.equal(data.customers[0].national_id_or_note,undefined);assert.equal(data.contracts[0].total_amount,undefined);assert.equal(data.payments.length,0);
 assert.equal((await db.query('select count(*)::int as n from customers')).rows[0].n,0);
 await assert.rejects(db.query('select owner_merchant_backup()'));
 await assert.rejects(db.query("select create_installment_contract($1,null,'x','201012345678',null,'x',100,0,2,'2026-12-01')",[id()]));
 await assert.rejects(db.query("select import_customers('[]')"));await assert.rejects(db.query("select staff_invite('attacker@example.test')"));await assert.rejects(db.query('select staff_list()'));
 const payment=id();await db.query("select record_installment_payment($1,10,'cash','test',$2)",[inst,payment]);await db.query("select record_installment_payment($1,10,'cash','test',$2)",[inst,payment]);
 await assert.rejects(db.query("select record_installment_payment($1,11,'cash','test',$2)",[inst,payment]));
 await assert.rejects(db.query("select record_installment_payment($1,999,'cash','test',$2)",[inst,id()]));
 await assert.rejects(db.query("select reverse_payment($1,$2,'not allowed')",[id(),payment]));
 await assert.rejects(db.query("insert into payments(id,merchant_id,installment_id,amount) values($1,$2,$3,1)",[id(),a,inst]));
 await login(a);data=(await db.query('select export_merchant_backup() as d')).rows[0].d;assert.equal(data.payments.length,1);assert.equal(data.payments[0].actor_id,c);assert.equal(Number(data.installments.find(i=>i.id===inst).amount_paid),10);
 await db.query('select staff_revoke($1,null)',[c]);await login(c);data=(await db.query('select export_merchant_backup() as d')).rows[0].d;assert.equal(data.role,'owner');assert.equal(data.contracts.length,0);await assert.rejects(db.query("select record_installment_payment($1,1,'cash','revoked',$2)",[inst,id()]));
 await db.exec('reset role;');const noRls=(await db.query("select tablename from pg_tables where schemaname='public' and not rowsecurity")).rows;assert.deepEqual(noRls,[]);
 await db.exec(`set role anon;set request.jwt.claim.sub='';`);await assert.rejects(db.query('select export_merchant_backup()'));
 }finally{await db.close();}
});
