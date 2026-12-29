{
const root=SHELL.tool('documents'),host=root.host;
const $=i=>root.getElementById(i);
const CDN=new URL('',location.href).href;
const ls={get(k){try{return localStorage.getItem(k)}catch{return null}},set(k,v){try{localStorage.setItem(k,v)}catch{}}};
let prefs={rate:1,size:30,v:1,fond:'noir',voice:''};
try{Object.assign(prefs,JSON.parse(ls.get('prefs')||'{}'))}catch{}
if(prefs.v<2){prefs.size=Math.min(72,prefs.size+8);prefs.v=2;ls.set('prefs',JSON.stringify(prefs))} // texte agrandi de deux crans

/* ---------- Mémoire de l'appareil (IndexedDB) ---------- */
const mem={meta:new Map(),text:new Map()};
let idbOK=true;
const idb=new Promise(r=>{try{
  const q=indexedDB.open('lecteur-pdf',1);
  q.onupgradeneeded=()=>{q.result.createObjectStore('meta');q.result.createObjectStore('text')};
  setTimeout(()=>r(null),4000);q.onsuccess=()=>r(q.result);q.onerror=q.onblocked=()=>{idbOK=false;r(null)};
}catch{idbOK=false;r(null)}});
async function store(s,mode,f){const d=await idb;if(!d)return;
  return new Promise((r,j)=>{const t=d.transaction(s,mode),q=f(t.objectStore(s));t.oncomplete=()=>r(q.result);t.onerror=t.onabort=()=>j(t.error)})}
async function put(s,k,v){mem[s].set(k,v);try{await store(s,'readwrite',o=>o.put(v,k))}catch{idbOK=false;syncNote()}}
async function del(s,k){mem[s].delete(k);try{await store(s,'readwrite',o=>o.delete(k))}catch{}}
async function getText(k){if(mem.text.has(k))return mem.text.get(k);try{return await store('text','readonly',o=>o.get(k))}catch{}}

/* ---------- Synchronisation iPhone / iPad ---------- */
const books=mem.meta;
let cloud=null,cloudState='wait',cur=null;
const slim=b=>({id:b.id,name:b.name,pos:b.pos,at:b.at,n:b.n,page:b.page,pages:b.pages,added:b.added,lang:b.lang,chunks:b.chunks});
const locks={};
const queue=(id,f)=>locks[id]=(locks[id]||Promise.resolve()).then(f,f);
function syncNote(){
  $('sync').textContent=cloudState==='ok'?"Vos PDF et l'endroit où vous vous arrêtez sont gardés, et se retrouvent sur l'iPhone comme sur l'iPad avec le même compte Claude."
   :cloudState==='full'?"La mémoire partagée est pleine : les nouveaux PDF restent sur cet appareil seulement. Supprimez d'anciens PDF pour faire de la place."
   :idbOK?"Vos PDF et l'endroit où vous vous arrêtez sont gardés sur cet appareil."
   :"Attention : cet appareil refuse de garder les PDF. Ils seront perdus en fermant la page.";
}
function cloudFail(e){if(e?.code==='quota_exceeded')cloudState='full';else if(e?.code!=='unavailable'&&e?.code!=='resource_exhausted')cloudState='local';syncNote()}
async function upload(b){ if(!cloud||b.cloud||b.up)return;b.up=1;
  try{const pages=await getText(b.id);if(!pages)return;
    const s=JSON.stringify(pages),N=80000,k=Math.ceil(s.length/N);
    for(let i=0;i<k;i++)await cloud.text.doc(b.id+'-'+i).set({s:s.slice(i*N,i*N+N)});
    if(!books.has(b.id)){for(let i=0;i<k;i++)cloud.text.doc(b.id+'-'+i).delete().catch(()=>{});return}
    b.chunks=k;await cloud.books.doc(b.id).set(slim(b));b.cloud=true;b.dirty=false;await saveLocal(b);
  }catch(e){cloudFail(e)}finally{b.up=0}
}
async function download(b){
  const parts=await Promise.all(Array.from({length:b.chunks||0},(_,i)=>cloud.text.doc(b.id+'-'+i).get()));
  if(!parts.length||parts.some(p=>!p.exists))return;
  const pages=JSON.parse(parts.map(p=>p.data().s).join(''));await put('text',b.id,pages);return pages;
}
const saveLocal=b=>{const c={...slim(b),cloud:!!b.cloud,dirty:!!b.dirty};return store('meta','readwrite',o=>o.put(c,b.id)).catch(()=>{idbOK=false;syncNote()})};
function pushPos(b){ if(!b||!cloud||!b.cloud||!b.dirty)return;
  queue(b.id,async()=>{if(!b.dirty||!books.has(b.id))return;b.dirty=false;
    try{await cloud.books.doc(b.id).update({pos:b.pos,at:b.at,page:b.page})}catch(e){b.dirty=true;cloudFail(e)}})}
async function connect(){
  if(!window.claude?.use)return;
  try{
    const [db,user]=await Promise.all([claude.use('db'),claude.use('user')]);
    const id=await user?.id();if(!db||!id)return;
    const root='data/users/'+id+'/lists/',canWrite=(await user.can('data.write'))!==false;
    cloud={books:db.collection(root+'books'),text:db.collection(root+'text')};
    cloud.books.onSnapshot(s=>{
      const seen=new Set();
      for(const d of s.docs){const r=d.data();if(!r||!r.name)continue;seen.add(d.id);
        const b=books.get(d.id);
        if(!b){if(!gone.has(d.id)){const n={...r,id:d.id,cloud:true};books.set(n.id,n);saveLocal(n)}continue}
        b.cloud=true;b.chunks=r.chunks;
        if(r.at>b.at&&!(cur===b&&playing)){b.pos=r.pos;b.at=r.at;b.page=r.page;b.dirty=false;saveLocal(b);if(cur===b&&S.length)show()}
      }
      if(!s.metadata.fromCache){
        if(cloudState==='wait')cloudState=(canWrite)?'ok':'local';
        for(const b of [...books.values()]){
          if(b.cloud&&!seen.has(b.id)&&b!==cur&&!b.up){books.delete(b.id);del('meta',b.id);del('text',b.id)}
          else if(!b.cloud)upload(b); else pushPos(b);
        }
        syncNote();
      }
      draw();
    },()=>{cloud=null;cloudState='off';syncNote()});
  }catch{}
}
const gone=new Set();

/* ---------- Lecture du PDF ---------- */
const STOP={fr:'le la les des est une dans que pour qui sur avec pas vous nous',en:'the and of to is that for with you this are was',nl:'de het een van en dat niet zijn voor met op',de:'der die das und ist nicht mit den ein für auf',es:'el los las una que por con para es del como',it:'il di che per una con del sono gli non della',pt:'o os que uma para com não do da em como'};
function language(t){const w=t.toLowerCase().slice(0,30000).split(/[^\p{L}]+/u),c={};
  for(const k in STOP){const s=new Set(STOP[k].split(' '));c[k]=w.filter(x=>s.has(x)).length}
  return Object.keys(c).reduce((a,b)=>c[b]>c[a]?b:a,'fr')}
const ABB=/(?:^|[\s(«"'’])(?:M|MM|Mme|Mlle|Dr|Pr|Me|St|Ste|art|al|p|pp|n|no|cf|ex|fig|vol|chap|éd|env|tél|av|bd|etc|Mr|Mrs|Ms|vs|[A-ZÀ-Ý])\.$/u;
function sentences(par){
  const out=[];let a=0;const re=/[.!?…]+(?:\s?»|["”’)\]])*(?=\s)/gu;let m;
  while(m=re.exec(par)){const e=m.index+m[0].length,s=par.slice(a,e);
    if(m[0]==='.'&&ABB.test(s))continue;
    const next=par.slice(e).trimStart()[0]||'';
    if(/\p{Ll}/u.test(next))continue;
    out.push(s.trim());a=e}
  if(par.slice(a).trim())out.push(par.slice(a).trim());
  return out.flatMap(s=>{const r=[];
    while(s.length>300){let c=-1;for(const x of ['; ',': ',', ',' ']){c=s.lastIndexOf(x,260);if(c>80)break}
      if(c<=0)c=259;r.push(s.slice(0,c+1).trim());s=s.slice(c+1).trim()}
    if(s)r.push(s);return r});
}
function toLines(items){
  const L=[];let l=null;
  for(const it of items){ if(it.str===undefined)continue;
    const h=Math.abs(it.transform[3])||Math.abs(it.transform[1])||it.height||10,x=it.transform[4],y=it.transform[5];
    if(!it.str){if(it.hasEOL)l=null;continue}
    if(l&&Math.abs(y-l.y)<Math.max(h,l.h)*.5&&x>=l.end-h*2){
      if(x-l.end>h*.15&&!/\s$/.test(l.t)&&!/^\s/.test(it.str))l.t+=' ';
      l.t+=it.str;l.end=x+it.width;if(it.str.trim())l.h=Math.max(l.h,h)
    }else if(it.str.trim())L.push(l={t:it.str,x,y,h,end:x+it.width});
    if(it.hasEOL)l=null;
  }
  for(const l of L)l.t=l.t.replace(/\s+/g,' ').trim();
  return L.filter(l=>l.t);
}
function clean(all){ // enlève en-têtes, pieds et numéros de page
  const key=t=>t.replace(/\d+/g,'#').toLowerCase(),cnt={};
  const edge=(L,i)=>i<2||i>=L.length-2;
  all.forEach(L=>new Set(L.filter((_,i)=>edge(L,i)).map(l=>key(l.t))).forEach(k=>cnt[k]=(cnt[k]||0)+1));
  const lim=Math.max(3,all.length*.4);
  return all.map(L=>L.filter((l,i)=>!(edge(L,i)&&(cnt[key(l.t)]>=lim||/^(page\s*)?[-–—\s]*\d{1,4}[-–—\s]*((\/|sur|of)\s*\d+)?$/i.test(l.t)))));
}
function paragraphs(L){
  const P=[];let p='',prev=null;
  for(const l of L){
    const gap=prev?prev.y-l.y:0,end=/[.!?:…»"]$/.test(p);
    const brk=prev&&(Math.abs(l.h-prev.h)>Math.max(l.h,prev.h)*.15||gap>Math.max(l.h,prev.h)*1.9||(gap<0&&end)||/^([•●▪◦‣–—*-]\s|\d{1,2}[.)]\s)/.test(l.t)||(end&&l.x-prev.x>l.h*.8));
    if(brk){P.push(p);p=''}
    if(!p)p=l.t;
    else if(/\p{L}[-\u00ad]$/u.test(p)&&/^\p{Ll}/u.test(l.t))p=p.replace(/[-\u00ad]$/,'')+l.t;
    else p+=' '+l.t;
    prev=l;
  }
  if(p)P.push(p);return P.map(x=>x.replace(/\u00ad/g,''));
}
const cut=P=>P.flatMap(p=>sentences(p).map((s,i)=>i?s:'\n'+s));
function join(pages){ // phrase à cheval sur deux pages
  let last=null;
  for(const p of pages){
    if(last&&p.length){const z=last[last.length-1],a=p[0].trim();
      if(z&&!/[.!?…:;»"”)]$/.test(z)&&/^\p{Ll}/u.test(a)&&z.length+a.length<600&&p.length>1){last[last.length-1]=z+' '+a;p.shift();if(p[0][0]!=='\n')p[0]='\n'+p[0]}}
    if(p.length)last=p;
  }return pages}

let stopImport=false;
function msg(t){$('msg').hidden=!t;$('msg').textContent=t||''}
function ask(title,text,yes,no){return new Promise(r=>{$('ha').textContent=title;$('askt').textContent=text;$('yes').textContent=yes;$('no').textContent=no;
  const d=$('dask');let v=false;$('yes').onclick=()=>{v=true;d.close()};$('no').onclick=()=>d.close();d.onclose=()=>r(v);d.showModal()})}

let zipLib,pdfLib;
const pdfTool=()=>window.pdfjsLib?Promise.resolve():pdfLib||=new Promise((r,j)=>{const e=document.createElement('script');e.src=CDN+'pdf.min.js';e.onload=r;e.onerror=()=>{pdfLib=null;j()};document.head.append(e)});
const zip=()=>zipLib||=new Promise((r,j)=>{const e=document.createElement('script');e.src=CDN+'jszip.min.js';e.onload=r;e.onerror=()=>{zipLib=null;j(new Error("L'outil de lecture des livres n'a pas pu se charger. Vérifiez la connexion internet."))};document.head.append(e)});
const PROT="Ce livre est protégé par l'éditeur : je ne peux pas l'ouvrir. L'iPhone peut le lire lui-même, voyez l'aide « Mettre en lecture un document de l'app Livres ».";
async function importEpub(file){
  msg('Ouverture de '+file.name+'…');await zip();
  let z;try{z=await JSZip.loadAsync(file)}catch{throw new Error("Ce livre n'a pas pu être ouvert.")}
  const names=Object.keys(z.files),xml=async(n,t='application/xml')=>{const f=z.file(n);return f&&new DOMParser().parseFromString(await f.async('string'),t)};
  const tag=(d,n)=>d?[...d.getElementsByTagNameNS('*',n)]:[];
  const opfn=tag(await xml('META-INF/container.xml'),'rootfile')[0]?.getAttribute('full-path')||names.find(n=>/\.opf$/i.test(n));
  const enc=tag(await xml('META-INF/encryption.xml'),'CipherReference').map(e=>e.getAttribute('URI')||'');
  if(enc.some(u=>/\.x?html?$/i.test(u))||names.some(n=>/META-INF\/(sinf\.xml|rights\.xml|license\.lcpl)$/i.test(n)))throw new Error(PROT);
  const opf=opfn&&await xml(opfn);if(!opf)throw new Error("Ce fichier ne ressemble pas à un livre EPUB.");
  const dir=opfn.includes('/')?opfn.slice(0,opfn.lastIndexOf('/')+1):'',path=h=>decodeURIComponent(new URL(h.split('#')[0],'http://x/'+encodeURI(dir)).pathname.slice(1));
  const man=new Map(tag(opf,'item').map(i=>[i.getAttribute('id'),i]));
  const B='p,h1,h2,h3,h4,h5,h6,li,blockquote,dd,dt,td,th,div,section,article,figcaption,pre,body',pages=[];
  let page=[],n=0;const close=()=>{if(page.length)pages.push(page);page=[];n=0};
  for(const ref of tag(opf,'itemref')){
    if(stopImport)return null;
    const it=man.get(ref.getAttribute('idref'));if(!it||ref.getAttribute('linear')==='no'||/\bnav\b/.test(it.getAttribute('properties')||''))continue;
    let d=await xml(path(it.getAttribute('href')||''),'text/html');if(!d?.body)continue;
    d.querySelectorAll('script,style,svg,rt,rp').forEach(e=>e.remove());d.querySelectorAll('br').forEach(e=>e.replaceWith(' '));
    close();const parts=[];let buf='';const flush=()=>{const t=buf.replace(/[\s\u00ad]+/g,m=>/\s/.test(m)?' ':'').trim();if(t)parts.push(t);buf=''};
    (function walk(e){for(const c of e.childNodes){if(c.nodeType===3)buf+=c.data;else if(c.nodeType===1){const b=c.matches(B);if(b)flush();walk(c);if(b)flush()}}})(d.body);flush();
    for(const t of parts){const c=cut([t]);if(n+t.length>2200&&n>300)close();page.push(...c);n+=t.length}
  }
  close();
  if(!pages.length)throw new Error("Aucun texte trouvé dans ce livre.");
  return save(tag(opf,'title')[0]?.textContent.trim()||file.name.replace(/\.epub$/i,''),pages);
}
async function save(name,pages){
  const flat=pages.flat();
  const b={id:Date.now().toString(36)+Math.random().toString(36).slice(2,7),name,pos:0,at:Date.now(),added:Date.now(),n:flat.length,page:pages.findIndex(p=>p.length)+1,pages:pages.length,lang:language(flat.join(' ')),chunks:0};
  await put('text',b.id,pages);books.set(b.id,b);await saveLocal(b);upload(b);try{navigator.storage?.persist?.().catch(()=>{})}catch{}return b;
}
async function importPdf(file){
  await pdfTool().catch(()=>{});
  if(!window.pdfjsLib)throw new Error("L'outil de lecture des PDF n'a pas pu se charger. Vérifiez la connexion internet, puis rouvrez la page.");
  pdfjsLib.GlobalWorkerOptions.workerSrc=CDN+'pdf.worker.min.js';
  msg('Ouverture de '+file.name+'…');
  let pdf;
  try{pdf=await pdfjsLib.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false}).promise}
  catch(e){throw new Error(e?.name==='PasswordException'?'Ce PDF est protégé par un mot de passe : je ne peux pas le lire.':"Ce fichier n'a pas pu être ouvert. Est-ce bien un PDF ?")}
  try{
    const raw=[],scans=[];let lastSay=0;
    for(let i=1;i<=pdf.numPages;i++){
      if(stopImport)return null;
      if(Date.now()-lastSay>1500){msg(`Préparation : page ${i} sur ${pdf.numPages}`);lastSay=Date.now()}
      const pg=await pdf.getPage(i),L=toLines((await pg.getTextContent()).items);
      raw.push(L);
      if(L.reduce((n,l)=>n+l.t.length,0)<25){const o=await pg.getOperatorList(),O=pdfjsLib.OPS;
        if(o.fnArray.some(f=>f===O.paintImageXObject||f===O.paintInlineImageXObject||f===O.paintImageMaskXObject))scans.push(i-1)}
      pg.cleanup();
    }
    const paras=clean(raw).map(paragraphs);
    if(scans.length)await readScans(pdf,scans,paras);
    if(stopImport)return null;
    const pages=join(paras.map(cut)),flat=pages.flat();
    if(!flat.length)throw new Error("Aucun texte trouvé dans ce PDF.");
    return save(file.name.replace(/\.pdf$/i,'').replace(/_/g,' '),pages);
  }finally{pdf.destroy()}
}
async function readScans(pdf,scans,paras){
  const note=i=>paras[i]=[...paras[i],`La page ${i+1} est une image : son texte n'a pas pu être lu.`],all=scans.length===pdf.numPages;
  const many=scans.length>1?`${scans.length} pages sont des photos`:'Une page est une photo';
  if(!await ask('PDF scanné',`${many}, sans texte. Je peux en lire le texte sur cet appareil, sans rien envoyer. Comptez plusieurs secondes par page, et quelques erreurs possibles.`,'Oui, lire ces pages','Non')){
    if(all){stopImport=true;return}scans.forEach(note);return}
  let ok=0;
  for(let k=0;k<scans.length;k++){const i=scans[k];
    if(stopImport)return;
    msg(`Lecture de la page scannée ${k+1} sur ${scans.length}`);
    try{
      const pg=await pdf.getPage(i+1),v0=pg.getViewport({scale:1}),v=pg.getViewport({scale:2300/Math.max(v0.width,v0.height)});
      const c=document.createElement('canvas');c.width=Math.round(v.width);c.height=Math.round(v.height);
      await pg.render({canvasContext:c.getContext('2d'),viewport:v}).promise;
      const r=await TEXTE.lire(c,{});c.width=c.height=0;
      paras[i]=r.text.split(/\n+/).map(x=>x.replace(/\[illisible\]/g,'mot illisible').trim()).filter(Boolean);ok++;
    }catch{note(i)}
  }
  if(!ok&&all)throw new Error("Ce scan n'a pas pu être lu. La première fois, il faut une connexion internet.");
}
async function addFiles(files){
  if($('add').disabled)return;
  $('add').disabled=true;$('cancel').hidden=false;stopImport=false;let last=null,err='';
  for(const f of files){if(stopImport)break;try{last=await(/\.epub$|epub\+zip/i.test(f.name+' '+f.type)?importEpub:importPdf)(f)||last}catch(e){err=(files.length>1?f.name+' : ':'')+(e.message||'Une erreur est survenue.')}}
  $('add').disabled=false;$('cancel').hidden=true;msg(err);draw();
  if(last&&!err&&files.length===1)open(last,false);
}

/* ---------- Liste ---------- */
const DEMO={id:'demo',name:"Mode d'emploi à écouter",demo:true,pos:0,at:0,n:0,page:1,pages:1,lang:'fr'};
const DEMOTEXT=[["\nBonjour, et bienvenue.","Je lis vos PDF à voix haute.","\nLe très grand bouton en bas sert à lire et à arrêter.","Quand vous arrêtez, je garde l'endroit.","Vous pouvez fermer la page et revenir demain : je reprendrai à la même phrase.","\nSous le grand bouton, il y en a quatre petits.","Au milieu, ils reculent ou avancent d'une phrase.","Sur les côtés, ils changent de page.","\nVous pouvez aussi toucher une phrase dans le texte : la lecture repart de là.","\nEn haut, à gauche, vous revenez à la liste de vos documents.","Au milieu, vous choisissez un numéro de page.","À droite, vous réglez la vitesse, la voix et la taille du texte.","\nPour commencer, revenez à la liste et touchez le bouton Ajouter."]];
function draw(){
  const all=[...books.values()].sort((a,b)=>Math.max(b.at,b.added||0)-Math.max(a.at,a.added||0));
  $('list').replaceChildren(...[...all,DEMO].map(b=>{
    const li=document.createElement('li'),h=document.createElement('h2');h.textContent=b.name;li.append(h);
    const started=b.pos>0,end=b.n&&b.pos>=b.n-1;
    if(!b.demo){const p=document.createElement('p');p.textContent=started?(end?'Terminé':`Arrêté à la page ${b.page} sur ${b.pages}`):`${b.pages} page${b.pages>1?'s':''}, pas encore commencé`;
      const bar=document.createElement('div');bar.className='bar';const i=document.createElement('i');i.style.width=(b.n>1?100*b.pos/(b.n-1):0)+'%';bar.append(i);li.append(p,bar)}
    const row=document.createElement('div');row.className='row';
    const go=document.createElement('button');go.className='main';go.textContent=!b.demo&&started?(end?'Relire':'Reprendre'):b.demo?'Écouter':'Lire';go.setAttribute('aria-label',go.textContent+' '+b.name);
    go.onclick=()=>{if(end)b.pos=0;open(b,true)};row.append(go);
    if(!b.demo){const x=document.createElement('button');x.textContent='Supprimer';x.setAttribute('aria-label','Supprimer '+b.name);x.onclick=()=>remove(b);row.append(x)}
    li.append(row);return li}));
}
async function remove(b){
  if(!await ask('Supprimer ce document ?',`« ${b.name} » sera retiré de cet appareil. Le fichier d'origine n'est pas touché.`,'Supprimer','Garder'))return;
  gone.add(b.id);books.delete(b.id);del('meta',b.id);del('text',b.id);draw();
  if(cloud&&b.cloud)queue(b.id,async()=>{try{await cloud.books.doc(b.id).delete();for(let i=0;i<(b.chunks||0);i++)await cloud.text.doc(b.id+'-'+i).delete()}catch{gone.delete(b.id);msg("Le PDF n'a pas pu être supprimé de vos autres appareils.")}});
}

/* ---------- Écran de lecture ---------- */
let S=[],starts=[],shown=-1,playing=false,opening=0;
async function open(b,go){
  const my=++opening;msg(go?'Ouverture…':'');
  let pages=b.demo?DEMOTEXT:await getText(b.id);
  if(!pages&&cloud)try{pages=await download(b)}catch{}
  if(my!==opening)return;
  natDrop();
  if(!pages)return msg("Le texte de ce PDF n'est pas encore arrivé sur cet appareil. Vérifiez la connexion internet et réessayez.");
  msg('');cur=b;S=[];starts=[];shown=-1;
  pages.forEach((p,i)=>{starts[i]=S.length;p.forEach(t=>S.push({p:i,t:t.trim(),b:t[0]==='\n'}))});
  b.pos=Math.min(Math.max(0,b.pos|0),S.length-1);
  $('lib').hidden=true;$('read').hidden=false;SHELL.full(true);say(b.pos>0&&!go?`Vous étiez à la page ${S[b.pos].p+1}.`:'');
  show();$('play').focus({preventScroll:true});if(go)start();
}
function show(){
  const s=S[cur.pos];
  if(shown!==s.p){shown=s.p;const f=document.createDocumentFragment();let p;
    for(let i=starts[s.p];i<S.length&&S[i].p===s.p;i++){if(!p||S[i].b){p=document.createElement('p');f.append(p)}
      const e=document.createElement('span');e.textContent=S[i].t;e.dataset.i=i;p.append(e,' ')}
    $('text').replaceChildren(f);$('text').scrollTop=0;
    $('where').textContent=`Page ${s.p+1}/${starts.length}`;$('where').setAttribute('aria-label',`Page ${s.p+1} sur ${starts.length}. Choisir une page`)}
  $('text').querySelector('.now')?.classList.remove('now');
  const e=$('text').querySelector(`[data-i="${cur.pos}"]`),T=$('text');
  if(e){e.classList.add('now');T.scrollTo({top:T.scrollTop+e.getBoundingClientRect().top-T.getBoundingClientRect().top-T.clientHeight*.18,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'})}
  $('play').setAttribute('aria-label',playing?'Arrêter':cur.pos?'Reprendre la lecture':'Lire');
  $('playt').textContent=playing?'Arrêter':cur.pos?'Reprendre':'Lire';
  $('ico').setAttribute('d',playing?'M4 4h16v16H4z':'M5 2l17 10L5 22z');
}
const say=t=>$('say').textContent=t;
let lastPush=0;
function moveTo(i){cur.pos=Math.max(0,Math.min(S.length-1,i));cur.page=S[cur.pos].p+1;cur.at=Date.now();
  if(!cur.demo){cur.dirty=true;saveLocal(cur);if(Date.now()-lastPush>15000){lastPush=Date.now();pushPos(cur)}}show()}
function jump(i,go=playing){halt();moveTo(i);if(go)start();else{say(`Page ${S[cur.pos].p+1}`);pushPos(cur)}}
function page(d){let p=S[cur.pos].p+d;while(p>=0&&p<starts.length&&(starts[p]>=S.length||S[starts[p]].p!==p))p+=d;
  if(p<0)return jump(0);if(p>=starts.length)return say('Vous êtes à la dernière page.');jump(starts[p])}
function leave(){pause();cur=null;S=[];$('read').hidden=true;$('lib').hidden=false;SHELL.full(false);draw();$('add').focus({preventScroll:true});host.scrollTo(0,0)}

/* ---------- Voix ---------- */
const syn=window.speechSynthesis;
let tts=null,token=0,utt=null,voices=[],forceClaude=false,dead=0,unlocked=false,lock=null;
const usesClaude=()=>tts&&(prefs.voice==='claude'||forceClaude||!syn);
function loadVoices(){if(syn)voices=syn.getVoices();
  const names=new Intl.DisplayNames(['fr'],{type:'language'}),o=[new Option("Voix de l'appareil, automatique",''),new Option('Voix naturelle française (gratuite)','nat')];
  if(tts)o.push(new Option('Voix de Claude (internet requis)','claude'));
  const rank=v=>/^fr/i.test(v.lang)?0:1;
  [...voices].sort((a,b)=>rank(a)-rank(b)||a.lang.localeCompare(b.lang)).forEach(v=>{let l=v.lang;try{l=names.of(v.lang.replace('_','-'))}catch{}o.push(new Option(`${v.name} (${l})`,v.voiceURI))});
  $('voice').replaceChildren(...o);$('voice').value=prefs.voice;if($('voice').selectedIndex<0)$('voice').value=''}
if(syn){syn.onvoiceschanged=loadVoices}
const LOC={fr:'fr-FR',en:'en-US',nl:'nl-NL',de:'de-DE',es:'es-ES',it:'it-IT',pt:'pt-PT'};
function pick(lang){const of=v=>v.lang.slice(0,2).toLowerCase()===lang,c=voices.find(v=>v.voiceURI===prefs.voice);
  if(c&&of(c))return c;
  const score=v=>(/premium|enhanced|améliorée|siri|natural/i.test(v.name+v.voiceURI)?4:0)+(v.lang.replace('_','-')===LOC[lang]?2:0)+(v.default?1:0)-(/eloquence/i.test(v.voiceURI)?5:0);
  return voices.filter(of).sort((a,b)=>score(b)-score(a))[0]}
function utter(text,lang){const u=new SpeechSynthesisUtterance(text),v=pick(lang);u.lang=v?v.lang:LOC[lang]||'fr-FR';if(v)u.voice=v;u.rate=prefs.rate;return u}
// iPhone : la voix doit être débloquée pendant un toucher
addEventListener('click',()=>{if(unlocked||!syn)return;unlocked=true;try{if(!syn.speaking&&!syn.pending){const u=new SpeechSynthesisUtterance(' ');u.volume=0;syn.speak(u)}}catch{}},true);
function halt(){token++;player.onended=player.onerror=null;player.pause();clearTimeout(halt.t);idle=0;try{syn?.cancel()}catch{}if(tts)try{Promise.resolve(tts.stop()).catch(()=>{})}catch{}}
function start(){if(!cur)return;playing=true;dead=0;say('');show();awake(true);run()}
function pause(t){const was=playing;playing=false;halt();awake(false);if(!cur)return;show();if(was||t)say(t||`Arrêté. Page ${S[cur.pos].p+1}, l'endroit est gardé.`);pushPos(cur)}
function finish(){playing=false;halt();awake(false);show();say('Fin du document.');pushPos(cur)}
function next(){dead=0;if(cur.pos>=S.length-1)return finish();moveTo(cur.pos+1);run()}
function run(){
  const my=++token;
  if(usesNat())return runNat(my);
  if(usesClaude())return runClaude(my);
  if(!syn)return pause("Cet appareil ne propose pas de voix ici. Ouvrez la page dans Safari.");
  const from=cur.pos;
  if(!/[\p{L}\p{N}]/u.test(S[from].t))return halt.t=setTimeout(()=>{if(my===token)next()},50);
  // tout le paragraphe d'un coup : pas de coupure entre les phrases
  const lang=cur.lang||'fr',say1=i=>spoken(S[i].t,lang==='fr').replace(/\s*—\s*/g,', ');
  const at=[0];let t=say1(from),to=from+1;
  while(bounds!==false&&to<S.length&&!S[to].b&&S[to].p===S[from].p&&t.length+S[to].t.length<600){at.push(t.length+1);t+=' '+say1(to);to++}
  const u=utt=utter(t,lang);let seen=false;
  u.onstart=()=>{if(my===token)dead=0};
  u.onboundary=e=>{if(my!==token||!playing||!e.charIndex)return;seen=true;bounds=true;let k=0;while(k+1<at.length&&at[k+1]<=e.charIndex)k++;if(from+k>cur.pos)moveTo(from+k)};
  u.onend=()=>{if(my!==token||!playing)return;
    if(!seen&&to-from>1)bounds=false; // cette voix ne dit pas où elle en est : une phrase à la fois
    halt.t=setTimeout(()=>{if(my!==token||!playing)return;dead=0;if(to>=S.length){moveTo(S.length-1);return finish()}moveTo(to);run()},S[to]?.b?400:/[.?!…]\W*$/.test(t)?150:0)};
  u.onerror=()=>{if(my===token&&playing)fail(my)};
  const go=()=>{if(my!==token)return;try{if(syn.paused)syn.resume();syn.speak(u)}catch{fail(my)}};
  // après une annulation, Safari a besoin d'un court instant
  if(syn.speaking||syn.pending){syn.cancel();halt.t=setTimeout(go,80)}else go();
}
function fail(my){if(my!==token)return;
  if(++dead<3){halt.t=setTimeout(()=>{if(my===token&&playing)run()},300);return}
  if(tts&&!forceClaude){forceClaude=true;dead=0;return run()}
  pause("La voix ne démarre pas. Touchez encore Reprendre, ou ouvrez la page dans Safari.")}
let idle=0,bounds;
setInterval(()=>{ // la voix de l'iPhone se coupe parfois sans prévenir
  if(!playing||document.hidden||usesNat()||usesClaude()||!syn){idle=0;return}
  if(syn.speaking||syn.pending)idle=0;else if(++idle>=3){idle=0;fail(token)}
},700);
/* Voix naturelle : calculée sur l'appareil par voix/moteur.js */
let nat={state:'off',w:null,seq:0,wait:new Map(),clips:new Map()};
const usesNat=()=>prefs.voice==='nat'&&nat.state!=='bad'&&(cur?.lang||'fr')==='fr';
const player=new Audio();player.preload='auto';let blessed=false;
function wav(a){const b=new ArrayBuffer(44+a.length*2),v=new DataView(b),w=(o,t)=>[...t].forEach((c,i)=>v.setUint8(o+i,c.charCodeAt(0)));
  w(0,'RIFF');v.setUint32(4,36+a.length*2,true);w(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,22050,true);v.setUint32(28,44100,true);v.setUint16(32,2,true);v.setUint16(34,16,true);w(36,'data');v.setUint32(40,a.length*2,true);
  for(let i=0;i<a.length;i++)v.setInt16(44+i*2,Math.max(-1,Math.min(1,a[i]))*32767,true);return URL.createObjectURL(new Blob([b],{type:'audio/wav'}))}
let hush;
// iPhone : le lecteur audio doit démarrer une première fois pendant un toucher
addEventListener('click',()=>{if(blessed||prefs.voice!=='nat')return;player.src=hush||=wav(new Float32Array(1100));player.play().then(()=>blessed=true,()=>{})},true);
function natLabel(p){const b=$('getv');b.hidden=prefs.voice==='nat'&&nat.state==='ready'||nat.state==='bad';
  b.disabled=nat.state==='load';b.textContent=nat.state==='load'?`Installation de la voix… ${p||0} %`:nat.state==='ready'||ls.get('natok')?'Utiliser la voix naturelle':'Installer la voix naturelle (45 Mo)'}
function natLoad(){
  if(nat.state==='ready'||nat.state==='bad')return Promise.resolve();
  if(nat.p)return nat.p;
  nat.state='load';natLabel(0);
  return nat.p=new Promise(r=>{
    const bad=m=>{console.warn('voix',m);nat.w?.terminate();nat.w=null;nat.p=null;nat.state='bad';ls.set('natcrash','');natDrop();natLabel();r();
      const t="La voix naturelle n'a pas pu s'installer ici : je garde la voix de l'appareil.";cur?say(t):msg(t)};
    try{const u=new URL('moteur.js',location.href).href;let w;try{w=new Worker(u)}catch{w=new Worker(URL.createObjectURL(new Blob([`importScripts(${JSON.stringify(u)})`],{type:'text/javascript'})))}
      nat.w=w;w.onerror=e=>bad(e.message);
      w.onmessage=({data:d})=>{
        if(d.t==='load'){natLabel(d.p);if(d.p>=99)ls.set('natcrash','1');if(cur&&playing&&usesNat())say(`Préparation de la voix : ${d.p} %`)}
        else if(d.t==='ready'){nat.state='ready';nat.rtf=d.rtf;ls.set('natcrash','');ls.set('natok','1');natLabel();r()}
        else if(d.t==='fail')bad(d.m);
        else{const q=nat.wait.get(d.id);nat.wait.delete(d.id);if(q)d.t==='pcm'?q.r(wav(d.a)):q.j(new Error(d.m))}};
      w.postMessage({t:'init'})}catch(e){bad(e)}});
}
const FR=[[/\bMM\. /g,'Messieurs '],[/\bM\. /g,'Monsieur '],[/\bMme\b\.?/g,'Madame'],[/\bMlle\b\.?/g,'Mademoiselle'],[/\bDr\b\.?/g,'Docteur'],[/\bn[°º] ?/gi,'numéro '],[/\betc\./g,'et cetera.'],[/[«»“”•●▪*_]/g,' ']];
// la voix marque bien , ; : . ? ! mais ignore … ( ) et les tirets simples : on les traduit
const PUNCT=[[/[«»“”"•●▪◦‣*_|·~#]/g,' '],[/\.(?:\s*\.){3,}/g,', '],[/^[\s–—-]+/,''],[/(\p{Ll})\.(?=\p{Lu}\p{Ll})/gu,'$1. '],[/(\p{L})([,;:!?])(?=\p{L})/gu,'$1$2 '],[/\s*(?:…|\.{3,})\s*(?=[\p{L}\p{N}])/gu,' — '],[/…|\.{3,}/g,'.'],[/\s*[([]\s*/g,', '],[/\s*[)\]]\s*/g,', '],[/([^\d\s])\s+[-–]\s+/g,'$1 — '],[/\s+[-–]\s+(?=[^\d\s])/g,' — '],[/\s+([,.;:?!])/g,'$1'],[/^[,;:]\s*/,''],[/,(?:\s*,)+/g,','],[/,\s*([.;:?!—])/g,'$1'],[/([.;:?!—]),/g,'$1'],[/\s+/g,' ']];
const spoken=(t,fr=true)=>{const x=[...(fr?FR:[]),...PUNCT].reduce((x,[a,b])=>x.replace(a,b),t).trim();return /[.?!,;:]$/.test(x)?x:x+'.'};
// silence après une phrase, selon sa ponctuation finale (en ms)
const pauseAfter=i=>{const t=S[i].t.replace(/[\s»"”’)\]]+$/,''),c=/(…|\.{3})$/.test(t)?700:({'.':480,'?':560,'!':560,':':420,';':360,',':180})[t.slice(-1)]??120;
  return (c+(S[i+1]?.b?320:0))/Math.max(.6,prefs.rate)};
function clip(i){const k=i+'|'+prefs.rate;let c=nat.clips.get(k);if(c)return c;
  const t=typeof i==='number'?S[i].t:i.slice(1),id=++nat.seq;
  c=/[\p{L}\p{N}]/u.test(t)?new Promise((r,j)=>{nat.wait.set(id,{r,j});nat.w.postMessage({t:'say',id,text:spoken(t),rate:Math.min(1.8,Math.max(.6,prefs.rate))})}):Promise.resolve(null);
  c.id=id;c.i=i;c.catch(()=>{});nat.clips.set(k,c);return c}
function natDrop(keep=()=>false){const ids=[];for(const[k,c]of nat.clips)if(!keep(c.i)){nat.clips.delete(k);if(nat.wait.delete(c.id))ids.push(c.id);else c.then(u=>u&&URL.revokeObjectURL(u),()=>{})}
  if(ids.length)nat.w?.postMessage({t:'drop',ids})}
function playUrl(u,my){return new Promise((r,j)=>{player.onended=r;player.onerror=()=>j(new Error('audio'));player.src=u;player.play().catch(e=>{if(my===token)j(e);else r()})})}
async function runNat(my){
  if(nat.state!=='ready'){say('Préparation de la voix…');await natLoad();if(my!==token||!playing)return;if(nat.state!=='ready')return run();say('')}
  const first=cur.pos;
  for(;;){
    const i=cur.pos;natDrop(k=>typeof k==='number'&&k>=i&&k<i+6);
    const c=clip(i);for(let k=i+1;k<Math.min(S.length,i+5);k++)clip(k);
    let u;const slow=setTimeout(()=>{if(my===token&&playing)say('La voix se prépare…')},1500);
    try{u=await c}catch{u=undefined}clearTimeout(slow);
    if(my!==token||!playing)return;if($('say').textContent)say('');
    if(u===undefined&&++dead>2){prefs.voice='';savePrefs();say("La voix naturelle a un souci : je continue avec la voix de l'appareil.");return run()}
    if(u)try{await playUrl(u,my);dead=0}catch(e){if(my!==token||!playing)return;
      if(e?.name==='NotAllowedError'){blessed=false;return pause('Touchez Reprendre pour lancer la voix.')}
      if(++dead>2)return pause('Le son ne démarre pas. Touchez encore Reprendre.')}
    if(my!==token||!playing)return;
    if(i>=S.length-1)return finish();
    await new Promise(r=>setTimeout(r,pauseAfter(i)));if(my!==token||!playing)return;
    moveTo(i+1);
  }
}
async function useNat(){prefs.voice='nat';forceClaude=false;nat.state==='bad'&&(nat.state='off');savePrefs();if(playing)return jump(cur.pos);await natLoad();
  if(nat.state!=='ready'){prefs.voice='';savePrefs();return}
  natLabel();if(!cur)msg("La voix naturelle est prête. Elle est utilisée pour les textes en français.")}
if('mediaSession'in navigator)for(const[a,f]of[['play',()=>{if(cur&&!playing)start()}],['pause',()=>{if(playing)pause()}],['previoustrack',()=>cur&&jump(cur.pos-1)],['nexttrack',()=>cur&&jump(cur.pos+1)]])try{navigator.mediaSession.setActionHandler(a,f)}catch{}
async function runClaude(my){
  const lines=[];let n=0,i=cur.pos;
  while(i<S.length&&lines.length<25&&(n+=S[i].t.length)<1800||!lines.length){lines.push({text:S[i].t,id:String(i)});i++}
  try{tts.setRate?.(clampR());}catch{}
  try{await tts.speak(lines,{rate:clampR()});if(my!==token||!playing)return;
    if(i>=S.length){moveTo(S.length-1);return finish()}moveTo(i);runClaude(my)
  }catch(e){if(my!==token||!playing)return;
    if(e?.code==='not_granted'){tts=null;forceClaude=false;loadVoices();return syn?run():pause('La voix de Claude est désactivée.')}
    if(syn&&!forceClaude&&e?.code!=='viewer_stopped'&&e?.code!=='cancelled'){prefs.voice='';savePrefs();say("La voix de Claude n'est pas disponible : je continue avec la voix de l'appareil.");return run()}
    pause()}
}
const clampR=()=>Math.min(1.5,Math.max(.7,prefs.rate));
async function awake(on){try{if(on){lock=await navigator.wakeLock?.request('screen');if(!playing)lock?.release()}else{lock?.release();lock=null}}catch{}}

/* ---------- Réglages ---------- */
function savePrefs(){ls.set('prefs',JSON.stringify(prefs));apply()}
function apply(){const r=host;r.style.setProperty('--size',prefs.size+'px');
  if(prefs.fond==='auto')delete r.dataset.fond;else r.dataset.fond=prefs.fond;
  $('rv').textContent='Vitesse '+prefs.rate.toFixed(1).replace('.',',');$('tv').textContent='Texte '+prefs.size;$('voice').value=prefs.voice;
  root.querySelectorAll('[data-f]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.f===prefs.fond))}
const rate=d=>{prefs.rate=Math.round(Math.min(2,Math.max(.5,prefs.rate+d))*10)/10;savePrefs();if(playing)jump(cur.pos)};
const size=d=>{prefs.size=Math.min(72,Math.max(22,prefs.size+d));savePrefs();if(cur)show()};
$('r-').onclick=()=>rate(-.1);$('r+').onclick=()=>rate(.1);$('t-').onclick=()=>size(-4);$('t+').onclick=()=>size(4);
root.querySelectorAll('[data-f]').forEach(b=>b.onclick=()=>{prefs.fond=b.dataset.f;savePrefs()});
$('voice').onchange=()=>{if($('voice').value==='nat')return useNat();prefs.voice=$('voice').value;natDrop();natLabel();forceClaude=false;savePrefs();if(playing)jump(cur.pos)};
$('test').onclick=()=>{const t='Bonjour, voici ma voix et ma vitesse de lecture.';if(playing)pause();else halt();
  if(prefs.voice==='nat'&&nat.state!=='bad'){const my=token;natLoad().then(()=>nat.state==='ready'&&clip('='+t)).then(u=>{if(u&&my===token)return playUrl(u,my)}).catch(()=>{});return}
  if(usesClaude())tts.speak(t,{rate:clampR()}).catch(()=>{});else if(syn)setTimeout(()=>syn.speak(utt=utter(t,'fr')),80)};
$('set1').onclick=$('set2').onclick=()=>{loadVoices();apply();$('dset').showModal()};
root.querySelectorAll('[data-x]').forEach(b=>b.onclick=()=>b.closest('dialog').close());

/* ---------- Boutons ---------- */
$('add').onclick=()=>$('file').click();
$('file').onchange=e=>{const f=[...e.target.files];e.target.value='';if(f.length)addFiles(f)};
$('cancel').onclick=()=>{stopImport=true;msg('Annulation…')};
addEventListener('dragover',e=>e.preventDefault());
addEventListener('drop',e=>{e.preventDefault();const f=[...e.dataTransfer.files];if(f.length){SHELL.go('documents');if(cur)leave();addFiles(f)}});
$('back').onclick=leave;
$('play').onclick=()=>{if(playing)return pause();if(cur.pos>=S.length-1&&S.length>1)moveTo(0);start()};
$('sp').onclick=()=>jump(cur.pos-1);$('sn').onclick=()=>jump(cur.pos+1);$('pp').onclick=()=>page(-1);$('pn').onclick=()=>page(1);
$('text').onclick=e=>{const i=e.target.dataset.i;if(i!==undefined)jump(+i,true)};
$('where').onclick=()=>{pause();$('numl').textContent=`Numéro de page, de 1 à ${starts.length}`;$('num').max=starts.length;$('num').value='';$('dpage').showModal();$('num').focus()};
$('fpage').onsubmit=e=>{e.preventDefault();let n=Math.round(+$('num').value);if(!n)return $('num').focus();n=Math.min(starts.length,Math.max(1,n));$('dpage').close();jump(Math.min(starts[n-1],S.length-1),true)};
$('begin').onclick=()=>{$('dpage').close();jump(0,true)};
addEventListener('keydown',e=>{if(!cur||SHELL.tab!=='documents'||root.querySelector('dialog[open]')||e.metaKey||e.ctrlKey||e.altKey)return;
  const f={' ':()=>$('play').click(),ArrowLeft:()=>$('sp').click(),ArrowRight:()=>$('sn').click(),PageUp:()=>page(-1),PageDown:()=>page(1)}[e.key];
  if(f&&!(e.key===' '&&e.composedPath()[0].tagName==='BUTTON')){e.preventDefault();f()}});
document.addEventListener('visibilitychange',()=>{if(document.hidden)pushPos(cur);else if(playing)awake(true)});
addEventListener('pagehide',()=>{ls.set('natcrash','');pushPos(cur);try{syn?.cancel()}catch{}});

/* ---------- Lien avec les autres outils ---------- */
SHELL.on.documents={
  hide(){if(playing)pause()},
  reading:()=>!!cur,
  // Garde un texte lu par la loupe comme un document ordinaire
  async add(name,text){
    const pages=[];let page=[],n=0;
    for(const l of text.split(/\n+/).map(x=>x.trim()).filter(Boolean)){if(n+l.length>2200&&n){pages.push(page);page=[];n=0}page.push(...cut([l]));n+=l.length}
    if(page.length)pages.push(page);if(!pages.length)return;
    const b=await save(name,pages);if(cur)leave();draw();SHELL.go('documents');await open(b,false);
  }
};

/* ---------- Départ ---------- */
$('getv').onclick=useNat;
if(ls.get('natcrash')){ls.set('natcrash','');if(prefs.voice==='nat'){prefs.voice='';ls.set('prefs',JSON.stringify(prefs));msg("La voix naturelle s'est arrêtée brusquement la dernière fois. J'utilise la voix de l'appareil ; vous pouvez réessayer ci-dessous.")}}
if(prefs.voice==='nat')natLoad();
fetch('moteur.js',{method:'HEAD'}).then(r=>{if(r.ok)natLabel()},()=>{});
apply();draw();loadVoices();
(async()=>{
  try{const l=await store('meta','readonly',o=>o.getAll());for(const b of l||[])if(!books.has(b.id))books.set(b.id,b)}catch{idbOK=false}
  await idb;syncNote();draw();connect();
  if(window.claude?.use)claude.use('tts').then(t=>{if(!t)return;tts=t;loadVoices();
    t.onLine?.(({id})=>{if(playing&&usesClaude()&&id!==undefined&&S[+id]&&+id!==cur.pos)moveTo(+id)});
    t.onState?.(({state,reason})=>{if(state==='idle'&&reason==='viewer_stopped'&&playing&&usesClaude())pause()})}).catch(()=>{});
})();
}
