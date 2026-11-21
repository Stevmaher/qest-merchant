// Local implementation gate. Never flip this as a substitute for server approval.
export const MANUAL_PAYMENT_IMPLEMENTATION_ENABLED=true;
export const RECEIPT_BUCKET='manual-receipts';
export function validateReceipt(file){
 const extensions={'image/png':'png','image/jpeg':'jpg','image/webp':'webp'};
 if(!file||!extensions[file.type]||file.size<1||file.size>5*1024*1024)throw new Error('اختر صورة PNG أو JPG أو WebP بحجم حتى 5 ميجابايت');
 return extensions[file.type];
}
export function createManualPaymentApi(client){
 async function rpc(name,args={}){const {data,error}=await client.rpc(name,args);if(error)throw error;return data;}
 return {
  config:()=>rpc('manual_payment_config'),list:()=>rpc('my_manual_subscription_requests'),adminList:()=>rpc('admin_manual_subscription_requests'),
  begin:(args)=>rpc('begin_manual_subscription',args),
  async upload(requestId,file,uploadId){validateReceipt(file);const body=new FormData();body.set('requestId',requestId);body.set('uploadId',uploadId);body.set('file',file);const {data,error}=await client.functions.invoke('manual-receipt-upload',{body});if(error)throw error;if(!data?.key)throw new Error('لم يتأكد رفع الإيصال');return data.key;},
  submit:(args)=>rpc('submit_manual_subscription',args),review:(args)=>rpc('admin_decide_manual_subscription',args),
  async receipts(id){const keys=await rpc('manual_receipt_keys',{p_request_id:id});return Promise.all(keys.map(async row=>{const {data,error}=await client.storage.from(RECEIPT_BUCKET).createSignedUrl(row.key,60,{download:'waad-transfer-receipt.'+row.key.split('.').pop()});if(error)throw error;return {url:data.signedUrl,uploaded_at:row.uploaded_at};}));}
 };
}
export const manualStatus={draft:'بانتظار إثبات التحويل',pending:'قيد المراجعة',clarification:'محتاج توضيح',approved:'مفعّل',rejected:'لم يُعتمد'};
