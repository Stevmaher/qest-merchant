import {LegalLinks} from './LegalPage';
import {useState} from 'react';
import {Capacitor} from '@capacitor/core';
import {supabase,isConfigured} from '../lib/supabaseClient';
import {errorMessage} from '../lib/api';
import {Brand,Button,Field,Alert,ArrowLeft,LockKeyhole} from './ui';
export default function AuthCard({onDemo}){
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const native=Capacitor.isNativePlatform();
 async function google(){
  setError('');setBusy(true);
  try{
   if(!isConfigured)throw new Error('الاتصال بالحسابات غير جاهز');
   if(native)throw new Error('الدخول بجوجل متاح حالياً على موقع وعد. عودة تسجيل الدخول إلى نسخة أندرويد ما زالت قيد الاختبار.');
   const {error}=await supabase.auth.signInWithOAuth({provider:'google',options:{redirectTo:'https://waad-pilot.pages.dev/',scopes:'openid email profile'}});
   if(error)throw error;
  }catch(e){setError(errorMessage(e));setBusy(false);}
 }
 async function submit(e){e.preventDefault();setError('');setBusy(true);const f=new FormData(e.currentTarget);try{
  if(!isConfigured)throw new Error('الاتصال بالحسابات غير جاهز');
  const {error}=await supabase.auth.signInWithPassword({email:String(f.get('email')).trim(),password:String(f.get('password'))});if(error)throw error;
 }catch(e){setError(errorMessage(e));}finally{setBusy(false);}}
 return <div className="auth-layout"><section className="auth-panel"><div className="auth-form"><Brand/><h1>دفتر تجارتك يبدأ من هنا</h1><p>عقودك، أقساطك وتحصيلاتك في مكان واحد. مجاني حتى 10 عقود نشطة، بدون إدخال بيانات كارت.</p><div className="setup-note"><p>الدخول بجوجل قيد الاختبار لحسابات التجربة المعتمدة. التسجيل العام لم يُفتح بعد.</p></div><Button className="full" disabled={busy||native} onClick={google}>المتابعة باستخدام Google</Button><p className="secure">نطلب اسم حسابك وبريدك وصورتك الأساسية لتسجيل الدخول فقط. لا نطلب رسائل Gmail أو ملفات Drive أو جهات اتصالك.</p><p>بالمتابعة، راجع <a href="#/terms">شروط الاستخدام</a> و<a href="#/privacy">سياسة الخصوصية</a>. الدعم: <a href="mailto:5h44x4@mail.instinct.com">5h44x4@mail.instinct.com</a></p>{native&&<p>الدخول بجوجل في نسخة أندرويد قيد الاختبار. استخدم الموقع من متصفح هاتفك: <a href="https://waad-pilot.pages.dev/" target="_blank" rel="noreferrer">فتح موقع وعد</a></p>}<details><summary>دخول حساب موجود بكلمة مرور</summary><form onSubmit={submit}><Field label="البريد الإلكتروني" name="email" type="email" dir="ltr" required autoComplete="email" placeholder="you@example.com"/><Field label="كلمة المرور (10 أحرف على الأقل)" name="password" type="password" minLength={10} maxLength={128} required autoComplete="current-password" dir="ltr"/><Button disabled={busy} className="full">{busy?'جارٍ الاتصال…':'دخول إلى حسابك'}<ArrowLeft/></Button></form><p>هذا الخيار للحسابات الموجودة فقط. لا يوجد تسجيل جديد بالبريد أو استعادة تلقائية في هذه التجربة. تواصل مع الدعم عند تعذّر الوصول.</p></details><Alert>{error}</Alert><p className="secure"><LockKeyhole size={15}/>بيانات تجارتك في حساب خاص بيك</p><div className="setup-note"><p>المعاينة منفصلة عن حسابك السحابي، ولا ترفع بياناتها تلقائياً.</p><Button variant="ghost" onClick={()=>onDemo(false)}>معاينة الواجهة ببيانات تجريبية</Button><Button variant="text" onClick={()=>onDemo(true)}>معاينة حساب جديد فارغ</Button><LegalLinks/></div></div></section><aside className="auth-art"><div className="art-content"><span className="eyebrow">للتجار والمحلات في مصر</span><h2>كل قسط له ميعاد.<br/>وكل جنيه له حساب.</h2><p>ودّع الدفاتر المتفرقة. اجمع عقودك، تابع عملاءك، وسجّل تحصيلاتك من مكان واحد.</p><div className="bars" aria-hidden="true">{[44,66,53,94,73,84].map((n,i)=><i key={i} style={{height:`${n}%`}}/>)}</div><small>ترتيب بسيط لحساباتك، ومساحة أكبر لتجارتك.</small></div></aside></div>;
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               }
