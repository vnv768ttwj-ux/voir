SHELL.boot();
{
  let ask=null;const $=i=>document.getElementById(i),show=v=>{$('ip').hidden=!v;$('how').hidden=v};
  if(navigator.standalone)$('inst').hidden=true;
  addEventListener('beforeinstallprompt',e=>{e.preventDefault();ask=e;show(true)});
  $('install').onclick=async()=>{if(!ask)return;const a=ask;ask=null;show(false);a.prompt();await a.userChoice};
  addEventListener('appinstalled',()=>{$('inst').hidden=true});
  if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
  if('serviceWorker'in navigator)navigator.serviceWorker.ready.then(r=>setTimeout(()=>r.active?.postMessage('ocr'),4000));
}
