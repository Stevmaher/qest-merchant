import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { spawn } from 'node:child_process';
const port=5175;
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port',String(port),'--strictPort'],{cwd:new URL('..',import.meta.url),stdio:'pipe',env:{...process.env,VITE_SUPABASE_URL:'',VITE_SUPABASE_ANON_KEY:''}});
let log='';server.stdout.on('data',d=>log+=d);server.stderr.on('data',d=>log+=d);
for(let i=0;i<100;i++){if(log.includes('Local:'))break;if(server.exitCode!==null)throw new Error(log);await new Promise(r=>setTimeout(r,100));}

const browser=await chromium.launch({...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{}),headless:true,args:['--no-sandbox']});
const errors=[];const page=await browser.newPage({viewport:{width:1440,height:1050},deviceScaleFactor:1.3});
page.on('pageerror',e=>errors.push(e.message));
const out=new URL('../verification',import.meta.url).pathname;await fs.mkdir(out,{recursive:true});
async function shot(name){await page.evaluate(()=>document.fonts.ready);await page.screenshot({path:`${out}/${name}.png`,fullPage:true});}
async function noOverflow(){assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'no page horizontal overflow');}
try{
 await page.goto(`http://127.0.0.1:${port}`);await page.getByRole('heading',{name:'أهلاً بيك في قسط'}).waitFor();await shot('01-login-desktop');
 await page.getByRole('button',{name:'معاينة الواجهة ببيانات تجريبية'}).click();await page.getByRole('heading',{name:'قائمة التحصيل'}).waitFor();await shot('02-dashboard-desktop');await noOverflow();
 await page.getByRole('button',{name:'تحصيل',exact:true}).first().click();await page.getByRole('dialog').waitFor();await page.getByLabel('المبلغ المحصل').fill('500');await page.getByRole('radio',{name:'إنستاباي (InstaPay)',exact:true}).check();await shot('03-payment-desktop');await page.getByRole('button',{name:'تأكيد التحصيل'}).click();await page.getByRole('dialog').waitFor({state:'hidden'});assert.ok((await page.locator('.metric').last().textContent()).includes('1,000.00'));
 await page.getByRole('button',{name:'عقد تقسيط جديد'}).click();await page.getByLabel('وصف السلعة / الفاتورة').fill('هاتف جديد');await page.getByLabel('الإجمالي الكلي (ج.م)').fill('10000');await page.getByLabel('المقدم (ج.م)').fill('1000');await page.getByLabel('عدد الأقساط الشهرية').fill('3');await page.getByLabel('تاريخ أول قسط').fill('2026-12-31');assert.equal(await page.locator('.preview-table tbody tr').count(),3);await shot('04-contract-desktop');await page.getByRole('button',{name:'حفظ العقد والأقساط'}).click();await page.getByRole('dialog').waitFor({state:'hidden'});
 await page.getByRole('button',{name:'العملاء والعقود',exact:true}).click();assert.equal(await page.getByRole('button',{name:'كشف الحساب',exact:true}).count(),2);await shot('05-customers-desktop');await page.getByRole('button',{name:'كشف الحساب',exact:true}).first().click();await shot('06-ledger-desktop');await page.emulateMedia({media:'print'});await page.pdf({path:`${out}/ledger-print.pdf`,format:'A4',printBackground:true});await page.emulateMedia({media:'screen'});await page.getByRole('button',{name:'إغلاق',exact:true}).click();
 await page.getByRole('button',{name:'الإعدادات والباقة',exact:true}).click();await page.getByLabel('اسم المحل').fill('محل الاختبار');await page.getByRole('button',{name:'حفظ الإعدادات'}).click();await page.getByText('تم حفظ الإعدادات',{exact:true}).waitFor();await shot('07-settings-desktop');
 for(const width of [390,320]){
  await page.setViewportSize({width,height:844});await noOverflow();await shot(`settings-${width}`);
  await page.getByRole('button',{name:'التحصيل اليومي',exact:true}).click();await noOverflow();await shot(`dashboard-${width}`);
  await page.getByRole('button',{name:'تحصيل',exact:true}).first().click();await noOverflow();await shot(`payment-${width}`);await page.getByRole('button',{name:'إغلاق',exact:true}).click();
  await page.getByRole('button',{name:'عقد تقسيط جديد'}).click();await noOverflow();await shot(`contract-${width}`);await page.getByLabel('وصف السلعة / الفاتورة').fill('تجربة موبايل');await page.getByLabel('الإجمالي الكلي (ج.م)').fill('12000');await page.getByLabel('المقدم (ج.م)').fill('3000');await page.getByRole('button',{name:'حفظ العقد والأقساط'}).scrollIntoViewIfNeeded();await page.screenshot({path:`${out}/contract-${width}-bottom.png`});assert.equal(await page.getByRole('button',{name:'حفظ العقد والأقساط'}).isVisible(),true);await page.getByRole('button',{name:'إغلاق',exact:true}).click();
  await page.getByRole('button',{name:'العملاء والعقود',exact:true}).click();await noOverflow();await page.getByRole('button',{name:'كشف الحساب',exact:true}).first().click();await noOverflow();await shot(`ledger-${width}`);await page.getByRole('button',{name:'إغلاق',exact:true}).click();
  await page.getByRole('button',{name:'الإعدادات والباقة',exact:true}).click();
 }
 await page.getByRole('button',{name:'عقد تقسيط جديد'}).click();await page.getByRole('button',{name:'إضافة عميل جديد',exact:true}).click();await page.getByLabel('اسم العميل',{exact:true}).fill('عميل جديد للاختبار');await page.getByRole('dialog').getByLabel('رقم الموبايل',{exact:true}).fill('٠١٠١٢٣٤٥٦٧٨');await page.getByLabel('وصف السلعة / الفاتورة').fill('سلعة جديدة');await page.getByLabel('الإجمالي الكلي (ج.م)').fill('100');await page.getByLabel('عدد الأقساط الشهرية').fill('3');await page.getByRole('button',{name:'حفظ العقد والأقساط'}).click();await page.getByRole('dialog').waitFor({state:'hidden'});await page.getByRole('button',{name:'العملاء والعقود',exact:true}).click();await page.getByRole('heading',{name:'عميل جديد للاختبار',exact:true}).waitFor();
 await page.getByRole('button',{name:'خروج',exact:true}).click();await page.getByRole('heading',{name:'أهلاً بيك في قسط'}).waitFor();await noOverflow();await shot('login-320');
 assert.deepEqual(errors,[]);console.log('UI checks PASS: login/demo, partial collection and metric refresh, contract preview/save, customer ledger, print PDF, settings, logout, and no overflow at 320/390/1440. No uncaught browser errors.');
}finally{await browser.close();server.kill();}
