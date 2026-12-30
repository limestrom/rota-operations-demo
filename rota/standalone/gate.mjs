// Everything between the network and the app: sign-in, sign-out, own password, and account management.
import {run,secure} from './runtime.mjs';
import {credentials,basicPair,readCookie,cookie,openSession,readSession,closeSession,limiter,emailShape,demoOwner} from './auth.mjs';
import {hashPassword,verifyPassword,temporaryPassword} from './passwords.mjs';
import {loginPage,passwordPage} from './login-pages.mjs';
const html=(body,status=200,headers={})=>secure(new Response(body,{status,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',...headers}}));
const json=(body,status=200)=>secure(Response.json(body,{status,headers:{'Cache-Control':'no-store'}}));
const go=(to,headers={})=>secure(new Response(null,{status:303,headers:{Location:to,'Cache-Control':'no-store',...headers}}));
// Only a path on this site: no scheme, no //host, no backslash.
export const safeNext=value=>typeof value==='string'&&value.length<500&&/^\/(?![/\\])[^\\\s]*$/.test(value)&&!/^\/(giris|cikis|sifre)\b/.test(value)?value:'/';
async function form(request){
  const text=await request.text();
  return text.length>4000?new URLSearchParams():new URLSearchParams(text);
}
export const audit=(area,event,actor,record='')=>['INSERT INTO rota_audit(id,area,record_id,event,actor,at) VALUES(?,?,?,?,?,?)',[crypto.randomUUID(),area,record,event,actor,new Date().toISOString()]];

async function accounts(request,db,person,fixed){
  if(!person.owner)return json({error:'Bu işlem yalnız site sahibine açık.'},403);
  if(request.method==='GET')return json({available:true,accounts:await db.all('SELECT email,name,must_change AS mustChange,created_at AS createdAt FROM rota_accounts ORDER BY email'),fixed:fixed.map(x=>x.email)});
  if(request.method!=='POST')return json({error:'İşlem desteklenmiyor.'},405);
  let data;try{const text=await request.text();data=text.length>2000?null:JSON.parse(text);}catch{data=null;}
  const email=typeof data?.email==='string'?data.email.trim().toLowerCase():'';
  if(email.length>254||!emailShape.test(email)||email===demoOwner)return json({error:'Geçerli bir ekip e-postası gir.'},400);
  if(fixed.some(x=>x.email===email))return json({error:'Bu hesap sunucu ayarından yönetiliyor.'},409);
  const old=await db.get('SELECT name FROM rota_accounts WHERE email = ?',[email]),now=new Date().toISOString();
  if(data.action==='close'){
    if(!old)return json({error:'Giriş hesabı bulunamadı.'},404);
    await db.batch([['DELETE FROM rota_sessions WHERE email = ?',[email]],['DELETE FROM rota_accounts WHERE email = ?',[email]],audit('account','Giriş hesabı kapatıldı · '+email,person.name,email)]);
    return json({ok:true});
  }
  if(data.action!=='open')return json({error:'Geçersiz işlem.'},400);
  const name=typeof data.name==='string'&&data.name.trim()?data.name.trim().slice(0,120):old?.name||email,password=temporaryPassword();
  await db.batch([
    ['INSERT INTO rota_accounts(email,name,hash,must_change,created_at,updated_at) VALUES(?,?,?,1,?,?) ON CONFLICT(email) DO UPDATE SET name=excluded.name,hash=excluded.hash,must_change=1,updated_at=excluded.updated_at',[email,name,await hashPassword(password),now,now]],
    ['DELETE FROM rota_sessions WHERE email = ?',[email]],
    audit('account',(old?'Şifre sıfırlandı · ':'Giriş hesabı açıldı · ')+email,person.name,email)
  ]);
  return json({ok:true,email,password});
}

export async function gate(request,{store,db,ownerSecret,fixed,address,secureCookie}){
  const url=new URL(request.url),path=url.pathname,api=path.startsWith('/api/'),reads=['GET','HEAD'].includes(request.method);
  const who=credentials(db,ownerSecret,fixed),token=readCookie(request,secureCookie);
  if(!reads&&['/giris','/cikis','/sifre','/api/hesaplar'].includes(path)&&request.headers.get('Origin')!==url.origin)return json({error:'İstek doğrulanamadı.'},403);
  const wait=limit=>({'Retry-After':String(limit.retryAfter)}),slow='Çok fazla hatalı deneme. Birkaç dakika sonra tekrar dene.';
  if(path==='/giris'){
    if(reads)return html(loginPage({next:safeNext(url.searchParams.get('next'))}));
    const values=await form(request),next=safeNext(values.get('next')),user=values.get('user')||'',limit=await limiter(db,address);
    if(limit.blocked)return html(loginPage({error:slow,next,user}),429,wait(limit));
    const person=await who.check(user,values.get('password'));
    if(!person){await limit.fail();return html(loginPage({error:'E-posta veya şifre hatalı.',next,user}),401);}
    await closeSession(db,token);
    return go(person.mustChange?'/sifre':next,{'Set-Cookie':cookie(await openSession(db,person),secureCookie)});
  }
  if(path==='/cikis'){
    if(reads)return go('/');
    await closeSession(db,token);
    return go('/giris',{'Set-Cookie':cookie('',secureCookie,0)});
  }
  let person=await readSession(db,token,who.lookup);
  const session=!!person,pair=!person&&basicPair(request.headers.get('Authorization'));
  if(pair){
    const limit=await limiter(db,address);
    if(limit.blocked)return secure(new Response(slow,{status:429,headers:wait(limit)}));
    person=await who.check(...pair);
    if(!person)await limit.fail();
  }
  if(!person)return api||!reads?json({error:'Devam etmek için oturum aç.'},401):go('/giris'+(path==='/'?'':'?next='+encodeURIComponent(path+url.search)));
  if(path==='/sifre'){
    if(!person.stored)return html('<!doctype html><meta charset="utf-8"><title>Rota</title><p>Bu hesabın şifresi sunucu ayarından değiştirilir. <a href="/">Rota’ya dön</a></p>',reads?200:403);
    const view={first:person.mustChange,email:person.email};
    if(reads)return html(passwordPage(view));
    const values=await form(request),password=values.get('password')||'',limit=await limiter(db,address),no=(error,status=400,headers)=>html(passwordPage({...view,error}),status,headers);
    if(limit.blocked)return no(slow,429,wait(limit));
    if(!await verifyPassword((values.get('current')||'').slice(0,200),person.hash)){await limit.fail();return no('Şu anki şifre hatalı.',401);}
    if(password.length<10||password.length>200)return no('Yeni şifre 10–200 karakter olmalı.');
    if(password!==values.get('again'))return no('Yeni şifreler aynı değil.');
    if(password===values.get('current'))return no('Eskisinden farklı bir şifre seç.');
    await db.batch([
      ['UPDATE rota_accounts SET hash = ?, must_change = 0, updated_at = ? WHERE email = ?',[await hashPassword(password),new Date().toISOString(),person.email]],
      ['DELETE FROM rota_sessions WHERE email = ?',[person.email]],
      audit('account','Kendi şifresini değiştirdi · '+person.email,person.name,person.email)
    ]);
    return go('/',{'Set-Cookie':cookie(await openSession(db,await who.lookup(person.email)),secureCookie)});
  }
  if(person.mustChange)return api||!reads?json({error:'Önce yeni şifreni belirle.'},403):go('/sifre');
  if(path==='/api/hesaplar')return accounts(request,db,person,fixed);
  return run(request,store,person.owner?null:person,{db,session:session?(person.stored?'account':'fixed'):''});
}
