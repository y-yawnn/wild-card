/* Runs the planner without Claude. It answers the same calls the page makes to Claude (claude.use) from a database in this browser:
   docs   one record per item            pics   pictures
   out    changes not yet sent to the person's own cloud (cloud.js), if they signed in; outpics the same for pictures
   meta   which account this device is linked to and how far it has read
   Without cloud.js nothing is sent anywhere. Google Calendar has no answer here, so it stays off. */
{
const NAME='chief-of-staff',STORES=['docs','pics','out','outpics','meta'];let dbp=null;
const open=()=>dbp||(dbp=new Promise((ok,no)=>{const r=indexedDB.open(NAME,1);r.onupgradeneeded=()=>STORES.forEach(s=>r.result.createObjectStore(s));r.onerror=()=>{dbp=null;no(r.error)};r.onblocked=()=>{dbp=null;no(Error('blocked'))};
  r.onsuccess=()=>{const d=r.result;d.onclose=()=>{dbp=null};d.onversionchange=()=>{d.close();dbp=null};ok(d)}}));
/* one transaction; iOS can drop the connection while the app sleeps, so a failure opens it again and tries once more */
async function tx(stores,mode,work,again=true){try{const d=await open();return await new Promise((ok,no)=>{const t=d.transaction(stores,mode);let out;work(s=>t.objectStore(s),v=>{out=v});t.oncomplete=()=>ok(out);t.onabort=t.onerror=()=>no(t.error||Error('stopped'))})}
  catch(e){if(e?.name==='QuotaExceededError')throw{code:'quota_exceeded'};dbp=null;if(again)return tx(stores,mode,work,false);throw e}}
const pairs=(s,give)=>{const K=s.getAllKeys(),V=s.getAll();V.onsuccess=()=>give(K.result.map((k,i)=>[k,V.result[i]]))};
const clone=x=>JSON.parse(JSON.stringify(x)),tabs='BroadcastChannel'in window?new BroadcastChannel(NAME):null;
let reread=()=>{},wrote=()=>{};const changed=()=>{tabs?.postMessage(1);reread()};
/* save an item, and note the change for the cloud when this device is linked to one */
const write=(id,x,fresh)=>tx(['docs','out','meta'],'readwrite',s=>{const g=s('docs').get(id);g.onsuccess=()=>{s('docs').put(fresh?x:merge(g.result,x),id);
  const m=s('meta').get('link');m.onsuccess=()=>{if(!m.result)return;const o=s('out').get(id);o.onsuccess=()=>s('out').put({n:(o.result?.n||0)+1,p:merge(o.result?.p,x)},id)}}}).then(()=>{tabs?.postMessage(1);wrote()});
const collection=()=>({doc:id=>({set:x=>write(id,clone(x),true),update:x=>write(id,clone(x))}),
  onSnapshot(cb,err){const read=()=>tx(['docs'],'readonly',(s,give)=>pairs(s('docs'),give)).then(L=>cb({metadata:{fromCache:false},docs:L.map(([id,v])=>({id,data:()=>v}))}));reread=()=>read().catch(()=>{});read().catch(err);if(tabs)tabs.onmessage=()=>reread()}});
const ID=/^[\w-]{8,64}$/,url=b=>new Promise((ok,no)=>{const r=new FileReader;r.onload=()=>ok(r.result);r.onerror=no;r.readAsDataURL(b)});
const putPic=(id,b)=>tx(['pics','outpics','meta'],'readwrite',s=>{s('pics').put(b,id);const m=s('meta').get('link');m.onsuccess=()=>{if(m.result)s('outpics').put(1,id)}}).then(()=>wrote());
const assets={async upload(blob,o){const id=ID.test(o?.id||'')?o.id:'pic-'+crypto.randomUUID();await putPic(id,blob);return{id}}};
const getPic=id=>ID.test(id)?tx(['pics'],'readonly',(s,give)=>{const g=s('pics').get(id);g.onsuccess=()=>give(g.result)}):Promise.resolve();
const works=open().then(()=>true,()=>false);
window.claude={use:async n=>n==='user'?{id:async()=>'me'}:!await works?null:n==='db'?{collection}:n==='assets'?assets:null};
const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1;
window.localApp={needsInstall:ios&&!navigator.standalone&&!matchMedia('(display-mode:standalone)').matches,cloud:null,
  db:{tx,pairs,works,changed,getPic,ID,STORES,onwrite:f=>{wrote=f}},
  /* how many pictures there are and their size, as they are in the cloud (cloud.js sends none above 900 KB) */
  picUse:()=>tx(['pics'],'readonly',(s,give)=>{const g=s('pics').getAll();g.onsuccess=()=>give({n:g.result.length,bytes:g.result.reduce((a,b)=>a+Math.min(9e5,b?.size||0),0)})}),
  pic:async id=>{const b=await getPic(id);return b?url(b):null},
  /* copies of TMDB posters that nothing uses any more go away, here and (through outpics) in the cloud */
  tidyPics:()=>tx(['docs','pics','outpics','meta'],'readwrite',s=>{const K=s('pics').getAllKeys(),m=s('meta').get('link');pairs(s('docs'),A=>{const used=new Set(A.filter(([,v])=>!v.gone).map(([,v])=>v.asset));for(const k of K.result)if(String(k).startsWith('tmdb-')&&!used.has(k)){s('pics').delete(k);if(m.result)s('outpics').put(0,k)}})}).then(()=>wrote()).catch(()=>{}),
  async putPics(P){for(const[id,d]of Object.entries(P&&typeof P==='object'?P:{})){const m=ID.test(id)&&/^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/.exec(d);if(!m)continue;await putPic(id,new Blob([Uint8Array.from(atob(m[2]),c=>c.charCodeAt(0))],{type:m[1]}))}},
  /* hand a file to the person: "ok" done, "no" they closed it, "tap" the browser wants a fresh tap first */
  async give(f){if(matchMedia('(pointer:coarse)').matches&&navigator.canShare?.({files:[f]})){try{await navigator.share({files:[f]});return 'ok'}catch(e){return e?.name==='NotAllowedError'?'tap':'no'}}
    const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=f.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),6e4);return 'ok'}};
navigator.storage?.persist?.().catch(()=>{});
/* a new version takes over by itself, but never while something is being written */
if('serviceWorker'in navigator){const sw=navigator.serviceWorker;let had=!!sw.controller,fresh=false,asked=0;
  const busy=()=>document.querySelector('dialog[open]')||[...document.querySelectorAll('input:not([type=checkbox],[type=radio],[type=date]),textarea')].some(e=>e===document.activeElement||(e.id==='t-name'||e.id.startsWith('n-'))&&e.value);
  const swap=()=>{if(fresh&&(document.hidden||!busy())){fresh=false;location.reload()}};
  sw.addEventListener('controllerchange',()=>{if(had){fresh=true;swap()}had=true});
  const look=()=>{if(Date.now()-asked<6e4)return;asked=Date.now();sw.register('sw.js').then(r=>r.update()).catch(()=>{})};
  addEventListener('load',look);/* a window left open on a computer is never hidden, so also look when it is used again, and now and then */addEventListener('focus',look);setInterval(look,9e5);document.addEventListener('visibilitychange',()=>{if(!document.hidden)look();swap()});document.addEventListener('focusout',()=>setTimeout(swap,800))}
}
