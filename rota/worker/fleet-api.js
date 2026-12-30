const fleetKey='rota-fleet-v1.json';
const fleetKinds=['Transfer','Liman','Ofis','Bakım','İzin','Muayene'];
const fleetPlate=v=>typeof v==='string'&&/^[\p{L}\p{N} .-]{0,80}$/u.test(v.trim())?v.trim().toLocaleUpperCase('tr-TR'):null;
const fleetPlateKey=v=>String(v||'').toLocaleUpperCase('tr-TR').replace(/[ .-]+/g,'');
const fleetTxt=(v,max)=>typeof v==='string'&&v.trim().length<=max?v.trim():null;
async function fleetRequest(request,env,url,user,identity){
  if(!['owner','operator'].includes(identity.role))return groupReply({error:teamNoAccess},403);
  try{
    const object=await env.BUCKET.get(fleetKey),book=object?JSON.parse(await object.text()):{vehicles:[1,2,3].map(i=>({plate:'ÖRNEK ARAÇ '+i,driver:'Örnek Sürücü '+i,type:'Otobüs',cap:35+i,status:'Aktif'})),jobs:[]};
    if(!Array.isArray(book.vehicles)||!Array.isArray(book.jobs))throw Error();
    const revision=object?.etag||'';
    if(request.method==='GET')return groupReply({...book,revision});
    if(request.method!=='POST')return groupReply({error:'İşlem desteklenmiyor.'},405);
    if(!groupOrigin(request,url))return groupReply({error:'İstek doğrulanamadı.'},403);
    const raw=await request.text();if(raw.length>12000)return groupReply({error:'Kayıt çok büyük.'},413);
    let a;try{a=JSON.parse(raw)}catch{return groupReply({error:'Geçersiz kayıt.'},400)}
    const invalid=()=>groupReply({error:'Zorunlu alanları ve tarihleri kontrol et.'},422);
    const stale=()=>groupReply({error:'Kayıt başka bir sekmede değişti. Taslağı kopyalayıp sayfayı yenile.'},409);
    if(a?.action==='group'){
      const shared=await groupReadObject(env),g=shared.state.groups.find(x=>x.id===a.groupId&&!x.sheetInactive&&!x.archived&&!x.archivedAt);
      if(!g)return groupReply({error:'Aktif grup bulunamadı.'},404);
      if(a.revision!==shared.revision)return stale();
      const plate=fleetPlate(a.plate),driver=fleetTxt(a.driver,100),supplier=fleetTxt(a.supplier,140);
      if(plate===null||driver===null||supplier===null)return invalid();
      const next={...g,vehicle:plate,fleetAssignment:{driver,supplier},updatedAt:new Date().toISOString(),updatedBy:groupActor(user)};
      groupTrackSheetEdit(g,next);shared.state.groups[shared.state.groups.indexOf(g)]=next;
      const saved=await groupWriteObject(env,shared.object,shared.state);
      return saved?groupReply({group:next,revision:saved}):stale();
    }
    if(!a||a.revision!==revision)return stale();
    if(a.action==='vehicle'){
      const plate=fleetPlate(a.plate),driver=fleetTxt(a.driver,100),type=fleetTxt(a.type,70),cap=a.cap;
      if(!plate||driver===null||type===null||!(cap===null||Number.isInteger(cap)&&cap>=1&&cap<=999)||!['Aktif','Servis dışı'].includes(a.status))return invalid();
      const i=book.vehicles.findIndex(v=>fleetPlateKey(v.plate)===fleetPlateKey(plate));
      if(i<0&&book.vehicles.length>=500)return invalid();
      const entry={plate,driver,type,cap,status:a.status};
      if(i<0)book.vehicles.push(entry);else book.vehicles[i]=entry;
    }else if(a.action==='job'){
      const j=a.job;if(!j||!fleetKinds.includes(j.kind)||!groupDate(j.start)||!groupDate(j.end)||j.end<j.start||j.time&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(j.time))return invalid();
      const plate=fleetPlate(j.plate),fields={};
      for(const [key,max] of Object.entries({time:5,code:140,route:240,driver:100,supplier:140,guide:160,note:500})){
        fields[key]=fleetTxt(j[key]??'',max);if(fields[key]===null)return invalid();
      }
      if(plate===null||!fields.route||(['Bakım','İzin','Muayene'].includes(j.kind)&&!plate)||!(j.pax===null||Number.isInteger(j.pax)&&j.pax>=0&&j.pax<=10000))return invalid();
      const i=j.id?book.jobs.findIndex(x=>x.id===j.id):-1;
      if(j.id&&i<0)return stale();
      if(i<0&&book.jobs.length>=3000)return invalid();
      const value={id:j.id||crypto.randomUUID(),kind:j.kind,start:j.start,end:j.end,plate,pax:j.pax,...fields,status:j.cancelled?'İptal':j.kind==='Bakım'||j.kind==='Muayene'?'Servis dışı':j.kind==='İzin'?'İzin':plate||fields.supplier?'Planlandı':'Atanmamış'};
      if(i<0)book.jobs.push(value);else book.jobs[i]=value;
    }else return invalid();
    const saved=await env.BUCKET.put(fleetKey,JSON.stringify(book),{onlyIf:revision?{etagMatches:revision}:{etagDoesNotMatch:'*'}});
    return saved?groupReply({...book,revision:saved.etag}):stale();
  }catch{return groupReply({error:'Araç kayıtlarına şu anda erişilemiyor.'},503)}
}
