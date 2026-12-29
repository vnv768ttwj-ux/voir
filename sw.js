// Garde l'application sur l'appareil, puis la met à jour en arrière-plan à chaque ouverture.
const CACHE='voir-lire-ecouter-1';
const BASE=['./','shell.js','couleurs-calculs.js','couleurs.js','texte.js','loupe.js','documents.js','demarrage.js','pdf.min.js','pdf.worker.min.js','jszip.min.js','manifest.webmanifest','icon-192.png','icon-512.png','maskable-512.png','apple-touch-icon.png'];
// Lecture d'image : prise ensuite, sans retarder l'installation
const OCR=['tesseract.min.js','worker.min.js','tesseract-core-simd-lstm.wasm.js','fra.traineddata.gz'];
const fill=async()=>{
  const got=await Promise.all(BASE.map(async f=>{const r=await fetch(f,{cache:'no-cache'});if(!r.ok)throw Error(f);return[f,r]}));
  const c=await caches.open(CACHE);await Promise.all(got.map(([f,r])=>c.put(f,r)));
};
const more=async()=>{const c=await caches.open(CACHE);for(const f of OCR)if(!await c.match(f))await c.add(f)};
addEventListener('install',e=>e.waitUntil(fill().then(()=>skipWaiting())));
addEventListener('activate',e=>e.waitUntil((async()=>{for(const n of await caches.keys())if(n.startsWith('voir-lire-ecouter-')&&n!==CACHE)await caches.delete(n);await clients.claim()})()));
addEventListener('message',e=>{if(e.data==='ocr')e.waitUntil(more().catch(()=>{}))});
addEventListener('fetch',e=>{
  const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin||!u.href.startsWith(registration.scope))return;
  const page=e.request.mode==='navigate',path=u.href.slice(registration.scope.length).split(/[?#]/)[0];
  // Les gros fichiers de la voix sont gardés par la voix elle-même
  if(/^(siwis\.onnx\.\d|ort-wasm-simd\.wasm|phonemes\.bin|phonemize\.wasm)$/.test(path))return;
  e.respondWith((async()=>{
    const c=await caches.open(CACHE),hit=await c.match(page?'./':e.request,{ignoreSearch:true});if(hit)return hit;
    const r=await fetch(e.request);if(r.ok&&/^(tesseract|worker\.min|fra\.|moteur|ort\.js|phonemize\.js)/.test(path))await c.put(e.request,r.clone());return r;
  })());
  if(page)e.waitUntil(fill().catch(()=>{}));
});
