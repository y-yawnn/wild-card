/* Languages. The planner is written in English; WORDS holds every other language, keyed by the English text with each number,
   date or word of the person's own replaced by {}. Text the person wrote is fenced off by esc() or mk(), so it is never translated.
   To add a language: copy WORDS.th, translate the right-hand side, and give it a name in LANGS. */
const LANGS={en:'English',th:'ไทย'},WORDS={};
let LANG='en';try{const l=localStorage.getItem('cos-lang');if(LANGS[l])LANG=l;else if(window.localApp&&/^th/i.test(navigator.language))LANG='th'}catch{}
const unmark=s=>String(s??'').replace(/[\uE000\uE001]/g,'');
const mk=s=>'\uE000'+unmark(s)+'\uE001';
const esc=s=>mk(unmark(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])));
const MISSED=new Set;
/* the translated pattern with its blanks numbered from o; falls back to translating each part of a list on its own */
function pattern(k,o){
  const t=WORDS[LANG]?.[k];
  if(t!=null){let i=0;return t.replace(/\{(\d*)\}/g,(_,n)=>`{${o+(n===''?i++:+n)}}`)}
  if(!/[A-Za-z]/.test(k)){let i=0;return k.replace(/\{\}/g,()=>`{${o+i++}}`)}
  const e=k.match(/^(.+[^.])([.,:;])$/);if(e)return pattern(e[1],o)+(LANG==='th'&&e[2]==='.'?'':e[2]);
  for(const s of['. ',', ',': '])if(k.includes(s))return k.split(s).map(p=>{const r=pattern(p,o);o+=(p.match(/\{\}/g)||[]).length;return r}).join(s==='. '&&LANG==='th'?' ':s);
  MISSED.add(k);let i=0;return k.replace(/\{\}/g,()=>`{${o+i++}}`)}
/* translate one piece of plain text */
function tx(s){s=String(s??'');if(LANG==='en'||!/[A-Za-z]/.test(s))return unmark(s);
  const v=[],k=s.replace(/\uE000([^\uE001]*)\uE001|\d[\d.,:]*\d|\d/g,(m,u)=>{v.push(u===undefined?m:u);return '{}'}),a=k.match(/^\s*/)[0],z=k.match(/\s*$/)[0],c=k.trim().replace(/\s+/g,' ');
  return c?a+pattern(c,0).replace(/\{(\d+)\}/g,(_,i)=>v[i]??'')+z:unmark(s)}
/* translate the words in a piece of HTML and leave its tags alone */
const tr=h=>h.replace(/<[^>]*>|[^<]+/g,p=>p[0]!=='<'?tx(p):unmark(/ (aria-label|placeholder|title|alt)="/.test(p)?p.replace(/( (?:aria-label|placeholder|title|alt)=")([^"]*)"/g,(_,a,t)=>a+tx(t)+'"'):p));
/* the words already in the page when it loads */
const STILL=[];
{const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);while(w.nextNode()){const n=w.currentNode;if(/[A-Za-z]/.test(n.data)&&!/SCRIPT|STYLE/.test(n.parentNode.tagName)&&!n.parentNode.closest('.logo,#status'))STILL.push([n,n.data])}
for(const e of document.body.querySelectorAll('[placeholder],[aria-label]'))for(const a of['placeholder','aria-label'])if(e.hasAttribute(a))STILL.push([e,e.getAttribute(a),a])}
function setLang(l){LANG=LANGS[l]?l:'en';document.documentElement.lang=LANG;try{localStorage.setItem('cos-lang',LANG)}catch{}for(const[n,t,a]of STILL)a?n.setAttribute(a,tx(t)):n.data=tx(t)}
const DAYS={th:['อาทิตย์','จันทร์','อังคาร','พุธ','พฤหัสบดี','ศุกร์','เสาร์']},DAYS3={th:['อา.','จ.','อ.','พ.','พฤ.','ศ.','ส.']},MONTHS={th:'มกราคม กุมภาพันธ์ มีนาคม เมษายน พฤษภาคม มิถุนายน กรกฎาคม สิงหาคม กันยายน ตุลาคม พฤศจิกายน ธันวาคม'.split(' ')},MONTHS3={th:'ม.ค. ก.พ. มี.ค. เม.ย. พ.ค. มิ.ย. ก.ค. ส.ค. ก.ย. ต.ค. พ.ย. ธ.ค.'.split(' ')};
