const confirmationServices={guide:'Rehber',hotel:'Otel',transfer:'Transfer',museum:'Müze',meal:'Restoran',balloon:'Balon',other:'Diğer hizmet'};
const confirmationStates={sent:'Talep iletildi',pending:'Teyit bekleniyor',confirmed:'Teyit alındı'};
const deliveryChecks={flights:'Uçuşlar',rooming:'Rooming list',hotels:'Otel teyitleri',program:'Tur programı',included:'Dahil hizmetler'};
function confirmationGroup(group){
  const name=String(group.name||'').trim(),agency=String(group.agency||'').trim();
  const start=rotaDate(group.start||group.arrival),end=rotaDate(group.end||group.departure);
  if(!name||name.length>160||agency.length>150||!start||!end||end<start)return null;
  return {name,agency,start,end,groupKey:[rotaNorm(name),start,end,rotaNorm(agency)].join('||')};
}
function localOperationTime(value){
  if(typeof value!=='string'||!/^20\d\d-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d$/.test(value)||!rotaDate(value.slice(0,10)))return '';
  return value;
}
function confirmationRecord(raw){
  if(!raw||typeof raw!=='object'||typeof raw.id!=='string'||!/^[-a-zA-Z0-9]{8,64}$/.test(raw.id))return null;
  const group=confirmationGroup(raw.group||{});
  if(!group||!Object.hasOwn(confirmationServices,raw.service)||!Object.hasOwn(confirmationStates,raw.status))return null;
  const date=rotaDate(raw.date),deadline=localOperationTime(raw.deadline),confirmedAt=localOperationTime(raw.confirmedAt);
  if(!date||date<group.start||date>group.end||(raw.deadline&&!deadline)||(raw.confirmedAt&&!confirmedAt))return null;
  const output={id:raw.id,group,service:raw.service,status:raw.status,date,deadline,confirmedAt};
  for(const [key,max] of Object.entries({owner:110,source:260,note:800})){
    if(typeof raw[key]!=='string'||raw[key].length>max)return null;
    output[key]=raw[key].trim();
  }
  if(raw.status==='confirmed'&&(!confirmedAt||!output.source))return null;
  if(raw.status!=='confirmed')output.confirmedAt='';
  return output;
}
function deliveryRecord(raw){
  const group=confirmationGroup(raw?.group||{});
  if(!group||!raw?.checks||Object.keys(raw.checks).some(k=>!Object.hasOwn(deliveryChecks,k)||typeof raw.checks[k]!=='boolean'))return null;
  return {group,checks:Object.fromEntries(Object.keys(deliveryChecks).map(key=>[key,raw.checks[key]===true]))};
}
function confirmationAlerts(records,day,now){
  const week=new Date(Date.parse(day+'T00:00:00Z')+7*86400000).toISOString().slice(0,10);
  return records.filter(r=>r.status!=='confirmed'&&(r.date===day||(r.deadline&&r.deadline<=now&&r.group.end>=day&&r.group.start<=week)))
    .sort((a,b)=>(a.deadline||a.date).localeCompare(b.deadline||b.date));
}
