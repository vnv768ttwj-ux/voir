// Noms de couleurs et calculs (espace OKLab). Aucun accès à la page ici.
const PAL=`noir|noir|0c0c0d|le charbon
noir|noir|1d1d1e|le charbon
gris très foncé|gris|343536|l’ardoise
gris foncé|gris|555657|le bitume
gris|gris|828384|le béton
gris clair|gris|b2b3b4|la cendre
gris très clair|gris|d2d3d4|un ciel couvert
blanc|blanc|efefef|une feuille de papier
blanc|blanc|ffffff|la neige
blanc cassé|blanc|f3efe2|le lait
crème|beige|f1e4c4|la crème anglaise
beige|beige|d8c3a0|le sable
beige foncé|beige|b39b78|le carton
taupe|brun|7d6f63|le pelage d’une taupe
brun clair|brun|a8784c|la noisette
brun roux|brun|9a5230|la cannelle
caramel|brun|b8712e|le caramel
brun|brun|7a4b2a|le chocolat au lait
brun foncé|brun|4a2c1a|le chocolat noir
brun très foncé|brun|2d1c14|le café
rouge vif|rouge|e0191f|une tomate mûre
rouge|rouge|b8151c|la cerise
rouge foncé|rouge|8a1016|la brique sombre
bordeaux|rouge|5e1224|le vin rouge
bordeaux très foncé|rouge|3a0d18|le vin rouge
rouge brique|rouge|a8452f|la brique
corail|orange|f5735a|le saumon cuit
orange|orange|f58214|une orange
orange foncé|orange|d15f10|la citrouille
abricot|orange|f9b983|un abricot
jaune vif|jaune|fbdc1c|un citron
jaune pâle|jaune|f8ec9c|le beurre
jaune moutarde|jaune|cda01f|la moutarde
kaki|vert|77703f|une veste militaire
vert olive|vert|5d6124|une olive verte
vert anis|vert|b4d336|une pomme granny
vert clair|vert|97d39a|la menthe à l’eau
vert vif|vert|2fae3c|un feuillage au printemps
vert|vert|2a7f3c|l’herbe
vert foncé|vert|17472a|le sapin
vert très foncé|vert|10291b|le sapin à l’ombre
vert sauge|vert|93a58a|les feuilles de sauge
turquoise|turquoise|26bdb8|un lagon
turquoise clair|turquoise|a2e0dc|un lagon peu profond
bleu canard|turquoise|0f6470|la tête d’un canard colvert
bleu ciel|bleu|8cc3ec|un ciel dégagé
bleu pâle|bleu|c5dcf0|un ciel de matin
bleu vif|bleu|1c74e0|un panneau d’autoroute
bleu roi|bleu|1e3fae|l’encre bleue
bleu jean|bleu|47668f|un jean
bleu gris|bleu|8295ab|un ciel d’orage
bleu marine|bleu|1a2850|un uniforme de marin
bleu marine très foncé|bleu|121a30|la nuit
violet|violet|6d2f9c|l’aubergine claire
violet foncé|violet|3a1a4e|l’aubergine
lavande|violet|b7a4dd|la lavande
prune|violet|6a2952|une prune
mauve|violet|a878b0|le lilas
rose pâle|rose|f6cfd6|la dragée
rose|rose|f191b0|la barbe à papa
rose vif|rose|e62e88|le fuchsia
vieux rose|rose|bd7e88|une rose séchée`.split('\n').map(l=>{const[n,f,h,like]=l.split('|');return{n,f,like,rgb:[0,2,4].map(i=>parseInt(h.slice(i,i+2),16))}});
const lin=v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4;
function lab(rgb,g=[1,1,1]){
  const[r,G,b]=rgb.map((v,i)=>Math.min(1,lin(v)*g[i]));
  const l=Math.cbrt(.4122214708*r+.5363325363*G+.0514459929*b),m=Math.cbrt(.2119034982*r+.6806995451*G+.1073969566*b),s=Math.cbrt(.0883024619*r+.2817188376*G+.6299787005*b);
  return[.2104542553*l+.793617785*m-.0040720468*s,1.9779984951*l-2.428592205*m+.4505937099*s,.0259040371*l+.7827717662*m-.808675766*s];
}
PAL.forEach(p=>p.lab=lab(p.rgb));
const dist=(a,b,w=.5)=>Math.hypot((a[0]-b[0])*w,a[1]-b[1],a[2]-b[2]);
function nameOf(L){
  const s=PAL.map(p=>({p,d:dist(L,p.lab)})).sort((a,b)=>a.d-b.d),one=s[0],two=s.find(x=>x.p.f!==one.p.f);
  return{n:one.p.n,f:one.p.f,like:one.p.like,alt:two.p.n,unsure:two.d-one.d<.014,lab:L};
}
function same(a,b){
  const d=dist(a.lab,b.lab,.8);
  return d<.025?'same':d<.06?'near':'diff';
}
const chroma=c=>Math.hypot(c.lab[1],c.lab[2]);
const neutral=c=>chroma(c)<.035||['noir','gris','blanc','beige','brun'].includes(c.f)||/marine|jean/.test(c.n);
// Conventions habituelles d'habillement, pas une règle.
function outfit(a,b){
  const dl=Math.abs(a.lab[0]-b.lab[0]);
  if(neutral(a)&&neutral(b))return{ok:1,t:'Ils vont ensemble : ce sont deux couleurs neutres.'};
  if(neutral(a)||neutral(b))return{ok:1,t:`Ils vont ensemble : ${(neutral(a)?a:b).n} est une couleur neutre, facile à associer.`};
  if(a.f===b.f)return dl>.12?{ok:1,t:'Ils vont ensemble : même famille de couleur, l’un plus clair que l’autre.'}:{ok:0,t:'Association délicate : même famille, mais nuances trop proches pour sembler voulues.'};
  let h=Math.abs(Math.atan2(a.lab[2],a.lab[1])-Math.atan2(b.lab[2],b.lab[1]))*180/Math.PI;if(h>180)h=360-h;
  if(h<55)return{ok:1,t:'Ils vont plutôt bien ensemble : leurs couleurs sont voisines.'};
  return chroma(a)>.1&&chroma(b)>.1?{ok:0,bad:1,t:'Association voyante : deux couleurs vives et très différentes.'}:{ok:0,t:'Association contrastée : possible, mais elle se remarque.'};
}
const list=l=>l.length<2?l.join(''):l.slice(0,-1).join(', ')+' et '+l[l.length-1];
// Regroupe les pixels d'une zone en couleurs dominantes. bins : Map index PAL -> [nombre, L, a, b]
function palette(bins){
  const all=[...bins].map(([i,[n,x,y,z]])=>({f:PAL[i].f,k:n,lab:[x/n,y/n,z/n]})).sort((a,b)=>b.k-a.k),out=[];
  for(const c of all){
    const o=out.find(o=>dist(o.lab,c.lab)<(o.f===c.f?.11:.055));
    if(o)o.k+=c.k;else out.push(c);
  }
  const sum=out.reduce((t,c)=>t+c.k,0),big=out.filter(c=>c.k>=sum*.07).sort((a,b)=>b.k-a.k).slice(0,5),kept=big.reduce((t,c)=>t+c.k,0);
  const res=[];
  for(const c of big){const n=nameOf(c.lab),p=c.k/kept,o=res.find(o=>o.n===n.n);if(o)o.p+=p;else res.push({...n,p})}
  return res;
}
const multi=c=>c.cols&&c.cols.length>1;
const close=(x,y)=>same(x,y)!=='diff'||x.n===y.n||(x.f===y.f&&!neutral(x)&&!neutral(y));
// Verdict pour deux vêtements portés ensemble : yes, check ou no
function judge(a,b){
  const A=multi(a),B=multi(b);
  if(A&&B){
    const c=a.cols.filter(x=>b.cols.some(y=>close(x,y))).map(x=>x.n);
    return c.length?{v:'check',t:`Deux motifs ensemble : c’est osé, mais ils ont en commun ${list(c)}. Cela marche mieux si un motif est grand et l’autre petit.`}:{v:'no',t:'Deux motifs sans couleur commune : l’ensemble risque de paraître chargé.'};
  }
  if(A||B){
    const m=A?a:b,s=A?b:a;
    if(s.mix.length>1)return{v:'check',t:'Le deuxième vêtement a peut-être aussi un motif : agrandissez la zone pour le savoir.'};
    const e=m.cols.find(x=>x.n===s.n||same(x,s)!=='diff')||m.cols.find(x=>close(x,s));
    if(e)return{v:'yes',t:e.n===s.n||same(e,s)!=='diff'?`Le vêtement uni reprend une couleur du motif : ${e.n}.`:`Le vêtement uni, ${s.n}, est de la même famille qu’une couleur du motif : ${e.n}.`};
    if(neutral(s))return{v:'yes',t:`Le motif va avec ${s.n}, une couleur neutre et unie.`};
    const r=m.cols.map(x=>({x,o:outfit(x,s)})),bad=r.find(q=>q.o.bad&&q.x.p>.12),off=r.find(q=>!q.o.ok);
    if(bad)return{v:'no',t:`Association voyante : ${s.n} contraste fortement avec une couleur du motif, ${bad.x.n}.`};
    if(off)return{v:'check',t:`Possible, mais ${s.n} se remarque à côté d’une couleur du motif, ${off.x.n}.`};
    return{v:'yes',t:`Le motif et ${s.n} ont des couleurs qui s’accordent.`};
  }
  const m=[a,b].filter(c=>c.mix.length>1).length,s=same(a,b),o=outfit(a,b);
  if(m)return{v:'check',t:'Un des points touche plusieurs couleurs. Si le vêtement a un motif, agrandissez la zone.'};
  if(s==='near')return a.dark&&b.dark?{v:'check',t:'Deux couleurs très sombres et proches : l’une peut être noire et l’autre marine ou brune.'}:{v:'check',t:'Les deux couleurs sont presque pareilles, sans être identiques. L’écart peut sembler involontaire.'};
  if(s==='same')return{v:'yes',t:'Même couleur pour les deux : une tenue unie.'};
  return{v:o.ok?'yes':o.bad?'no':'check',t:o.t};
}
if(typeof module!=='undefined')module.exports={judge,palette,PAL,lab,nameOf,same,outfit,dist};
