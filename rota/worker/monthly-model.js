const rotaMonths=['OCAK','ŞUBAT','MART','NİSAN','MAYIS','HAZİRAN','TEMMUZ','AĞUSTOS','EYLÜL','EKİM','KASIM','ARALIK'];
const regionLabels={JOYAS:'İstanbul · Joyas',BOSFORO:'İstanbul · Boğaz',CAP:'Kapadokya',PAM:'Pamukkale',KUS:'Kuşadası',BUR:'Bursa'};
const rotaNorm=value=>String(value??'').trim().toLocaleUpperCase('tr-TR').replace(/İ/g,'I').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
function rotaDate(input){
  const s=String(input??'').trim();
  const numeric=s.match(/^(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{4})$/);
  const named=rotaNorm(s).match(/^(\d{1,2})\s+([A-Z]+)\s+(\d{4})(?:\s+\S+)?$/);
  const month=named?rotaMonths.findIndex(m=>rotaNorm(m)===named[2])+1:0;
  const english=s.match(/^(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{4})(?:\s+[A-Za-z]+)?$/i);
  const englishMonths=['january','february','march','april','may','june','july','august','september','october','november','december'];
  const englishMonth=english?englishMonths.indexOf(english[2].toLowerCase())+1:0;
  if(englishMonth){
    const date=english[3]+'-'+String(englishMonth).padStart(2,'0')+'-'+english[1].padStart(2,'0');
    return Number.isFinite(Date.parse(date+'T00:00:00Z'))&&new Date(date+'T00:00:00Z').toISOString().slice(0,10)===date?date:'';
  }
  const d=numeric?numeric[3]+'-'+numeric[2].padStart(2,'0')+'-'+numeric[1].padStart(2,'0'):month?named[3]+'-'+String(month).padStart(2,'0')+'-'+named[1].padStart(2,'0'):s;
  return /^20\d\d-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d+'T00:00:00Z'))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d?d:'';
}
function rotaCodes(value){
  return [...new Set((String(value??'').toUpperCase().match(/[A-Z0-9]{5,}/g)||[]).filter(v=>
    /[0-9]/.test(v)&&(/[A-Z]/.test(v)||v.length>=7||(v.length===6&&!/^\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])$/.test(v)))||
    /^[A-Z]{6}$/.test(v)&&!['HVMED','GRUP','BOSFOR','ARALIK','REZERV','TURKEY'].includes(v)))];
}
function programTab(name){
  const normalized=rotaNorm(name);
  return rotaMonths.some(month=>normalized===rotaNorm(month))||normalized==='ARALIK FRA';
}
function prepareMonthlyTab(title,rows,merges=[],first=0){
  const values=rows.map(row=>[...row]),bundles={};
  for(const merge of merges){
    const column=merge.startColumnIndex,start=merge.startRowIndex-first,stop=Math.min(values.length,merge.endRowIndex-first);
    if(!Number.isInteger(column)||merge.endColumnIndex!==column+1||start<1||stop<=start+1)continue;
    let header=start-1;
    while(header>=0&&!values[header]?.some(cell=>rotaNorm(cell)==='ARRIVAL'))header--;
    if(header<0||!['GUIDE','WHO MADE?'].includes(rotaNorm(values[header][column])))continue;
    const guide=rotaNorm(values[header][column])==='GUIDE';
    const actual=String(values[start]?.[column]??'').trim();
    if(!actual)continue;
    const key=title+':'+column+':'+(start+first+1)+':'+(stop+first);
    for(let row=start;row<stop;row++){
      if(!values[row])continue;
      if(!String(values[row][column]??'').trim())values[row][column]=actual;
      if(guide)(bundles[row+first+1]||={})[column]=key;
    }
  }
  return {title,values,bundles,first};
}
function monthlyTableRows(visible,all){
  const buckets=new Map(),lookup=new Map();
  for(const row of all)if(row.bundle){
    if(!lookup.has(row.bundle))lookup.set(row.bundle,[]);
    lookup.get(row.bundle).push(row);
  }
  for(const row of visible){
    const key=row.bundle?'bundle:'+row.bundle:'record:'+row.id;
    if(!buckets.has(key))buckets.set(key,{first:row,matching:[],members:row.bundle?lookup.get(row.bundle):[row]});
    buckets.get(key).matching.push(row);
  }
  return [...buckets.values()].map(bundle=>({...bundle,total:bundle.members.reduce((v,r)=>v+(r.pax??0),0),
    start:bundle.members.map(r=>r.start).sort()[0],end:bundle.members.map(r=>r.end).sort().at(-1)}));
}
function monthlyRows(tabs){
  const result=[], operational=[];
  for(const {title,values,bundles={},first=0} of tabs){
    if(!programTab(title)||!Array.isArray(values))continue;
    let schema=[];
    values.forEach((row,index)=>{
      const upper=row.map(rotaNorm);
      const col=upper.map((v,i)=>v==='ARRIVAL'?i:-1).filter(i=>i>=0);
      if(col.length){
        schema=col.map((arr,i)=>{
          const end=col[i+1]??upper.length;
          const get=(...choices)=>upper.findIndex((v,j)=>j>=arr-2&&j<end&&choices.includes(v));
          return {arr,dep:arr+1,agency:arr-1,num:arr-2,group:get('GROUP','GROUP CODE'),res:get('RESERVATION CODE'),pax:get('PAX'),guide:get('GUIDE'),owner:get('WHO MADE?'),notes:get('NOTES','NOTLAR'),vehicle:get('VEHICLE','PLATE','ARAÇ','PLAKA'),segment:i,end};
        }).filter(a=>a.group>=0&&a.pax>=0);
        return;
      }
      for(const a of schema){
        const start=rotaDate(row[a.arr]),end=rotaDate(row[a.dep]);
        const group=String(row[a.group]??'').trim(),pnr=a.res<0?'':String(row[a.res]??'').trim();
        if(!start||!end||end<start||!group)continue;
        const agency=String(row[a.agency]??'').trim();
        const name=[pnr,group].filter(Boolean).join(' / ');
        const paxRaw=String(row[a.pax]??'').trim();
        const pax=/^\d{1,5}$/.test(paxRaw)?Number(paxRaw):null;
        const item={name,start,end,agency,pax,guide:a.guide>=0?String(row[a.guide]??'').trim():'',owner:a.owner>=0?String(row[a.owner]??'').trim():'',notes:a.notes>=0?String(row[a.notes]??'').trim():'',vehicle:a.vehicle>=0?String(row[a.vehicle]??'').trim():'',sourceN:String(row[a.num]??'').trim(),tab:title,line:index+1+first,bundle:bundles[index+1+first]?.[a.guide]||'',month:start.slice(0,7),codes:rotaCodes(name)};
        if(schema.length>1&&a.segment>0){operational.push(item);continue;}
        const same=result.find(old=>old.start===start&&old.end===end&&(rotaNorm(old.name)===rotaNorm(name)||(rotaNorm(old.agency)===rotaNorm(agency)&&old.codes.length&&item.codes.length&&old.codes.some(code=>item.codes.includes(code))&&((old.tab===title&&old.line===item.line)||old.codes.filter(code=>item.codes.includes(code)).length>=2))));
        if(same){if(!same.guide)same.guide=item.guide;if(!same.owner)same.owner=item.owner;if(!same.notes)same.notes=item.notes;if(!same.vehicle)same.vehicle=item.vehicle;if(!same.bundle)same.bundle=item.bundle;if(same.pax==null)same.pax=item.pax;}
        else result.push(item);
      }
    });
  }
  for(const record of operational){
    const base=result.filter(row=>row.tab===record.tab&&row.end>=record.start&&row.start<=record.end);
    const matches=monthlyGroupMatches(record,base);
    if(!matches.length){result.push({...record,operationsOnly:true});continue;}
    for(const row of matches){
      (row.operational||=[]).push({name:record.name,start:record.start,end:record.end,pax:record.pax,guide:record.guide,owner:record.owner,line:record.line});
      if(matches.length===1&&row.start===record.start){
        if(!row.guide)row.guide=record.guide;
        if(!row.owner)row.owner=record.owner;
        if(!row.bundle)row.bundle=record.bundle;
      }
    }
  }
  // Adjacent group rows with the same guide form one operation. Explicit
  // merged guide cells have already been filled by prepareMonthlyTab.
  const bySheet=[...result].sort((a,b)=>a.tab.localeCompare(b.tab)||a.line-b.line);
  let run=[];
  function finishGuideRun(){
    if(run.length>1){
      const key=run[0].bundle||run[0].tab+':guide:'+run[0].line;
      for(const row of run)row.bundle=key;
    }
    run=[];
  }
  for(const row of bySheet){
    const previous=run.at(-1);
    const same=previous&&row.guide&&rotaNorm(row.guide)===rotaNorm(previous.guide)&&
      row.tab===previous.tab&&row.line===previous.line+1;
    if(!same)finishGuideRun();
    if(row.guide)run.push(row);
  }
  finishGuideRun();
  return result.sort((a,b)=>a.start.localeCompare(b.start)||a.name.localeCompare(b.name,'tr')).map((row,i)=>({...row,id:i+1}));
}
function monthlyGroupMatches(target,candidates){
  const identity=rotaNorm(target.name).replace(/[^A-Z0-9]/g,'');
  const raw=candidates.map(group=>{
    const candidate=rotaNorm(group.name).replace(/[^A-Z0-9]/g,'');
    const codes=group.codes||rotaCodes(group.name);
    return {group,rank:identity&&identity===candidate?100:(target.codes||rotaCodes(target.name)).filter(c=>codes.includes(c)).length};
  }).filter(x=>x.rank);
  if(!raw.length)return [];
  const max=Math.max(...raw.map(x=>x.rank));
  return raw.filter(x=>x.rank===max).map(x=>x.group);
}
function regionForProgram(tabs,program){
  const result=[];
  for(const {title,values} of tabs){
    if(!Object.hasOwn(regionLabels,title))continue;
    for(const row of values){
      const date=rotaDate(row[0]),name=String(row[1]??'').trim();
      if(!date||!name)continue;
      const matched=monthlyGroupMatches({name},program.filter(g=>g.start<=date&&g.end>=date));
      if(matched.length!==1)continue;
      const restaurant=['JOYAS','BOSFORO'].includes(title)?String(row[4]??'').trim():'';
      const entry={name:matched[0].name,date,region:title,restaurant};
      if(!result.some(x=>x.name===entry.name&&x.date===entry.date&&x.region===entry.region&&x.restaurant===entry.restaurant))result.push(entry);
    }
  }
  return result;
}
function monthlyOperation(group,operationGroups){
  const possible=operationGroups.filter(g=>!g.sheetInactive&&g.arrival===group.start&&g.departure===group.end);
  const matches=monthlyGroupMatches(group,possible);
  if(matches.length<=1)return {item:matches[0]||null,ambiguous:false};
  const sameAgency=matches.filter(g=>group.agency&&rotaNorm(g.agency)===rotaNorm(group.agency));
  return sameAgency.length===1?{item:sameAgency[0],ambiguous:false}:{item:null,ambiguous:true};
}
function monthlyPrep(operation){
  if(operation.ambiguous)return 'Teyit gerekli';
  const checks=operation.item?.checks;
  if(!Array.isArray(checks)||checks.length<4)return 'Bilgi yok';
  return checks.every(Boolean)?'Hazır':'Eksik hazırlık';
}
function monthlyDetails(group,operationGroups,regionRows){
  const operation=monthlyOperation(group,operationGroups);
  const route=Array.isArray(operation.item?.route)?operation.item.route:[];
  const hotels=route.filter(s=>typeof s.hotel==='string'&&s.hotel.trim()).map(s=>({hotel:s.hotel,city:s.city||'',from:rotaDate(s.from),to:rotaDate(s.to)}))
    .sort((a,b)=>a.from.localeCompare(b.from));
  const regions=regionRows.filter(r=>r.date>=group.start&&r.date<=group.end&&rotaNorm(r.name)===rotaNorm(group.name))
    .sort((a,b)=>a.date.localeCompare(b.date)||a.region.localeCompare(b.region));
  return {hotels,regions,restaurants:regions.filter(x=>x.restaurant),operation,notes:[...new Set([group.notes,operation.item?.sheetNotes,operation.item?.notes].filter(Boolean))],itinerary:operation.item?.itinerary||''};
}
function monthlyMatchesFilters(row,filters,operation,regions){
  const {month,owner,guide,prep,region,from,to,query,agency}=filters;
  return (!month||row.month===month)&&(!owner||monthlyOwnerKey(row.owner)===owner)&&(!guide||rotaNorm(row.guide)===guide)&&
    (!prep||monthlyPrep(operation)===prep)&&(!region||regions.some(r=>r.region===region))&&
    (!from||row.end>=from)&&(!to||row.start<=to)&&(!agency||row.agency===agency)&&
    (!query||rotaNorm([row.name,row.agency,row.guide,row.owner].join(' ')).includes(query)||
      row.codes?.some(code=>code===query.replace(/[^A-Z0-9]/g,'')));
}
function monthlyOwnerKey(owner){
  return rotaNorm(owner).replace(/\s+/g,' ')||'unassigned';
}
function monthlyOwnerColor(owner){
  const colors=[
    ['#e1e9fb','#274a91'],['#e2f1e5','#28623c'],['#f4e3f3','#793b75'],
    ['#ffead8','#874516'],['#dceff2','#235e68'],['#eee5fa','#613994'],
    ['#f9e1e2','#8d353e'],['#f1ebd5','#69551c']
  ];
  const key=monthlyOwnerKey(owner);
  if(key==='unassigned')return ['#eeeae3','#5e584e'];
  let hash=0;
  for(const character of key)hash=(hash*31+character.charCodeAt(0))>>>0;
  return colors[hash%colors.length];
}
function monthlyOwnerOptions(rows){
  const unique=new Map();
  for(const {owner} of rows){
    const key=monthlyOwnerKey(owner);
    if(key!=='unassigned'&&!unique.has(key))unique.set(key,owner);
  }
  return [...unique].sort((a,b)=>a[1].localeCompare(b[1],'tr'));
}
function monthlyCounts(rows,month,metric){
  const output=new Map();
  for(const r of rows){
    const key=month?r.start:r.month;
    output.set(key,(output.get(key)||0)+(metric==='pax'?(r.pax??0):1));
  }
  return [...output.entries()].sort((a,b)=>a[0].localeCompare(b[0]));
}

function groupJourneyStops(group,regionRows){
  const valid=date=>/^\d{4}-\d{2}-\d{2}$/.test(date||'');
  const start=group.arrival,end=group.departure;
  if(!valid(start)||!valid(end))return [];
  const order=['ISTANBUL GELIS','KAPADOKYA','PAMUKKALE','KUSADASI','ISTANBUL DONUS'];
  const stops=[];
  function add(city,date){
    if(!valid(date)||date<start||date>end)return;
    if(!stops.some(stop=>stop.city===city&&stop.from===date))stops.push({city,from:date,to:''});
  }
  const identity=rotaNorm(group.name).replace(/[^A-Z0-9]/g,'');
  const codes=rotaCodes(group.name);
  for(const row of regionRows){
    const [date,name,,pax, , ,region]=row;
    if(groupCancelled(pax))continue;
    if(!valid(date)||date<start||date>end)continue;
    const normalized=rotaNorm(name).replace(/[^A-Z0-9]/g,'');
    const matches=identity===normalized||rotaCodes(name).some(code=>codes.includes(code));
    if(!matches)continue;
    if(region==='CAP')add('KAPADOKYA',date);
    if(region==='PAM')add('PAMUKKALE',date);
    if(region==='KUS')add('KUŞADASI',date);
    if(region==='JOYAS'||region==='BOSFORO'){
      if(date===start)add('İSTANBUL GELİŞ',date);
      if(date===end)add('İSTANBUL DÖNÜŞ',date);
    }
  }
  for(const stay of group.route||[]){
    const city=rotaNorm(stay.city);
    if(city==='KAPADOKYA')add('KAPADOKYA',stay.from);
    if(city==='PAMUKKALE')add('PAMUKKALE',stay.from);
    if(city==='KUSADASI')add('KUŞADASI',stay.from);
    if(city==='ISTANBUL'){
      if(stay.from===start)add('İSTANBUL GELİŞ',start);
      if(stay.to===end)add('İSTANBUL DÖNÜŞ',end);
    }
  }
  for(const entry of group.regionInfo?.entries||[]){
    if(entry.type!=='region')continue;
    const city=rotaNorm(entry.city);
    if(city==='KAPADOKYA')add('KAPADOKYA',entry.date);
    if(city==='PAMUKKALE')add('PAMUKKALE',entry.date);
    if(city==='KUSADASI')add('KUŞADASI',entry.date);
    if(city==='ISTANBUL'&&entry.date===start)add('İSTANBUL GELİŞ',start);
    if(city==='ISTANBUL'&&entry.date===end)add('İSTANBUL DÖNÜŞ',end);
  }
  const rank=city=>order.indexOf(rotaNorm(city));
  return stops.sort((a,b)=>rank(a.city)-rank(b.city)||a.from.localeCompare(b.from));
}

function groupCancelled(pax){
  return pax===0||typeof pax==='string'&&pax.trim()==='0';
}
