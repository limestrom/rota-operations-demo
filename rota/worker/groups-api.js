function groupReply(value,status=200,headers={}){return Response.json(value,{status,headers:{'Cache-Control':'no-store',...headers}})}
function groupOrigin(request,url){return request.headers.get('Origin')===url.origin}
async function groupReadObject(env){
  const object=await env.BUCKET.get('operations-v1.json');
  const state=object?JSON.parse(await object.text()):{groups:structuredClone(SEED),workItems:initialWorkItems()};
  if(!Array.isArray(state.groups))throw Error('Invalid shared plan data');
  return {object,state,revision:object?.etag||'new'};
}
async function groupWriteObject(env,object,state){
  const result=await env.BUCKET.put('operations-v1.json',JSON.stringify(state),{onlyIf:object?{etagMatches:object.etag}:{etagDoesNotMatch:'*'}});
  return result?.etag||null;
}
function groupNextId(groups){return groups.reduce((max,item)=>Math.max(max,Number(item.id)||0),0)+1}
function groupActor(user){return String(user.displayName||user.email||'Kullanıcı').slice(0,120)}
function groupBodySize(text,limit=15000){return text.length<=limit}
function groupPublic(groups){return groups.filter(item=>item&&Number.isSafeInteger(Number(item.id))).map(item=>groupDerived(item,groups))}
function groupOptions(groups){
  const unique=key=>[...new Set(groups.map(item=>String(item[key]||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'tr'));
  return {branches:unique('branch'),markets:unique('market'),countries:unique('country'),responsibles:unique('responsible'),types:groupTypes,statuses:groupStatuses};
}
function groupPlanText(value,max){return typeof value==='string'&&value.trim().length<=max?value.trim():null}
function groupPlanDate(value,optional=false){if(optional&&!value)return '';return groupDate(value)}
function groupNormalizePlan(raw){
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
  const specs={hotels:{limit:80,fields:{hotel:180,city:100,supplier:180,board:40,confirmation:100,status:30,note:500},dates:['checkIn','checkOut'],numbers:['pax']},
    flights:{limit:160,fields:{kind:20,flight:30,time:5,from:100,to:100,greeter:160,note:300},dates:['date'],numbers:['pax']},
    days:{limit:500,fields:{linkId:80,time:5,type:30,meal:30,title:180,location:180,note:500},dates:['date']},
    optionalTours:{limit:160,fields:{linkId:80,name:180,time:5,location:180,currency:8,note:300},dates:['date'],numbers:['price'],arrays:{purchasers:300}}};
  const out={};
  for(const [collection,spec] of Object.entries(specs)){
    const rows=raw[collection]??[];
    if(!Array.isArray(rows)||rows.length>spec.limit)return null;
    out[collection]=[];
    for(const row of rows){
      if(!row||typeof row!=='object'||Array.isArray(row))return null;
      const next={};
      for(const [key,max] of Object.entries(spec.fields||{})){const value=groupPlanText(row[key]??'',max);if(value===null)return null;next[key]=value;}
      for(const key of spec.dates||[]){const value=groupPlanDate(row[key],true);if(value===null)return null;next[key]=value;}
      for(const key of spec.numbers||[]){const value=row[key]===''||row[key]==null?0:Number(row[key]);if(!Number.isFinite(value)||value<0||value>9999)return null;next[key]=value;}
      if(collection==='hotels'&&next.checkIn&&next.checkOut&&next.checkOut<next.checkIn)return null;
      if(collection==='hotels'&&next.status&&!['Taslak','Onay bekliyor','Onaylı','İptal'].includes(next.status))return null;
      if(collection==='flights'&&next.kind&&!['Geliş','Dönüş','İç hat'].includes(next.kind))return null;
      if(collection==='optionalTours'){
        if(!Array.isArray(row.purchasers)||row.purchasers.length>300)return null;
        const names=row.purchasers.map(value=>groupPlanText(value,140));
        if(names.some(value=>value===null))return null;
        next.purchasers=names.filter(Boolean);
        if(next.currency&&!/^[A-Z]{3}$/.test(next.currency))return null;
      }
      if(collection==='days'&&next.type&&!['Tur','Opsiyonel tur','Restoran','Müze','Mağaza','Transfer','Diğer'].includes(next.type))return null;
      if(collection==='days'&&next.meal&&!['Kahvaltı','Öğle yemeği','Akşam yemeği'].includes(next.meal))return null;
      out[collection].push(next);
    }
  }
  return out;
}
const groupEditorFields=['name','displayName','agency','branch','quoteRef','market','country','groupType','status','arrival','departure','responsible','guides','parentId','isMain','notes','operationType','roomCategory','pax','paxBreakdown','rooms','archived'];
const groupPlanSections=['hotels','flights','days','optionalTours'];
async function groupEditorWrite(env,id,input,isPlan,actor,now){
  const keys=isPlan?groupPlanSections:groupEditorFields,base=input.base;
  const hasBase=base&&typeof base==='object'&&!Array.isArray(base)&&keys.every(key=>Object.hasOwn(base,key));
  const plan=isPlan?groupNormalizePlan(input.plan):null;
  if(isPlan&&(!plan||JSON.stringify(input.plan).length>750000))return groupReply({error:'Operasyon planındaki tarihleri, alanları ve kayıt sayısını kontrol et.'},400);
  for(let attempt=0;attempt<3;attempt++){
    const {object,state,revision}=await groupReadObject(env);
    const index=state.groups.findIndex(item=>Number(item.id)===id);
    if(index<0)return hasBase?groupReply({error:'Grup artık bulunamıyor. Bu ekrandaki taslak korundu.',conflict:true},409):groupReply({error:'Grup bulunamadı.'},404);
    const current=state.groups[index],derived=groupDerived(current,state.groups);
    if(hasBase){
      const values=isPlan?derived.operationalPlan||{}:derived;
      const fields=keys.filter(key=>JSON.stringify(base[key])!==JSON.stringify(values[key]??(isPlan?[]:null)));
      if(fields.length)return groupReply({error:'Bu kayıttaki bazı alanlar değişti. Bu ekrandaki taslak korundu.',conflict:true,fields,revision},409);
    }else if(String(input.revision||'')!==revision){
      return groupReply({error:'Grup listesi güncellendi. Bu ekrandaki taslak korunuyor.',conflict:true,revision},409);
    }
    if(isPlan){
      state.groups[index]={...current,operationalPlan:plan,updatedAt:now,updatedBy:actor};
    }else{
      const record=groupShape(input.group,{existing:current,actor,now});
      if(!record)return groupReply({error:'Zorunlu alanları, tarihleri, PAX ve oda sayılarını kontrol et.'},400);
      const identityChanged=groupCodeKey(current.name)!==groupCodeKey(record.name)||current.arrival!==record.arrival||current.departure!==record.departure;
      if(identityChanged&&groupCodeClash(record,state.groups,{ignoreId:id}))return groupReply({error:'Bu grup kodu aynı tarihlerde başka bir kayıtta kullanılıyor.'},409);
      const relationError=groupValidateRelations(record,state.groups,id);
      if(relationError)return groupReply({error:relationError},400);
      record.id=id;groupTrackSheetEdit(current,record);state.groups[index]=record;
    }
    const saved=await groupWriteObject(env,object,state);
    if(saved)return groupReply(isPlan?{ok:true,plan,revision:saved}:{ok:true,group:groupDerived(state.groups[index],state.groups),revision:saved});
    if(!hasBase)break;
  }
  return groupReply({error:'Kayıt sırasında arka arkaya güncelleme oldu. Taslağın duruyor; tekrar kaydetmeyi dene.',conflict:true},409);
}
const regionImportFields=['restaurant','pax','total','status'];
function regionImportAliases(name){
  return [...new Set([name,...String(name??'').split(/[\/|]/)].map(tiKey).filter(Boolean))];
}
function regionImportKey(id,date,region){return JSON.stringify([String(id),date,region]);}
async function regionImportSheetKeys(env){
  const sources=await Promise.allSettled([calendarLive(env,'bolge',''),calendarSnapshot(env,'bolge')]);
  const records=sources.flatMap(r=>r.status==='fulfilled'&&Array.isArray(r.value)?r.value:[]);
  if(!records.length)throw Error('Bölge kaynağı doğrulanamadı.');
  const keys=new Set();
  for(const row of records)for(const alias of regionImportAliases(row[1]))keys.add(regionImportKey(alias,row[0],row[6]));
  return keys;
}
function regionImportPlan(state,rows,mode,sheetKeys){
  const allowed=new Set(Object.keys(calendarSources).filter(key=>calendarSources[key][0]==='bolge'));
  const manual=Array.isArray(state.regionEntries)?state.regionEntries:[];
  const byKey=new Map(manual.map(row=>[regionImportKey(row.groupId,row.date,row.region),row]));
  const visible=new Map();
  for(const row of manual){
    const k=regionImportKey(tiKey(row.name),row.date,row.region);
    if(!visible.has(k))visible.set(k,new Set());
    visible.get(k).add(Number(row.groupId));
  }
  const groupIndex=new Map();
  for(const group of state.groups){
    if(!Number.isSafeInteger(Number(group?.id))||Number(group.id)<1||group.archived)continue;
    for(const alias of regionImportAliases(group.name)){
      if(!groupIndex.has(alias))groupIndex.set(alias,[]);
      groupIndex.get(alias).push(group);
    }
  }
  const plan=rows.map((row,index)=>{
    const result={index,state:'error',message:'',groupId:null,changes:[]};
    const fail=m=>({...result,message:m});
    const date=groupDate(row?.date),region=row?.region,code=groupPlanText(row?.name,165);
    if(!code||!date||!allowed.has(region))return fail('Grup kodu, hizmet tarihi veya bölge geçersiz.');
    const hits=groupIndex.get(tiKey(code))||[];
    const id=row.groupId;
    const selected=Number.isSafeInteger(id)?hits.find(g=>Number(g.id)===id):null;
    // A resolved ID is mandatory even for a unique hit. Legacy payloads cannot save.
    if(!selected)return fail(hits.length>1?'Birden fazla grup var. Doğru grubu seç.':'Etkin Rota grubu bulunamadı veya seçilmedi.');
    const groupId=Number(selected.id), key=regionImportKey(groupId,date,region);
    const vis=regionImportKey(tiKey(selected.name),date,region);
    result.groupId=groupId;result.key=key;result.visibleKey=vis;
    if([...visible.get(vis)||[]].some(i=>i!==groupId))return fail('Aynı kod ve tarihte başka gruba bağlı bir takvim kaydı var. Bu satır aktarılmadı.');
    const old=byKey.get(key);
    if(!old&&regionImportAliases(selected.name).some(alias=>sheetKeys.has(regionImportKey(alias,date,region))))return fail('Sheets’te eşleşen bir bölge kaydı var. Bu kaydı Bölge Girişi ekranında düzenle.');
    const next={};
    for(const field of regionImportFields){
      const v=row[field];
      if(v===null||v===undefined||(typeof v==='string'&&v.trim()==='')){
        next[field]=old?.[field]??(['pax','total'].includes(field)?null:'');continue;
      }
      if(field==='pax'||field==='total'){
        if(!(typeof v==='number'||typeof v==='string'&&/^\d+$/.test(v.trim()))||!Number.isSafeInteger(Number(v))||Number(v)<0||Number(v)>9999)return fail('PAX 0–9.999 arasında tam sayı olmalı.');
        next[field]=Number(v);
      }else{
        const value=groupPlanText(v,field==='restaurant'?100:72);
        if(value===null)return fail(field==='restaurant'?'Restoran adı en fazla 100 karakter olabilir.':'Durum / not en fazla 72 karakter olabilir.');
        next[field]=value;
      }
    }
    const changes=regionImportFields.flatMap(field=>{
      const before=old?.[field]??null,after=next[field]??null;
      return String(before??'')===String(after??'')?[]:[{field,before,after}];
    });
    const state=old?(changes.length?'update':'same'):'new';
    const value={...old,id:old?.id||'region-'+groupId+'-'+date+'-'+region,groupId,name:selected.name,date,region,...next,source:'excel'};
    return {...result,state,changes,value,eligible:state==='new'||state==='update'&&mode==='update'};
  });
  const counts=new Map(),visibleCounts=new Map();
  for(const row of plan)if(row.key){counts.set(row.key,(counts.get(row.key)||0)+1);visibleCounts.set(row.visibleKey,(visibleCounts.get(row.visibleKey)||0)+1);}
  return plan.map(row=>row.key&&(counts.get(row.key)>1||visibleCounts.get(row.visibleKey)>1)?{...row,state:'error',eligible:false,message:'Dosyada aynı kod, tarih ve bölge birden fazla satırda. Tek satıra indir.'}:row);
}
async function groupsRequest(request,env,url,user,identity){
  try{
    const path=url.pathname,match=path.match(/^\/api\/groups\/(\d+)$/),planMatch=path.match(/^\/api\/groups\/(\d+)\/operations$/),prep=path.match(/^\/api\/groups\/(\d+)\/preparation$/),bulk=path==='/api/groups/bulk',importGroups=path==='/api/groups/import',regions=path==='/api/groups/regions';
    if(request.method==='GET'&&path==='/api/groups'){
      const {state,revision}=await groupReadObject(env),groups=groupPublic(state.groups);
      return groupReply({groups,revision,options:groupOptions(groups),role:identity.role});
    }
    if(request.method==='GET'&&regions){const {state,revision}=await groupReadObject(env);return groupReply({entries:Array.isArray(state.regionEntries)?state.regionEntries:[],groups:state.groups.filter(g=>g&&!g.archived&&Number.isSafeInteger(Number(g.id))).map(({id,name,displayName,arrival,departure})=>({id,name,displayName,arrival,departure})),revision});}
    if(!groupOrigin(request,url))return groupReply({error:'Güvenlik doğrulaması başarısız.'},403);
    if(!['owner','operator'].includes(identity.role))return groupReply({error:teamNoAccess},403);
    const text=await request.text();
    if(!groupBodySize(text,planMatch?1502000:match?30000:importGroups||regions?750000:15000))return groupReply({error:'Gönderilen grup bilgisi çok büyük.'},413);
    const input=JSON.parse(text||'{}'),expected=String(input.revision||'');
    if(request.method==='PUT'&&(match||planMatch))return await groupEditorWrite(env,Number((match||planMatch)[1]),input,!!planMatch,groupActor(user),new Date().toISOString());
    const {object,state,revision}=await groupReadObject(env);
    if(expected!==revision)return groupReply({error:'Grup listesi başka bir kullanıcı tarafından güncellendi. Bu ekrandaki taslak kaydedilmedi.',revision,conflict:true},409);
    const actor=groupActor(user),now=new Date().toISOString();
    if(request.method==='POST'&&regions){
      if(!Array.isArray(input.rows)||!input.rows.length||input.rows.length>1000)return groupReply({error:'1–1.000 arası bölge giriş satırı aktarılabilir.'},400);
      const {action,mode}=input;
      if(!['preview','apply'].includes(action)||!['add','update'].includes(mode))return groupReply({error:'Bölge aktarım ekranını yenile ve dosyayı yeniden önizle.'},422);
      let sheetKeys;
      // Reject new rows which would silently cover source data on the region calendar.
      try{sheetKeys=await regionImportSheetKeys(env);}catch{return groupReply({error:'Bölge Sheets kaynağı doğrulanamadı; işlem yapılmadı. Daha sonra tekrar dene.'},503);}
      const plan=regionImportPlan(state,input.rows,mode,sheetKeys);
      if(action==='preview')return groupReply({revision,rows:plan.map(({index,state,message,groupId,changes,eligible})=>({index,state,message,groupId,changes,eligible:!!eligible}))});
      if(plan.some(row=>!row.eligible))return groupReply({error:'Bir veya daha fazla satır artık aktarılamıyor. Hiçbir kayıt değişmedi; yeniden önizle.'},422);
      const incoming=plan.map(row=>({...row.value,updatedAt:now,updatedBy:actor}));
      const byKey=new Map((state.regionEntries||[]).map(row=>[row.groupId+'|'+row.date+'|'+row.region,row]));
      for(const row of incoming)byKey.set(row.groupId+'|'+row.date+'|'+row.region,row);
      state.regionEntries=[...byKey.values()];
      const cityByRegion={JOYAS:'ISTANBUL',BOSFORO:'ISTANBUL',CAP:'KAPADOKYA',PAM:'PAMUKKALE',KUS:'KUSADASI',BUR:'BURSA'};
      const affected=new Set(incoming.map(row=>Number(row.groupId)));
      for(const group of state.groups){if(!affected.has(Number(group.id)))continue;const imported=state.regionEntries.filter(row=>Number(row.groupId)===Number(group.id)).map(row=>({id:row.id,type:'region',date:row.date,city:cityByRegion[row.region]||row.region,region:row.region,label:calendarSources[row.region]?.[2]||row.region,restaurant:row.restaurant,pax:row.pax,total:row.total,status:row.status,source:'excel'}));const prior=Array.isArray(group.regionInfo?.entries)?group.regionInfo.entries.filter(row=>row.source!=='excel'):[];if(imported.length||prior.length)group.regionInfo={...(group.regionInfo||{}),entries:[...prior,...imported]};}
      const savedRevision=await groupWriteObject(env,object,state);if(!savedRevision)return groupReply({error:'Bölge kayıtları eşzamanlı değişti. Yenileyip tekrar dene.',conflict:true},409);
      return groupReply({ok:true,entries:state.regionEntries,revision:savedRevision,added:plan.filter(row=>row.state==='new').length,updated:plan.filter(row=>row.state==='update').length});
    }
    if(request.method==='POST'&&importGroups){
      if(!Array.isArray(input.rows)||!input.rows.length||input.rows.length>500)return groupReply({error:'1–500 arası grup satırı aktarılabilir.'},400);
      const candidates=[],errors=[];
      for(const [index,raw] of input.rows.entries()){
        const record=groupShape(raw,{actor,now});
        if(!record){errors.push(index+1);continue;}
        if(groupCodeClash(record,[...state.groups,...candidates],{aliases:true})){errors.push(index+1);continue;}
        record.id=groupNextId([...state.groups,...candidates]);candidates.push(record);
      }
      if(errors.length)return groupReply({error:'Grup bilgileri geçersiz veya aynı tarihlerdeki mevcut kodlarla mükerrer. Satırları önizlemede düzeltip tekrar aktar.',rows:errors.slice(0,100)},422);
      state.groups.push(...candidates);
      const savedRevision=await groupWriteObject(env,object,state);
      if(!savedRevision)return groupReply({error:'Grup listesi eşzamanlı güncellendi. Önizlemeyi yenile.',conflict:true},409);
      return groupReply({ok:true,added:candidates.length,groups:groupPublic(candidates),revision:savedRevision});
    }
    if(request.method==='PUT'&&prep){
      const id=Number(prep[1]),index=state.groups.findIndex(item=>Number(item.id)===id);
      if(index<0)return groupReply({error:'Grup bulunamadı.'},404);
      const vehicle=groupPlanText(input.vehicle,80);
      if(vehicle===null||!Array.isArray(input.checks)||input.checks.length!==4||input.checks.some(flag=>typeof flag!=='boolean'))return groupReply({error:'Hazırlık alanlarını kontrol et.'},400);
      const current=state.groups[index],record={...current,vehicle,checks:[...input.checks],updatedAt:now,updatedBy:actor};
      groupTrackSheetEdit(current,record);state.groups[index]=record;
      const saved=await groupWriteObject(env,object,state);
      if(!saved)return groupReply({error:'Grup listesi değişti; hazırlık kaydedilmedi.',conflict:true},409);
      return groupReply({ok:true,group:groupDerived(record,state.groups),revision:saved});
    }
    if(request.method==='POST'&&path==='/api/groups'){
      const record=groupShape(input.group,{actor,now});
      if(!record)return groupReply({error:'Zorunlu alanları, tarihleri, PAX ve oda sayılarını kontrol et.'},400);
      if(groupCodeClash(record,state.groups))return groupReply({error:'Bu grup kodu aynı tarihlerde zaten kayıtlı.'},409);
      const relationError=groupValidateRelations(record,state.groups);
      if(relationError)return groupReply({error:relationError},400);
      record.id=groupNextId(state.groups);state.groups.push(record);
      if(record.isMain)record.isMain=true;
      const savedRevision=await groupWriteObject(env,object,state);
      if(!savedRevision)return groupReply({error:'Grup listesi eşzamanlı güncellendi. Taslağın kaydedilmedi.',conflict:true},409);
      return groupReply({ok:true,group:groupDerived(record,state.groups),revision:savedRevision},201);
    }
    if(request.method==='POST'&&bulk){
      const action=String(input.action||''),ids=[...new Set((Array.isArray(input.ids)?input.ids:[]).map(Number).filter(Number.isSafeInteger))];
      if(!ids.length||ids.length>500||!['archive','unarchive','delete'].includes(action))return groupReply({error:'Geçerli grup ve işlem seç.'},400);
      const selected=state.groups.filter(item=>ids.includes(Number(item.id)));
      if(selected.length!==ids.length)return groupReply({error:'Seçilen gruplardan biri artık bulunamıyor.'},404);
      if(action==='delete'){
        if(identity.role!=='owner')return groupReply({error:'Kalıcı silme yalnız site sahibine açıktır.'},403);
        const cascade=new Set(ids);let changed=true;
        while(changed){changed=false;for(const item of state.groups)if(cascade.has(Number(item.parentId))&&!cascade.has(Number(item.id))){cascade.add(Number(item.id));changed=true;}}
        const deleting=state.groups.filter(item=>cascade.has(Number(item.id)));
        if(deleting.some(item=>item.manual!==true))return groupReply({error:'Sheets veya eski operasyon kaynağından gelen gruplar kalıcı silinemez; arşivleyebilirsin.'},409);
        if(await svcBlocksDelete(env,[...cascade]))return groupReply({error:'Maliyet satırı, finans kaydı veya faturası olan grup kalıcı silinemez; arşivleyebilirsin.'},409);
        state.groups=state.groups.filter(item=>!cascade.has(Number(item.id)));
      }else{
        const archived=action==='archive';
        for(const item of state.groups)if(ids.includes(Number(item.id))){item.archived=archived;item.updatedAt=now;item.updatedBy=actor;}
      }
      const savedRevision=await groupWriteObject(env,object,state);
      if(!savedRevision)return groupReply({error:'Grup listesi eşzamanlı güncellendi. Taslağın kaydedilmedi.',conflict:true},409);
      return groupReply({ok:true,revision:savedRevision,affected:ids.length});
    }
    return groupReply({error:'Bu işlem desteklenmiyor.'},405);
  }catch(error){return groupReply({error:'Grup kayıtları şu anda işlenemiyor.'},503)}
}
