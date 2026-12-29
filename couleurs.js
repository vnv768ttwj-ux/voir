{
const root=SHELL.tool('couleurs'),host=root.host;
const $=i=>root.getElementById(i),cv=$('cv'),cx=cv.getContext('2d',{willReadFrequently:true});
const FAM=['rouge','orange','jaune','vert','turquoise','bleu','violet','rose','brun','beige','noir','gris','blanc'];
const KIND={haut:'Hauts',bas:'Bas',robe:'Robes',chaussures:'Chaussures',autre:'Autres'},VERDICT={yes:'Ça va ensemble',check:'À vérifier',no:'À éviter'};
let live=null,timer=0,kept=false,cand='',times=0,odd=0;
const vid=$('vid');
let F={haut:null,bas:null},cur=false;
let mode='name',src,gain=[1,1,1],pick=null,A=null,B=null,fam=null,zoom=1,cal=false,lut=null,spoken='',items=[],store=null,gone=null,share={};
let set={k:1,dim:70,auto:false,z:{name:0,cmp:0,fit:1}};try{Object.assign(set,JSON.parse(localStorage.getItem('couleur')||'{}'))}catch{}
const keep=()=>{try{localStorage.setItem('couleur',JSON.stringify(set))}catch{}};
const cap=s=>s[0].toUpperCase()+s.slice(1);

function speak(t){
  if(!t)return;
  if(self.speechSynthesis){speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(t);u.lang='fr-FR';speechSynthesis.speak(u)}
}
function show(big,text='',warn='',note='',talk=true){
  $('big').textContent=$('mini').textContent=big;$('big').classList.toggle('long',big.length>20);$('text').textContent=text;$('warn').textContent=warn;$('warn').hidden=!warn;$('note').textContent=note;
  spoken=[big,text,warn].filter(Boolean).join('. ').replace(/\.\./g,'.');
  if(talk&&set.auto)speak(spoken);
}
const median=a=>a.sort((x,y)=>x-y)[a.length>>1];
const ZONE=[.011,.07,.15,.27];
const zone=()=>cal?0:set.z[mode]||0;
let near=new Map();
// Nom le plus proche d'un pixel, gardé en mémoire tant que la lumière n'est pas recorrigée
function spot(o){
  const d=src.data,k=(d[o]>>2)<<12|(d[o+1]>>2)<<6|d[o+2]>>2;let v=near.get(k);
  if(!v){const l=lab([d[o],d[o+1],d[o+2]],gain);let i=0,m=9;PAL.forEach((p,j)=>{const q=dist(l,p.lab);if(q<m){m=q;i=j}});near.set(k,v={i,l})}
  return v;
}
function read(x,y,z=zone()){
  const r=Math.max(3,cv.width*ZONE[z]),st=Math.max(1,Math.round(r/32)),px=[],bins=new Map(),n={};
  for(let j=-r;j<=r;j+=st)for(let i=-r;i<=r;i+=st){
    const X=Math.round(x+i),Y=Math.round(y+j);if(i*i+j*j>r*r||X<0||Y<0||X>=cv.width||Y>=cv.height)continue;
    const o=(Y*cv.width+X)*4,s=spot(o);px.push(o);
    const b=bins.get(s.i)||[0,0,0,0];b[0]++;b[1]+=s.l[0];b[2]+=s.l[1];b[3]+=s.l[2];bins.set(s.i,b);
    n[PAL[s.i].f]=(n[PAL[s.i].f]||0)+1;
  }
  const rgb=[0,1,2].map(c=>median(px.map(o=>src.data[o+c]))),L=lab(rgb,gain),cols=z?palette(bins):[];
  const c=cols.length>1?{...cols[0]}:nameOf(L);
  c.cols=cols.length>1?cols:[{...c,p:1}];c.rgb=rgb;c.x=x/cv.width;c.y=y/cv.height;c.z=z;
  let v=0;for(const o of px)v+=dist(spot(o).l,L);
  c.mix=cols.length>1?cols.map(e=>e.n):!z&&v/px.length>.05?Object.entries(n).filter(e=>e[1]>px.length*.15).sort((a,b)=>b[1]-a[1]).map(e=>e[0]):[];
  c.dark=c.cols.some(e=>e.lab[0]<.3);c.burn=Math.min(...rgb)>251;return c;
}
const desc=c=>multi(c)?'motif '+list(c.cols.map(e=>e.n)):c.n;
const parts=c=>c.cols.map(e=>`${e.n} : environ ${Math.max(5,Math.round(e.p*20)*5)}\u00a0%`).join(', ');
const key=c=>c.cols.map(e=>e.n).sort().join();
function doubt(c){
  if(!multi(c)&&c.mix.length>1)return`Plusieurs couleurs à cet endroit : ${c.mix.join(', ')}. Si c’est un motif, agrandissez la zone sous la photo.`;
  if(c.burn)return'Zone très éclairée : la vraie couleur est peut-être effacée par la lumière.';
  if(c.dark)return`Très sombre : noir, bleu marine et brun foncé se confondent facilement. Vérifiez à la lumière du jour.`;
  if(c.unsure&&!multi(c))return`Incertain : cela pourrait aussi être ${c.alt}.`;
  return'';
}
function dots(){
  const l=mode==='name'?[[pick,'']]:mode==='cmp'?[[A,'1'],[B,'2']]:mode==='fit'?[[F.haut,'1'],[F.bas,'2']]:[];
  if(cur&&pick)l.push([pick,'']);
  if(live&&mode==='cmp'||live&&mode==='fit')l.splice(0,2,[{x:.5,y:.5,z:zone()},'']);
  $('pts').innerHTML=l.filter(e=>e[0]&&e[0].x!=null).map(([p,t])=>`<div class="pt" style="left:${p.x*100}%;top:${p.y*100}%${p.z?`;width:${ZONE[p.z]*200}%`:''}">${t&&`<b>${t}</b>`}</div>`).join('');
}
function render(talk=true){
  root.querySelectorAll('#modes button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.m===mode));
  $('fams').hidden=mode!=='find';$('zone').hidden=mode==='find';
  $('zone').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.z===(set.z[mode]||0)));$('again').hidden=!(mode==='cmp'&&A||mode==='fit'&&(F.haut||F.bas));$('lock').hidden=!!live||kept||!(mode==='cmp'&&A&&!B&&A.x!=null||mode==='fit'&&F.haut&&!F.bas&&F.haut.x!=null);$('again').textContent=mode==='fit'?'Nouvelle tenue':'Nouvelle comparaison';
  if(mode!=='find')cx.putImageData(src,0,0);
  vid.style.visibility=mode==='find'?'hidden':'visible';
  dots();
  if(mode==='name'){
    if(pick&&multi(pick))show(cap(list(pick.cols.slice(0,3).map(e=>e.n))),cap(parts(pick))+'.',doubt(pick),'Le cercle doit rester à l’intérieur du vêtement, sinon le fond est compté.',talk);
    else if(pick)show(cap(pick.n),`Comme ${pick.like}.`,doubt(pick),'',talk);
    else show('Touchez la photo','Le nom de la couleur s’affichera ici.','','',false);
  }else if(mode==='cmp'){
    if(!A)show('Touchez le premier objet','','','',talk);
    else if(!B)show(`1 : ${A.label||desc(A)}`,`${A.label?cap(desc(A))+'. ':''}Touchez maintenant le deuxième objet. Il peut être sur une autre photo.`,doubt(A),'',talk);
    else if(multi(A)||multi(B)){
      const hit=(p,q)=>p.cols.filter(e=>q.cols.some(g=>g.n===e.n||same(e,g)!=='diff')).map(e=>e.n),h=hit(A,B),full=h.length===A.cols.length&&hit(B,A).length===B.cols.length;
      show(full?'Mêmes couleurs':h.length?'En partie pareil':'Différents',`1 : ${A.label?A.label+', ':''}${desc(A)}. 2 : ${desc(B)}.${!full&&h.length?` En commun : ${list(h)}.`:''}`,A.dark||B.dark?'Au moins une couleur est très sombre : vérifiez à la lumière du jour.':'','Seules les couleurs sont comparées, pas le dessin du motif. Pour un avis sur la tenue, choisissez « Ma tenue ».',talk);
    }else{
      const s=same(A,B),o=outfit(A,B);
      show({same:'Même couleur',near:'Presque pareil',diff:'Différents'}[s],`1 : ${A.label?A.label+', ':''}${A.n}. 2 : ${B.n}.`+(s==='diff'?' '+o.t:s==='near'?' Un léger écart est visible, ou dû à l’éclairage.':''),
      A.dark||B.dark?'Au moins une couleur est très sombre : vérifiez à la lumière du jour.':A.mix.length>1||B.mix.length>1?'Un des points contient plusieurs couleurs : visez une zone unie.':'',s==='diff'?'L’accord des vêtements suit les usages courants. Vos goûts passent avant.':'',talk);
    }
  }else if(mode==='fit'){
    const h=F.haut,b=F.bas,tag=c=>(c.label?c.label+', ':'')+desc(c);
    if(h&&b){
      const j=judge(h,b),w=[h,b].some(c=>c.burn)?'Une zone est très éclairée : sa couleur est peut-être fausse.':h.dark||b.dark?'Au moins une couleur est très sombre : vérifiez à la lumière du jour.':[h,b].some(c=>c.unsure&&!multi(c))?'Une des couleurs est incertaine. « Corriger la lumière » peut aider.':'';
      show(VERDICT[j.v],`1 : ${tag(h)}. 2 : ${tag(b)}. ${j.t}`,w,'Cet avis porte sur les couleurs, selon les usages courants. Vos goûts passent avant.',talk);
    }else if(h||b)show('Touchez le 2e vêtement',`1 : ${tag(h||b)}. Le deuxième peut être un bas, une veste ou des chaussures, même sur une autre photo.`,doubt(h||b),multi(h||b)?'Le cercle doit rester à l’intérieur du vêtement, sinon le fond est compté.':'',talk);
    else show('Touchez le 1er vêtement','Un haut ou une robe, par exemple. S’il a un motif, réglez la zone sous la photo.','','',talk);
  }else find(talk);
}
function table(){
  if(lut&&share.of===src)return;
  if(!lut){lut=new Uint8Array(32768);
  for(let i=0;i<32768;i++)lut[i]=FAM.indexOf(nameOf(lab([(i>>10)*8+4,(i>>5&31)*8+4,(i&31)*8+4],gain)).f);}
  const n=new Array(13).fill(0),d=src.data;
  for(let o=0;o<d.length;o+=4)n[lut[(d[o]>>3)<<10|(d[o+1]>>3)<<5|d[o+2]>>3]]++;
  share={of:src};FAM.forEach((f,i)=>share[f]=n[i]/(d.length/4)*100);
}
function find(talk){
  table();
  $('fams').innerHTML=FAM.map(f=>`<button data-f="${f}" aria-pressed="${f===fam}" ${!live&&share[f]<.3?'disabled':''}>${cap(f)}</button>`).join('');
  if(!fam||!live&&share[fam]<.3){fam=null;cx.putImageData(src,0,0);show('Choisissez une couleur',live?'Elle apparaîtra en rayures sur l’image de la caméra.':'Elle apparaîtra en rayures sur la photo. Les couleurs absentes sont désactivées.','','',talk);return}
  paint();
  const p=share[fam];show(cap(fam),live?'En rayures sur l’image de la caméra.':`En rayures sur la photo : ${p<1?'moins de 1':'environ '+Math.round(p)}\u00a0% de l’image.`,'','',talk);
}
function paint(){
  const im=new ImageData(new Uint8ClampedArray(src.data),cv.width,cv.height),d=im.data,k=FAM.indexOf(fam),w=cv.width,s=Math.max(4,w/90|0);
  for(let i=0,o=0;o<d.length;i++,o+=4){
    const hit=lut[(d[o]>>3)<<10|(d[o+1]>>3)<<5|d[o+2]>>3]===k,g=.3*d[o]+.59*d[o+1]+.11*d[o+2];
    d[o]=d[o+1]=d[o+2]=hit?(((i%w+(i/w|0))/s|0)%2?245:20):g*.35+20;
  }
  cx.putImageData(im,0,0);
}
function calibrate(c){
  const l=c.rgb.map(lin),m=Math.max(...l);
  cal=false;$('wb').setAttribute('aria-pressed','false');
  if(m<.08||Math.min(...l)<m/5){$('wbt').textContent='Ce point est trop sombre ou trop coloré pour servir de blanc. La correction n’a pas changé.';return}
  gain=l.map(v=>m/v);lut=null;near=new Map();A=B=null;F={haut:null,bas:null};
  if(pick)pick=read(pick.x*cv.width,pick.y*cv.height);
  $('wbt').textContent='Lumière corrigée d’après le blanc que vous avez touché.';render();
}
function tap(x,y){
  x=Math.max(0,Math.min(cv.width-1,x));y=Math.max(0,Math.min(cv.height-1,y));
  grab();
  const c=read(x,y);
  if(cal)return calibrate(c);
  pick=c;cur=kept=false;
  if(mode==='fit'){if(F.haut&&F.bas)F={haut:null,bas:null};F[F.haut?'bas':'haut']=c}
  if(mode==='cmp'){if(!A||B){A=c;B=null}else B=c}
  if(mode==='find'){table();fam=c.f}
  render();
}
cv.onclick=e=>{const r=cv.getBoundingClientRect();tap((e.clientX-r.left)/r.width*cv.width,(e.clientY-r.top)/r.height*cv.height)};
cv.onkeydown=e=>{
  if((e.key==='Enter'||e.key===' ')&&pick){e.preventDefault();return tap(pick.x*cv.width,pick.y*cv.height)}
  const m={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];if(!m)return;e.preventDefault();
  const p=pick||{x:.5,y:.5},s=cv.width/40,x=Math.max(0,Math.min(cv.width-1,p.x*cv.width+m[0]*s)),y=Math.max(0,Math.min(cv.height-1,p.y*cv.height+m[1]*s));
  if(mode==='name'&&!cal)return tap(x,y);
  grab();pick=read(x,y);cur=true;dots();$('note').textContent=`Curseur : ${pick.n}. Appuyez sur Entrée pour choisir.`;
};
function loaded(){
  src=cx.getImageData(0,0,cv.width,cv.height);gain=[1,1,1];lut=null;near=new Map();pick=null;fam=null;
  if(B)A=B=null;if(A)A={...A,x:null};cur=false;
  if(F.haut&&F.bas)F={haut:null,bas:null};for(const k in F)if(F[k])F[k]={...F[k],x:null};
  setZoom(1);
}
$('file').onchange=e=>{
  const f=e.target.files[0];if(!f)return;stop();$('camt').textContent='';const im=new Image(),u=URL.createObjectURL(f);
  im.onload=()=>{
    const s=Math.min(1,1200/Math.max(im.naturalWidth,im.naturalHeight));cv.width=Math.max(1,im.naturalWidth*s|0);cv.height=Math.max(1,im.naturalHeight*s|0);
    cx.fillStyle='#fff';cx.fillRect(0,0,cv.width,cv.height);cx.drawImage(im,0,0,cv.width,cv.height);URL.revokeObjectURL(u);
    $('sample').hidden=true;$('wbt').textContent='Pour un résultat plus fiable, touchez « Corriger la lumière », puis un objet blanc de la photo.';host.classList.add('busy');loaded();render();$('tool').scrollIntoView();
  };
  im.onerror=()=>{URL.revokeObjectURL(u);$('sample').hidden=false;$('sample').scrollIntoView({block:'center'});$('sample').textContent='Cette photo ne peut pas être ouverte. Essayez une image JPEG ou PNG.'};
  im.src=u;e.target.value='';
};
// Caméra en direct : l'image est lue sur l'appareil, rien n'est enregistré
function grab(){if(live&&vid.readyState>1){cx.drawImage(vid,0,0,cv.width,cv.height);src=cx.getImageData(0,0,cv.width,cv.height)}}
function size(){const w=vid.videoWidth,h=vid.videoHeight;if(!w)return;const s=Math.min(1,960/Math.max(w,h));cv.width=w*s|0;cv.height=h*s|0;grab()}
function label(){$('cam2').textContent=live?'Figer l’image':'Caméra en direct';$('sample').textContent=live?'Caméra en direct : touchez un objet, ou placez-le au centre.':'Image figée : touchez un objet.'}
function stop(){
  if(!live)return;grab();live.getTracks().forEach(t=>t.stop());live=null;clearInterval(timer);vid.srcObject=null;vid.hidden=true;label();
}
function tick(){
  if(!live||cal||document.hidden)return;
  if(mode==='find'){if(fam&&lut){grab();paint()}else{grab()}return}
  if(mode!=='name'||!pick)return;
  grab();const c=read(pick.x*cv.width,pick.y*cv.height);
  if(key(c)===key(pick)){pick=c;times=odd=0;return}
  times=key(c)===cand?times+1:1;cand=key(c);
  if(times>=3){pick=c;times=odd=0;render()}else if(++odd>9){pick=c;times=odd=0;render(false)}
}
async function camera(){
  if(live){stop();render(false);return}
  $('camt').textContent='Ouverture de la caméra…';
  let s;
  try{
    s=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment',width:{ideal:1280}}});
    vid.srcObject=s;vid.hidden=false;await vid.play();
  }catch(e){
    s?.getTracks().forEach(t=>t.stop());vid.hidden=true;
    $('camt').textContent=e?.name==='NotFoundError'?'Aucune caméra n’a été trouvée sur cet appareil.':'La caméra ne s’est pas ouverte. Autorisez-la dans les réglages du navigateur ou du téléphone, puis réessayez. Vous pouvez aussi prendre une photo.';
    $('camt').scrollIntoView({block:'center'});return;
  }
  live=s;s.getVideoTracks()[0].onended=()=>{if(live===s){stop();render(false)}};
  $('camt').textContent='';$('sample').hidden=false;host.classList.add('busy');
  size();loaded();$('wbt').textContent='';label();
  pick=read(cv.width/2,cv.height/2);render();clearInterval(timer);timer=setInterval(tick,300);$('tool').scrollIntoView();
}
vid.onresize=()=>{if(live){size();render(false)}};
$('cam').onclick=$('cam2').onclick=camera;
document.addEventListener('visibilitychange',()=>{if(document.hidden&&live){stop();render(false)}});
function setZoom(z){
  const v=$('view'),fx=(v.scrollLeft+v.clientWidth/2)/v.scrollWidth,fy=(v.scrollTop+v.clientHeight/2)/v.scrollHeight;
  zoom=Math.max(1,Math.min(6,z));$('stage').style.width=zoom*100+'%';$('zout').disabled=zoom<=1;$('zin').disabled=zoom>=6;
  const p=pick||{x:fx,y:fy};v.scrollLeft=p.x*v.scrollWidth-v.clientWidth/2;v.scrollTop=p.y*v.scrollHeight-v.clientHeight/2;
}
$('go').onclick=()=>$('file').click();
$('zin').onclick=()=>setZoom(zoom*1.5);$('zout').onclick=()=>setZoom(zoom/1.5);
$('wb').onclick=()=>{cal=!cal;$('wb').setAttribute('aria-pressed',cal);$('wbt').textContent=cal?'Touchez maintenant quelque chose de blanc sur la photo, par exemple une feuille de papier.':'Correction annulée.'};
$('modes').onclick=e=>{const b=e.target.closest('button');if(b){mode=b.dataset.m;cur=kept=false;render()}};
$('fams').onclick=e=>{const b=e.target.closest('button');if(b){fam=b.dataset.f;render();$('fams').querySelector(`[data-f="${fam}"]`)?.focus()}};
$('zone').onclick=e=>{
  const b=e.target.closest('button');if(!b)return;set.z={...set.z,[mode]:+b.dataset.z};keep();
  // Relit la dernière sélection avec la nouvelle taille, sauf si elle vient d'une autre image
  const again=c=>c&&c.x!=null&&!live&&!(kept&&(c===A&&!B||c===F.haut&&!F.bas))?read(c.x*cv.width,c.y*cv.height):c;
  if(mode==='name'&&pick)pick=read(pick.x*cv.width,pick.y*cv.height);
  if(mode==='cmp'){if(B)pick=B=again(B);else if(A){A=again(A);if(A.rgb)pick=A}}
  if(mode==='fit'){const k=F.bas?'bas':'haut';if(F[k]){F[k]=again(F[k]);if(F[k].rgb)pick=F[k]}}
  render();
};
$('again').onclick=()=>{if(mode==='fit')F={haut:null,bas:null};else A=B=null;render()};
$('lock').onclick=()=>{kept=true;render(false);$('note').textContent='Le premier est gardé. Vous pouvez changer la zone, puis toucher le deuxième.';$('cv').focus({preventScroll:true})};
$('say').onclick=()=>speak(spoken);
$('auto').onclick=()=>{set.auto=!set.auto;look();keep();if(set.auto)speak(spoken);else{self.speechSynthesis?.cancel()}};
const look=()=>{host.style.setProperty('--k',set.k);cv.style.filter=vid.style.filter=`brightness(${set.dim/100})`;$('dim').value=set.dim;$('auto').setAttribute('aria-pressed',set.auto);$('less').disabled=set.k<=.8;$('more').disabled=set.k>=1.6};
$('less').onclick=()=>{set.k=Math.max(.8,+(set.k-.2).toFixed(1));look();keep()};$('more').onclick=()=>{set.k=Math.min(1.6,+(set.k+.2).toFixed(1));look();keep()};
$('dim').oninput=e=>{set.dim=+e.target.value;look();keep()};

// Garde-robe
const col=i=>{
  const n=nameOf(i.lab),l=Array.isArray(i.cols)?i.cols.filter(e=>Array.isArray(e?.lab)).map(e=>({...nameOf(e.lab),p:+e.p||0})):[],cols=l.length>1?l:[{...n,p:1}];
  return{...n,label:i.name,cols,mix:l.length>1?l.map(e=>e.n):i.mix?['motif','motif']:[],x:null,dark:cols.some(e=>e.lab[0]<.3)};
};
const fits=(a,b)=>a!==b&&(a==='robe'||b==='robe'?![a,b].some(k=>k==='haut'||k==='bas'):true)||a==='autre'&&b==='autre';
const btn=(t,f)=>{const b=document.createElement('button');b.type='button';b.textContent=t;b.onclick=f;return b};
function draw(){
  const card=i=>{
    const li=document.createElement('li'),s=document.createElement('strong'),c=document.createElement('span'),r=document.createElement('div'),p=document.createElement('p');
    s.textContent=i.name;c.textContent=cap(desc(col(i)));r.className='row';p.setAttribute('role','status');
    r.append(btn('Avec quoi le porter ?',()=>{
      const could=items.filter(o=>o!==i&&KIND[o.kind]&&fits(i.kind,o.kind)),ok=could.filter(o=>judge(col(i),col(o)).v==='yes');
      p.textContent=!KIND[i.kind]?'Choisissez d’abord son type ci-dessus.':!could.length?'Ajoutez des vêtements d’un autre type pour obtenir des idées.':ok.length?Object.keys(KIND).map(k=>[k,ok.filter(o=>o.kind===k)]).filter(e=>e[1].length).map(([k,l])=>`${KIND[k]} : ${l.map(o=>`${o.name} (${desc(col(o))})`).join(', ')}.`).join(' '):'Aucun accord sûr dans la garde-robe.';if(set.auto)speak(p.textContent);
    }),btn('Essayer avec la photo',()=>{mode='fit';F={haut:col(i),bas:null};cur=false;render();$('modes').scrollIntoView()}),btn('Comparer à la photo',()=>{mode='cmp';A={...col(i),x:null};B=null;render();$('modes').scrollIntoView()}),btn('Supprimer',()=>remove(i)));
    const t=document.createElement('select');t.id='k-'+i.id;t.setAttribute('aria-label','Type de '+i.name);
    t.append(...[...(KIND[i.kind]?[]:[['','Choisir le type']]),['haut','Haut'],['bas','Bas'],['robe','Robe'],['chaussures','Chaussures'],['autre','Autre']].map(([v,n])=>new Option(n,v,false,v===(i.kind||''))));
    t.onchange=async()=>{const old=i.kind;i.kind=t.value;try{await put(i);$('stat').textContent=`« ${i.name} » est maintenant dans : ${KIND[i.kind]}.`;$('k-'+i.id)?.focus()}catch{i.kind=old;draw();fail()}};
    li.append(s,c,t,r,p);return li;
  };
  $('list').replaceChildren(...[...Object.entries(KIND),['','À classer']].flatMap(([k,n])=>{
    const l=items.filter(i=>(KIND[i.kind]?i.kind:'')===k);if(!l.length)return[];
    const h=document.createElement('h3'),u=document.createElement('ul');h.textContent=n;u.append(...l.map(card));return[h,u];
  }));
}
const fail=()=>{$('stat').textContent='L’enregistrement a échoué. Réessayez.'};
async function put(i){const l=[...items.filter(o=>o.id!==i.id),i].sort((a,b)=>b.at-a.at);save(l);items=l;draw();if(store)navigator.storage?.persist?.().catch(()=>{})}
async function remove(i){try{const l=items.filter(o=>o.id!==i.id);save(l);items=l;gone=i;draw();$('undo').hidden=false;$('stat').textContent=`« ${i.name} » est supprimé.`;$('undo').focus()}catch{fail()}}
$('undo').onclick=async()=>{if(!gone)return;try{await put(gone);gone=null;$('undo').hidden=true;$('stat').textContent='Vêtement rétabli.'}catch{fail()}};
$('add').onsubmit=async e=>{
  e.preventDefault();const n=$('name').value.trim();
  if(!pick){$('stat').textContent='Touchez d’abord le vêtement sur la photo.';return}
  if(!n){$('stat').textContent='Donnez un nom au vêtement.';$('name').focus();return}
  const b=e.submitter;if(b)b.disabled=true;
  try{await put({id:'v'+Date.now().toString(36)+Math.random().toString(36).slice(2,7),name:n,lab:pick.lab.slice(),at:Date.now(),kind:$('kind').value,mix:pick.mix.length>1,cols:multi(pick)?pick.cols.map(e=>({lab:e.lab.slice(),p:e.p})):[]});$('name').value='';$('undo').hidden=true;$('stat').textContent=`« ${n} » est enregistré : ${desc(pick)}.`+(store?'':' Il sera perdu à la fermeture de la page.')}catch{fail()}
  if(b)b.disabled=false;
};
// Garde-robe gardée dans le navigateur de cet appareil, jamais envoyée
const BOX='garde-robe';
function connect(){
  if(self.speechSynthesis)$('say').hidden=$('auto').hidden=false;
  try{
    const l=JSON.parse(localStorage.getItem(BOX)||'[]');localStorage.setItem(BOX,JSON.stringify(l));
    store=true;items=l.filter(i=>Array.isArray(i.lab)&&typeof i.name==='string');draw();
    if(!items.length)$('stat').textContent='Aucun vêtement enregistré.';
  }catch{$('stat').textContent='La sauvegarde n’est pas disponible dans ce navigateur : les vêtements seront perdus à la fermeture.'}
}
const save=l=>{if(store)localStorage.setItem(BOX,JSON.stringify(l))};
addEventListener('storage',e=>{if(e.key===BOX)connect()});

// Photo d'exemple dessinée
function example(){
  cv.width=1000;cv.height=720;
  const P=(d,c,x=0,y=0,s=1,r=0)=>{cx.save();cx.translate(x,y);cx.rotate(r);cx.scale(s,s);const p=new Path2D(d);cx.shadowColor='#0006';cx.shadowBlur=14;cx.shadowOffsetX=9;cx.shadowOffsetY=11;cx.fillStyle=c;cx.fill(p);cx.restore()};
  const G=(a,b)=>{const g=cx.createLinearGradient(0,0,300,400);g.addColorStop(0,a);g.addColorStop(1,b);return g};
  const S=(d,c,w,x=0,y=0,r=0)=>{cx.save();cx.translate(x,y);cx.rotate(r);cx.strokeStyle=c;cx.lineWidth=w;cx.lineCap='round';cx.stroke(new Path2D(d));cx.restore()};
  cx.fillStyle='#b9a07c';cx.fillRect(0,0,1000,720);for(let y=0;y<720;y+=120){cx.fillStyle=y%240?'#b39a76':'#bda581';cx.fillRect(0,y,1000,117);cx.fillStyle='#8d7757';cx.fillRect(0,y+117,1000,3)}
  P('M150 40Q220 75 290 40L345 62Q390 85 440 330L370 352L325 200V430Q220 446 115 430V200L70 352L0 330Q50 85 95 62Z',G('#6d1a2d','#561022'),45,60,1.15);
  S('M150 40Q220 82 290 40','#43101c',14,45+22,60+12);S('M172 545Q298 562 419 545M172 530Q298 547 419 530','#43101c',5);
  S('M182 300Q178 420 176 520M418 300Q420 420 416 520','#43101c',4);
  const sock='M0 0H92V170Q94 200 122 222L176 262Q204 290 178 318Q150 340 116 320L30 262Q0 240 0 200Z';
  P(sock,'#1b2a55',590,50,.88);P(sock,'#19191a',780,50,.88);S('M4 24H76','#2b3c6e',4,590,50);S('M4 24H76','#303032',4,780,50);
  P('M0 0H170V215H0Z','#f1f1ef',575,440,1,-.08);
  P('M0 60Q40 170 170 150Q190 146 186 132Q90 130 40 40Q34 14 20 14Q4 18 0 60Z','#f6d423',775,395,1.05);S('M20 66Q60 142 168 140','#cda61c',4,775,395);
  P('M60 22Q100-4 118 40Q128 100 78 124Q60 116 42 124Q-8 100 2 40Q20-4 60 22Z','#4fa33a',800,565,1.05);S('M60 24Q62 4 74-8','#4a2c1a',7,800,565);
}
// Sur téléphone, le résultat reste affiché en bas quand on regarde la photo
const seen={};const io=new IntersectionObserver(es=>{es.forEach(e=>seen[e.target.id]=e.isIntersecting);$('mini').hidden=seen.big||!seen.view});io.observe($('big'));io.observe($('view'));
example();look();loaded();pick=read(330,330);
// Rétablit le travail en cours lors d'une mise à jour de la page
SHELL.keep.couleurs=()=>({name:$('name').value,kind:$('kind').value,mode});
SHELL.back.couleurs=d=>{if(d.name)$('name').value=d.name;if(d.kind)$('kind').value=d.kind;if(d.mode)mode=d.mode;render(false)};
SHELL.on.couleurs={hide(){if(live){stop();render(false)}self.speechSynthesis?.cancel()}};
render(false);draw();connect();
}
