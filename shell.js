// Cadre commun : chaque outil vit dans son propre Shadow DOM, avec ses styles et ses identifiants.
const SHELL={
  tab:'',on:{},keep:{},back:{},names:['accueil','couleurs','loupe','documents'],
  tool(n){const h=document.getElementById('p-'+n),r=h.attachShadow({mode:'open'});r.append(document.getElementById('t-'+n).content.cloneNode(true));return r},
  // Masque la barre d'outils pendant la lecture d'un document
  full(v){document.body.classList.toggle('immersive',v&&this.tab==='documents')},
  go(n){if(location.hash!=='#'+n)location.hash=n;this.show(n)},
  show(n){
    if(!this.names.includes(n))n='accueil';if(n===this.tab)return;
    const old=this.tab;this.tab=n;this.on[old]?.hide?.();
    for(const k of this.names)document.getElementById('p-'+k).hidden=k!==n;
    for(const a of document.querySelectorAll('#tabs a'))a.hash==='#'+n?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current');
    this.full(!!this.on.documents?.reading());this.on[n]?.show?.();
  },
  boot(){
    const read=()=>this.show(location.hash.slice(1));
    addEventListener('hashchange',read);read();
    const hot=self.claude?.hot;
    hot?.snapshot?.(()=>({tab:this.tab,...Object.fromEntries(Object.entries(this.keep).map(([k,f])=>[k,f()]))}));
    hot?.ready?.(d=>{for(const k in this.back)if(d?.[k])this.back[k](d[k]);if(d?.tab)this.show(d.tab)});
  }
};
