import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {cashSummary,parseCSV,previewCustomersCSV,exportCSV,createBackup,validateBackup,demoManage} from '../src/lib/operations.js';
import {buildDashboardData} from '../src/lib/installmentsLogic.js';
import {restoreBackup} from '../scripts/backup-core.mjs';
const a='00000000-0000-0000-0000-000000000001', b='00000000-0000-0000-0000-000000000002';
const uuid=()=>crypto.randomUUID();
async function database(){const db=new PGlite();await db.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema public,auth to authenticated;grant execute on function auth.uid() to authenticated;`);await db.exec((await readFile(new URL('../sql/schema.sql',import.meta.url),'utf8')).replace('create extension if not exists pgcrypto;',''));await db.query("insert into auth.users values($1,'{\"shop_name\":\"اختبار\"}'),($2,'{}')",[a,b]);return db;}
const login=(db,id)=>db.exec(`reset role;set role authenticated;set request.jwt.claim.sub='${id}';`);
async function create(db,down=20){const id=uuid();await db.query('select create_installment_contract($1,null,$2,$3,null,$4,100,$5,2,$6)',[id,'عميل','201012345678','سلعة',down,'2026-01-31']);return id;}
async function snapshot(db){return (await db.query('select export_merchant_backup() as data')).rows[0].data;}
test('Receipt numbering, corrections, down-payment cash, follow-ups, reschedule history, tenant isolation and recovery round-trip',async()=>{
 let db=await database();let recovery;
 try{
 await login(db,a);const id=await create(db);let p=await snapshot(db);assert.equal(p.cashEntries[0].amount,20);assert.equal(p.receipts[0].receipt_number,1);const customer=p.customers[0].id;const first=p.installments.find(i=>i.installment_number===1);const payId=uuid();
 await db.query("select record_installment_payment($1,10,'cash','دفعة',$2)",[first.id,payId]);p=await snapshot(db);assert.deepEqual(p.receipts.map(r=>Number(r.receipt_number)).sort(),[1,2]);
 const reverseId=uuid();await db.query('select reverse_payment($1,$2,$3)',[reverseId,payId,'تصحيح مبلغ']);await db.query('select reverse_payment($1,$2,$3)',[reverseId,payId,'تصحيح مبلغ']);
 p=await snapshot(db);assert.equal(p.payments.length,1,'original never deleted');assert.equal(p.reversals.length,1);assert.equal(p.installments.find(i=>i.id===first.id).amount_paid,0);assert.equal(p.receipts.find(r=>r.kind==='reversal').amount,-10);
 await assert.rejects(db.query('select reverse_payment($1,$2,$3)',[uuid(),payId,'عكس مكرر']));
 const followId=uuid();await db.query("select save_follow_up($1,$2,'2026-12-01','promised','اتفقنا')",[followId,customer]);await assert.rejects(db.query("select save_follow_up($1,$2,null,'promised','بدون تاريخ')",[uuid(),customer]));
 const secondPay=uuid();await db.query("select record_installment_payment($1,15,'cash','دفعة صحيحة',$2)",[first.id,secondPay]);
 const event=uuid();await db.query("select manage_contract($1,$2,'rescheduled','باتفاق العميل',3,'2026-12-31')",[event,id]);await db.query("select manage_contract($1,$2,'rescheduled','باتفاق العميل',3,'2026-12-31')",[event,id]);
 p=await snapshot(db);assert.equal(p.contractEvents.length,1);assert.equal(p.installments.length,5);assert.equal(p.installments.filter(i=>i.superseded_at).length,2);const current=p.installments.filter(i=>!i.superseded_at);assert.equal(current.reduce((s,i)=>s+Number(i.amount_due),0),65);assert.equal(buildDashboardData(p.installments,p.payments,'2026-11-21').totalReceivable,65);assert.equal(p.installments.find(i=>i.id===first.id).amount_due,40,'original schedule unchanged');
 await assert.rejects(db.query("select record_installment_payment($1,1,'cash','قديم',$2)",[first.id,uuid()]));await assert.rejects(db.query('select reverse_payment($1,$2,$3)',[uuid(),secondPay,'جدول سابق']));
 await db.query("select manage_contract($1,$2,'defaulted','عدم التزام',null,null)",[uuid(),id]);assert.equal((await snapshot(db)).contracts[0].status,'defaulted');await db.query("select manage_contract($1,$2,'reactivated','اتفاق جديد',null,null)",[uuid(),id]);
 await login(db,b);assert.equal((await snapshot(db)).receipts.length,0);await assert.rejects(db.query("select save_follow_up($1,$2,null,'contacted','تجربة')",[uuid(),customer]));await assert.rejects(db.query("select manage_contract($1,$2,'defaulted','حساب آخر',null,null)",[uuid(),id]));await assert.rejects(db.query('select reverse_payment($1,$2,$3)',[uuid(),secondPay,'حساب آخر']));
 await login(db,a);const before=(await snapshot(db)).customers.length;
 const imported=[{id:uuid(),full_name:'جديد',phone:'201011111111',national_id_or_note:''},{id:uuid(),full_name:'مكرر',phone:'201012345678',national_id_or_note:''}];
 await assert.rejects(db.query('select import_customers($1)',[JSON.stringify(imported)]));assert.equal((await snapshot(db)).customers.length,before,'batch rolls back entirely');
 const valid=[{id:uuid(),full_name:'جديد',phone:'201011111111',national_id_or_note:''}];await db.query('select import_customers($1)',[JSON.stringify(valid)]);await db.query('select import_customers($1)',[JSON.stringify(valid)]);assert.equal((await snapshot(db)).customers.length,before+1,'retry not duplicated');
 p=await snapshot(db);const backup=await createBackup(p);await validateBackup(backup);
 // Release the first WASM database before opening the restore target. The complete
 // snapshot is already in memory; keeping both engines alive can exceed CI memory.
 await db.close();db=null;
 recovery=await database();await restoreBackup(recovery,backup,a);await login(recovery,a);const restored=await snapshot(recovery);
 for(const key of ['customers','contracts','installments','payments','reversals','receipts','cashEntries','followUps','contractEvents','receiptCounters'])assert.deepEqual(restored[key],p[key],'roundtrip '+key);
 await assert.rejects(restoreBackup(recovery,backup,a),'non-empty restore refused');
 await recovery.exec('reset role;');const live=current[0];await login(recovery,a);await recovery.query("select record_installment_payment($1,1,'cash','بعد الاستعادة',$2)",[live.id,uuid()]);const after=await snapshot(recovery);assert.equal(Math.max(...after.receipts.map(r=>r.receipt_number)),Math.max(...p.receipts.map(r=>r.receipt_number))+1,'numbering continues after restore');
 }finally{if(db)await db.close();if(recovery)await recovery.close();}
});
test('CSV validation, escaping, checksum integrity and cash formula',async()=>{
 assert.deepEqual(parseCSV('a,b\r\n"a,b","سطر\nجديد"'),[['a','b'],['a,b','سطر\nجديد']]);assert.throws(()=>parseCSV('a\n"broken'));
 const rows=previewCustomersCSV('full_name,phone,national_id_or_note\nأحمد,٠١٠١٢٣٤٥٦٧٨,\nمكرر,01012345678,');assert.equal(rows[0].phone,'201012345678');assert.ok(rows[1].error);
 assert.ok(exportCSV([{name:'=1+1'}],['name']).includes("'=1+1"));
 const data={merchant:{id:a},customers:[],contracts:[],installments:[],payments:[{id:'p',amount:50,paid_at:'2026-11-21T12:00:00Z'}],reversals:[{payment_id:'p',created_at:'2026-11-21T12:00:00Z'}],cashEntries:[{amount:20,paid_at:'2026-11-21T12:00:00Z'}],receipts:[],followUps:[],contractEvents:[],receiptCounters:[]};
 assert.deepEqual(cashSummary(data,'2026-11-21'),{down:20,refunds:50,net:20});assert.equal(buildDashboardData([],data.payments,'2026-11-21').collectedThisMonth,50);
 const backup=await createBackup({...data,payments:[],reversals:[],cashEntries:[]});await validateBackup(backup);backup.payload.merchant.shop_name='tampered';await assert.rejects(validateBackup(backup));
});
test('Existing v1 data upgrades atomically and historical money gets receipts',async()=>{
 const db=new PGlite();try{
 await db.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema public,auth to authenticated;grant execute on function auth.uid() to authenticated;`);
 const schema=await readFile(new URL('../sql/schema.sql',import.meta.url),'utf8');await db.exec(schema.split('-- Approved additions.')[0].replace('create extension if not exists pgcrypto;',''));
 await db.query("insert into auth.users values($1,'{}')",[a]);await login(db,a);await create(db);const old=(await db.query('select id from installments order by installment_number')).rows[0].id;await db.query("select record_installment_payment($1,5,'cash','قديم',$2)",[old,uuid()]);
 await db.exec('reset role;');await db.exec(await readFile(new URL('../sql/002-improvements.sql',import.meta.url),'utf8'));await login(db,a);const p=await snapshot(db);assert.equal(p.receipts.length,2);assert.equal(p.cashEntries[0].amount,20);assert.equal(p.payments[0].amount,5);assert.equal(p.installments.find(i=>i.id===old).amount_paid,5);
 }finally{await db.close();}
});
test('Cash date/method creation is atomic, retry-safe and rejects changed retry parameters',async()=>{
 const db=await database();try{await login(db,a);const id=uuid();const params=[id,null,'عميل','201012345678',null,'سلعة',100,20,2,'2026-12-01','2026-10-01','bank'];const run=p=>db.query('select create_contract_with_cash($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)',p);
 await run(params);await run(params);let p=await snapshot(db);assert.equal(p.contracts.length,1);assert.equal(p.cashEntries[0].payment_method,'bank');assert.equal(p.cashEntries[0].paid_at.slice(0,10),'2026-09-30');assert.equal(p.receipts.length,1);
 await assert.rejects(run([...params.slice(0,11),'cash']));assert.equal((await snapshot(db)).cashEntries[0].payment_method,'bank');await assert.rejects(run([uuid(),...params.slice(1,10),'2099-01-01','cash']));p=await snapshot(db);assert.equal(p.contracts.length,1);assert.equal(p.customers.length,1);
 }finally{await db.close();}
});
