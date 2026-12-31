import {Buffer} from 'node:buffer';
const prefix='data:image/jpeg;base64,';
// Keep each encoded image below D1's 2 MB row limit, independent of the catalogue.
function jpegContent(url){
 check(typeof url==='string'&&url.startsWith(prefix),'請重新選擇 JPEG 圖片。');
 const text=url.slice(prefix.length);
 check(text.length<=1666668,'圖片太大，請選擇較小的圖片。',413);
 const bytes=Buffer.from(text,'base64');
 check(bytes.length<=1250000,'圖片太大，請選擇較小的圖片。',413);
 check(bytes.length>32&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255&&
       bytes.at(-2)===255&&bytes.at(-1)===217&&bytes.toString('base64')===text,
       '無法辨識圖片，請重新選擇圖片。');
 return text;
}
export class RequestProblem extends Error{
 constructor(message,status=400){super(message);this.status=status}
}
export function check(ok,message='資料格式有誤，請檢查輸入內容。',status=400){
 if(!ok)throw new RequestProblem(message,status);
}
const maxBody=2800000;
export async function readJson(req){
 check(req.headers.get('content-type')?.split(';')[0].trim().toLowerCase()==='application/json','請使用後台表格儲存資料。',415);
 const limit='上載內容太大，請先縮小圖片。';
 check(req.body&&Number(req.headers.get('content-length')||0)<=maxBody,limit,413);
 const text=await readText(req,maxBody,limit);
 try{return JSON.parse(text)}
 catch{throw new RequestProblem('無法讀取表格，請重試。')}
}
export async function readText(req,bytes,limit){
 const reader=req.body.getReader(),decoder=new TextDecoder();
 let text='',length=0;
 while(true){
  const {value,done}=await reader.read();
  if(done)break;
  length+=value.length;
  if(length>bytes){await reader.cancel();throw new RequestProblem(limit,413)}
  text+=decoder.decode(value,{stream:true});
 }
 return text+decoder.decode();
}
function str(x,max,required=false){
 check(typeof x==='string'&&x.length<=max&&(!required||x.trim().length>0));
 return x.trim();
}
function num(n,max){check(Number.isSafeInteger(n)&&n>=0&&n<=max);return n}
function bool(v){check(typeof v==='boolean');return v}
function options(v){
 check(Array.isArray(v)&&v.length<=760);
 const list=v.map(x=>str(x,1500,true));
 check(list.join('\n').length<=1500);
 return list;
}
export function pictures(state){return [state.cover,...state.items.map(x=>x.image)]}
export function normalize(input,previous){
 check(input&&input.words&&Array.isArray(input.items)&&Array.isArray(input.types));
 check(input.items.length<=300&&input.types.length>=1&&input.types.length<=100,'最多可設 300 款療程及 100 個分類，請保留至少一個分類。');
 const types=input.types.map(t=>str(t,20,true));
 check(new Set(types).size===types.length,'分類名稱不可重複。');
 const ids=new Set(),known=new Set(pictures(previous)),uploads=[];
 function image(value){
   if(known.has(value))return value;
   check(uploads.length<1,'請逐張儲存圖片。');
   const path='/uploads/'+crypto.randomUUID()+'.jpg';
   uploads.push({path,jpeg:jpegContent(value)});
   return path;
 }
 const cover=image(input.cover),words={};
 for(const key of Object.keys(previous.words))words[key]=str(input.words[key],2000,['brand','title','hero'].includes(key));
 check(!words.phone||/^[1-9]\d{6,14}$/.test(words.phone),'請輸入連地區碼的 WhatsApp 號碼，或留空。');
 const items=input.items.map(x=>{
  check(x&&typeof x.id==='string'&&/^t[0-9]{1,18}$/.test(x.id)&&!ids.has(x.id)&&types.includes(x.type));
  ids.add(x.id);
  const a=options(x.a),b=options(x.b);
  check(!b.length||a.length,'請填寫 A 組選項。');
  return {id:x.id,name:str(x.name,40,true),badge:str(x.badge,16),type:x.type,desc:str(x.desc,600),
   price:num(x.price,999999),time:num(x.time,1440),perk:bool(x.perk),hidden:bool(x.hidden),image:image(x.image),a,b};
 });
 const featured=(items.find(x=>!x.hidden&&x.id===input.featured)||items.find(x=>!x.hidden))?.id||'';
 const state={key:previous.key,words,cover,coverChanged:cover!=='/assets/cover.webp',types,items,featured};
 const payload=JSON.stringify(state);
 check(new TextEncoder().encode(payload).length<=1000000,'療程內容太長，請縮短介紹或選項。',413);
 return {payload,state,uploads};
}
export const conflict='其他視窗已發佈新內容，請重新載入後再修改。';
