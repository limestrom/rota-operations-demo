const handoverTypes={task:'Açık iş',shift:'Vardiya',leave:'İzin'};
const handoverStates={open:'Açık',waiting:'Bekliyor',done:'Tamamlandı'};
function handoverRecord(raw){
  if(!raw||typeof raw!=='object'||typeof raw.id!=='string'||!/^[-a-zA-Z0-9]{8,64}$/.test(raw.id))return null;
  const {id,type,status}=raw,day=rotaDate(raw.day),due=localOperationTime(raw.due),start=localOperationTime(raw.start);
  if(!day||!Object.hasOwn(handoverTypes,type)||!Object.hasOwn(handoverStates,status)||(raw.due&&!due))return null;
  const result={id,type,status,day,due,start};
  for(const [key,max] of Object.entries({title:160,owner:110,next:500,transferId:64})){
    if(typeof raw[key]!=='string'||raw[key].length>max)return null;
    result[key]=raw[key].trim();
  }
  if(!result.title||!result.owner||!result.due||(type==='task'&&!result.next))return null;
  if(result.transferId&&(type!=='task'||!/^[a-zA-Z0-9-]{8,64}$/.test(result.transferId)))return null;
  if(type!=='task'&&(!start||start.slice(0,10)!==day||due<start))return null;
  return result;
}
function handoverForDay(entries,day){
  return entries.filter(row=>row.day===day||row.type==='task'&&row.status!=='done'&&row.day<=day||row.type!=='task'&&row.day<=day&&row.due.slice(0,10)>=day)
    .sort((a,b)=>(a.status==='done')-(b.status==='done')||a.due.localeCompare(b.due));
}
