// SERVER ONLY. Run daily only after owner-approved retention and release.
// Inject service credentials through the server's encrypted environment. Never put them in VITE_*.
import {createClient} from '@supabase/supabase-js';
const url=process.env.SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
if(!url||!key)throw new Error('Server Supabase environment is required');
const client=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
async function rpc(name,args={}){const {data,error}=await client.rpc(name,args);if(error)throw error;return data;}
const due=await rpc('manual_receipts_due_for_deletion');let deleted=0;
for(const entry of due){const {error}=await client.storage.from('manual-receipts').remove([entry.key]);if(error)throw error;await rpc('manual_receipt_deleted',{p_key:entry.key});deleted++;}
console.log(JSON.stringify({checked:due.length,deleted}));
