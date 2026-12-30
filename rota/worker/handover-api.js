async function handoverRequest(request,env,url){
  const respond=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
  if(!requestUser(request))return respond({error:'Oturum aç.'},401);
  if(!['GET','PUT'].includes(request.method))return respond({error:'İşlem desteklenmiyor.'},405);
  if(request.method==='PUT'&&request.headers.get('Origin')!==url.origin)return respond({error:'İstek doğrulanamadı.'},403);
  try{
    const key='rota-handover-v1.json',prior=await env.BUCKET.get(key);
    const records=prior?JSON.parse(await prior.text()):[],revision=prior?.etag||'';
    if(!Array.isArray(records))throw Error();
    if(request.method==='GET')return respond({records,revision});
    const raw=await request.text();
    if(raw.length>600000)return respond({error:'Devir listesi çok büyük.'},413);
    let data;
    try{data=JSON.parse(raw);}catch{return respond({error:'Geçersiz kayıt.'},400);}
    const record=handoverRecord(data?.record);
    if(!record||typeof data.revision!=='string'||data.revision.length>128)return respond({error:'İş, sorumlu, sonraki adım ve son zamanı kontrol et.'},400);
    if(data.revision!==revision)return respond({error:'Devir listesi başka bir sekmede değişti.'},409);
    if(record.transferId&&record.status!=='done'&&records.some(r=>r.id!==record.id&&r.transferId===record.transferId&&r.status!=='done'))return respond({error:'Bu transfer için açık bir devir kaydı zaten var.'},422);
    if(records.length>=1200&&!records.some(r=>r.id===record.id))return respond({error:'Devir listesi dolu.'},413);
    const next=[...records.filter(r=>r.id!==record.id),record];
    const saved=await env.BUCKET.put(key,JSON.stringify(next),{onlyIf:revision?{etagMatches:revision}:{etagDoesNotMatch:'*'}});
    if(!saved)return respond({error:'Devir listesi başka bir sekmede değişti.'},409);
    return respond({records:next,revision:saved.etag});
  }catch{return respond({error:'Vardiya kayıtlarına erişilemiyor.'},503);}
}
