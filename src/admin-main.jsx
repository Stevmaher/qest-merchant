import React,{useEffect,useState} from 'react';
import ReactDOM from 'react-dom/client';
import {supabase} from './lib/supabaseClient';
import {runOperation,errorMessage} from './lib/api';
import PlatformAdmin from './components/PlatformAdmin';
import {Brand,Button,Alert} from './components/ui';
import '@fontsource/noto-sans-arabic/400.css';
import '@fontsource/noto-sans-arabic/600.css';
import '@fontsource/noto-sans-arabic/700.css';
import './styles.css';
import './admin.css';
function AdminDashboard(){
 const [session,setSession]=useState(null),[status,setStatus]=useState('loading'),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 useEffect(()=>{let active=true,revision=0;async function check(current){const run=++revision;if(!active)return;setSession(current);setError('');setStatus(current?'checking':'signed-out');if(current)try{const yes=await runOperation('claim_platform_admin',{});if(active&&run===revision)setStatus(yes?'allowed':'denied');}catch(e){if(active&&run===revision){setStatus('error');setError(errorMessage(e));}}}
 supabase.auth.getSession().then(({data,error})=>{if(error)throw error;return check(data.session);}).catch(e=>{if(active){setError(errorMessage(e));setStatus('error');}});
 const {data}=supabase.auth.onAuthStateChange((_event,current)=>{setTimeout(()=>check(current),0);});return()=>{active=false;data.subscription.unsubscribe();};},[]);
 async function login(){setBusy(true);setError('');try{const {error}=await supabase.auth.signInWithOAuth({provider:'google',options:{redirectTo:'https://waad-pilot.pages.dev/admin.html',scopes:'openid email profile'}});if(error)throw error;}catch(e){setError(errorMessage(e));setBusy(false);}}
 async function logout(){setBusy(true);try{const {error}=await supabase.auth.signOut();if(error)throw error;}catch(e){setError(errorMessage(e));}finally{setBusy(false);}}
 return <div className="founder-layout"><aside className="founder-sidebar"><Brand/><span className="badge">مساحة المؤسس</span><h1>لوحة التحكم</h1><p>متابعة المنصة وإدارة وصول المحلات واشتراكاتها، بعيداً عن حسابات التجار.</p>{status==='allowed'&&<nav aria-label="أقسام إدارة المنصة"><a href="#overview">نظرة عامة</a><a href="#merchants">المحلات والاشتراكات</a></nav>}<a href="/">فتح تطبيق التاجر</a><small>صلاحية الإدارة يتحقق منها الخادم. معرفة الرابط لا تمنح الوصول.</small></aside><div className="founder-content"><header className="founder-header"><div><span className="eyebrow">وعد / إدارة المنصة</span><h2>تابع الصورة الكاملة.</h2><p>أدوات الإدارة لحساب المؤسس فقط.</p></div>{session&&<Button variant="ghost" disabled={busy} onClick={logout}>تسجيل الخروج</Button>}</header><Alert>{error}</Alert>
 {['loading','checking'].includes(status)&&<section className="panel"><h2>جارٍ التحقق من صلاحية الإدارة…</h2></section>}
 {status==='signed-out'&&<section className="panel founder-gate"><span className="badge">دخول خاص</span><h2>أهلاً بيك في إدارة وعد</h2><p>ادخل بحساب Google المرتبط بحساب المؤسس. لا يمكن إنشاء صلاحية إدارة من هذه الصفحة.</p><Button disabled={busy} onClick={login}>دخول المؤسس باستخدام Google</Button></section>}
 {status==='denied'&&<section className="panel founder-gate"><span className="badge danger">وصول غير مسموح</span><h2>الحساب ده مش حساب إدارة</h2><p>لم يتم عرض بيانات المحلات أو إحصائيات المنصة. استخدم حساب المؤسس أو ارجع لتطبيق التاجر.</p><a className="btn ghost" href="/">العودة لتطبيق التاجر</a></section>}
 {status==='error'&&<section className="panel"><p>تعذر التحقق من الصلاحية. لم نعرض أي بيانات إدارة.</p><Button onClick={()=>location.reload()}>إعادة المحاولة</Button></section>}
 {status==='allowed'&&<PlatformAdmin key={session.user.id}/>}
 </div></div>;
}
ReactDOM.createRoot(document.getElementById('root')).render(<AdminDashboard/>);
