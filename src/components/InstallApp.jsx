import {useEffect,useState} from 'react';
import {Capacitor} from '@capacitor/core';
import {Button} from './ui';
export default function InstallApp(){
 const [install,setInstall]=useState(null),[offline,setOffline]=useState(!navigator.onLine),[update,setUpdate]=useState(null),[notice,setNotice]=useState(''),[standalone,setStandalone]=useState(()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true),[failure,setFailure]=useState('');
 useEffect(()=>{
 const online=()=>setOffline(!navigator.onLine);const prompt=e=>{e.preventDefault();setInstall(e);};const installed=()=>{setInstall(null);setNotice('تم تثبيت وعد. افتحه من شاشة التطبيقات.');};
 window.addEventListener('online',online);window.addEventListener('offline',online);window.addEventListener('beforeinstallprompt',prompt);window.addEventListener('appinstalled',installed);
 if(import.meta.env.PROD&&!Capacitor.isNativePlatform()&&'serviceWorker' in navigator){navigator.serviceWorker.register('/sw.js').then(reg=>{if(reg.waiting)setUpdate(reg.waiting);reg.addEventListener('updatefound',()=>{const worker=reg.installing;worker?.addEventListener('statechange',()=>{if(worker.state==='installed'&&navigator.serviceWorker.controller)setUpdate(worker);});});}).catch(()=>setFailure('تعذر تجهيز وضع التطبيق. استخدم الموقع متصلاً، ثم أعد المحاولة.'));}
 return()=>{window.removeEventListener('online',online);window.removeEventListener('offline',online);window.removeEventListener('beforeinstallprompt',prompt);window.removeEventListener('appinstalled',installed);};
 },[]);
 async function installNow(){if(!install)return;await install.prompt();const choice=await install.userChoice;setInstall(null);setNotice(choice.outcome==='accepted'?'تم طلب تثبيت وعد، أكمل من المتصفح.':'يمكنك التثبيت لاحقاً من قائمة المتصفح.');}
 function applyUpdate(){if(!update)return;navigator.serviceWorker.addEventListener('controllerchange',()=>window.location.reload(),{once:true});update.postMessage('ACTIVATE_UPDATE');}
 const native=Capacitor.isNativePlatform();
 return <aside className="install-banner no-print" aria-label="تطبيق وعد">{offline?<p role="status">أنت غير متصل. الدفتر التجريبي المحلي متاح دون إنترنت. الحساب الحقيقي يحتاج اتصالاً، ولا توجد مزامنة مالية حية بعد.</p>:failure?<p role="status">{failure}</p>:!native&&!standalone?<><span><strong>وعد على موبايلك</strong><small>{install?'ثبّت التطبيق وافتحه من الشاشة الرئيسية.':'من Chrome: قائمة المتصفح ثم تثبيت التطبيق. على iPhone: مشاركة ثم إضافة للشاشة الرئيسية. يتطلب HTTPS.'}</small></span>{install&&<Button variant="ghost" onClick={installNow}>تثبيت وعد</Button>}</>:null}{standalone&&<small className="standalone-status">وعد • وضع التطبيق المستقل</small>}{notice&&<small role="status">{notice}</small>}{update&&<><small>تحديث جاهز. احفظ أي إدخال مفتوح قبل إعادة التحميل.</small><Button variant="ghost" onClick={applyUpdate}>تطبيق التحديث وإعادة التحميل</Button></>}</aside>;
}
