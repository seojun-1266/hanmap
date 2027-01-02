// 오프라인에서도 앱을 연다. 온라인이면 항상 새 파일을 먼저 받고(예전 규칙이 남지 않게), 4초 안에 못 받거나 끊겨 있으면 마지막으로 받은 것을 보여 준다.
// 저장본을 보여 줬으면 화면에 알리고, 그 뒤에 새 버전을 받았으면 그것도 알린다. 브라우저의 자체 저장(HTTP 캐시)은 서버에 다시 물어본 뒤에만 쓴다(cache:'no-cache').
// 학교 일정 구독 파일(.ics)은 저장하지 않는다: 캘린더 앱이 늘 새 파일을 받아야 한다. 학생이 입력한 자료는 여기서 다루지 않는다(브라우저 저장소에만 있다).
// 저장 이름에 이 앱의 주소(폴더)를 넣는다: 같은 도메인의 다른 폴더에 올린 앱이 서로의 저장본을 지우지 않는다.
const PREFIX='hanmap:'+new URL('./',self.location.href).pathname+':',CACHE=PREFIX+'92128e48fc40',PAGE='./',FILES=['manifest.webmanifest','icon-192.png','icon-512.png','apple-touch-icon.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>Promise.all([c.add(new Request(PAGE,{cache:'reload'})),...FILES.map(f=>c.add(f).catch(()=>{}))])).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
const served=new Map(); // 저장본을 보여 준 화면 → {why, newer}
const tell=async(id,s)=>{if(!id)return;served.set(id,s);if(served.size>30)served.delete(served.keys().next().value);(await self.clients.get(id))?.postMessage({hanmap:s});};
self.addEventListener('message',e=>{if(e.data==='hanmap-state')e.source?.postMessage({hanmap:served.get(e.source.id)||null});});
async function page(e){
  const c=await caches.open(CACHE),saved=await c.match(PAGE),old=saved?.clone(),id=e.resultingClientId;let why=null;
  const net=fetch(e.request.url,{cache:'no-cache',credentials:'same-origin'}).then(async r=>{
    if(!r.ok)return r;
    if(r.redirected)r=new Response(await r.blob(),{status:r.status,headers:r.headers}); // 넘겨받은 응답은 화면 이동에 그대로 쓸 수 없다
    const copy=r.clone(),text=why?await r.clone().text():null;await c.put(PAGE,copy);
    if(why&&text!==await old.text())await tell(id,{why,newer:true});
    return r;});
  e.waitUntil(net.catch(()=>{}));if(!saved)return net;
  const use=w=>{why=w;e.waitUntil(tell(id,{why:w,newer:false}));return saved;};
  let timer;const slow=new Promise(r=>{timer=setTimeout(()=>r(null),4000);});
  try{const r=await Promise.race([net,slow]);if(!r)return use('slow');return r.ok?r:use('error');}catch{return use('off');}finally{clearTimeout(timer);}
}
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url),base=new URL('./',self.location.href);if(e.request.method!=='GET'||u.origin!==base.origin)return;
  const name=u.pathname.startsWith(base.pathname)?u.pathname.slice(base.pathname.length):null;
  if(e.request.mode==='navigate'&&(name===''||name==='index.html'))e.respondWith(page(e));
  else if(FILES.includes(name))e.respondWith(fetch(e.request).catch(async()=>(await caches.open(CACHE)).match(e.request)).then(r=>r||Response.error()));
});
