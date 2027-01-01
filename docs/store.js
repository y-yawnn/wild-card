/* One small document per task, goal, note and so on, kept in the viewer's own private part of the planner's database.
   Ids: t- task, m- monthly goal, y- yearly goal, n- note (with crs: it belongs to a course, for a class day, a week or as a notebook page), w- top three of a week (the Monday in it, whichever day weeks start on), a- a suggestion waiting in Needs You,
   e- event kept only here, v- vision board tile, r- a series watched, z- a night's sleep (the morning it ended), p- a nap, d- the mood of a day, i- an anime, g- a game, b- a webtoon, l- time played or read on one day, h- a book, q- a line kept from a book, x- money in or out, o- a bill that comes back, j- a savings jar, f- a workout, u- cycle, health, meals and thanks (the word after u- says which), and with the same letter u-foc- focus time, u-big- a day to count down to, u-wish- a wish, u-jok- a card that was turned over, u-trm- a university term, u-crs- a course, u-abs- a class that was missed, late or cancelled (course, day, time), u-pic- a picture inside a course note, u-app- an internship application, u-stu- a study plan for an exam, c- a challenge with its kept days, k- the card drawn on a day, s- settings (s-uni holds credits, goal, grade cutoffs and days without study, s-cal remembers which reminders are in Google Calendar, s-start holds the unfinished answers of the year setup). "gone" marks something deleted, so that it can be undone. */
const docs={};
const isObj=v=>v&&typeof v==='object'&&!Array.isArray(v);
const merge=(a,b)=>{const o={...(isObj(a)?a:{})};for(const k of Object.keys(b||{}))o[k]=isObj(b[k])?merge(o[k],b[k]):b[k];return o};
const Store={mode:'wait',onchange(){},onstatus(){}};
{
const queue={},busy={},remote={},LS='chief-of-staff';
let col=null,tries=0,late=false,problem='';
const status=()=>{const n=Object.keys(queue).length+Object.keys(busy).length,m=Store.mode;
  Store.onstatus(m==='local'?(problem||'Saved in this browser only'):m==='dead'?'Lost the connection to your planner. Copy anything new, then reload.':m==='wait'?(late?'Your planner isn’t answering yet. New entries wait here until it does.':'Opening your planner'):problem||(n?'Saving':'All saved'))};
Store.save=(id,patch)=>{docs[id]=merge(docs[id],patch);queue[id]=merge(queue[id],patch);pump(id);Store.onchange()};
async function pump(id){
  if(Store.mode==='local'){try{localStorage.setItem(LS,JSON.stringify(docs));problem=''}catch{problem='This browser won’t keep your entries after you close the page.'}delete queue[id];return status()}
  if(Store.mode!=='db'||busy[id]||!queue[id])return status();
  const p=busy[id]=queue[id];delete queue[id];status();
  try{await(remote[id]?col.doc(id).update(p):col.doc(id).set(docs[id]));remote[id]=true;tries=0;problem='';delete busy[id]}
  catch(e){delete busy[id];queue[id]=merge(p,queue[id]);
    if(e?.code==='invalid_argument'&&remote[id]&&tries<2){tries++;remote[id]=false;return pump(id)}
    if(['unavailable','resource_exhausted'].includes(e?.code)&&tries<6){setTimeout(()=>pump(id),1500*2**tries+++Math.random()*800);return status()}
    problem=e?.code==='quota_exceeded'?'Not saved: the planner is full.':'Not saved. Your next change will try again.';return status()}
  status();const k=Object.keys(queue).find(k=>!busy[k]);if(k)pump(k)}
function local(){Store.mode='local';try{const s=JSON.parse(localStorage.getItem(LS)||'{}');for(const k in s)docs[k]=merge(s[k],queue[k])}catch{}
  for(const k of Object.keys(queue))pump(k);status();Store.onchange()}
Store.connect=async()=>{
  if(!window.claude?.use)return local();
  const timer=setTimeout(()=>{late=true;status()},10000);let db=null,id=null;
  try{const u=await window.claude.use('user');id=u?await u.id():null;db=id?await window.claude.use('db'):null}catch{}
  if(!db||!id){clearTimeout(timer);return local()}
  col=db.collection('data/users/'+id);
  col.onSnapshot(s=>{
    const sure=!s.metadata.fromCache,seen={};
    for(const d of s.docs){seen[d.id]=1;docs[d.id]=merge(merge(d.data(),busy[d.id]),queue[d.id]);if(sure)remote[d.id]=true}
    if(sure){for(const k of Object.keys(docs))if(!seen[k]&&!queue[k]&&!busy[k]){delete docs[k];delete remote[k]}
      clearTimeout(timer);late=false;if(Store.mode==='wait'){Store.mode='db';for(const k of Object.keys(queue))pump(k)}}
    status();Store.onchange()
  },()=>{clearTimeout(timer);Store.mode='dead';status()})};
}
