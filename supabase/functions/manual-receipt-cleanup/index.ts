import {createClient} from 'npm:@supabase/supabase-js@2.49.0';
const client=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
Deno.serve(async request=>{
 const headers={'Content-Type':'application/json','Cache-Control':'no-store'};if(request.method!=='POST')return new Response('{}',{status:405,headers});
 try{
  const authorization=request.headers.get('authorization')||'';
  const {data:allowed,error:authError}=await client.rpc('manual_cleanup_authorized',{p_secret:authorization.replace(/^Bearer /,'')});
  if(authError||allowed!==true)return new Response('{}',{status:401,headers});
  const {data:due,error}=await client.rpc('manual_receipts_due_for_deletion');if(error)throw error;
  let deleted=0;for(const item of due){const {error:removeError}=await client.storage.from('manual-receipts').remove([item.key]);if(removeError)throw removeError;const {error:auditError}=await client.rpc('manual_receipt_deleted',{p_key:item.key});if(auditError)throw auditError;deleted++;}
  return new Response(JSON.stringify({checked:due.length,deleted}),{headers});
 }catch{return new Response(JSON.stringify({error:'Cleanup failed, no success recorded'}),{status:500,headers})}
});
