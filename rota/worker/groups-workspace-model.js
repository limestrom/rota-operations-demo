// Read-only joins from the existing monthly snapshot. Never mutate a stored group.
const gwCode=value=>String(value??'').trim().toLocaleUpperCase('tr-TR').replace(/\s+/g,' ');
const gwMonth=value=>typeof value==='string'&&/^20\d\d-(0[1-9]|1[0-2])$/.test(value)?value:'';
const gwDate=value=>typeof value==='string'&&/^20\d\d-\d\d-\d\d$/.test(value)?value:'';
const gwInterval=(arrival,departure)=>gwDate(arrival)&&gwDate(departure)&&arrival<=departure;
const gwIdentity=(value,arrival,departure)=>[gwCode(value),arrival,departure].join('|');
const gwPax=value=>value!==null&&value!==undefined&&/^\d+$/.test(String(value).trim())?Number(value):null;
const gwStatus=g=>g.sheetCancelled||g.status==='Cancelled'?'Cancelled':g.status||'Waiting';
const gwPhase=(g,date)=>gwStatus(g)==='Cancelled'?'İptal':!gwInterval(g.arrival,g.departure)?'Belirtilmedi':g.arrival>date?'Yaklaşan':g.departure<date?'Biten':'Turda';
const gwCheckNames=['Tur dosyası','Rehbere iletim','Müze girişleri','Araç / plaka'];
const gwReadiness=g=>!Array.isArray(g.checks)?'Belirtilmedi':gwCheckNames.every((_,i)=>g.checks[i]===true)?'Hazır':'Eksik';
function gwMonthMatch(g,month){
 if(!month)return true;
 if(!gwMonth(month))return false;
 if(!gwInterval(g.arrival,g.departure))return false;
 const [y,m]=month.split('-').map(Number),last=new Date(Date.UTC(y,m,0)).toISOString().slice(0,10);
 return g.arrival<=last&&g.departure>=month+'-01';
}
function gwJoin(stored,snapshot){
 const groups=stored.filter(g=>g&&Number.isSafeInteger(Number(g.id))&&Number(g.id)>0).map(g=>({...g,id:Number(g.id)}));
 if(!snapshot||!Array.isArray(snapshot.groups))return {rows:groups,uncertain:0};
 const index=new Map();
 for(const g of groups){
  const basis=g.sheetBase||{};
  for(const key of new Set([gwIdentity(g.name,g.arrival,g.departure),gwIdentity(basis.name??g.name,basis.arrival??g.arrival,basis.departure??g.departure)])){
   if(!index.has(key))index.set(key,new Set());
   index.get(key).add(g);
  }
 }
 const seen=new Set(),associated=new Map(),unlinked=[];
 let uncertain=0;
 for(const row of [...snapshot.groups,...(Array.isArray(snapshot.cancelled)?snapshot.cancelled.map(x=>({...x,cancelled:true})):[])]){
  if(!row||!gwCode(row.name)||!gwInterval(row.start,row.end))continue;
  const key=gwIdentity(row.name,row.start,row.end),sourceKey=[key,gwCode(row.agency),row.tab||'',row.line||''].join('|');
  if(seen.has(sourceKey))continue;seen.add(sourceKey);
  const matches=[...(index.get(key)||[])];
  if(matches.length>1){uncertain++;continue;}
  if(matches.length===1){
   const g=matches[0];if(associated.has(g.id)){associated.set(g.id,null);uncertain++;continue;}
   associated.set(g.id,row);continue;
  }
  unlinked.push({id:'plan-'+unlinked.length,name:row.name,arrival:row.start,departure:row.end,pax:gwPax(row.pax),
   agency:row.agency||'',responsible:row.owner||'',guides:row.guide||'',vehicle:row.vehicle||'',notes:row.notes||'',
   programBundle:row.bundle||'',archived:false,status:row.cancelled?'Cancelled':'',programOnly:true,programRow:row});
 }
 return {rows:groups.map(g=>({...g,programRow:associated.get(g.id)||null})).concat(unlinked),uncertain};
}
