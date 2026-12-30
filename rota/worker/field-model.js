const fieldTypes={program:'Program saati',closure:'Mekân kapanışı',ticket:'Bilet son tarihi',option:'Opsiyon son tarihi',meal:'Restoran servis fişi',request:'Özel hizmet / talep',incident:'Saha olayı',noshow:'No-show'};
const fieldStatuses={open:'Açık',waiting:'Bekliyor',done:'Tamamlandı'};
function fieldRecord(raw){
  if(!raw||typeof raw.id!=='string'||!/^[-a-zA-Z0-9]{8,64}$/.test(raw.id)||!Object.hasOwn(fieldTypes,raw.type)||!Object.hasOwn(fieldStatuses,raw.status))return null;
  const {id,type,status}=raw, start=localOperationTime(raw.start),end=raw.end?localOperationTime(raw.end):'';
  if(!start||(raw.end&&!end)||(['program','closure'].includes(type)&&(!end||end<=start)))return null;
  const result={id,type,status,start,end};
  for(const [key,max] of Object.entries({group:150,title:160,venue:160,source:240,owner:110,planned:500,observed:500,next:500,menu:800})){
    const value=raw[key]??'';
    if(typeof value!=='string'||value.length>max)return null;
    result[key]=value.trim();
  }
  const need=(...keys)=>keys.every(key=>result[key]);
  if(!result.title||(type!=='closure'&&!result.group))return null;
  if(type==='closure'&&!need('venue','source'))return null;
  if(['incident','noshow'].includes(type)&&!need('planned','observed','source','owner','next'))return null;
  if(type==='request'&&!need('planned','owner','next'))return null;
  if(type==='meal'){
    if(!need('venue','menu'))return null;
    for(const key of ['guests','crew','water']){
      const value=raw[key];
      if(!/^\d{1,5}$/.test(String(value))||Number(value)>9999)return null;
      result[key]=Number(value);
    }
  }
  return result;
}
function fieldKey(value){return value.normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase('tr-TR');}
function fieldConflicts(rows,day){
  const from=day+'T00:00', to=day+'T23:59';
  const programs=rows.filter(r=>r.type==='program'&&r.start<=to&&r.end>from).sort((a,b)=>a.start.localeCompare(b.start));
  const closures=rows.filter(r=>r.type==='closure'&&r.status!=='waiting'&&r.start<=to&&r.end>from);
  const result=[];
  for(const [i,a] of programs.entries()){
    const same=(x,y)=>x&&y&&fieldKey(x)===fieldKey(y);
    for(const b of programs.slice(i+1)){
      if(b.start>=a.end)break;
      if(same(a.group,b.group))result.push({reason:'Grup saat çakışması',a,b});
    }
    for(const b of closures)if(same(a.venue,b.venue)&&a.start<b.end&&b.start<a.end)result.push({reason:'Teyitli mekân kapanışı',a,b});
  }
  return result;
}
function fieldView(rows,day,group=''){
  const match=r=>!group||!r.group||fieldKey(r.group)===fieldKey(group);
  const all=rows.filter(match).sort((a,b)=>a.start.localeCompare(b.start));
  const scheduled=all.filter(r=>['ticket','option'].includes(r.type)&&r.status!=='done');
  const daily=all.filter(r=>!['ticket','option'].includes(r.type)&&(r.start.slice(0,10)===day||r.end&&r.start.slice(0,10)<day&&r.end>day+'T00:00'));
  const follow=all.filter(r=>['request','incident','noshow'].includes(r.type)&&r.status!=='done'&&r.start.slice(0,10)<day);
  return {daily,scheduled,follow,conflicts:fieldConflicts(all,day)};
}
