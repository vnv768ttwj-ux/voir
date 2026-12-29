{
const root=SHELL.tool('loupe'),host=root.host;
const $=i=>root.getElementById(i),all=s=>root.querySelectorAll(s);
const cv=$('cv'),cx=cv.getContext('2d',{willReadFrequently:true}),vid=$('vid'),view=$('view');
let raw=document.createElement('canvas'),gray=null,mean=null,tight=null,zoom=2,inv=false,live=null,talking=false,ctl=null,reading=false,lines=[],at=0,text='';
let set={k:1,r:64,style:'dark',con:1.8,one:true,slow:false};
try{Object.assign(set,JSON.parse(localStorage.getItem('loupe')||'{}'))}catch{}
const keep=()=>{try{localStorage.setItem('loupe',JSON.stringify(set))}catch{}};
const press=(e,v)=>e.setAttribute('aria-pressed',v);

// ---- Image ----
// Luminosité moyenne autour de chaque point : elle efface les ombres et l'éclairage inégal du papier.
function measure(){
  const w=cv.width=raw.width,h=cv.height=raw.height,d=raw.getContext('2d').getImageData(0,0,w,h).data;
  gray=new Uint8Array(w*h);for(let i=0,o=0;i<gray.length;i++,o+=4)gray[i]=.3*d[o]+.59*d[o+1]+.11*d[o+2];
  const W=w+1,sum=new Float64Array(W*(h+1));
  for(let y=0;y<h;y++){let r=0;for(let x=0;x<w;x++){r+=gray[y*w+x];sum[(y+1)*W+x+1]=sum[y*W+x+1]+r}}
  const blur=s=>{const m=new Uint8Array(w*h);for(let y=0;y<h;y++){const a=Math.max(0,y-s),b=Math.min(h,y+s+1);for(let x=0;x<w;x++){const l=Math.max(0,x-s),r=Math.min(w,x+s+1);m[y*w+x]=(sum[b*W+r]-sum[a*W+r]-sum[b*W+l]+sum[a*W+l])/((b-a)*(r-l))}}return m};
  const s=Math.max(w,h);mean=blur(Math.max(8,Math.round(s/28)));tight=blur(Math.max(4,Math.round(s/85)));
}
function paint(){
  if(live)return;
  if(set.style==='raw'){cx.drawImage(raw,0,0);cv.style.filter=`brightness(.7) contrast(${.7+set.con*.3})${inv?' invert(1)':''}`;return}
  cv.style.filter='none';
  const im=cx.createImageData(cv.width,cv.height),d=im.data,dark=set.style==='dark',f=set.con*1.6;
  for(let i=0,o=0;i<gray.length;i++,o+=4){
    const g=inv?255-gray[i]:gray[i],m=inv?255-mean[i]:mean[i];
    let ink=((m+6)*.94-g)/(m+6)*f;ink=ink<0?0:ink>1?1:ink;
    // Une grande surface sombre et unie n'est pas une lettre : on l'éteint pour ne pas éblouir.
    if(ink){const t=inv?255-tight[i]:tight[i],e=(t-g)/(t+6)*7;ink*=e<.08?.08:e>1?1:e}
    d[o]=d[o+1]=d[o+2]=dark?8+ink*224:158*(1-ink);d[o+3]=255;
  }
  cx.putImageData(im,0,0);
}
function filterLive(){
  const c=set.con,flip=(set.style==='dark')!==inv;
  vid.style.filter=set.style==='raw'?`brightness(.7)${inv?' invert(1)':''}`:`grayscale(1) ${flip?'invert(1) ':''}contrast(${c}) brightness(${set.style==='dark'?.9:.65})`;
}
function look(){
  host.style.setProperty('--k',set.k);host.style.setProperty('--r',set.r+'px');
  $('less').disabled=set.k<=.8;$('more').disabled=set.k>=1.6;$('con').value=set.con;
  all('#styles [data-s]').forEach(b=>press(b,b.dataset.s===set.style));press($('inv'),inv);
  all('[data-r="-"]').forEach(b=>b.disabled=set.r<=28);all('[data-r="+"]').forEach(b=>b.disabled=set.r>=132);press($('slow'),set.slow);
  filterLive();
}
function setZoom(z,fx,fy){
  const w=view.scrollWidth||1,h=view.scrollHeight||1;
  fx??=(view.scrollLeft+view.clientWidth/2)/w;fy??=(view.scrollTop+view.clientHeight/2)/h;
  zoom=Math.max(1,Math.min(10,z));$('stage').style.width=zoom*100+'%';
  view.scrollLeft=fx*view.scrollWidth-view.clientWidth/2;view.scrollTop=fy*view.scrollHeight-view.clientHeight/2;
  $('zoom').value=zoom;$('zt').textContent=zoom.toLocaleString('fr-FR',{maximumFractionDigits:1})+' ×';$('part').hidden=zoom<=1;
  all('[data-zoom="-"]').forEach(b=>b.disabled=zoom<=1);all('[data-zoom="+"]').forEach(b=>b.disabled=zoom>=10);
}
all('[data-zoom]').forEach(b=>b.onclick=()=>setZoom(b.dataset.zoom==='+'?zoom*1.35:zoom/1.35));
$('zoom').oninput=e=>setZoom(+e.target.value);
let slow=0;$('con').oninput=e=>{set.con=+e.target.value;filterLive();keep();clearTimeout(slow);slow=setTimeout(paint,60)};
$('styles').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.id==='inv')inv=!inv;else set.style=b.dataset.s;look();keep();paint()};
$('less').onclick=()=>{set.k=Math.max(.8,+(set.k-.2).toFixed(1));look();keep()};$('more').onclick=()=>{set.k=Math.min(1.6,+(set.k+.2).toFixed(1));look();keep()};
// À la souris, on déplace l'image en la tirant ; au doigt, le défilement normal suffit.
let drag=null;
view.onpointerdown=e=>{if(e.pointerType==='mouse'&&e.button===0&&e.offsetX<view.scrollWidth){drag=[e.clientX+view.scrollLeft,e.clientY+view.scrollTop];view.setPointerCapture(e.pointerId)}};
view.onpointermove=e=>{if(drag){view.scrollLeft=drag[0]-e.clientX;view.scrollTop=drag[1]-e.clientY}};
view.onpointerup=view.onpointercancel=()=>{drag=null};
const full=v=>{host.classList.toggle('full',v);setZoom(zoom);(v?$('exit'):$('full')).focus()};
$('full').onclick=()=>full(true);$('exit').onclick=()=>full(false);addEventListener('keydown',e=>{if(e.key==='Escape'&&SHELL.tab==='loupe'&&host.classList.contains('full'))full(false)});

function take(src,w,h){
  const s=Math.min(1,2400/Math.max(w,h));raw.width=Math.max(1,w*s|0);raw.height=Math.max(1,h*s|0);
  const x=raw.getContext('2d',{willReadFrequently:true});x.fillStyle='#fff';x.fillRect(0,0,raw.width,raw.height);x.drawImage(src,0,0,raw.width,raw.height);measure();
}
$('again').onclick=()=>$('file').click();
$('file').onchange=e=>{
  const f=e.target.files[0];if(!f)return;release();$('camt').textContent='';
  const im=new Image(),u=URL.createObjectURL(f);
  im.onload=()=>{take(im,im.naturalWidth,im.naturalHeight);URL.revokeObjectURL(u);inv=false;look();paint();host.classList.add('busy');setZoom(1);$('info').textContent='Agrandissez l’image, ou touchez « Lire le texte ».';$('tool').scrollIntoView()};
  im.onerror=()=>{URL.revokeObjectURL(u);$('camt').textContent='Cette photo ne peut pas être ouverte. Essayez une image JPEG ou PNG.'};
  im.src=u;e.target.value='';
};

// ---- Caméra ----
const snap=()=>{if(live&&vid.readyState>1)take(vid,vid.videoWidth,vid.videoHeight)};
function buttons(){$('hold').hidden=false;$('hold').textContent=live?'Figer l’image':'Reprendre la caméra';$('hold2').textContent=live?'Figer':'Caméra'}
function release(){
  if(!live)return;live.getTracks().forEach(t=>t.stop());live=null;vid.srcObject=null;vid.hidden=true;$('torch').hidden=true;press($('torch'),false);buttons();
}
function freeze(){if(!live)return;snap();release();paint();$('info').textContent='Image figée. Agrandissez-la, ou touchez « Lire le texte ».'}
async function camera(){
  if(live)return freeze();
  $('camt').textContent='Ouverture de la caméra…';let s;
  try{
    s=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment',width:{ideal:1920},height:{ideal:1080}}});
    vid.srcObject=s;vid.hidden=false;await vid.play();
  }catch(e){
    s?.getTracks().forEach(t=>t.stop());vid.hidden=true;if(host.classList.contains('full'))full(false);
    $('camt').textContent=e?.name==='NotFoundError'?'Aucune caméra n’a été trouvée sur cet appareil.':'La caméra ne s’est pas ouverte. Autorisez-la dans les réglages du navigateur ou du téléphone, puis réessayez. Vous pouvez aussi prendre une photo.';
    $('camt').scrollIntoView({block:'center'});return;
  }
  live=s;const t=s.getVideoTracks()[0];t.onended=()=>{if(live===s)freeze()};
  $('torch').hidden=!t.getCapabilities?.().torch;$('camt').textContent='';inv=false;
  fit();look();buttons();host.classList.add('busy');setZoom(1.5,.5,.5);$('info').textContent='Caméra en direct. Placez le texte dans le cadre, puis figez l’image.';
  if(!host.classList.contains('full'))$('tool').scrollIntoView();
}
function fit(){if(vid.videoWidth){cv.width=vid.videoWidth;cv.height=vid.videoHeight}}
vid.onresize=()=>{if(live)fit()};
$('cam').onclick=()=>{if(!live)camera()};$('hold').onclick=$('hold2').onclick=camera;
$('torch').onclick=async()=>{const on=$('torch').getAttribute('aria-pressed')!=='true';try{await live.getVideoTracks()[0].applyConstraints({advanced:[{torch:on}]});press($('torch'),on)}catch{$('torch').hidden=true}};
document.addEventListener('visibilitychange',()=>{if(document.hidden)freeze()});

// ---- Texte lu ----
function split(t){
  const out=[];
  for(const l of t.split(/\n+/).map(s=>s.trim()).filter(Boolean)){
    if(self.Intl?.Segmenter)for(const s of new Intl.Segmenter('fr',{granularity:'sentence'}).segment(l)){const v=s.segment.trim();if(v)out.push(v)}
    else out.push(...(l.match(/[^.!?…]+[.!?…]*\s*/g)||[l]).map(s=>s.trim()).filter(Boolean));
  }
  return out;
}
function draw(){
  const page=$('page'),one=set.one;press($('mOne'),one);press($('mAll'),!one);$('step').hidden=!one||!lines.length;
  page.classList.toggle('solo',one);page.replaceChildren(...(one?lines.slice(at,at+1):lines).map((l,i)=>{const p=document.createElement('p');p.textContent=l;if(!one&&talking&&i===at)p.className='on';return p}));
  $('pos').textContent=lines.length?`${at+1} sur ${lines.length}`:'';$('prev').disabled=at<=0;$('next').disabled=at>=lines.length-1;$('say').disabled=$('copy').disabled=$('save').disabled=!lines.length;
}
function put(t){hush();text=t;lines=split(t);at=0;draw()}
const move=d=>{hush();at=Math.max(0,Math.min(lines.length-1,at+d));draw()};
$('prev').onclick=()=>move(-1);$('next').onclick=()=>move(1);
$('mOne').onclick=()=>{set.one=true;keep();draw()};$('mAll').onclick=()=>{set.one=false;keep();draw()};
all('[data-r]').forEach(b=>b.onclick=()=>{set.r=Math.max(28,Math.min(132,Math.round(set.r*(b.dataset.r==='+'?1.2:1/1.2))));look();keep()});
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText(text);$('stat').textContent='Texte copié.'}catch{$('stat').textContent='La copie n’est pas possible ici.'}};
$('save').onclick=async()=>{
  const b=$('save');b.disabled=true;hush();
  try{await SHELL.on.documents.add(lines[0].slice(0,60),text)}catch{$('stat').textContent='Le texte n’a pas pu être gardé. Réessayez.'}
  b.disabled=false;
};
$('use').onclick=()=>{const t=$('own').value.trim();if(!t)return $('own').focus();ctl?.abort();put(t);$('stat').textContent='Votre texte.';$('read').scrollIntoView()};

// ---- Lecture de l'image sur l'appareil ----
// Texte foncé sur fond clair régulier, agrandi si besoin : c'est ce que l'outil lit le mieux.
function shot(part){
  let x=0,y=0,w=raw.width,h=raw.height;
  if(part){const W=view.scrollWidth,H=$('stage').offsetHeight;x=view.scrollLeft/W*w|0;y=view.scrollTop/H*h|0;w=Math.max(1,Math.min(w-x,view.clientWidth/W*w)|0);h=Math.max(1,Math.min(h-y,view.clientHeight/H*h)|0)}
  const a=document.createElement('canvas');a.width=w;a.height=h;const ax=a.getContext('2d'),im=ax.createImageData(w,h),d=im.data;
  for(let j=0,o=0;j<h;j++)for(let i=0;i<w;i++,o+=4){const k=(y+j)*raw.width+x+i,g=inv?255-gray[k]:gray[k],m=inv?255-mean[k]:mean[k];d[o]=d[o+1]=d[o+2]=Math.max(0,Math.min(255,(g/(m+4)-.3)/.62*255));d[o+3]=255}
  ax.putImageData(im,0,0);
  const s=Math.min(3,Math.max(1,2400/Math.max(w,h)));if(s<1.1)return a;
  const c=document.createElement('canvas');c.width=w*s|0;c.height=h*s|0;const cx2=c.getContext('2d');cx2.imageSmoothingQuality='high';cx2.drawImage(a,0,0,c.width,c.height);return c;
}
const busy=v=>{reading=v;$('go').disabled=$('part').disabled=v;$('stop').hidden=!v};
async function scan(part){
  if(reading)return;
  freeze();hush();busy(true);if(host.classList.contains('full'))full(false);
  put('');const c=ctl=new AbortController();$('stat').textContent='Lecture de l’image…';$('read').scrollIntoView();
  try{
    const r=await TEXTE.lire(shot(part),{signal:c.signal,dit:t=>{if(!c.signal.aborted)$('stat').textContent=t}});
    if(c.signal.aborted)throw{code:'aborted'};
    const t=r.text.trim();
    if(!t){$('stat').textContent='Aucun texte lisible. Rapprochez-vous, évitez les reflets, puis réessayez.';return}
    put(t);const n=(t.match(/\[illisible\]/g)||[]).length;
    $('stat').textContent='Voici le texte de votre image. '+(n?`${n} passage${n>1?'s':''} illisible${n>1?'s':''} : vérifiez avec la loupe.`:'');
  }catch(e){
    if(c!==ctl&&c.signal.aborted)return;
    $('stat').textContent=c.signal.aborted?'Lecture annulée.':({off:'L’outil de lecture n’a pas pu se charger. La première fois, il faut une connexion internet.'})[e?.code]||'La lecture n’a pas abouti. Réessayez.';
  }finally{busy(false)}
}
$('go').onclick=()=>scan(false);$('part').onclick=()=>scan(true);
$('stop').onclick=()=>ctl?.abort();

// ---- Voix ----
let turn=0;
function state(v){talking=v;$('say').textContent=v?'Arrêter la voix':'Écouter';draw()}
function hush(){if(!talking)return;turn++;self.speechSynthesis?.cancel();state(false)}
async function speak(){
  if(talking)return hush();
  const me=++turn,from=at;state(true);
  const say=l=>new Promise((ok,no)=>{if(!self.speechSynthesis)return no();const u=new SpeechSynthesisUtterance(l);u.lang='fr-FR';u.rate=set.slow?.75:1;u.onend=ok;u.onerror=no;speechSynthesis.speak(u)});
  // Une phrase à la fois : l'affichage suit la voix, et on peut s'arrêter partout.
  for(let i=from;i<lines.length&&me===turn;i++){
    at=i;draw();if(!set.one)$('page').children[i]?.scrollIntoView({block:'nearest'});
    try{await say(lines[i])}
    catch(e){if(me===turn){turn++;state(false);if(!/stop|cancel|abort|replac|interrupt/i.test(e?.code||''))$('stat').textContent='La lecture à voix haute s’est interrompue.'}return}
  }
  if(me===turn)state(false);
}
$('say').onclick=speak;$('slow').onclick=()=>{set.slow=!set.slow;hush();look();keep()};
if(self.speechSynthesis)$('say').hidden=$('slow').hidden=false;

// ---- Exemple ----
const MENU=[['Le Petit Quai',46,1],['Menu du midi, du lundi au vendredi',20],[''],['Entrées',26,1],['Soupe de potiron et noisettes',19,0,'6,50 €'],['Œuf mayonnaise, herbes fraîches',19,0,'5,00 €'],[''],['Plats',26,1],['Dos de cabillaud, purée de céleri',19,0,'15,50 €'],['Lasagnes aux légumes grillés',19,0,'13,00 €'],['Poulet rôti, pommes grenaille',19,0,'14,50 €'],[''],['Desserts',26,1],['Tarte aux poires',19,0,'6,00 €'],['Mousse au chocolat noir',19,0,'5,50 €'],[''],['Allergènes : la liste est disponible sur demande auprès du service.',13]];
function example(){
  const c=document.createElement('canvas'),x=c.getContext('2d');c.width=1100;c.height=820;
  const g=x.createLinearGradient(0,0,1100,820);g.addColorStop(0,'#5a4a3a');g.addColorStop(1,'#33291f');x.fillStyle=g;x.fillRect(0,0,1100,820);
  x.save();x.translate(550,410);x.rotate(-.02);x.shadowColor='#000a';x.shadowBlur=30;x.shadowOffsetY=12;
  const p=x.createLinearGradient(-300,-380,300,380);p.addColorStop(0,'#fbf6e9');p.addColorStop(1,'#b9b09c');x.fillStyle=p;x.fillRect(-300,-385,600,770);x.shadowColor='transparent';
  let y=-325;for(const[t,s,b,v]of MENU){x.fillStyle=b?'#3a2a20':'#5b4b40';x.font=`${b?'bold ':''}${s||20}px Georgia,serif`;x.textAlign='left';x.fillText(t,-250,y);if(v){x.textAlign='right';x.fillText(v,250,y)}y+=t?(s||20)*1.72:14}
  x.restore();take(c,1100,820);
}
example();look();paint();setZoom(2);

// Garde le texte affiché si la page se met à jour
SHELL.keep.loupe=()=>({text,at,own:$('own').value,stat:$('stat').textContent});
const start=d=>{put(d?.text||MENU.filter(m=>m[0]).map(([t,,,v])=>v?`${t} : ${v}`:t).join('\n'));if(d?.text){at=Math.min(d.at||0,lines.length-1);$('own').value=d.own||'';if(!/Lecture de/.test(d.stat||'Lecture de'))$('stat').textContent=d.stat;draw()}};
start();SHELL.back.loupe=d=>{if(d.text)start(d)};
let seen=false;
SHELL.on.loupe={show(){if(!seen){seen=true;setZoom(2,.5,.24)}},hide(){freeze();hush();if(host.classList.contains('full'))host.classList.remove('full')}};
}
