async function confirmationsRequest(request,env,url){
  const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
  if(!request.headers.get('x-rota-internal-user-id'))return reply({error:'Teyitleri görmek için oturum aç.'},401);
  if(!['GET','PUT'].includes(request.method))return reply({error:'İşlem desteklenmiyor.'},405);
  if(request.method==='PUT'&&request.headers.get('Origin')!==url.origin)return reply({error:'İstek doğrulanamadı.'},403);
  const key='rota-confirmations-v1.json';
  try{
    if(request.method==='GET'){
      const object=await env.BUCKET.get(key);
      return reply(object?{...JSON.parse(await object.text()),revision:object.etag}:{records:[],delivery:[],revision:''});
    }
    const text=await request.text();
    if(text.length>850000)return reply({error:'Teyit listesi çok büyük.'},413);
    let payload;
    try{payload=JSON.parse(text);}catch{return reply({error:'Geçersiz kayıt.'},400);}
    if(typeof payload?.revision!=='string'||payload.revision.length>128||!Array.isArray(payload.records)||payload.records.length>1000||!Array.isArray(payload.delivery)||payload.delivery.length>600)return reply({error:'Geçersiz liste.'},400);
    const records=payload.records.map(confirmationRecord),delivery=payload.delivery.map(deliveryRecord);
    if(records.some(v=>!v)||delivery.some(v=>!v)||new Set(records.map(v=>v.id)).size!==records.length||new Set(delivery.map(v=>v.group.groupKey)).size!==delivery.length)return reply({error:'Teyit veya teslim bilgileri eksik ya da geçersiz.'},400);
    const object=await env.BUCKET.put(key,JSON.stringify({records,delivery}),{onlyIf:payload.revision?{etagMatches:payload.revision}:{etagDoesNotMatch:'*'}});
    if(!object)return reply({error:'Liste başka bir oturumda değişti. Yenileyip tekrar dene.'},409);
    return reply({records,delivery,revision:object.etag});
  }catch{return reply({error:'Teyit kayıtlarına şu anda erişilemiyor.'},503);}
}
