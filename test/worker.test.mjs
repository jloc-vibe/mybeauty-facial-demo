import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {readFileSync, mkdtempSync, mkdirSync, rmSync} from 'node:fs';
import {once} from 'node:events';
import {createServer} from 'node:net';
import {spawn, execFileSync} from 'node:child_process';
import {setTimeout as sleep} from 'node:timers/promises';

test('Worker assets, D1, login, publishing and visibility', {timeout:105000},async t=>{
  mkdirSync('.wrangler',{recursive:true});
  const temp=mkdtempSync('.wrangler/test-');
  const cli='node_modules/.bin/wrangler';
  const env={...process.env,WRANGLER_SEND_METRICS:'false',WRANGLER_HIDE_BANNER:'true'};
  const email='demo@example.invalid',password=randomBytes(24).toString('hex');
  const migrate=()=>execFileSync(cli,['d1','migrations','apply','DB','--local','--persist-to',temp],{env,stdio:'pipe'});
  migrate();
  const server=createServer().listen(0,'127.0.0.1');
  await once(server,'listening');
  const port=server.address().port;
  server.close();
  await once(server,'close');
  const origin='http://127.0.0.1:'+port;
  const child=spawn(cli,['dev','--local','--ip','127.0.0.1','--port',String(port),'--persist-to',temp,
    '--var','ADMIN_EMAIL:'+email,'--var','ADMIN_PASSWORD:'+password,'--show-interactive-dev-session=false'],
    {env,stdio:['ignore','pipe','pipe'],detached:true});
  let log='';
  for(const stream of [child.stdout,child.stderr])stream.on('data',s=>log=(log+s).slice(-2300));
  t.after(async()=>{
    if(child.exitCode===null){
      const done=once(child,'exit');
      process.kill(-child.pid,'SIGTERM');
      await done;
    }
    rmSync(temp,{recursive:true,force:true});
  });
  let ready=false;
  for(let attempt=0;attempt<120&&child.exitCode===null;attempt++){
    try{if((await fetch(origin+'/')).ok){ready=true;break}}catch{}
    await sleep(250);
  }
  assert.ok(ready,log.replaceAll(password,'[hidden]'));
  const request=(path,init)=>fetch(origin+path,init);
  const ok=async res=>{
    if(res.status!==200)assert.fail(res.status+' '+(await res.text()).slice(0,130));
    return res.json();
  };
  const pages=['/','/admin/','/admin','/admin.html'];
  for(const path of pages){
    const response=await request(path);
    assert.equal(response.status,200,path);
    const text=await response.text();
    assert.ok(!text.includes(password)&&!text.includes('chatgpt.site'));
    if(path==='/admin/')assert.match(text,/id="pagesLogin"/);
  }
  const guest=()=>request('/api/catalog').then(ok);
  const initial=await guest();
  assert.equal(initial.state.items.length,9);
  for(const path of [initial.state.cover,...initial.state.items.map(t=>t.image)]){
    const response=await request(path);
    assert.equal(response.headers.get('content-type'),'image/webp');
    assert.ok((await response.arrayBuffer()).byteLength>20000);
  }
  assert.equal((await request('/api/catalog?rev='+initial.rev)).status,204);
  const headers={Origin:origin,'X-Beauty-Client':'pages'};
  const login=(pass,from=origin)=>request('/api/editor/login',{method:'POST',headers:{...headers,Origin:from},body:new URLSearchParams({email,password:pass})});
  const api='/api/editor/catalog';
  assert.equal((await request(api,{headers})).status,403);
  assert.equal((await login('not-a-secret')).status,401);
  assert.equal((await login(password,'https://unrelated.invalid')).status,403);
  const entry=await ok(await login(password));
  assert.ok(entry.token);
  assert.equal(entry.rev,initial.rev);
  headers['X-Beauty-Session']=entry.token;
  const save=doc=>request(api,{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(doc)});
  const edited=structuredClone(initial);
  edited.state.words.hero='新客優惠';
  edited.state.items[0].price=412;
  edited.state.types.push('新分類');
  edited.state.items[0].type='新分類';
  const photo=Buffer.alloc(1250000);
  photo.set([255,216,255,224]);photo.set([255,217],photo.length-2);
  edited.state.items[0].image='data:image/jpeg;base64,'+photo.toString('base64');
  const saved=await ok(await save(edited));
  assert.notEqual(saved.rev,initial.rev);
  const changed=await ok(await request('/api/catalog?rev='+initial.rev));
  assert.equal(changed.state.words.hero,'新客優惠');
  assert.equal(changed.state.items[0].price,412);
  assert.equal(changed.state.items[0].type,'新分類');
  assert.equal((await save(initial)).status,409);
  const image=changed.state.items[0].image;
  assert.ok(image.startsWith('/uploads/'));
  const response=await request(image);
  assert.equal(response.headers.get('content-type'),'image/jpeg');
  assert.ok(photo.equals(Buffer.from(await response.arrayBuffer())));
  saved.state.items[0].hidden=true;
  const hidden=await ok(await save(saved));
  assert.equal((await guest()).state.items.length,8);
  assert.ok(!(await guest()).state.types.includes('新分類'));
  assert.equal((await request(image)).status,404);
  assert.equal((await request(image,{headers})).status,200);
  hidden.state.items.shift();
  await ok(await save(hidden));
  assert.equal((await request(image,{headers})).status,404);
  assert.equal((await request('/api/editor/logout',{headers,method:'POST'})).status,200);
  assert.equal((await request(api,{headers})).status,403);
  assert.equal((await save(initial)).status,403);
  const html=readFileSync('public/index.html','utf8');
  assert.ok(!html.includes('chatgpt.site'));
});
