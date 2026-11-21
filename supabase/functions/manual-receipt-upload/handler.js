export const MAX_RECEIPT_BYTES=5*1024*1024;
export function inspectReceipt(bytes,declaredType){
 if(!(bytes instanceof Uint8Array)||bytes.length<12||bytes.length>MAX_RECEIPT_BYTES)throw new Error('صورة غير صالحة أو أكبر من 5 ميجابايت');
 const match=(start,values)=>values.every((v,i)=>bytes[start+i]===v);
 let type,extension;
 if(match(0,[137,80,78,71,13,10,26,10])&&match(bytes.length-12,[0,0,0,0,73,69,78,68,174,66,96,130])){type='image/png';extension='png';}
 else if(match(0,[255,216,255])&&match(bytes.length-2,[255,217])){type='image/jpeg';extension='jpg';}
 else if(match(0,[82,73,70,70])&&match(8,[87,69,66,80])&&new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength).getUint32(4,true)===bytes.length-8){type='image/webp';extension='webp';}
 else throw new Error('محتوى الملف ليس صورة PNG أو JPG أو WebP مقبولة');
 if(type!==declaredType)throw new Error('نوع الصورة لا يطابق محتوى الملف');
 return {type,extension};
}
export function createReceiptHandler({getClients,allowedOrigins=[]}){
 return async function handler(request){
  const origin=request.headers.get('origin');const allowed=!origin||allowedOrigins.includes(origin);
  const headers={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin',...(allowed&&origin?{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS'}:{})};
  const response=(status,data)=>new Response(JSON.stringify(data),{status,headers});
  if(!allowed)return response(403,{error:'مصدر طلب غير مسموح'});
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(request.method!=='POST')return response(405,{error:'طريقة غير مسموحة'});
  try{
   const auth=request.headers.get('authorization');if(!auth?.startsWith('Bearer '))return response(401,{error:'سجل الدخول أولًا'});
   const {userClient,serviceClient}=getClients(auth);const {data:identity,error:authError}=await userClient.auth.getUser();if(authError||!identity?.user)return response(401,{error:'جلسة غير صالحة'});
   const length=Number(request.headers.get('content-length'));if(length>MAX_RECEIPT_BYTES+65536)return response(413,{error:'حجم الملف أكبر من المسموح'});
   // Stream with a hard cap before parsing multipart; do not buffer unbounded request bodies.
   const chunks=[];let total=0;const reader=request.body?.getReader();if(!reader)return response(400,{error:'ملف مطلوب'});
   for(;;){const {value,done}=await reader.read();if(done)break;total+=value.length;if(total>MAX_RECEIPT_BYTES+65536){await reader.cancel();return response(413,{error:'حجم الملف أكبر من المسموح'})}chunks.push(value)}
   const all=new Uint8Array(total);let pos=0;for(const chunk of chunks){all.set(chunk,pos);pos+=chunk.length}
   const form=await new Response(all,{headers:{'Content-Type':request.headers.get('content-type')||''}}).formData();const file=form.get('file'),requestId=form.get('requestId'),uploadId=form.get('uploadId');
   const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
   if(typeof requestId!=='string'||typeof uploadId!=='string'||!uuid.test(requestId)||!uuid.test(uploadId)||!file||typeof file.arrayBuffer!=='function'||file.size>MAX_RECEIPT_BYTES)return response(400,{error:'راجع الملف ومعرف الطلب'});
   const bytes=new Uint8Array(await file.arrayBuffer());const {type,extension}=inspectReceipt(bytes,file.type);
   const {data:key,error:reservationError}=await userClient.rpc('reserve_manual_receipt',{p_request_id:requestId,p_upload_id:uploadId,p_extension:extension});
   if(reservationError||typeof key!=='string')return response(403,{error:'الرفع مغلق أو الطلب غير متاح. حدّث الطلب قبل المحاولة مجددًا'});
   const {error:uploadError}=await userClient.storage.from('manual-receipts').upload(key,bytes,{contentType:type,cacheControl:'0',upsert:false});if(uploadError)return response(409,{error:'لم يتأكد رفع الصورة. أعد المحاولة دون تحويل جديد'});
   const {error:confirmError}=await serviceClient.rpc('confirm_manual_receipt_bytes',{p_key:key});if(confirmError)return response(409,{error:'انتهت صلاحية الرفع. أعد المحاولة دون تحويل جديد'});
   return response(200,{key});
  }catch{return response(400,{error:'تعذر التحقق من الصورة. استخدم ملف صورة صالحًا وحاول مجددًا'})}
 };
}
