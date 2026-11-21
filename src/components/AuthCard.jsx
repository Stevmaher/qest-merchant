import {LegalLinks} from './LegalPage';
import { useState } from 'react';
import { supabase, isConfigured } from '../lib/supabaseClient';
import { normalizeEgyptPhone } from '../lib/installmentsLogic';
import { errorMessage } from '../lib/api';
import { Brand, Button, Field, Alert, ArrowLeft, LockKeyhole } from './ui';
export default function AuthCard({ onDemo }) {
 const [signup,setSignup]=useState(false),[reset,setReset]=useState(false), [busy,setBusy]=useState(false), [error,setError]=useState(''), [notice,setNotice]=useState('');
 async function submit(e) {
  e.preventDefault();setError('');setNotice('');setBusy(true);
  const form=new FormData(e.currentTarget);
  try {
   if(!isConfigured) throw new Error('أضف إعدادات Supabase إلى ملف .env أولاً، أو افتح المعاينة التجريبية');
   const email=String(form.get('email')).trim(),password=String(form.get('password'));
   if(reset){const {error}=await supabase.auth.resetPasswordForEmail(email,{redirectTo:window.location.origin+window.location.pathname});if(error)throw error;setNotice('لو البريد مسجل، ستصلك رسالة استعادة كلمة المرور.');return;}
   const result=signup ? await supabase.auth.signUp({ email,password,options:{data:{shop_name:String(form.get('shop_name')).trim(),phone:normalizeEgyptPhone(form.get('phone'))}} }) : await supabase.auth.signInWithPassword({email,password});
   if(result.error) throw result.error;
   if(signup && !result.data.session) setNotice('تم إنشاء الحساب. افتح بريدك الإلكتروني وأكد التسجيل، ثم سجل الدخول.');
  } catch(err) {setError(errorMessage(err));} finally {setBusy(false);}
 }
 return <div className="auth-layout"><section className="auth-panel"><div className="auth-form"><Brand /><h1>أهلاً بيك في وعد</h1><p>ادخل حسابك، وابدأ يومك بحسابات واضحة.</p><div className="setup-note"><p>تجربة مغلقة: التسجيل العام متوقف. اطلب حساباً من إدارة وعد. استعادة الوصول حالياً بمراجعة الإدارة، وليس برسالة بريد تلقائية.</p></div><form onSubmit={submit}>{signup && <><Field label="اسم المحل" name="shop_name" required maxLength={120}/><Field label="رقم الموبايل" name="phone" type="tel" dir="ltr" required placeholder="01012345678"/></>}<Field label="البريد الإلكتروني" name="email" type="email" dir="ltr" required autoComplete="email" placeholder="you@example.com"/>{!reset&&<Field label="كلمة المرور (10 أحرف على الأقل)" name="password" type="password" minLength={10} maxLength={128} required autoComplete={signup?'new-password':'current-password'} dir="ltr"/>}<Alert>{error}</Alert><Alert type="success">{notice}</Alert><Button disabled={busy} className="full">{busy?'جارٍ الاتصال…':reset?'إرسال رابط الاستعادة':signup?'إنشاء حساب مجاني':'دخول إلى حسابك'}<ArrowLeft /></Button></form><p className="secure"><LockKeyhole size={15}/>بيانات تجارتك في حساب خاص بيك</p><div className="setup-note"><p>{isConfigured?'المعاينة التجريبية منفصلة عن حسابك السحابي، ولا ترفع بياناتها تلقائياً.':'لم يتم إعداد اتصال Supabase بعد.'}</p><Button variant="ghost" onClick={()=>onDemo(false)}>معاينة الواجهة ببيانات تجريبية</Button><Button variant="text" onClick={()=>onDemo(true)}>معاينة حساب جديد فارغ</Button><LegalLinks/></div></div></section><aside className="auth-art"><div className="art-content"><span className="eyebrow">للتجار والمحلات في مصر</span><h2>كل قسط له ميعاد.<br/>وكل جنيه له حساب.</h2><p>ودّع الدفاتر المتفرقة. اجمع عقودك، تابع عملاءك، وسجّل تحصيلاتك من مكان واحد.</p><div className="bars" aria-hidden="true">{[44,66,53,94,73,84].map((n,i)=><i key={i} style={{height:`${n}%`}}/>)}</div><small>ترتيب بسيط لحساباتك، ومساحة أكبر لتجارتك.</small></div></aside></div>;
  }
