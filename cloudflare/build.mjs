// Run with Node 22+. Generate only static assets; the Worker owns /api/ and /uploads/.
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile,readdir,lstat} from 'node:fs/promises';
import {Script} from 'node:vm';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';

const root=fileURLToPath(new URL('../',import.meta.url));
const out=join(root,'public');
const read=async name=>(await readFile(join(root,name),'utf8')).replaceAll('\r\n','\n');
const files=new Map();
function patch(source,match,value){
  const result=source.replace(match,()=>value);
  if(result===source)throw Error('Input template changed near: '+String(match).slice(0,70));
  return result;
}
const policy="default-src 'none'; style-src 'unsafe-inline'; font-src data:; img-src 'self' data: blob:; connect-src 'self'; form-action 'none'; base-uri 'none'; object-src 'none'";
function finish(html){
  const hashes=[];
  for(const [,script] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)){
    new Script(script);
    hashes.push("'sha256-"+createHash('sha256').update(script).digest('base64')+"'");
  }
  if(!hashes.length)throw Error('No scripts found');
  const result=patch(html,/<meta http-equiv="Content-Security-Policy"[^>]+>/,
    '<meta http-equiv="Content-Security-Policy" content="'+policy+'; script-src '+hashes.join(' ')+'">');
  if(/chatgpt\.site|@@\w+@@|SIGNOUT_LINK|localStorage|sessionStorage/i.test(result))throw Error('Unexpected external URL, storage or placeholder');
  return result;
}

// This function runs in the browser, inside openGuest. Never mark the fallback
// as live based on its build-time revision; the first read is unconditional.
function connectCatalog(){
  const note=$('#syncNote'), price=$('#priceNotice'), retryButton=note.querySelector('button');
  let revision=null,running=false,again=false,rendered=false,changedTimer;
  const fallbackText='離線示範｜以下為示範療程及參考價，並非店舖最新資料。';
  const interrupted='暫時無法更新，現正顯示上次讀取的價目。預約前請向店舖確認。';
  function markLive(live){
    note.hidden=live;
    price.hidden=live;
    note.firstChild.nodeValue=price.textContent=revision===null?fallbackText:interrupted;
  }
  function display(next){
    const first=!rendered;
    if(next)state=publicImages(next.state);
    const active=$('#filters [aria-pressed="true"]');
    const category=active&&active.dataset.filter!=='0'?active.textContent:null;
    const open=$$('#faq details').map(d=>d.open);
    // Draft links can contain old prices. Ask visitors to reselect after a change.
    const draft=$$('dialog[open]');
    draft.reverse().forEach(dialog=>dialog.close());
    wait.hidden=true;
    $('#site').hidden=false;
    renderSite();
    const selected=category?$$('#filters button').findIndex(b=>b.textContent===category):-1;
    if(selected>0)listCards(selected);
    $$('#faq details').forEach((d,i)=>{d.open=!!open[i]});
    if(next)revision=next.rev;
    rendered=true;
    markLive(!!next);
    if(first&&location.hash){
      const target=document.getElementById(location.hash.slice(1));
      if(target)target.scrollIntoView();
    }
    if(draft.length){
      const notice=$('#updated');
      notice.hidden=false;
      clearTimeout(changedTimer);
      changedTimer=setTimeout(()=>notice.hidden=true,6000);
    }
  }
  async function refresh(){
    if(document.hidden)return;
    if(running){again=true;return}
    running=true;retryButton.disabled=true;
    const controller=typeof AbortController==='function'?new AbortController():null;
    let timer;
    const slow=setTimeout(()=>{if(!rendered)display(null);else markLive(false)},2500);
    try{
      const path='/api/catalog'+(revision===null?'':'?rev='+encodeURIComponent(revision));
      const request=fetch(path,{cache:'no-store',credentials:'omit',redirect:'error',
        signal:controller?controller.signal:undefined}).then(response=>{
        if(!response.ok)throw Error('catalog');
        return response.status===204&&revision!==null?null:response.json();
      });
      const timeout=new Promise((_,reject)=>{
        timer=setTimeout(()=>{if(controller)controller.abort();reject(Error('timeout'))},10000);
      });
      const next=await Promise.race([request,timeout]);
      if(!next&&revision!==null){markLive(true);return}
      if(!next||!next.rev||!next.state||!next.state.words||!Array.isArray(next.state.items))throw Error('catalog');
      if(next.rev===revision)markLive(true);
      else display(next);
    }catch(error){
      if(!rendered)display(null);
      else markLive(false);
    }finally{
      clearTimeout(timer);clearTimeout(slow);
      running=false;retryButton.disabled=false;
      if(again){again=false;refresh()}
    }
  }
  retryButton.onclick=refresh;
  document.addEventListener('visibilitychange',refresh);
  addEventListener('pageshow',e=>{if(e.persisted)refresh()});
  addEventListener('focus',refresh);
  addEventListener('online',refresh);
  addEventListener('offline',()=>{if(rendered)markLive(false)});
  try{
    const channel=new BroadcastChannel('mybeauty-published');
    channel.onmessage=refresh;
  }catch(error){ /* Polling also covers other devices and private browsing. */ }
  setInterval(refresh,20000);
  refresh();
}

// Exact base64 payload length, accounting for padding. Reduce quality first,
// then resize high-entropy images while preserving their original aspect ratio.
function encodeJPEG(source,quality){
  const maximum=1250000;
  let canvas=source;
  for(;;){
    for(const q of [quality,.84,.78,.72]){
      const data=canvas.toDataURL('image/jpeg',q);
      if(!data.startsWith('data:image/jpeg;base64,'))throw Error('無法處理圖片。');
      const padding=data.endsWith('==')?2:data.endsWith('=')?1:0;
      if((data.length-data.indexOf(',')-1)*3/4-padding<=maximum)return data;
    }
    const edge=Math.floor(Math.max(canvas.width,canvas.height)*.85);
    if(edge<1)throw Error('請選擇較小的圖片。');
    const scale=edge/Math.max(source.width,source.height);
    canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(source.width*scale));
    canvas.height=Math.max(1,Math.round(source.height*scale));
    const ctx=canvas.getContext('2d');
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(source,0,0,canvas.width,canvas.height);
  }
}
function announcePublication(){
  try{
    const channel=new BroadcastChannel('mybeauty-published');
    channel.postMessage('changed');
    channel.close();
  }catch(error){ /* Browsers without this API refresh on focus or by polling. */ }
}
const useSameOrigin=html=>patch(html,/const API="https:\/\/[^"]+";/,'const API=location.origin;');

let guest=useSameOrigin(await read('index.html'));
const offline=JSON.parse(guest.match(/<script id="publicCatalog" type="application\/json">([^<]+)<\/script>/)[1]).state;
const pictures=new Set(['cover',...Array.from({length:9},(_,i)=>'t'+i)]);
if(offline.items.length!==9||new Set(offline.items.map(i=>i.id)).size!==9||
  offline.items.some(i=>i.hidden||!/^t[0-8]$/.test(i.id)||i.image!=='/assets/'+i.id+'.webp')||
  offline.cover!=='/assets/cover.webp'||offline.words.phone){
  throw Error('The bundled fallback must contain only the approved nine public demo records and local images.');
}
guest=patch(guest,/<p role="status" style="margin:22px 0">[^<]+<\/p>\s*<button class="pill">重新載入<\/button>/,
  '<p role="status" style="margin:22px 0">正在載入店舖最新療程…</p><button class="pill" hidden>重新載入</button><noscript>請啟用 JavaScript。以下僅為示範價目。');
guest=patch(guest,/<\/article>\s*<\/div>\s*<script id="publicCatalog"/,'</article></noscript></div>\n<script id="publicCatalog"');
guest=patch(guest,'#syncNote{background:', '#updated{position:fixed;z-index:80;bottom:16px;left:50%;transform:translateX(-50%);width:max-content;max-width:90%;background:var(--green);color:white;padding:12px 18px;border-radius:12px}#syncNote{background:');
guest=patch(guest,'<div id="site" hidden>', '<div id="updated" role="status" hidden>療程資料已更新，請重新選擇並確認價格。</div>\n<div id="site" hidden>');
guest=patch(guest,/  wait.hidden=true;[\s\S]*?\n}\nopenGuest\(\)/,connectCatalog.toString()+'\nconnectCatalog();\n}\nopenGuest()');
guest=patch(guest,'目前顯示示範價目，請用 Safari 或 Chrome 開啟以查看最新療程。','未能載入療程。請重試或使用 Safari、Chrome 開啟。');
files.set('index.html',finish(guest));
let editor=useSameOrigin(await read('admin/index.html'));
editor=patch(editor,/\s*<p class="backup">.*?<\/p>/,'');
editor=editor.replaceAll('href="../"','href="/"').replace(/\.editor-card \.backup\{[^}]+\}\s*\.backup a\{[^}]+\}/,'');
editor=patch(editor,'function timedSignal(ms){',encodeJPEG.toString()+'\n'+announcePublication.toString()+'\nfunction timedSignal(ms){');
editor=patch(editor,"canvas.toDataURL('image/jpeg',.88)",'encodeJPEG(canvas,.88)');
editor=patch(editor,"cvs.toDataURL('image/jpeg',.91)",'encodeJPEG(cvs,.91)');
editor=patch(editor,'await preload(result.state);published=result.state;','announcePublication();\n          await preload(result.state);published=result.state;');
files.set('admin/index.html',finish(editor));
files.set('admin.html',(await read('admin.html')).replaceAll('./admin/','/admin/'));
for(const name of pictures){
  const path='assets/'+name+'.webp';
  files.set(path,await readFile(join(root,path)));
}
files.set('_headers',`/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Content-Security-Policy: frame-ancestors 'none'; base-uri 'none'; object-src 'none'
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  X-Robots-Tag: noindex, nofollow
  Cache-Control: no-store
`);

// Build repeatedly without deleting directories or replacing unrelated files.
async function ensureDirectory(dir){
  await mkdir(dir,{recursive:true});
  if(!(await lstat(dir)).isDirectory())throw Error('Unsafe output directory: '+dir);
}
await ensureDirectory(out);
await ensureDirectory(join(out,'admin'));
await ensureDirectory(join(out,'assets'));
for(const dir of ['','admin','assets']){
  for(const name of await readdir(join(out,dir),{withFileTypes:true})){
    if(!dir&&['admin','assets'].includes(name.name)&&name.isDirectory())continue;
    const relative=join(dir,name.name).replaceAll('\\','/');
    if(!files.has(relative)||!name.isFile())throw Error('Unexpected public output file: '+relative);
  }
}
for(const [name,data] of files)await writeFile(join(out,name),data);
console.log('Built '+files.size+' static files in public/');
