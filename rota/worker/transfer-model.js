function transferDay(value){
  if(typeof value!=='string'||!/^20\d\d-\d\d-\d\d$/.test(value))return null;
  const ms=Date.parse(value+'T00:00:00Z');
  return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===value?ms/60000:null;
}
function transferWindow(entry){
  const day=transferDay(entry.date);
  if(day===null||typeof entry.flightTime!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(entry.flightTime))return null;
  const [hour,minute]=entry.flightTime.split(':').map(Number);
  const start=day+hour*60+minute+(entry.kind==='arrival'?entry.offset:-entry.offset);
  const iso=new Date(start*60000).toISOString();
  return {start,end:start+entry.duration,day:iso.slice(0,10),time:iso.slice(11,16)};
}
const transferStates={planned:'Planlandı',confirmed:'Teyitli',done:'Tamamlandı',cancelled:'İptal'};
function normalizeTransfer(value){
  if(!value||typeof value!=='object')return null;
  const {id,groupId,kind,date,flightTime,offset,duration,status}=value;
  if(typeof id!=='string'||!/^[a-zA-Z0-9-]{8,64}$/.test(id)||!Number.isSafeInteger(groupId)||groupId<1||
     !['arrival','departure'].includes(kind)||!Object.hasOwn(transferStates,status)||!Number.isInteger(offset)||offset<0||offset>720||
     !Number.isInteger(duration)||duration<5||duration>720)return null;
  const strings={};
  for(const [key,max] of Object.entries({groupName:140,flight:24,from:140,to:140,vehicle:80,driver:100,greeter:160,contact:160,company:140,note:300})){
    const item=value[key]??'';if(typeof item!=='string'||item.length>max)return null;
    strings[key]=item.trim();
  }
  if(!strings.groupName||!strings.from||!strings.to||!strings.flight)return null;
  const pax=value.pax??null;if(pax!==null&&(!Number.isInteger(pax)||pax<1||pax>10000))return null;
  const result={id,groupId,kind,date,flightTime,offset,duration,status,pax,...strings};
  return transferWindow(result)?result:null;
}
function transferIdentity(item){
  const code=String(item.flight||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
  return code&&item.date&&item.flightTime?[item.groupId,item.kind,item.date,item.flightTime,code].join('|'):'';
}
function transferConflicts(entry,entries,current=transferWindow(entry)){
  if(entry.status==='cancelled')return [];
  if(!current)return [];
  const plate=value=>value.trim().toLocaleUpperCase('tr-TR').replace(/[\s.-]+/g,'');
  const name=value=>value.trim().toLocaleUpperCase('tr-TR').replace(/\s+/g,' ');
  const assignedPlate=plate(entry.vehicle),assignedDriver=name(entry.driver);
  return entries.filter(other=>{
    if(other.id===entry.id||other.status==='cancelled')return false;
    const span=transferWindow(other);
    return span&&span.start<current.end&&current.start<span.end;
  }).map(other=>({id:other.id,groupName:other.groupName,vehicle:!!assignedPlate&&assignedPlate===plate(other.vehicle),driver:!!assignedDriver&&assignedDriver===name(other.driver)})).filter(other=>other.vehicle||other.driver);
}
const transferEditFields={groupId:'Grup kaydı',groupName:'Grup adı',kind:'Yön',date:'Uçuş tarihi',flightTime:'Uçuş saati',flight:'Uçuş kodu',offset:'Alış farkı (dk)',duration:'Ayrılan süre (dk)',status:'Durum',from:'Alış noktası',to:'Bırakış noktası',vehicle:'Araç/plaka',driver:'Şoför',greeter:'Grup planındaki karşılayan',contact:'Transferde karşılayan',company:'Araç firması',note:'Transfer notu',pax:'Yolcu sayısı'};
function transferChanges(old,item){
  if(!old)return [];
  return Object.keys(transferEditFields).filter(k=>(old[k]??'')!==(item[k]??'')).map(k=>[k,old[k]??'',item[k]??'']);
}
function transferNight(entries,date){
  return entries.filter(t=>t.status!=='cancelled').map(item=>({item,window:transferWindow(item)}))
    .filter(x=>x.window?.day===date&&x.window.time<'06:00')
    .sort((a,b)=>a.window.start-b.window.start);
}
function transferMissing(item){
  return [!item.vehicle&&'Araç / plaka eksik',!item.driver&&'Şoför eksik',!['confirmed','done','cancelled'].includes(item.status)&&'Teyit bekliyor'].filter(Boolean);
}
function transferScenario(item,entries,minutes){
  const original=transferWindow(item);
  if(!original||!Number.isInteger(minutes)||Math.abs(minutes)>720)return null;
  const start=original.start+minutes;
  const iso=new Date(start*60000).toISOString();
  const window={start,end:start+item.duration,day:iso.slice(0,10),time:iso.slice(11,16)};
  return {original,window,collisions:transferConflicts(item,entries,window)};
}
function hotelMoves(groups,date){
  if(transferDay(date)===null)return [];
  const result=[];
  for(const group of groups){
    if(group.sheetInactive)continue;
    for(const stop of group.route||[]){
      if(!stop.hotel?.trim())continue;
      if(stop.from===date)result.push({groupId:group.id,groupName:group.name,kind:'Giriş',hotel:stop.hotel,city:stop.city||''});
      if(stop.to===date)result.push({groupId:group.id,groupName:group.name,kind:'Çıkış',hotel:stop.hotel,city:stop.city||''});
    }
  }
  return result.sort((a,b)=>a.hotel.localeCompare(b.hotel,'tr')||a.groupName.localeCompare(b.groupName,'tr'));
}
