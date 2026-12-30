const tiFields={group:'Grup / PNR',kind:'Yön (ARR / DEP)',date:'Uçuş tarihi',flightTime:'Uçuş saati',flight:'Uçuş kodu',from:'Alış noktası',to:'Bırakış noktası',offset:'Alış farkı (dk)',duration:'Ayrılan süre (dk)',vehicle:'Araç / plaka',driver:'Şoför',status:'Durum'};
const tiRequired=['group','date','flightTime','flight','from','to','offset','duration'];
function tiKey(x){return String(x??'').trim().toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i').replace(/[^a-z0-9]+/g,'');}
const tiAliases={group:['grup','group','pnr','group code','grup kodu','rezervasyon','reservation'],kind:['yön','type','direction','servis türü','arr / dep'],date:['date','tarih','flight date'],flightTime:['time','saat','flight time'],flight:['flight','uçuş','flight no','flight number','uçuş no'],from:['from','pickup','pick up','nereden','origin'],to:['to','dropoff','drop off','nereye','destination'],offset:['offset','pickup offset','offset minutes'],duration:['duration','süre','duration minutes'],vehicle:['vehicle','car','araç','plaka'],driver:['driver','şoför','sürücü'],status:['status']};
function tiMap(headers){return Object.fromEntries(Object.entries(tiFields).map(([k,v])=>[k,headers.findIndex(h=>[v,k,...tiAliases[k]].some(x=>tiKey(h)===tiKey(x)))]));}
function tiDate(raw,date1904=false){
  const value=String(raw??'').trim();
  if(/^\d{4,6}(?:\.\d+)?$/.test(value)){
    const n=Number(value),d=new Date((Math.floor(n)-(date1904?24107:25569))*86400000);
    const iso=d.toISOString().slice(0,10);return transferDay(iso)!==null?iso:'';
  }
  const m=value.match(/^(\d{1,2})[./-](\d{1,2})[./-](20\d\d)$/);
  const iso=m?m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0'):value.match(/^(20\d\d-\d\d-\d\d)(?:T\d\d:\d\d(?::\d\d(?:\.\d+)?)?Z?)?$/)?.[1];
  return iso&&transferDay(iso)!==null?iso:'';
}
function tiTime(raw){
  const s=String(raw??'').trim();let mins;
  const m=s.match(/^(\d{1,2}):([0-5]\d)(?::[0-5]\d)?$/);
  if(m)mins=Number(m[1])*60+Number(m[2]);
  else if(/^(?:0(?:[.,]\d+)?|[.,]\d+)$/.test(s))mins=Math.round(Number(s.replace(',','.'))*1440);
  else return '';
  return mins>=0&&mins<1440?String(Math.floor(mins/60)).padStart(2,'0')+':'+String(mins%60).padStart(2,'0'):'';
}
function tiKind(raw){const v=tiKey(raw);return ['arr','arrival','gelis','varis'].includes(v)?'arrival':['dep','departure','gidis','kalkis'].includes(v)?'departure':'';}
function tiDuplicate(a){return [a.groupId,a.kind,a.date,a.flightTime,tiKey(a.flight)].join('|');}
function tiGroup(value,groups){
  const key=tiKey(value);if(!key)return [];
  return groups.filter(g=>!g.sheetInactive&&[g.name,g.code,g.groupCode,g.pnr,g.reservationCode].some(x=>x&&(tiKey(x)===key||String(x).split(/[\/|]/).some(k=>tiKey(k)===key))));
}
function tiBuild(rows,map,groups,existing,{direction='',date1904=false,header=0}={}){
  const seen=new Set(existing.map(tiDuplicate)),draft=[];
  for(const [i,row] of rows.entries()){
    if(!row.some(v=>String(v??'').trim()))continue;
    const cell=k=>String(row[map[k]]??'').trim(), grp=tiGroup(cell('group'),groups);
    const num=k=>/^\d+$/.test(cell(k))?Number(cell(k)):NaN;
    const states={planned:'planned',planlandi:'planned',confirmed:'confirmed',teyitli:'confirmed',done:'done',tamamlandi:'done',cancelled:'cancelled',iptal:'cancelled'};
    const g=grp[0], status=cell('status')?states[tiKey(cell('status'))]:'planned', kind=cell('kind')?tiKind(cell('kind')):direction;
    const item=grp.length===1?normalizeTransfer({id:'preview-'+(i+1),groupId:g.id,groupName:g.name,kind,date:tiDate(cell('date'),date1904),flightTime:tiTime(cell('flightTime')),flight:cell('flight'),offset:num('offset'),duration:num('duration'),status,from:cell('from'),to:cell('to'),vehicle:cell('vehicle'),driver:cell('driver')}):null;
    let error=grp.length>1?'Grup eşleşmesi birden fazla':!g?'Rota’da grup bulunamadı':!item?'Zorunlu alan, yön, tarih, saat, süre veya durum geçersiz':'';
    if(item&&!error){const key=tiDuplicate(item);if(seen.has(key))error='Mükerrer uçuş kaydı';else seen.add(key);}
    draft.push({line:header+i+2,item,rawGroup:cell('group'),error});
  }
  const usable=draft.filter(x=>x.item&&!x.error).map(x=>x.item),all=[...existing,...usable];
  for(const r of draft)if(r.item&&!r.error){
    const matches=transferConflicts(r.item,all);
    if(matches.length){r.warning='Araç veya şoför çakışması';if(r.item.status==='confirmed'&&matches.some(x=>all.find(y=>y.id===x.id)?.status==='confirmed'))r.error='Teyitli atama çakışıyor';}
  }
  return draft;
}
