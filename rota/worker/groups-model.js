const groupStatuses=['Waiting','In Progress','Done','Cancelled'];
const groupTypes=['FIT Tour','Other','Regular Tour / SIC','Series Group'];
const groupTextLimits={name:140,displayName:180,agency:180,branch:120,market:100,country:100,groupType:40,responsible:120,guides:500,status:30,quoteRef:100,notes:2000,operationType:80,roomCategory:100};

function groupText(value,max){
  const text=String(value??'').trim();
  return text&&text.length<=max?text:'';
}
function groupDate(value){
  const text=String(value??'');
  if(!/^20\d\d-(0[1-9]|1[0-2])-([012]\d|3[01])$/.test(text))return '';
  const date=new Date(text+'T00:00:00Z');
  return Number.isNaN(date.valueOf())||date.toISOString().slice(0,10)!==text?'':text;
}
function groupInteger(value,min,max){
  const number=Number(value);
  return Number.isSafeInteger(number)&&number>=min&&number<=max?number:null;
}
function groupRooms(value){
  const input=value&&typeof value==='object'&&!Array.isArray(value)?value:{};
  const output={};
  for(const key of ['single','double','twin','triple','quadruple']){
    const number=groupInteger(input[key]??0,0,999);
    if(number===null)return null;
    output[key]=number;
  }
  return output;
}
const groupPaxKeys=['adults','children','guideCount','tourLeaders','captains'];
function groupBreakdown(value,pax){
  const input=value&&typeof value==='object'&&!Array.isArray(value)?value:{};
  const out={};
  for(const key of groupPaxKeys){
    const number=groupInteger(input[key]??(key==='adults'?pax:0),0,9999);
    if(number===null)return null;
    out[key]=number;
  }
  // Keep the legacy aggregate PAX authoritative for older API/Sheet clients.
  const extras=out.children+out.guideCount+out.tourLeaders+out.captains;
  if(extras>pax)return null;
  out.adults=pax-extras;
  return out;
}
function groupCodeKey(value){return String(value??'').trim().toLocaleUpperCase('tr-TR').replace(/\s+/g,' ')}
// The same group code may repeat on other dates; it clashes only when the stay dates overlap.
// A record without both dates is treated as overlapping, so legacy data is never silently doubled.
function groupCodeAliases(name){const raw=String(name??'');return [...new Set([raw,...raw.split(/[\/|]/)].map(groupCodeKey).filter(Boolean))]}
function groupDatesOverlap(a,b){if(!a?.arrival||!a?.departure||!b?.arrival||!b?.departure)return true;return a.arrival<=b.departure&&b.arrival<=a.departure}
function groupCodeClash(record,groups,{ignoreId=null,aliases=false}={}){
  const keys=aliases?groupCodeAliases(record.name):[groupCodeKey(record.name)];
  return groups.some(item=>item&&(ignoreId==null||Number(item.id)!==Number(ignoreId))&&(aliases?groupCodeAliases(item.name):[groupCodeKey(item.name)]).some(key=>keys.includes(key))&&groupDatesOverlap(item,record));
}
function groupShape(raw,{existing=null,actor='',now=new Date().toISOString()}={}){
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
  const text={};
  for(const [key,max] of Object.entries(groupTextLimits))text[key]=groupText(raw[key]??existing?.[key],max);
  if(!text.name)return null;
  const arrival=groupDate(raw.arrival??existing?.arrival),departure=groupDate(raw.departure??existing?.departure);
  const pax=groupInteger(raw.pax??existing?.pax,1,9999),parentId=raw.parentId==null||raw.parentId===''?null:groupInteger(raw.parentId,1,Number.MAX_SAFE_INTEGER);
  const rooms=groupRooms(raw.rooms??existing?.rooms);
  const paxBreakdown=pax===null?null:groupBreakdown(raw.paxBreakdown??existing?.paxBreakdown,pax);
  if(!arrival||!departure||departure<arrival||pax===null||parentId===null&&raw.parentId!=null&&raw.parentId!==''||!rooms||!paxBreakdown)return null;
  const status=groupStatuses.includes(text.status)?text.status:'Waiting';
  const guides=raw.guides!=null?text.guides:(text.guides||existing?.guide||'');
  const groupType=groupTypes.includes(text.groupType)?text.groupType:'Other';
  return {
    ...(existing||{}),
    name:text.name,displayName:text.displayName,agency:text.agency,branch:text.branch||'Rota',market:text.market,
    country:text.country,groupType,responsible:text.responsible,guides,
    guide:guides,status,quoteRef:text.quoteRef,notes:text.notes,operationType:text.operationType||'Turkey',roomCategory:text.roomCategory||'Standard Room',paxBreakdown,
    arrival,departure,pax,parentId,isMain:parentId?false:raw.isMain===true||raw.isMain==='true',rooms,
    archived:raw.archived===true||raw.archived==='true',manual:existing?.manual??true,
    checks:Array.isArray(existing?.checks)?existing.checks:[false,false,false,false],route:Array.isArray(existing?.route)?existing.route:[],
    itinerary:String(existing?.itinerary||''),operationalPlan:existing?.operationalPlan&&typeof existing.operationalPlan==='object'?existing.operationalPlan:{hotels:[],flights:[],days:[],optionalTours:[]},createdAt:existing?.createdAt||now,createdBy:existing?.createdBy||actor,
    updatedAt:now,updatedBy:actor
  };
}
function groupDerived(raw,all){
  const children=all.filter(item=>Number(item.parentId)===Number(raw.id));
  const guides=groupText(raw.guides||raw.guide||'',groupTextLimits.guides);
  return {
    ...raw,displayName:groupText(raw.displayName||'',groupTextLimits.displayName),branch:groupText(raw.branch||'Rota',groupTextLimits.branch)||'Rota',
    market:groupText(raw.market||'',groupTextLimits.market),country:groupText(raw.country||'',groupTextLimits.country),
    groupType:groupTypes.includes(raw.groupType)?raw.groupType:'Other',responsible:groupText(raw.responsible||raw.owner||'',groupTextLimits.responsible),
    guides,status:groupStatuses.includes(raw.status)?raw.status:(raw.sheetCancelled?'Cancelled':'Waiting'),parentId:raw.parentId==null||raw.parentId===''?null:(Number.isSafeInteger(Number(raw.parentId))?Number(raw.parentId):null),
    isMain:raw.isMain===true||children.length>0,archived:raw.archived===true,rooms:groupRooms(raw.rooms)||groupRooms({}),
    operationType:groupText(raw.operationType,80)||'Turkey',roomCategory:groupText(raw.roomCategory,100)||'Standard Room',
    paxBreakdown:groupBreakdown(raw.paxBreakdown,groupInteger(raw.pax,0,9999)??0)||groupBreakdown({},groupInteger(raw.pax,0,9999)??0),
    childCount:children.length,parentName:all.find(item=>Number(item.id)===Number(raw.parentId))?.name||''
  };
}
function groupValidateRelations(record,all,id=null){
  if(record.parentId===null)return '';
  if(record.parentId===id)return 'Bir grup kendisinin alt grubu olamaz.';
  const parent=all.find(item=>Number(item.id)===record.parentId&&!item.archived);
  if(!parent)return 'Seçilen ana grup bulunamadı veya arşivde.';
  if(parent.parentId)return 'Alt grup başka bir alt grubun altında açılamaz.';
  return '';
}

const groupSheetFields=['name','arrival','departure','agency','pax','guide','vehicle','notes'];
const groupSheetLabels={name:'Grup kodu',arrival:'Geliş tarihi',departure:'Dönüş tarihi',agency:'Acente',pax:'PAX',guide:'Rehber',vehicle:'Araç',notes:'Notlar'};
function groupSheetValue(field,value){return field==='pax'?(value==null?null:Number(value)):String(value??'');}
function groupSheetBasis(group,field){return groupSheetValue(field,group.sheetBase?.[field]??group[field]);}
function groupTrackSheetEdit(current,next){
  if(current.manual===true)return;
  const base={...current.sheetBase},overrides={...current.sheetOverrides},conflicts={...current.sheetConflicts};
  for(const field of groupSheetFields){
    const before=groupSheetValue(field,current[field]),after=groupSheetValue(field,next[field]);
    if(before===after)continue;
    if(!Object.hasOwn(base,field))base[field]=before;
    if(after===base[field])delete overrides[field];
    else overrides[field]={basis:base[field]};
    delete conflicts[field];
  }
  if(Object.keys(base).length)next.sheetBase=base;
  if(Object.keys(overrides).length||current.sheetOverrides||Object.keys(base).length)next.sheetOverrides=overrides;
  if(Object.keys(conflicts).length||current.sheetConflicts)next.sheetConflicts=conflicts;
}
function groupApplySheet(current,incoming,source){
  const next={...current,...incoming},base={...current.sheetBase},overrides={...current.sheetOverrides},conflicts={...current.sheetConflicts};
  for(const field of groupSheetFields){
    if(!Object.hasOwn(source,field))continue;
    const upstream=groupSheetValue(field,source[field]);
    if(upstream==null)continue;
    const manual=groupSheetValue(field,current[field]);
    // Older Groups edits had no provenance. Protect legacy PAX conservatively.
    if(field==='pax'&&!current.sheetOverrides&&!Object.hasOwn(base,field)&&current.updatedBy&&current.paxBreakdown){
      overrides[field]={basis:upstream===manual?upstream:null};
    }
    base[field]=upstream;
    if(overrides[field]){
      next[field]=current[field];
      if(upstream!==manual&&upstream!==overrides[field].basis)conflicts[field]=upstream;
      else delete conflicts[field];
    }
  }
  // Preserve a valid effective route if a source date and a manual date diverge.
  if(next.arrival>next.departure){
    for(const field of ['arrival','departure']){
      if(base[field]&&base[field]!==current[field])conflicts[field]=base[field];
      next[field]=current[field];
    }
  }
  next.sheetBase=base;next.sheetOverrides=overrides;next.sheetConflicts=conflicts;
  if(current.guides!=null)next.guides=next.guide;
  if(current.paxBreakdown&&next.pax!==current.pax){
    const breakdown=groupBreakdown(current.paxBreakdown,next.pax);
    if(breakdown)next.paxBreakdown=breakdown;
    else{next.pax=current.pax;conflicts.pax=source.pax;}
  }
  return next;
}
function groupCurrentSheetConflicts(groups){return groups.filter(g=>!g.archived&&!g.sheetInactive&&Object.keys(g.sheetConflicts||{}).length).length;}
