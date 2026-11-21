import { normalizeEgyptPhone, roundMoney, todayInEgypt, generateInstallmentsSchedule, remainingAmount, computeInstallmentStatus } from './installmentsLogic.js';
export const ledgerTables={customers:'customers',contracts:'installment_contracts',installments:'installments',payments:'payments',reversals:'payment_reversals',cashEntries:'cash_entries',receipts:'receipts',followUps:'follow_ups',contractEvents:'contract_events',receiptCounters:'receipt_counters'};
export function cashSummary(data,day=todayInEgypt()) {
 const month=day.slice(0,7), inMonth=d=>todayInEgypt(new Date(d)).startsWith(month);
 const gross=data.payments.filter(p=>inMonth(p.paid_at)).reduce((s,p)=>s+Number(p.amount),0);
 const down=(data.cashEntries||[]).filter(p=>inMonth(p.paid_at)).reduce((s,p)=>s+Number(p.amount),0);
 const refunds=(data.reversals||[]).filter(r=>inMonth(r.created_at)).reduce((s,r)=>s+Number(data.payments.find(p=>p.id===r.payment_id)?.amount||0),0);
 return {down:roundMoney(down),refunds:roundMoney(refunds),net:roundMoney(gross+down-refunds)};
}
export function parseCSV(text) {
 if(text.length>2_000_000)throw new Error('الملف أكبر من 2 ميجابايت');
 const rows=[];let row=[],cell='',quoted=false,closed=false;
 for(let i=0;i<text.length;i++){const ch=text[i];if(ch==='"'){if(quoted&&text[i+1]==='"'){cell+='"';i++;}else if(!quoted&&cell!=='')throw new Error('علامة تنصيص في موضع غير صحيح');else {quoted=!quoted;if(!quoted)closed=true;}}
 else if(ch===','&&!quoted){row.push(cell);cell='';closed=false;}else if((ch==='\n'||ch==='\r')&&!quoted){if(ch==='\r'&&text[i+1]==='\n')i++;row.push(cell);if(row.some(Boolean))rows.push(row);row=[];cell='';closed=false;}else {if(closed)throw new Error('حروف بعد نهاية خلية مقتبسة');cell+=ch;}}
 if(quoted)throw new Error('علامات تنصيص غير مكتملة');row.push(cell);if(row.some(Boolean))rows.push(row);if(!rows.length)throw new Error('الملف فارغ');rows[0][0]=rows[0][0].replace(/^\uFEFF/,'');return rows;
}
export function previewCustomersCSV(text,existing=[]) {
 const [header,...rows]=parseCSV(text);const required=['full_name','phone','national_id_or_note'];
 if(header.join(',')!==required.join(','))throw new Error('رؤوس الأعمدة المطلوبة: full_name,phone,national_id_or_note');
 if(rows.length<1||rows.length>500)throw new Error('من 1 إلى 500 عميل في الملف');
 const phones=new Set(existing.map(c=>c.phone));return rows.map((r,index)=>{let error='';let phone='';try{if(r.length!==3||!r[0].trim()||r[0].length>120||r[2].length>2000)throw new Error('راجع الاسم وعدد الأعمدة وطول الملاحظة');phone=normalizeEgyptPhone(r[1]);if(phones.has(phone))throw new Error('رقم مكرر أو موجود في حسابك');phones.add(phone);}catch(e){error=e.message;}return {id:crypto.randomUUID(),full_name:r[0]?.trim()||'',phone,national_id_or_note:r[2]||'',line:index+2,error};});
}
export function exportCSV(rows,columns) {
 const escape=value=>{let s=String(value??'');if(/^[\s]*[=+@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};
 return '\uFEFF'+[columns,...rows.map(row=>columns.map(k=>row[k]))].map(r=>r.map(escape).join(',')).join('\r\n');
}
export function downloadText(name,text,type='text/plain;charset=utf-8'){const url=URL.createObjectURL(new Blob([text],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
export async function createBackup(data) {
 const payload={merchant:data.merchant};for(const key of Object.keys(ledgerTables))payload[key]=data[key]||[];
 const content=JSON.stringify(payload);const checksum=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(content)))).map(n=>n.toString(16).padStart(2,'0')).join('');
 return {format:'qest-backup',version:2,exported_at:new Date().toISOString(),checksum,payload};
}
export async function validateBackup(value) {
 if(value?.format!=='qest-backup'||value.version!==2||!value.payload?.merchant?.id)throw new Error('ملف نسخة احتياطية غير مدعوم');
 for(const key of Object.keys(ledgerTables))if(!Array.isArray(value.payload[key]))throw new Error('جدول ناقص في النسخة');
 const checked=await createBackup(value.payload);if(checked.checksum!==value.checksum)throw new Error('فشل فحص سلامة النسخة. لا تستعد هذا الملف');
 const owner=value.payload.merchant.id;for(const key of Object.keys(ledgerTables))for(const row of value.payload[key])if(row.merchant_id!==owner)throw new Error('بيانات تخص حساباً آخر');
 return value.payload;
}
export function addDemoReceipt(data,kind,sourceId,contractId,amount){
 const receipt={id:crypto.randomUUID(),merchant_id:data.merchant.id,receipt_number:Math.max(0,...(data.receipts||[]).map(r=>Number(r.receipt_number)))+1,kind,source_id:sourceId,contract_id:contractId,amount,created_at:new Date().toISOString()};return {...data,receiptCounters:[{merchant_id:data.merchant.id,last_number:receipt.receipt_number}],receipts:[...(data.receipts||[]),receipt]};
}
export function demoReverse(data,p){
 const payment=data.payments.find(r=>r.id===p.p_payment_id);if(!payment)throw new Error('الدفعة غير موجودة');if(data.reversals.some(r=>r.payment_id===payment.id))throw new Error('تم عكس الدفعة');const old=data.installments.find(i=>i.id===payment.installment_id);if(old.superseded_at)throw new Error('دفعة تخص جدولاً سابقاً. يلزم مراجعة محاسبية');
 const installments=data.installments.map(i=>{if(i.id!==old.id)return i;const next={...i,amount_paid:roundMoney(Number(i.amount_paid)-Number(payment.amount))};return {...next,status:computeInstallmentStatus(next)};});
 const contract=data.contracts.find(c=>c.id===old.contract_id);if(contract.status==='completed'&&data.merchant.plan_tier==='free'&&data.contracts.filter(c=>c.status==='active').length>=10)throw new Error('حد الباقة يمنع إعادة فتح العقد');
 return addDemoReceipt({...data,installments,contracts:data.contracts.map(c=>c.id===old.contract_id&&c.status==='completed'?{...c,status:'active'}:c),reversals:[...data.reversals,{id:p.p_id,payment_id:payment.id,merchant_id:data.merchant.id,reason:p.p_reason,created_at:new Date().toISOString()}]},'reversal',p.p_id,old.contract_id,-Number(payment.amount));
}
export function demoManage(data,p){
 const contract=data.contracts.find(c=>c.id===p.p_contract_id),rows=data.installments.filter(i=>i.contract_id===contract.id&&!i.superseded_at);const balance=roundMoney(rows.reduce((s,i)=>s+remainingAmount(i),0));if(balance<=0)throw new Error('العقد مسدد بالكامل');if(p.p_kind!=='defaulted'&&contract.status!=='active'&&data.merchant.plan_tier==='free'&&data.contracts.filter(c=>c.status==='active').length>=10)throw new Error('وصلت لحد الباقة');
 let installments=data.installments;
 if(p.p_kind==='rescheduled'){
 const all=data.installments.filter(i=>i.contract_id===contract.id);const start=Math.max(...all.map(i=>i.installment_number));const revision=Math.max(...all.map(i=>i.schedule_revision||1))+1;
 const schedule=generateInstallmentsSchedule({totalAmount:balance,downPayment:0,installmentsCount:p.p_count,startDate:p.p_start});
 installments=[...installments.map(i=>i.contract_id===contract.id&&!i.superseded_at&&remainingAmount(i)>0?{...i,superseded_at:new Date().toISOString()}:i),...schedule.map((i,idx)=>({...i,id:crypto.randomUUID(),merchant_id:data.merchant.id,contract_id:contract.id,installment_number:start+idx+1,schedule_revision:revision}))];}
 return {...data,installments,contracts:data.contracts.map(c=>c.id===contract.id?{...c,status:p.p_kind==='defaulted'?'defaulted':'active'}:c),contractEvents:[...data.contractEvents,{id:p.p_id,merchant_id:data.merchant.id,contract_id:contract.id,kind:p.p_kind,reason:p.p_reason,details:{count:p.p_count,start:p.p_start},created_at:new Date().toISOString()}]};
}
