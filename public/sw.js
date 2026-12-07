// Only the public application shell/assets are cached. Employee data remains live.
const SHELL='teamhub-shell-v3', DEVICE='teamhub-device-v1', DEVICE_KEY='/__teamhub_push_identity'
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(SHELL).then(c=>c.addAll(['/','/icon-192.png','/icon-512.png'])))})
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('teamhub-shell-')&&k!==SHELL).map(k=>caches.delete(k)))).then(()=>self.clients.claim())))
// Bilder aus dem Supabase-Speicher einmal je Gerät laden (07.12.2026, Datenverkehr 267 % des Kontingents).
// Signierte Adressen tragen ein wechselndes Token und Supabase antwortet mit «private, no-cache»: ohne diesen
// Speicher lädt jedes Gerät jedes Bild immer wieder. Schlüssel ist der Pfad ohne Token; so greift es auch für
// alte App-Versionen, die noch bei jedem Neuladen neu signieren (dauerhaft offene Geräte im Studio).
// Nur Bilder (<img>), keine Videos/Teilabrufe; Fehlerantworten (abgelaufenes Token) werden nie gespeichert.
// Geleert wird bei Abmeldung («media-clear») und wenn sich eine andere Person anmeldet.
const MEDIA='teamhub-media-v1',MEDIA_MAX=400,MEDIA_AGE=30*864e5,MEDIA_BYTES=8e6,MEDIA_OWNER='/__teamhub_media_owner'
function isSignedImage(req,url){return req.method==='GET'&&req.destination==='image'&&url.hostname.endsWith('.supabase.co')&&url.pathname.startsWith('/storage/v1/object/sign/')&&!req.headers.has('range')}
async function keepImage(cache,key,res,type){
 try{
  const body=await res.blob()
  if(!body.size||body.size>MEDIA_BYTES)return
  await cache.put(key,new Response(body,{headers:{'content-type':type,'x-th-at':String(Date.now())}}))
  const keys=await cache.keys()
  for(const k of keys.slice(0,Math.max(0,keys.length-MEDIA_MAX)))await cache.delete(k)
 }catch{/* Speicher voll oder gesperrt: dann eben ohne */}
}
async function mediaImage(e,req,url){
 const key=url.origin+url.pathname
 let cache=null,old=null
 try{cache=await caches.open(MEDIA);old=await cache.match(key)||null;if(old&&Date.now()-Number(old.headers.get('x-th-at')||0)<MEDIA_AGE)return old}catch{/* ohne Speicher normal laden */}
 let res
 try{res=await fetch(url.href,{mode:'cors',credentials:'omit'})}catch{return old||fetch(req)}
 const type=res.headers.get('content-type')||''
 if(cache&&res.status===200&&type.startsWith('image/'))e.waitUntil(keepImage(cache,key,res.clone(),type))
 return res
}
async function mediaOwner(employeeId){
 if(!employeeId)return
 try{
  const device=await caches.open(DEVICE),before=await device.match(MEDIA_OWNER),last=before?await before.text():''
  if(last&&last!==employeeId)await caches.delete(MEDIA)
  if(last!==employeeId)await device.put(MEDIA_OWNER,new Response(employeeId))
 }catch{/* egal */}
}
self.addEventListener('fetch',e=>{
 const req=e.request,url=new URL(req.url)
 if(isSignedImage(req,url)){e.respondWith(mediaImage(e,req,url));return}
 if(req.method!=='GET'||url.origin!==self.location.origin)return
 if(req.mode==='navigate')e.respondWith(fetch(req).then(async r=>{if(r.ok)try{await (await caches.open(SHELL)).put('/',r.clone())}catch{}return r}).catch(()=>caches.match('/')))
 else if(url.pathname.startsWith('/assets/'))e.respondWith(caches.match(req).then(cached=>cached||fetch(req).then(async r=>{if(r.ok)try{await (await caches.open(SHELL)).put(req,r.clone())}catch{}return r})))
})
self.addEventListener('message',e=>{
 if(e.data?.type==='media-clear'){e.waitUntil(caches.delete(MEDIA).catch(()=>{}));return}
 if(e.data?.type!=='push-identity')return
 const employeeId=typeof e.data.employeeId==='string'?e.data.employeeId:null
 e.waitUntil(mediaOwner(employeeId).then(()=>caches.open(DEVICE)).then(c=>c.put(DEVICE_KEY,new Response(JSON.stringify({employeeId}),{headers:{'Content-Type':'application/json'}}))).then(()=>e.ports?.[0]?.postMessage({ok:true})))
})
function safeUrl(value){try{const u=new URL(value,self.location.origin);return u.origin===self.location.origin?u.href:self.location.origin+'/'}catch{return self.location.origin+'/'}}
self.addEventListener('push',e=>{
 e.waitUntil((async()=>{
  let m={title:'TeamHub',body:'Neue Aktivität im TeamHub.',url:'/',tag:'teamhub'}
  try{m={...m,...e.data.json()}}catch{/* Always show a visible notification, including malformed payloads. */}
  const cached=await caches.open(DEVICE).then(c=>c.match(DEVICE_KEY))
  const bound=cached?await cached.json().catch(()=>({})):{}
  const own=!!m.employeeId&&bound.employeeId===m.employeeId
  // A delayed push after logout/account change must not expose the previous person's text.
  if(!own)m={title:'TeamHub',body:'Neue Aktivität im TeamHub. Öffne die App, um sie anzusehen.',url:'/',tag:'teamhub'}
  await self.registration.showNotification(String(m.title),{body:String(m.body??''),tag:String(m.tag??'teamhub'),icon:'/icon-192.png',badge:'/icon-192.png',data:{url:safeUrl(m.url)}})
  if(own&&Number.isFinite(m.badgeCount)&&'setAppBadge'in navigator)try{if(m.badgeCount>0)await navigator.setAppBadge(m.badgeCount);else await navigator.clearAppBadge()}catch{/* OS owns badge permission. */}
 })())
})
self.addEventListener('notificationclick',e=>{
 e.notification.close()
 const url=safeUrl(e.notification.data?.url||'/')
 e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(async list=>{
  const open=list.find(c=>new URL(c.url).origin===self.location.origin)
  if(open){await open.focus();open.postMessage({type:'open',url});return}
  return self.clients.openWindow(url)
 }))
})
