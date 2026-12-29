// Lecture de texte dans une image (Tesseract), entièrement sur l'appareil.
const TEXTE={
  w:null,file:Promise.resolve(),dit:null,
  outil(){
    if(this.w)return this.w;
    const u=f=>new URL(''+f,location.href).href;
    return this.w=(async()=>{
      if(!self.Tesseract)await new Promise((r,j)=>{const e=document.createElement('script');e.src=u('tesseract.min.js');e.onload=r;e.onerror=()=>{e.remove();j({code:'off'})};document.head.append(e)});
      return await Tesseract.createWorker('fra',1,{workerPath:u('worker.min.js'),corePath:u('').replace(/\/$/,''),langPath:u('').replace(/\/$/,''),workerBlobURL:false,gzip:true,
        logger:m=>this.dit?.(m.status==='recognizing text'?`Lecture de l’image : ${Math.round(m.progress*100)} %`:'Préparation de l’outil de lecture…'),errorHandler:()=>{}});
    })().catch(e=>{this.w=null;throw{code:'off',cause:e}});
  },
  // Une seule image à la fois
  lire(canvas,{signal,dit}={}){
    const p=this.file.then(async()=>{
      if(signal?.aborted)throw{code:'aborted'};
      this.dit=dit;
      try{const w=await this.outil();if(signal?.aborted)throw{code:'aborted'};return{text:this.ranger((await w.recognize(canvas)).data)}}
      finally{this.dit=null}
    });
    this.file=p.catch(()=>{});return p;
  },
  // Remet les lignes coupées bout à bout, garde les listes ligne par ligne, et signale les mots douteux
  ranger(data){
    const out=[];
    for(const b of data.blocks||[])for(const p of b.paragraphs){
      const W=Math.max(...p.lines.map(l=>l.bbox.x1)),X=Math.min(...p.lines.map(l=>l.bbox.x0));let cur='',full=false;
      for(const l of p.lines){
        const ws=l.words.filter(w=>/[\p{L}\p{N}€$%]/u.test(w.text)||/^[:;,.!?…«»()–-]+$/.test(w.text)||w.confidence>60);
        if(!ws.some(w=>/[\p{L}\p{N}]/u.test(w.text))||ws.reduce((n,w)=>n+w.confidence,0)/ws.length<35)continue;
        const t=ws.map(w=>w.confidence<(/\d/.test(w.text)?65:45)?'[illisible]':w.text).join(' ').replace(/(\[illisible\] ?)+/g,'[illisible] ').trim();
        if(cur&&full&&/^[\p{Ll}\d(«[]/u.test(t))cur=/\p{L}-$/u.test(cur)?cur.slice(0,-1)+t:cur+' '+t;
        else{if(cur)out.push(cur);cur=t}
        full=l.bbox.x1-X>(W-X)*.8&&!/\d ?€$/.test(t);
      }
      if(cur)out.push(cur);
    }
    return out.join('\n');
  }
};
