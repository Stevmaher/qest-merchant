const KEY='waad-local-demo-v1';
export function readLocalDemo(storage=localStorage){try{const saved=JSON.parse(storage.getItem(KEY)||'null');if(saved?.version!==1||saved.data?.merchant?.id!=='demo')return null;return saved.data;}catch{return null;}}
export function writeLocalDemo(data,storage=localStorage){if(data?.merchant?.id!=='demo')throw new Error('Local demo storage refuses a real merchant account');storage.setItem(KEY,JSON.stringify({version:1,savedAt:new Date().toISOString(),data}));}
export function clearLocalDemo(storage=localStorage){storage.removeItem(KEY);}
// Account-bound durable outbox transport. Not enabled for live financial writes
// until hosted Supabase conflict/idempotency acceptance has passed.
export class SyncOutbox {
 constructor(storage,owner){if(!owner)throw new Error('Owner required');this.storage=storage;this.owner=owner;this.key='waad-outbox-v1:'+owner;this.running=false;}
 list(){const x=JSON.parse(this.storage.getItem(this.key)||'[]');if(!Array.isArray(x)||x.some(r=>r.owner!==this.owner))throw new Error('Account mismatch');return x;}
 save(rows){this.storage.setItem(this.key,JSON.stringify(rows));}
 enqueue(operation,params,id){if(!id)throw new Error('Stable request id required');const rows=this.list();if(rows.some(r=>r.id===id)){if(JSON.stringify(rows.find(r=>r.id===id).params)!==JSON.stringify(params))throw new Error('Changed retry parameters');return id;}rows.push({id,owner:this.owner,operation,params,status:'pending',createdAt:new Date().toISOString()});this.save(rows);return id;}
 async sync({owner,send,isOnline=()=>navigator.onLine}){if(owner!==this.owner)throw new Error('Account mismatch');if(this.running||!isOnline())return;this.running=true;try{for(const row of this.list()){if(row.status==='conflict')break;if(!isOnline())break;try{await send(row);this.save(this.list().filter(r=>r.id!==row.id));}catch(e){const rows=this.list();const found=rows.find(r=>r.id===row.id);if(found){found.status=e.retryable?'pending':'conflict';found.error=String(e.message).slice(0,500);this.save(rows);}break;}}}finally{this.running=false;}}
 clear(){this.storage.removeItem(this.key);}
   }
