import {Buffer} from 'node:buffer';
import {createHash, createHmac, randomBytes, timingSafeEqual} from 'node:crypto';
import {RequestProblem, check, readText, readJson, normalize, pictures, conflict} from './catalog.mjs';

const headers = {
  'Cache-Control':'private, no-store, max-age=0',
  'X-Content-Type-Options':'nosniff',
  'X-Robots-Tag':'noindex, nofollow',
  'Cross-Origin-Resource-Policy':'same-origin',
  'Referrer-Policy':'no-referrer'
};
const json=(body,status=200)=>Response.json(body,{status,headers});
const expiry=8*3600*1000;
const fingerprint=value=>createHash('sha256').update(value).digest();
const key=(env,context,value)=>createHmac('sha256',env.ADMIN_PASSWORD)
    .update(JSON.stringify([context,env.ADMIN_EMAIL,value])).digest('hex');
function configured(env){
  return typeof env.ADMIN_EMAIL==='string'&&/^[^@\s]+@[^@\s]+$/.test(env.ADMIN_EMAIL.trim())
    &&typeof env.ADMIN_PASSWORD==='string'&&env.ADMIN_PASSWORD.length>=12&&env.ADMIN_PASSWORD.length<=256;
}
function allowClient(req){
  const origin=req.headers.get('Origin');
  check(req.headers.get('X-Beauty-Client')==='pages'&&
        (!origin||origin===new URL(req.url).origin)&&
        [null,'same-origin'].includes(req.headers.get('Sec-Fetch-Site'))&&
        (req.method==='GET'||!!origin),'請從此網站的管理後台登入。',403);
}
function lookup(req,env){
  const token=req.headers.get('X-Beauty-Session');
  if(!configured(env)||!token||!/^[a-f0-9]{64}$/.test(token))return null;
  return key(env,'session',token);
}
async function validSession(req,env){
  const hash=lookup(req,env);
  if(!hash)return false;
  allowClient(req);
  return !!await env.DB.prepare('SELECT 1 FROM beauty_sessions WHERE lookup=? AND expires>?')
    .bind(hash,Date.now()).first();
}
async function catalogue(db,rev=null){
  const row=await db.prepare('SELECT rev, CASE WHEN rev=? THEN NULL ELSE payload END AS payload FROM beauty_store WHERE id=1')
    .bind(rev).first();
  if(!row)throw Error('Catalogue not initialized');
  if(row.rev===rev)return null;
  return {rev:row.rev,state:JSON.parse(row.payload)};
}
function publicView({rev,state}){
  const items=state.items.filter(t=>!t.hidden);
  return {rev,state:{...state,items,
    types:state.types.filter(t=>items.some(i=>i.type===t)),
    featured:(items.find(t=>t.id===state.featured)||items[0])?.id||''}};
}
async function signIn(req,env){
  check(configured(env),'管理員尚未設定登入電郵及密碼。請聯絡網站負責人。',503);
  check(req.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase()==='application/x-www-form-urlencoded'&&req.body,'請在登入頁輸入資料。',415);
  const form=new URLSearchParams(await readText(req,4096,'登入資料太長。'));
  const user=(form.get('email')||'').trim().toLowerCase(),password=form.get('password')||'';
  const db=env.DB,now=Date.now();
  const bucket=key(env,'login-source',req.headers.get('CF-Connecting-IP')||'local');
  const [,count]=await db.batch([
    db.prepare('DELETE FROM beauty_limits WHERE expires<=?').bind(now),
    db.prepare('INSERT INTO beauty_limits(bucket,attempts,expires) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET attempts=attempts+1 RETURNING attempts')
      .bind(bucket,now+600000)
  ]);
  check(count.results[0].attempts<=10,'嘗試次數過多，請於 10 分鐘後再試。',429);
  // Both configured values live in encrypted Worker secrets. No login details go to D1.
  const expected=fingerprint(JSON.stringify([env.ADMIN_EMAIL.trim().toLowerCase(),env.ADMIN_PASSWORD]));
  check(timingSafeEqual(expected,fingerprint(JSON.stringify([user,password]))),'電郵或密碼不正確，請重新輸入。',401);
  const token=randomBytes(32).toString('hex');
  const data=await catalogue(db);
  await db.batch([
    db.prepare('DELETE FROM beauty_sessions WHERE expires<=?').bind(now),
    db.prepare('INSERT INTO beauty_sessions(lookup,expires) VALUES(?,?)').bind(key(env,'session',token),now+expiry),
    db.prepare('DELETE FROM beauty_limits WHERE bucket=?').bind(bucket)
  ]);
  return json({token,...data});
}
async function publish(req,db){
  const body=await readJson(req);
  const previous=await catalogue(db);
  check(body?.rev===previous.rev,conflict,409);
  const {payload,state,uploads}=normalize(body.state,previous.state);
  const rev=crypto.randomUUID();
  // D1 batch is atomic. If another tab won, no images can be added or removed.
  const writes=[db.prepare('UPDATE beauty_store SET rev=?,payload=?,updated_at=CURRENT_TIMESTAMP WHERE id=1 AND rev=?')
    .bind(rev,payload,previous.rev)];
  for(const {path,jpeg} of uploads){
    writes.push(db.prepare('INSERT INTO beauty_images(path,jpeg) SELECT ?,? WHERE EXISTS(SELECT 1 FROM beauty_store WHERE id=1 AND rev=?)')
      .bind(path,jpeg,rev));
  }
  const active=new Set(pictures(state));
  const removed=pictures(previous.state).filter(p=>p.startsWith('/uploads/')&&!active.has(p));
  if(removed.length){
    writes.push(db.prepare('DELETE FROM beauty_images WHERE path IN (SELECT value FROM json_each(?)) AND EXISTS(SELECT 1 FROM beauty_store WHERE id=1 AND rev=?)')
      .bind(JSON.stringify(removed),rev));
  }
  const [update]=await db.batch(writes);
  check(update.meta.changes===1,conflict,409);
  return json({rev,state});
}
async function route(req,env){
  const url=new URL(req.url), path=url.pathname, post=req.method==='POST';
  if(!env.DB)throw Error('No DB');
  if(path==='/api/catalog'&&req.method==='GET'){
    const catalog=await catalogue(env.DB,url.searchParams.get('rev'));
    return catalog?json(publicView(catalog)):new Response(null,{status:204,headers});
  }
  if(/^\/uploads\/[0-9a-f-]{36}\.jpg$/.test(path)&&req.method==='GET'){
    const data=await catalogue(env.DB);
    const active=pictures(publicView(data).state).includes(path);
    check(active||(pictures(data.state).includes(path)&&await validSession(req,env)),'找不到圖片。',404);
    const image=await env.DB.prepare('SELECT jpeg FROM beauty_images WHERE path=?').bind(path).first();
    check(image,'找不到圖片。',404);
    return new Response(Buffer.from(image.jpeg,'base64'),{headers:{...headers,'Content-Type':'image/jpeg'}});
  }
  if(path.startsWith('/api/editor/')){
    allowClient(req);
    if(path==='/api/editor/login'&&post)return signIn(req,env);
    if(path==='/api/editor/logout'&&post){
      const hash=lookup(req,env);
      if(hash)await env.DB.prepare('DELETE FROM beauty_sessions WHERE lookup=?').bind(hash).run();
      return json({success:true});
    }
    if(path==='/api/editor/catalog'){
      check(await validSession(req,env),'登入已過期，請重新登入。',403);
      if(req.method==='GET')return json(await catalogue(env.DB));
      if(post)return publish(req,env.DB);
    }
  }
  return json({error:'找不到此頁。'},404);
}
export default {
  async fetch(req,env){
    try{return await route(req,env)}
    catch(error){
      if(error instanceof RequestProblem)return json({error:error.message},error.status);
      return json({error:'未能連接資料庫，請稍後再試。'},503);
    }
  }
};
