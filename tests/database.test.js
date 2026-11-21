import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('Database schema, trigger, RPC transactions, isolation, limits and retry safety', async()=>{
 const db=new PGlite();
 try {
 await db.exec(`create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key,raw_user_meta_data jsonb); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema public,auth to authenticated; grant execute on function auth.uid() to authenticated;`);
 // PGlite has built-in gen_random_uuid(), but does not ship the pgcrypto extension.
 const sql=(await readFile(new URL('../sql/schema.sql',import.meta.url),'utf8')).replace('create extension if not exists pgcrypto;','');
 await db.exec(sql);
 const a='00000000-0000-0000-0000-000000000001',b='00000000-0000-0000-0000-000000000002';
 await db.query(`insert into auth.users values($1,'{"shop_name":"اختبار أ","phone":"201012345678"}'),($2,'{"shop_name":"اختبار ب"}')`,[a,b]);
 assert.equal((await db.query('select count(*)::int as n from merchants')).rows[0].n,2);
 await db.exec(`set role authenticated; set request.jwt.claim.sub='${a}';`);
 assert.equal((await db.query('select count(*)::int as n from merchants')).rows[0].n,1);
 await assert.rejects(db.exec(`update merchants set plan_tier='pro' where id='${a}'`));
 const contractId='10000000-0000-0000-0000-000000000001';
 const params=[contractId,null,'عميل','201012345678',null,'سلعة',100,0,3,'2026-01-31'];
 const create=(p)=>db.query('select public.create_installment_contract($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) as id',p);
 await create(params);await create(params);
 assert.equal((await db.query('select count(*)::int as n from installment_contracts')).rows[0].n,1);
 const rows=(await db.query('select * from installments order by installment_number')).rows;
 assert.deepEqual(rows.map(i=>i.amount_due),['33.33','33.33','33.34']);
 assert.deepEqual(rows.map(i=>i.due_date.toISOString().slice(0,10)),['2026-01-31','2026-02-28','2026-03-31']);
 const pay=(i,amount,id,notes='دفعة')=>db.query("select record_installment_payment($1,$2,'cash',$3,$4)",[i,amount,notes,id]);
 const paymentId='20000000-0000-0000-0000-000000000001';
 await pay(rows[0].id,10,paymentId);await pay(rows[0].id,10,paymentId);
 assert.equal((await db.query('select count(*)::int as n from payments')).rows[0].n,1);
 assert.equal((await db.query('select amount_paid from installments where id=$1',[rows[0].id])).rows[0].amount_paid,'10.00');
 await assert.rejects(pay(rows[0].id,100,'20000000-0000-0000-0000-000000000002'));
 assert.equal((await db.query('select count(*)::int as n from payments')).rows[0].n,1);
 await pay(rows[0].id,23.33,'20000000-0000-0000-0000-000000000003');
 await pay(rows[1].id,33.33,'20000000-0000-0000-0000-000000000004');
 await pay(rows[2].id,33.34,'20000000-0000-0000-0000-000000000005');
 assert.equal((await db.query('select status from installment_contracts where id=$1',[contractId])).rows[0].status,'completed');
 await db.exec(`set request.jwt.claim.sub='${b}'`);
 assert.equal((await db.query('select count(*)::int as n from payments')).rows[0].n,0);
 await assert.rejects(pay(rows[0].id,1,'20000000-0000-0000-0000-000000000006'));
 const foreignCustomer=(await db.exec(`reset role; select customer_id from installment_contracts where id='${contractId}';`))[1].rows[0].customer_id;
 await db.exec(`set role authenticated; set request.jwt.claim.sub='${b}'`);
 await assert.rejects(create(['10000000-0000-0000-0000-000000000002',foreignCustomer,null,null,null,'اختبار',100,0,1,'2026-01-01']));
 await db.exec(`set request.jwt.claim.sub='${a}'`);
 const originalCount=(await db.query('select count(*)::int as n from customers')).rows[0].n;
 await assert.rejects(create(['10000000-0000-0000-0000-000000000003',null,'عميل جديد','201012345678',null,'اختبار',1e15,0,2,'2026-01-01']));
 assert.equal((await db.query('select count(*)::int as n from customers')).rows[0].n,originalCount,'failed contract rolls back new customer');
 for(let i=10;i<20;i++) await create([`10000000-0000-0000-0000-0000000000${i}`,foreignCustomer,null,null,null,'سلعة',100,0,1,'2026-12-01']);
 await assert.rejects(create(['10000000-0000-0000-0000-000000000020',foreignCustomer,null,null,null,'حد الباقة',100,0,1,'2026-12-01']));
 await assert.rejects(db.exec("insert into payments(merchant_id,installment_id,amount) values('"+a+"','"+rows[0].id+"',1)"));
 await db.exec(`reset role; update installment_contracts set status='defaulted' where id='10000000-0000-0000-0000-000000000010'; set role authenticated; set request.jwt.claim.sub='${a}';`);
 const defaulted=(await db.query("select id from installments where contract_id='10000000-0000-0000-0000-000000000010'")).rows[0].id;
 await pay(defaulted,100,'20000000-0000-0000-0000-000000000010');
 assert.equal((await db.query("select status from installment_contracts where id='10000000-0000-0000-0000-000000000010'")).rows[0].status,'defaulted');
 } finally {await db.close();}
});
