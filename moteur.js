// Voix neuronale française « Siwis » (Piper, CC-BY 4.0), calculée sur l'appareil : aucun texte n'est envoyé.
importScripts('ort.js','phonemize.js');
const FILES={model:['siwis.onnx.0,siwis.onnx.1',31951851],ort:['ort-wasm-simd.wasm',10595041],pw:['phonemize.wasm',635212],pd:['phonemes.bin',878481]};
const TOTAL=Object.values(FILES).reduce((n,f)=>n+f[1],0),VERSION='siwis-app-1';
let got=0,sess,bin={};
const idb=new Promise(r=>{try{const q=indexedDB.open('lecteur-voix',1);setTimeout(()=>r(null),4000);q.onupgradeneeded=()=>q.result.createObjectStore('f');q.onsuccess=()=>r(q.result);q.onerror=()=>r(null)}catch{r(null)}});
const tx=async(mode,f)=>{const d=await idb;if(!d)return;return new Promise(r=>{try{const t=d.transaction('f',mode),q=f(t.objectStore('f'));t.oncomplete=()=>r(q.result);t.onerror=t.onabort=()=>r()}catch{r()}})};
async function file(k){
  const [name,size]=FILES[k],key=VERSION+k,add=n=>{got+=n;postMessage({t:'load',p:Math.min(99,Math.floor(100*got/TOTAL))})};
  const c=await tx('readonly',o=>o.get(key));if(c?.byteLength===size){add(size);return c}
  const out=new Uint8Array(size);let n=0;
  // Le modèle est coupé en morceaux de moins de 25 Mo
  for(const part of name.split(',')){
  const r=await fetch(part);if(!r.ok)throw new Error('http '+r.status);const rd=r.body.getReader();
  for(;;){const{done,value}=await rd.read();if(done)break;if(n+value.length>size)throw new Error('taille');out.set(value,n);n+=value.length;add(value.length)}}
  if(n!==size)throw new Error('taille');
  await tx('readwrite',o=>o.put(out.buffer,key));return out.buffer;
}
async function phonemes(text){
  let res,err='';
  const m=await createPiperPhonemize({wasmBinary:bin.pw,getPreloadedPackage:()=>bin.pd,noInitialRun:true,locateFile:x=>x,
    print:l=>{try{res=JSON.parse(l)}catch{}},printErr:l=>err=l});
  m.callMain(['-l','fr','--input',JSON.stringify([{text}]),'--espeak_data','/espeak-ng-data']);
  if(!res)throw new Error('phonemes '+err);return res.phoneme_ids;
}
async function speak(text,rate){
  const ids=await phonemes(text);if(ids.length<4)return new Float32Array(2205);
  const o=await sess.run({input:new ort.Tensor('int64',BigInt64Array.from(ids,BigInt),[1,ids.length]),input_lengths:new ort.Tensor('int64',BigInt64Array.of(BigInt(ids.length)),[1]),scales:new ort.Tensor('float32',Float32Array.of(.667,1/rate,.8),[3])});
  const a=Object.values(o)[0].data;let i=0,j=a.length;
  while(i<j&&Math.abs(a[i])<.008)i++;while(j>i&&Math.abs(a[j-1])<.008)j--;
  return a.slice(Math.max(0,i-400),Math.min(a.length,j+700));
}
let chain=Promise.resolve();const dropped=new Set();
onmessage=({data:d})=>{
  if(d.t==='drop'){d.ids.forEach(i=>dropped.add(i));return}
  chain=chain.then(async()=>{
    if(d.t==='init')try{
      for(const k in FILES)bin[k]=await file(k);
      ort.env.wasm.numThreads=1;ort.env.wasm.proxy=false;ort.env.wasm.wasmBinary=bin.ort;// Copie gardée sur l'appareil : la voix démarre sans réseau
      ort.env.wasm.wasmPaths={'ort-wasm-simd.wasm':URL.createObjectURL(new Blob([bin.ort],{type:'application/wasm'}))};
      sess=await ort.InferenceSession.create(new Uint8Array(bin.model),{executionProviders:['wasm'],graphOptimizationLevel:'all'});
      bin.model=bin.ort=null;
      await new Promise(r=>setTimeout(r));
      const t=performance.now(),a=await speak('Bonjour, la voix est prête à lire vos documents.',1);
      postMessage({t:'ready',rtf:(performance.now()-t)/1000/(a.length/22050)});
    }catch(e){postMessage({t:'fail',m:String(e?.message||e)})}
    else if(d.t==='say'){ if(dropped.delete(d.id))return;
      try{const a=await speak(d.text,d.rate);postMessage({t:'pcm',id:d.id,a},[a.buffer])}catch(e){postMessage({t:'err',id:d.id,m:String(e?.message||e)})}}
  });
};
