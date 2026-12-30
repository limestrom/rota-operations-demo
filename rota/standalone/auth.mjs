// Sign-in for the online build, and for local use with ROTA_LOGIN=1.
// Credentials come from three places: the owner password, ROTA_DEMO_USERS, and the rota_accounts table.
import {hex,sha,same,randomHex,verifyPassword} from './passwords.mjs';
const WINDOW=10*60*1000, LIMIT=10, PREFIX='rota-auth-fail/', SESSION=12*60*60*1000;
export const emailShape=/^[a-z0-9.!#$%&'*+/=?^_{}|~-]+@[a-z0-9.-]+\.[a-z]{2,}$/;
export const demoOwner='owner@demo.invalid';
const stampOf=async text=>hex(await sha('rota-stamp:'+text)).slice(0,32);
const personId=async email=>'u-'+hex(await sha(email)).slice(0,32);

// ROTA_DEMO_USERS: [{"email":"…","name":"…","password":"…"}]. A bad entry is skipped; the owner still signs in.
export function personalAccounts(raw,reserved=demoOwner){
  if(!raw)return [];
  let list;
  try{list=JSON.parse(raw);}catch{console.warn('ROTA_DEMO_USERS geçerli JSON değil; kişisel hesaplar kapalı.');return [];}
  if(!Array.isArray(list)){console.warn('ROTA_DEMO_USERS bir liste olmalı; kişisel hesaplar kapalı.');return [];}
  const seen=new Set(),accounts=[];
  list.slice(0,100).forEach((entry,index)=>{
    const email=typeof entry?.email==='string'?entry.email.trim().toLowerCase():'';
    const password=entry?.password;
    if(email.length>254||!emailShape.test(email)||email===reserved||seen.has(email)||typeof password!=='string'||password.length<24||password.length>100){
      console.warn('ROTA_DEMO_USERS: '+(index+1)+'. kayıt atlandı (e-posta geçersiz/tekrar ya da şifre 24–100 karakter değil).');return;
    }
    seen.add(email);
    const name=typeof entry.name==='string'&&entry.name.trim()?entry.name.trim().slice(0,120):email;
    accounts.push({email,name,password});
  });
  return accounts;
}

export function credentials(db,ownerSecret,fixed){
  // The current credential for an e-mail. A changed password changes the stamp, which ends its sessions.
  async function lookup(email){
    if(email===demoOwner)return {owner:true,email,name:'Demo Operasyon',stamp:await stampOf(ownerSecret)};
    const entry=fixed.find(x=>x.email===email);
    if(entry)return {id:await personId(email),email,name:entry.name,stamp:await stampOf(entry.password)};
    const row=await db.get('SELECT email,name,hash,must_change FROM rota_accounts WHERE email = ?',[email]);
    return row?{id:await personId(email),email,name:row.name,stamp:await stampOf(row.hash),stored:true,hash:row.hash,mustChange:!!row.must_change}:null;
  }
  return {
    lookup,
    async check(user,password){
      const name=String(user||'').trim().toLowerCase(),secret=String(password||'');
      if(!name||name.length>254||!secret||secret.length>200)return null;
      if(name==='demo'||name===demoOwner)return same(await sha(secret),await sha(ownerSecret))?lookup(demoOwner):null;
      const entry=fixed.find(x=>x.email===name);
      if(entry)return same(await sha(secret),await sha(entry.password))?lookup(name):null;
      const person=await lookup(name);
      return await verifyPassword(secret,person?.hash)?person:null;
    }
  };
}

export function basicPair(header){
  if(!header||header.length>512||!header.startsWith('Basic '))return null;
  let text;
  try{text=new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(header.slice(6)),c=>c.charCodeAt(0)))}catch{return null;}
  const colon=text.indexOf(':');
  return colon<1?null:[text.slice(0,colon),text.slice(colon+1)];
}

export const cookieName=secure=>secure?'__Host-rota':'rota';
export function readCookie(request,secure){
  const match=(request.headers.get('Cookie')||'').split(/;\s*/).find(x=>x.startsWith(cookieName(secure)+'='));
  const value=match?.slice(cookieName(secure).length+1)||'';
  return /^[0-9a-f]{64}$/.test(value)?value:'';
}
export const cookie=(value,secure,seconds=SESSION/1000)=>cookieName(secure)+'='+value+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+seconds+(secure?'; Secure':'');
export async function openSession(db,person,now=Date.now()){
  const token=randomHex(32);
  await db.batch([
    ['DELETE FROM rota_sessions WHERE expires_at < ?',[now]],
    ['INSERT INTO rota_sessions(id,email,stamp,expires_at) VALUES(?,?,?,?)',[hex(await sha(token)),person.email,person.stamp,now+SESSION]]
  ]);
  return token;
}
export async function readSession(db,token,lookup,now=Date.now()){
  if(!token)return null;
  const row=await db.get('SELECT email,stamp FROM rota_sessions WHERE id = ? AND expires_at > ?',[hex(await sha(token)),now]);
  const person=row&&await lookup(row.email);
  return person&&person.stamp===row.stamp?person:null;
}
export const closeSession=async(db,token)=>token&&db.batch([['DELETE FROM rota_sessions WHERE id = ?',[hex(await sha(token))]]]);

// Failed sign-ins per network address, kept in rota_objects.
export async function limiter(db,address,now=Date.now()){
  const key=PREFIX+hex(await sha(address)),window=String(Math.floor(now/WINDOW));
  const row=await db.get('SELECT value, etag FROM rota_objects WHERE k = ?',[key]);
  return {
    blocked:row?.etag===window&&Number(row.value)>=LIMIT,
    retryAfter:Math.ceil((WINDOW-now%WINDOW)/1000),
    async fail(){
      await db.batch([
        ['DELETE FROM rota_objects WHERE k >= ? AND k < ? AND etag <> ?',[PREFIX,PREFIX+'~',window]],
        ["INSERT INTO rota_objects(k,value,etag) VALUES(?,'1',?) ON CONFLICT(k) DO UPDATE SET value=CASE WHEN etag=excluded.etag THEN CAST(CAST(value AS INTEGER)+1 AS TEXT) ELSE '1' END, etag=excluded.etag",[key,window]]
      ]);
    }
  };
}
