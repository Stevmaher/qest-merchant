import { validateBackup, ledgerTables } from '../src/lib/operations.js';
export const restoreColumns={
 customers:['id','merchant_id','full_name','phone','national_id_or_note','created_at'],
 contracts:['id','merchant_id','customer_id','item_description','total_amount','down_payment','installments_count','start_date','status','created_at'],
 installments:['id','merchant_id','contract_id','installment_number','due_date','amount_due','amount_paid','status','created_at','superseded_at','schedule_revision'],
 payments:['id','merchant_id','installment_id','amount','payment_method','paid_at','notes'],
 reversals:['id','merchant_id','payment_id','reason','created_at'],
 cashEntries:['id','merchant_id','contract_id','amount','kind','paid_at','payment_method'],
 receipts:['id','merchant_id','receipt_number','kind','source_id','contract_id','amount','created_at'],
 followUps:['id','merchant_id','customer_id','promise_date','outcome','notes','created_at'],
 contractEvents:['id','merchant_id','contract_id','kind','reason','details','created_at'],
 receiptCounters:['merchant_id','last_number']
};
// Administrative recovery only. No database credentials are accepted by the web app.
export async function restoreBackup(client,backup,targetMerchantId){
 const p=await validateBackup(backup);if(p.merchant.id!==targetMerchantId)throw new Error('Target merchant must match the backup. Never map identities implicitly.');
 await client.query('begin');
 try{
 const m=await client.query('select id from public.merchants where id=$1 for update',[targetMerchantId]);if(!m.rows.length)throw new Error('Create the matching Auth user/merchant in the empty recovery project first.');
 for(const table of Object.values(ledgerTables)){const r=await client.query(`select count(*)::int as n from public.${table} where merchant_id=$1`,[targetMerchantId]);if(r.rows[0].n!==0)throw new Error('Target merchant is not empty. Restore refused.');}
 // Only user triggers on these tables, not FK or Auth triggers, are suspended inside this transaction.
 await client.query('alter table public.installment_contracts disable trigger down_payment_on_contract');
 await client.query('alter table public.payments disable trigger receipt_on_payment');
 await client.query('update public.merchants set shop_name=$1,phone=$2,reminder_template=$3,plan_tier=$4 where id=$5',[p.merchant.shop_name,p.merchant.phone,p.merchant.reminder_template,p.merchant.plan_tier,targetMerchantId]);
 for(const [key,columns] of Object.entries(restoreColumns)){
 for(const row of p[key]){const values=columns.map(c=>row[c]??null);if(key==='installments')values[columns.indexOf('schedule_revision')]=row.schedule_revision||1;
 await client.query(`insert into public.${ledgerTables[key]} (${columns.join(',')}) values (${columns.map((_,i)=>'$'+(i+1)).join(',')})`,values);}
 const result=await client.query(`select count(*)::int as n from public.${ledgerTables[key]} where merchant_id=$1`,[targetMerchantId]);if(result.rows[0].n!==p[key].length)throw new Error('Restore count mismatch: '+key);
 }
 const receipts=p.receipts;const max=Math.max(0,...receipts.map(r=>Number(r.receipt_number)));const counter=p.receiptCounters[0]?.last_number||0;if(Number(counter)<max)throw new Error('Receipt counter is behind the ledger.');
 const totals=await client.query('select coalesce(sum(amount_due-amount_paid),0)::text as balance from public.installments where merchant_id=$1 and superseded_at is null',[targetMerchantId]);
 await client.query('alter table public.installment_contracts enable trigger down_payment_on_contract');await client.query('alter table public.payments enable trigger receipt_on_payment');
 await client.query('commit');return {rows:Object.fromEntries(Object.keys(restoreColumns).map(k=>[k,p[k].length])),balance:totals.rows[0].balance};
 }catch(e){await client.query('rollback');throw e;}
}
