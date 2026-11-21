import {readdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const root=new URL('../dist/',import.meta.url);
async function files(dir,prefix=''){let result=[];for(const e of await readdir(dir,{withFileTypes:true})){const name=prefix+e.name;if(e.isDirectory())result.push(...await files(new URL(e.name+'/',dir),name+'/'));else result.push(name);}return result;}
const names=(await files(root)).filter(n=>n!=='sw.js'&&n!=='admin.html'&&!n.startsWith('assets/admin-'));const hash=createHash('sha256');for(const n of names){hash.update(n);hash.update(await readFile(new URL(n,root)));}const version=hash.digest('hex').slice(0,16);
const source=`const CACHE='waad-shell-${version}';
const ASSETS=${JSON.stringify(names.map(n=>'/'+n))};
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS))));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('waad-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('message',event=>{if(event.data==='ACTIVATE_UPDATE')self.skipWaiting();});
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);
 // Never cache Supabase, auth callbacks, API calls, POSTs or private customer data.
 if(event.request.method!=='GET'||url.origin!==self.location.origin)return;
 if(event.request.mode==='navigate'){
 if(url.search||url.hash||url.pathname!=='/')return;
 event.respondWith(fetch(event.request).catch(()=>caches.open(CACHE).then(cache=>cache.match('/index.html'))));return;
 }
 if(!ASSETS.includes(url.pathname)||url.search)return;
 event.respondWith(caches.open(CACHE).then(async cache=>(await cache.match(url.pathname,{ignoreVary:true}))||fetch(event.request)));
});
`;
await writeFile(new URL('sw.js',root),source);console.log('Offline shell generated:',version,names.length,'static assets. No private/API runtime cache.');
