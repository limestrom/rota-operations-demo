import {bucket} from './storage.mjs';
import {d1Database} from './database.mjs';
import {secure} from './runtime.mjs';
import {personalAccounts} from './auth.mjs';
import {gate} from './gate.mjs';
const plain=(text,status)=>secure(new Response(text,{status,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}}));
export default {async fetch(request,env){
  if(!env.DB||typeof env.ROTA_DEMO_PASSWORD!=='string'||env.ROTA_DEMO_PASSWORD.length<24)
    return plain('Rota demo kurulumu henüz tamamlanmadı.',503);
  const db=d1Database(env.DB);
  try{
    return await gate(request,{db,store:bucket((sql,args)=>db.get(sql,args)),ownerSecret:env.ROTA_DEMO_PASSWORD,
      fixed:personalAccounts(env.ROTA_DEMO_USERS),address:request.headers.get('CF-Connecting-IP')||'unknown',secureCookie:new URL(request.url).protocol==='https:'});
  }catch(error){console.error(error.message);return plain('Rota şu anda yanıt veremiyor. Veritabanı şemasının güncel olduğunu kontrol et.',503);}
}};
