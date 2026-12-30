async function transferState(request,env,url){
  const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
  if(!request.headers.get('x-rota-internal-user-id'))return reply({error:'Transferlere erişmek için oturum aç.'},401);
  if(!['GET','PUT','POST'].includes(request.method))return reply({error:'İşlem desteklenmiyor.'},405);
  if(request.method!=='GET'&&request.headers.get('Origin')!==url.origin)return reply({error:'İstek doğrulanamadı.'},403);
  try{
    const key='rota-transfers-v1.json';
    const prior=await env.BUCKET.get(key),value=prior?JSON.parse(await prior.text()):[];
    const previous=Array.isArray(value)?{items:value,history:[]}:value;
    if(!Array.isArray(previous.items)||!Array.isArray(previous.history))throw Error('Invalid transfer store');
    const revision=prior?.etag||'';
    if(request.method==='GET'){
      const shared=await loadSharedState(env),stored=new Map(previous.items.map(item=>[item.id,item])),linked=[];
      const manualKeys=new Set(previous.items.filter(item=>!item.id.startsWith('flight-')).map(transferIdentity).filter(Boolean));
      for(const group of shared.groups||[])for(const [index,flight] of (group.operationalPlan?.flights||[]).entries()){
        if(!['Geliş','Dönüş'].includes(flight.kind)||!flight.date||!flight.time||!flight.flight||!flight.from||!flight.to)continue;
        const id='flight-'+group.id+'-'+(index+1),old=stored.get(id),kind=flight.kind==='Geliş'?'arrival':'departure';
        const item={id,groupId:Number(group.id),kind,date:flight.date,flightTime:flight.time,flight:flight.flight,from:flight.from,to:flight.to,
          offset:old?.offset??(kind==='arrival'?45:180),duration:old?.duration??60,status:old?.status||'planned',groupName:group.name,
          vehicle:old?.vehicle||'',driver:old?.driver||'',greeter:flight.greeter||'',contact:old?.contact||'',company:old?.company||'',note:old?.note||'',pax:old?.pax??null,linkedFlight:true};
        if(transferWindow(item)&&(old||!manualKeys.has(transferIdentity(item))))linked.push(item);
      }
      const currentIds=new Set(linked.map(item=>item.id)),manual=previous.items.filter(item=>!item.id.startsWith('flight-')||currentIds.has(item.id));
      const combined=[...manual.filter(item=>!currentIds.has(item.id)),...linked];
      return reply({...previous,items:combined,revision});
    }
    const raw=await request.text();
    if(raw.length>800000)return reply({error:'Transfer listesi çok büyük.'},413);
    let input;
    try{input=JSON.parse(raw);}catch{return reply({error:'Geçersiz transfer verisi.'},400);}
    if(request.method==='POST'){
      if(typeof input?.revision!=='string'||input.revision!==revision)return reply({error:'Transfer listesi değişti. Önizlemeyi yenile.'},409);
      if(!Array.isArray(input.items)||!input.items.length||input.items.length>500||previous.items.length+input.items.length>1500)return reply({error:'İçe aktarılacak geçerli satır sayısını kontrol et.'},400);
      const state=await loadSharedState(env), groups=new Map(state.groups.filter(g=>!g.sheetInactive).map(g=>[g.id,g]));
      const seen=new Set(previous.items.map(tiDuplicate)),ids=new Set(previous.items.map(x=>x.id)),add=[];
      for(const row of input.items){
        const group=groups.get(row?.groupId),item=group&&normalizeTransfer({...row,groupName:group.name});
        if(!item)return reply({error:'Grup veya transfer bilgisi değişti. Önizlemeyi yenile.'},400);
        const key=tiDuplicate(item);
        if(seen.has(key)||ids.has(item.id))return reply({error:'Mükerrer transfer bulundu. Önizlemeyi yenile.'},422);
        seen.add(key);ids.add(item.id);add.push(item);
      }
      const items=[...previous.items,...add], confirmed=items.filter(x=>x.status==='confirmed');
      if(add.some(x=>x.status==='confirmed'&&transferConflicts(x,confirmed).length))return reply({error:'Teyitli araç veya şoför atamaları çakışıyor.'},422);
      const history=previous.history;
      const object=await env.BUCKET.put(key,JSON.stringify({items,history}),{onlyIf:revision?{etagMatches:revision}:{etagDoesNotMatch:'*'}});
      if(!object)return reply({error:'Transfer listesi değişti. Önizlemeyi yenile.'},409);
      return reply({items,history,revision:object.etag,added:add.length});
    }
    if(typeof input?.revision!=='string'||input.revision.length>128||!Array.isArray(input.items)||input.items.length>1500)return reply({error:'Geçersiz transfer listesi.'},400);
    const items=input.items.map(normalizeTransfer);
    if(items.some(item=>!item)||new Set(items.map(item=>item.id)).size!==items.length)return reply({error:'Transfer bilgileri eksik veya geçersiz.'},400);
    if(items.some(item=>item.status==='confirmed'&&transferConflicts(item,items).some(conflict=>items.find(other=>other.id===conflict.id)?.status==='confirmed')))return reply({error:'Teyitli araç veya şoför atamaları çakışıyor.'},422);
    if(input.revision!==revision)return reply({error:'Liste başka bir sekmede değişti. Güncel listeyi yükleyip tekrar kaydet.'},409);
    const existing=new Map(previous.items.map(row=>[row.id,row]));
    if(previous.items.some(row=>!items.some(item=>item.id===row.id)))return reply({error:'Mevcut transfer kaldırılamaz; iptal durumunu kaydet.'},422);
    const updates=items.map(item=>({id:item.id,changes:transferChanges(existing.get(item.id),item)})).filter(r=>r.changes.length);
    const reason=typeof input.reason==='string'?input.reason.trim():'';
    if(updates.length&&(!reason||reason.length>300))return reply({error:'Mevcut transferi değiştirmek için gerekçe yaz.'},422);
    const user=requestUser(request),now=new Date().toISOString();
    const history=[...previous.history,...updates.map(r=>({...r,at:now,actor:user.displayName,reason}))].slice(-2000);
    const object=await env.BUCKET.put(key,JSON.stringify({items,history}),{onlyIf:input.revision?{etagMatches:input.revision}:{etagDoesNotMatch:'*'}});
    if(!object)return reply({error:'Liste başka bir sekmede değişti. Güncel listeyi yükleyip tekrar kaydet.'},409);
    return reply({items,history,revision:object.etag});
  }catch{return reply({error:'Transfer kayıtlarına şu anda erişilemiyor.'},503);}
}
