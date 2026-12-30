/* Keeps the planner the same on every device through the person's own Firebase project. The device stays the main copy: changes wait in "out"
   until they are sent, and each round first sends, then reads only what changed since last time.
   In Firestore: users/<uid>/docs/<id> = {d: the item, u: when the server saved it}, users/<uid>/pics/<id> = {b: bytes, t: type}. */
import{initializeApp}from'firebase/app';
import{initializeAuth,indexedDBLocalPersistence,onAuthStateChanged,signInWithEmailAndPassword,sendPasswordResetEmail,signOut,connectAuthEmulator}from'firebase/auth';
import{getFirestore,doc,collection,query,where,orderBy,limit,startAfter,getDocs,getDoc,setDoc,deleteDoc,writeBatch,serverTimestamp,Bytes,Timestamp,connectFirestoreEmulator}from'firebase/firestore/lite';
import cfg from'./cloud-config.json';
const{tx,pairs,works,changed,getPic,ID,STORES,onwrite}=localApp.db;
const app=initializeApp(cfg.firebase),auth=initializeAuth(app,{persistence:indexedDBLocalPersistence}),fs=getFirestore(app);
if(cfg.emulator){connectAuthEmulator(auth,`http://${cfg.emulator}:9099`,{disableWarnings:true});connectFirestoreEmulator(fs,cfg.emulator,8080)}
const S={state:'start',email:'',left:0,at:0,error:''};let user=null,link=null,going=null,again=false,timer=0,wait=0,tell=()=>{},last='';
const say=()=>{const k=JSON.stringify(S);if(k!==last){last=k;tell()}};
const meta=v=>v===undefined?tx(['meta'],'readonly',(s,g)=>{const r=s('meta').get('link');r.onsuccess=()=>g(r.result)}):tx(['meta'],'readwrite',s=>s('meta').put(v,'link'));
const at=(kind,id)=>doc(fs,'users',user.uid,kind,id),okId=k=>/^[a-z]-[\w-]{1,60}$/.test(k);
const tidy=o=>{const r={};for(const[k,v]of Object.entries(o||{})){if(isObj(v)){const t=tidy(v);if(Object.keys(t).length)r[k]=t}else if(v!==undefined)r[k]=v}return r};

/* everything saved after "from", in the order the server saved it */
async function* newer(from){let end=null;for(;;){const s=await getDocs(query(collection(fs,'users',user.uid,'docs'),where('u','>',from),orderBy('u'),...(end?[startAfter(end)]:[]),limit(400)));yield s.docs.filter(d=>okId(d.id)&&isObj(d.get('d')));if(s.size<400)return;end=s.docs.at(-1)}}
const same=(a,b)=>{const f=x=>isObj(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,f(x[k])])):Array.isArray(x)?x.map(f):x;return JSON.stringify(f(a))===JSON.stringify(f(b))};
const stamp=u=>[u.seconds,u.nanoseconds];

/* first time on this device: the cloud wins where both have the same item, and anything only on the device goes up */
async function join(){let L=[],to=[0,0];for await(const D of newer(new Timestamp(0,0)))for(const d of D){L.push([d.id,d.get('d')]);to=stamp(d.get('u'))}
  const has=new Set(L.map(x=>x[0]));
  await tx(['docs','out','pics','outpics','meta'],'readwrite',s=>{s('out').clear();pairs(s('docs'),A=>{for(const[id,v]of A)if(!has.has(id)&&okId(id))s('out').put({n:1,p:v},id);for(const[id,v]of L)s('docs').put(v,id)});
    const K=s('pics').getAllKeys();K.onsuccess=()=>K.result.forEach(k=>s('outpics').put(1,k));link={uid:user.uid,email:user.email,to};s('meta').put(link,'link')});changed()}

async function small(b){for(const[side,q]of[[1400,.8],[1100,.72],[800,.65]]){if(b.size<9e5)return b;const i=await createImageBitmap(b),k=Math.min(1,side/Math.max(i.width,i.height)),c=document.createElement('canvas');c.width=Math.round(i.width*k);c.height=Math.round(i.height*k);c.getContext('2d').drawImage(i,0,0,c.width,c.height);b=await new Promise(r=>c.toBlob(r,'image/jpeg',q))}return b}
async function send(){
  for(const id of await tx(['outpics'],'readonly',(s,g)=>{const r=s('outpics').getAllKeys();r.onsuccess=()=>g(r.result)})){const b=await getPic(id);if(b){const p=await small(b);await setDoc(at('pics',id),{b:Bytes.fromUint8Array(new Uint8Array(await p.arrayBuffer())),t:p.type||'image/jpeg'})}else if(String(id).startsWith('tmdb-'))await deleteDoc(at('pics',id));await tx(['outpics'],'readwrite',s=>s('outpics').delete(id))}
  for(;;){const O=(await tx(['out'],'readonly',(s,g)=>pairs(s('out'),g))).slice(0,100);if(!O.length)return;const w=writeBatch(fs);
    for(const[id,o]of O)w.set(at('docs',id),{d:tidy(o.p),u:serverTimestamp()},{merge:true});await w.commit();
    /* a change made while this was on its way stays in line */
    await tx(['out'],'readwrite',s=>{for(const[id,o]of O){const g=s('out').get(id);g.onsuccess=()=>{if(g.result?.n===o.n)s('out').delete(id)}}});await count()}}
async function read(){let to=link.to,hit=false;const[a,b]=to;
  for await(const D of newer(new Timestamp(Math.max(0,a-60),b))){if(!D.length)continue;to=stamp(D.at(-1).get('u'));
    await tx(['docs','out'],'readwrite',s=>{for(const d of D){const v=d.get('d'),o=s('out').get(d.id);o.onsuccess=()=>{const n=o.result?merge(v,o.result.p):v,g=s('docs').get(d.id);g.onsuccess=()=>{if(!same(g.result,n)){hit=true;s('docs').put(n,d.id)}}}}})}
  if(to[0]!==a||to[1]!==b){link={...link,to};await meta(link)}if(hit)changed()}
const missed=new Set;
async function pictures(){const N=await tx(['docs','pics'],'readonly',(s,g)=>{const K=s('pics').getAllKeys();K.onsuccess=()=>{const h=new Set(K.result);pairs(s('docs'),A=>g([...new Set(A.filter(([,v])=>!v.gone&&ID.test(v.asset||'')&&!h.has(v.asset)&&!missed.has(v.asset)).map(([,v])=>v.asset))]))}});
  for(const id of N){const d=await getDoc(at('pics',id));if(!d.exists()){missed.add(id);continue}await tx(['pics'],'readwrite',s=>s('pics').put(new Blob([d.get('b').toUint8Array()],{type:/^image\/(jpeg|png|webp|gif)$/.test(d.get('t'))?d.get('t'):'image/jpeg'}),id));
    for(const i of document.querySelectorAll(`img[src$="_blob/${id}"]`))i.src=i.getAttribute('src')+'?again'}}
const count=async()=>{S.left=link?await tx(['out','outpics'],'readonly',(s,g)=>{const a=s('out').count(),b=s('outpics').count();b.onsuccess=()=>g(a.result+b.result)}):0;say()};

/* one round at a time, also across tabs */
async function round(){
  if(!user)return;if(link&&link.uid!==user.uid){S.state='other';return say()}
  if(!navigator.onLine){S.state='offline';return count()}
  S.state='busy';S.error='';await count();
  try{if(!link)await join();await send();await read();S.state='ok';S.at=Date.now();wait=0;await count();await pictures()}
  catch(e){const c=String(e?.code||'');S.state=/unavailable|network|deadline|cancelled/.test(c)||e?.name==='TypeError'?'offline':'error';
    S.error=/exhausted|quota/.test(c)?'full':/denied|unauth|token|user-disabled|user-not-found/.test(c)?'denied':S.state==='error'?'other':'';wait=Math.min(600,Math.max(20,wait*2));if(S.error==='other')console.warn('sync',c||e?.message);await count()}
}
function sync(){if(going){again=true;return going}again=false;clearTimeout(timer);
  going=(navigator.locks?navigator.locks.request('planner-sync',async()=>{link=await meta();await round()}):round()).catch(()=>{}).then(()=>{going=null;if(!user)return;clearTimeout(timer);timer=setTimeout(()=>{if(!document.hidden)sync()},again&&!wait?300:(wait||20)*1000)});return going}
onwrite(()=>{if(!user||!link)return;clearTimeout(timer);timer=setTimeout(sync,wait?wait*1000:1200);count()});
document.addEventListener('visibilitychange',()=>{if(!user)return;if(!document.hidden)wait=0;sync()});addEventListener('online',()=>{wait=0;if(user)sync()});addEventListener('offline',()=>{if(user){S.state='offline';count()}});

const SAY={'auth/invalid-credential':'The email or password isn’t right.','auth/wrong-password':'The email or password isn’t right.','auth/user-not-found':'The email or password isn’t right.','auth/invalid-email':'That doesn’t look like an email.','auth/too-many-requests':'Too many tries. Wait a few minutes.','auth/network-request-failed':'No internet. Try again when you’re online.','auth/user-disabled':'This account is turned off in Firebase.'};
const why=e=>SAY[e?.code]||'That didn’t work. Try again.';
localApp.cloud={S,onchange:f=>{tell=f},sync:()=>{wait=0;return sync()},
  async signIn(email,pw){const L=await meta();if(L&&L.email&&L.email.toLowerCase()!==email.toLowerCase())return 'This device holds the planner of another account. Sign out first.';
    try{await signInWithEmailAndPassword(auth,email,pw);return ''}catch(e){return why(e)}},
  async forgot(email){try{await sendPasswordResetEmail(auth,email);return ''}catch(e){return why(e)}},
  /* the planner is in the cloud, so leaving takes it off this device; "force" also drops what was never sent */
  async leave(force){if(user&&!force){wait=0;await sync();await sync()}link=await meta();await count();if(link&&S.left&&!force)return S.left;user=null;clearTimeout(timer);await going;await signOut(auth).catch(()=>{});await tx(STORES,'readwrite',s=>STORES.forEach(n=>s(n).clear()));try{localStorage.removeItem('cos-lang')}catch{}location.reload();return 0}};
works.then(async w=>{if(!w)return;link=await meta();S.email=link?.email||'';onAuthStateChanged(auth,u=>{user=u;if(u){S.email=u.email||'';sync()}else{S.state=link?'again':'out';count()}})});
