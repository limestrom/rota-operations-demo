async function fieldRequest(request,env,url,user){
  const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
  if(!user)return reply({error:'Oturum aç.'},401);
  // Records are shared inside the currently private operations site. Do not use this
  // endpoint for guide access until a role and group check is in place.
  if(!['GET','PUT'].includes(request.method))return reply({error:'İşlem desteklenmiyor.'},405);
  if(request.method==='PUT'&&request.headers.get('Origin')!==url.origin)return reply({error:'İstek doğrulanamadı.'},403);
  try{
    const key='rota-field-v1.json', previous=await env.BUCKET.get(key);
    const records=previous?JSON.parse(await previous.text()):[],revision=previous?.etag||'';
    if(!Array.isArray(records))throw Error();
    if(request.method==='GET')return reply({records,revision});
    const raw=await request.text();
    if(raw.length>15000)return reply({error:'Kayıt çok uzun.'},413);
    let payload;try{payload=JSON.parse(raw);}catch{return reply({error:'Geçersiz kayıt.'},400);}
    const record=fieldRecord(payload?.record);
    if(!record||typeof payload.revision!=='string'||payload.revision.length>128)return reply({error:'Tarihleri ve zorunlu alanları kontrol et.'},400);
    if(payload.revision!==revision)return reply({error:'Liste başka bir sekmede değişti.'},409);
    const old=records.find(r=>r.id===record.id);
    if(!old&&records.length>=1000)return reply({error:'Saha kayıt listesi dolu.'},413);
    const now=new Date().toISOString();
    const next=[...records.filter(r=>r.id!==record.id),{...record,createdAt:old?.createdAt||now,updatedAt:now,updatedBy:user.displayName.slice(0,150)}];
    const saved=await env.BUCKET.put(key,JSON.stringify(next),{onlyIf:revision?{etagMatches:revision}:{etagDoesNotMatch:'*'}});
    if(!saved)return reply({error:'Liste başka bir sekmede değişti.'},409);
    return reply({records:next,revision:saved.etag});
  }catch{return reply({error:'Saha kayıtları şu an okunamıyor.'},503);}
}
