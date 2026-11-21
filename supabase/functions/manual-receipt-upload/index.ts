// Local source only. Not deployed. Server secrets belong in Supabase encrypted secrets, never VITE_*.
import {createClient} from 'npm:@supabase/supabase-js@2.49.0';
import {createReceiptHandler} from './handler.js';
const url=Deno.env.get('SUPABASE_URL')!;
const anon=Deno.env.get('SUPABASE_ANON_KEY')!;
const service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const origins=(Deno.env.get('MANUAL_PAYMENT_ALLOWED_ORIGINS')||'https://waad-pilot.pages.dev,http://localhost,https://localhost,capacitor://localhost').split(',').map(x=>x.trim()).filter(Boolean);
Deno.serve(createReceiptHandler({allowedOrigins:origins,getClients:(authorization:string)=>({
 userClient:createClient(url,anon,{global:{headers:{Authorization:authorization}},auth:{persistSession:false,autoRefreshToken:false}}),
 serviceClient:createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}})
})}));
