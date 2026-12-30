const gxEmpty=()=>({hotels:[],amounts:[]});
async function readGroupImport(env,id){
  const key='rota-group-import-v1/'+id+'.json',file=await env.BUCKET.get(key);
  const records=file?JSON.parse(await file.text()):gxEmpty();
  if(!Array.isArray(records.hotels)||!Array.isArray(records.amounts))throw Error('Invalid group import archive');
  return {key,records,revision:file?.etag||''};
}
function gxMergedStay(route,hotels){
  const keys=new Set(route.map(gxHotelKey));
  return [...route,...hotels.filter(row=>!keys.has(gxHotelKey(row))).map(({city,hotel,from,to})=>({city,hotel,from,to}))].sort((a,b)=>(a.from||'9999').localeCompare(b.from||'9999'));
}
async function gxRouteTag(group){
  const payload=new TextEncoder().encode(JSON.stringify([group.id,group.name,group.arrival,group.departure,group.route]));
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',payload)),x=>x.toString(16).padStart(2,'0')).join('');
}
async function groupImportRequest(request,env,url,user,identity){
  if(!['owner','operator'].includes(identity.role))return teamReply({error:teamNoAccess},403);
  if(!['GET','POST'].includes(request.method))return teamReply({error:'İşlem desteklenmiyor.'},405);
  if(request.method==='POST'&&request.headers.get('Origin')!==url.origin)return teamReply({error:'İstek doğrulanamadı.'},403);
  try{
    const state=await loadSharedState(env);
    if(request.method==='GET'&&!url.searchParams.has('group'))return teamReply({groups:teamGroups(state)});
    const id=url.searchParams.get('group');
    if(!/^[1-9]\d{0,14}$/.test(id??''))return teamReply({error:'Geçerli grup seç.'},400);
    const rawGroup=state.groups.find(g=>g.id===Number(id)&&!g.sheetInactive);
    if(!rawGroup)return teamReply({error:'Grup bulunamadı.'},404);
    const group=docGroup(rawGroup),archive=await readGroupImport(env,group.id),routeTag=await gxRouteTag(group);
    const body={group:{...group,code:docText(rawGroup.code),groupCode:docText(rawGroup.groupCode),pnr:docText(rawGroup.pnr),reservationCode:docText(rawGroup.reservationCode)},routeTag,revision:archive.revision,records:archive.records};
    if(request.method==='GET')return teamReply(body);
    const raw=await request.text();
    if(raw.length>160000)return teamReply({error:'Aktarım çok büyük.'},413);
    let input;try{input=JSON.parse(raw);}catch{return teamReply({error:'Aktarım dosyası geçersiz.'},400);}
    const {type,rows}=input??{};
    if(input?.revision!==archive.revision||input?.routeTag!==routeTag)return teamReply({error:'Grup veya belge listesi değişti. Güncel bilgilerle tekrar önizle.'},409);
    if(!Object.hasOwn(gxModes,type)||!Array.isArray(rows)||!rows.length||rows.length>250||archive.records[type].length+rows.length>1500)return teamReply({error:'Aktarılacak satır sayısını veya türünü kontrol et.'},400);
    const normalize=type==='hotels'?gxHotel:gxCost;
    const clean=rows.map(r=>r&&typeof r.sourceGroup==='string'&&r.sourceGroup.length<=160&&(!r.sourceGroup||gxMatch(r.sourceGroup,rawGroup))&&r.value?normalize(r.value):null);
    if(clean.some(v=>!v))return teamReply({error:'Geçersiz satır veya başka gruba ait kayıt var.'},400);
    const previous=type==='hotels'?[...group.route,...archive.records.hotels]:archive.records.amounts;
    if(gxCheck(clean.map(value=>({value})),type,previous).some(r=>r.error))return teamReply({error:'Mükerrer veya çakışan satır var. Tekrar önizle.'},422);
    const recordTime=new Date().toISOString(),actor=docText(user.displayName,150),batch=crypto.randomUUID();
    const records={...archive.records,[type]:[...archive.records[type],...clean.map(r=>({...r,importedAt:recordTime,importedBy:actor,batch}))]};
    const write=await env.BUCKET.put(archive.key,JSON.stringify(records),{onlyIf:archive.revision?{etagMatches:archive.revision}:{etagDoesNotMatch:'*'}});
    if(!write)return teamReply({error:'Grup belgesi değişti. Tekrar önizle.'},409);
    return teamReply({...body,records,revision:write.etag,added:clean.length});
  }catch{return teamReply({error:'Grup aktarımına şu anda erişilemiyor.'},503);}
}
