import {App} from '@capacitor/app';
import {Browser} from '@capacitor/browser';
import {Capacitor} from '@capacitor/core';
import {supabase} from './supabaseClient';
export const NATIVE_REDIRECT='app.waad.ledger://auth/callback';
export function parseNativeCallback(value){
 let url;try{url=new URL(value);}catch{return null;}
 if(url.protocol!=='app.waad.ledger:'||url.hostname!=='auth'||url.pathname!=='/callback')return null;
 const error=url.searchParams.get('error_description')||url.searchParams.get('error');
 return {code:url.searchParams.get('code'),error};
}
export async function startGoogleLogin(){
 const native=Capacitor.isNativePlatform();
 const {data,error}=await supabase.auth.signInWithOAuth({provider:'google',options:{redirectTo:native?NATIVE_REDIRECT:'https://waad-pilot.pages.dev/',skipBrowserRedirect:native,scopes:'openid email profile'}});
 if(error)throw error;
 if(native){if(!data?.url)throw new Error('تعذر فتح تسجيل الدخول');await Browser.open({url:data.url});}
}
export async function installNativeAuth(onError){
 if(!Capacitor.isNativePlatform())return()=>{};
 let active=true,lastCode=null;
 async function receive(value){const result=parseNativeCallback(value);if(!result||!active)return;try{
 if(result.error)throw new Error('لم يكتمل تسجيل الدخول بجوجل. حاول مرة أخرى.');
 if(!result.code||lastCode===result.code)return;lastCode=result.code;
 // PKCE verifier stays inside the app. Never accept access tokens from a deep link.
 const {error}=await supabase.auth.exchangeCodeForSession(result.code);if(error)throw error;
 await Browser.close().catch(()=>{});
 }catch(e){if(active)onError(e);}}
 const listener=await App.addListener('appUrlOpen',({url})=>receive(url));
 const launch=await App.getLaunchUrl();if(launch?.url)await receive(launch.url);
 return()=>{active=false;listener.remove();};
}
