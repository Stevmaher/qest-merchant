import {LegalLinks} from './LegalPage';
import {useState} from 'react';
import {Capacitor} from '@capacitor/core';
import {isConfigured} from '../lib/supabaseClient';
import {startGoogleLogin} from '../lib/nativeAuth';
import {errorMessage} from '../lib/api';
import {Brand,Button,Field,Alert,ArrowLeft,LockKeyhole} from './ui';
export default function AuthCard({onDemo}){
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const native=Capacitor.isNativePlatform();
 async function google(){
  setError('');setBusy(true);
  try{
   if(!isConfigured)throw new Error('الاتصال بالحسابات غير جاهز');
   await startGoogleLogin();if(native)setBusy(false);
  }catch(e){setError(errorMessage(e));setBusy(false);}
 }
 return <div className="auth-layout"><section className="auth-panel"><div className="auth-form"><Brand/><h1>دفتر تجارتك يبدأ من هنا</h1><p>عقودك، أقساطك وتحصيلاتك في مكان واحد. مجاني حتى 10 عقود نشطة، بدون إدخال بيانات كارت.</p><div className="setup-note"><p>أنشئ حساب المحل أو ادخل بحساب Google. تبدأ الحسابات الجديدة بالخطة المجانية.</p></div><Button className="full" disabled={busy} onClick={google}>المتابعة باستخدام Google</Button><p className="secure">نطلب اسم حسابك وبريدك وصورتك الأساسية لتسجيل الدخول فقط. لا نطلب رسائل Gmail أو ملفات Drive أو جهات اتصالك.</p><p>بالمتابعة، راجع <a href="#/terms">شروط الاستخدام</a> و<a href="#/privacy">سياسة الخصوصية</a>. الدعم: <a href="mailto:waadpro@mail.instinct.com">waadpro@mail.instinct.com</a></p><Alert>{error}</Alert><p className="secure"><LockKeyhole size={15}/>بيانات تجارتك في حساب خاص بيك</p><div className="setup-note"><p>المعاينة منفصلة عن حسابك السحابي، ولا ترفع بياناتها تلقائياً.</p><Button variant="ghost" onClick={()=>onDemo(false)}>معاينة الواجهة ببيانات تجريبية</Button><Button variant="text" onClick={()=>onDemo(true)}>معاينة حساب جديد فارغ</Button><LegalLinks/></div></div></section><aside className="auth-art"><div className="art-content"><span className="eyebrow">للتجار والمحلات في مصر</span><h2>كل قسط له ميعاد.<br/>وكل جنيه له حساب.</h2><p>ودّع الدفاتر المتفرقة. اجمع عقودك، تابع عملاءك، وسجّل تحصيلاتك من مكان واحد.</p><div className="bars" aria-hidden="true">{[44,66,53,94,73,84].map((n,i)=><i key={i} style={{height:`${n}%`}}/>)}</div><small>ترتيب بسيط لحساباتك، ومساحة أكبر لتجارتك.</small></div></aside></div>;
}
