const calSheetIds={chios:true,balon:true,bolge:true};
const calMemory=new Map(),calInflight=new Map();
async function calendarLive(){throw Error('Demo has no external source');}
async function calendarSnapshot(_env,type){return demoCalendarRows(type);}
function calendarRestaurantKey(date,region,code){return JSON.stringify([date,region,groupCodeKey(code)])}
async function calendarRestaurantRequest(request,env,url,user,identity){
  if(request.method!=='PUT'||!groupOrigin(request,url)||!['owner','operator'].includes(identity.role))return groupReply({error:'Bu işlem için yetki veya istek doğrulanamadı.'},403);
  try{
    const raw=await request.text();if(raw.length>8000)return groupReply({error:'Restoran bilgisi çok uzun.'},413);
    const input=JSON.parse(raw),date=groupDate(input.date),region=input.region,name=groupPlanText(input.name,165),version=input.version;
    if(!date||!name||calendarSources[region]?.[0]!=='bolge'||typeof version!=='string'||version.length>100||!(input.restaurants===null||Array.isArray(input.restaurants)&&input.restaurants.length<=12))return groupReply({error:'Geçerli bir bölge kaydı ve en fazla 12 restoran gir.'},422);
    const names=input.restaurants===null?null:input.restaurants.map(value=>groupPlanText(value,100));
    if(names?.some(n=>!n))return groupReply({error:'Restoran adı en fazla 100 karakter olabilir.'},422);
    const entryKey=calendarRestaurantKey(date,region,name);
    const sourceUrl=new URL('/api/operations-calendar?type=bolge&month='+date.slice(0,7),url.origin);
    const lookup=await calendarRequest(new Request(sourceUrl,{headers:request.headers}),env,sourceUrl);
    if(!lookup.ok)return groupReply({error:'Bölge kaydı doğrulanamadı. Taslağı kapatmadan tekrar dene.'},503);
    const {records}=await lookup.json();
    if(!records.some(row=>calendarRestaurantKey(row[0],row[6],row[1])===entryKey))return groupReply({error:'Bu bölge kaydı artık listede yok. Taslağın korunuyor.'},409);
    for(let attempt=0;attempt<3;attempt++){
      const {object,state}=await groupReadObject(env);
      const overrides=state.regionRestaurantOverrides||{};
      if((overrides[entryKey]?.version||'')!==version)return groupReply({error:'Restoran kaydı başka bir sekmede değişti. Yenileyip yeniden dene.'},409);
      const unique=names===null?null:[...new Map(names.map(n=>[groupCodeKey(n),n])).values()];
      const next={restaurants:unique,version:crypto.randomUUID(),updatedAt:new Date().toISOString(),updatedBy:groupActor(user)};
      state.regionRestaurantOverrides={...overrides,[entryKey]:next};
      const saved=await groupWriteObject(env,object,state);
      if(saved)return groupReply({ok:true,restaurants:unique,version:next.version});
    }
    return groupReply({error:'Kayıt şu anda değişiyor. Taslağın korunuyor; tekrar dene.'},409);
  }catch{return groupReply({error:'Restoran kaydedilemedi. Girdiğin bilgiler ekranda duruyor.'},503)}
}
// Only the redesigned view opts in; legacy consumers keep the nine-column record.
function calendarRegionDetails(records,groups,manual,overrides){
  const index=new Map(),exactManual=new Map(),groupsById=new Map();
  const key=value=>calendarText(value).toLocaleUpperCase('tr');
  for(const group of groups){
    if(!group.id||group.archived)continue;
    groupsById.set(group.id,group);
    const code=key(group.name);
    for(const alias of new Set([code,...code.split(/[|/]+/).map(x=>x.trim()).filter(Boolean)])){
      if(!index.has(alias))index.set(alias,new Set());
      index.get(alias).add(group);
    }
  }
  for(const row of manual)exactManual.set(row.date+'|'+key(row.name)+'|'+row.region,groupsById.get(row.groupId));
  const matched=records.map(row=>{
    const exact=exactManual.get(row[0]+'|'+key(row[1])+'|'+row[6]);
    if(exact)return exact;
    const hits=index.get(key(row[1]));
    if(!hits?.size)return null;
    // A code can repeat on other dates: match only the one group whose stay covers this day.
    const covering=[...hits].filter(group=>(!group.arrival||row[0]>=group.arrival)&&(!group.departure||row[0]<=group.departure));
    return covering.length===1?covering[0]:null;
  });
  const regionsByDay=new Map();
  records.forEach((row,i)=>{const group=matched[i];if(!group)return;const k=group.id+'|'+row[0];if(!regionsByDay.has(k))regionsByDay.set(k,new Set());regionsByDay.get(k).add(row[6])});
  return records.map((row,i)=>{
    const group=matched[i],restaurants=[row[4]].filter(Boolean),shops=[];
    // Daily services carry no separate region ID. Never guess which visit gets them on a mixed-region day.
    if(group&&regionsByDay.get(group.id+'|'+row[0])?.size===1&&Array.isArray(group.operationalPlan?.days)){
      for(const event of group.operationalPlan.days){
        if(event.date!==row[0]||!['Restoran','Mağaza'].includes(event.type))continue;
        const name=calendarText(event.title,100);if(!name)continue;
        const list=event.type==='Restoran'?restaurants:shops;
        if(!list.some(x=>key(x)===key(name)))list.push(name);
      }
    }
    const change=overrides?.[calendarRestaurantKey(row[0],row[6],row[1])];
    const replaced=Array.isArray(change?.restaurants);
    return [...row.slice(0,9),{id:group?.id||null,displayName:calendarText(group?.displayName,180),restaurants:replaced?change.restaurants:restaurants,shops,restaurantVersion:change?.version||'',restaurantOverride:replaced}];
  });
}
async function calendarRequest(request,env,url){
  const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
  if(!request.headers.get('x-rota-internal-user-id'))return reply({error:'Takvimi görmek için oturum aç.'},401);
  if(request.method!=='GET')return reply({error:'İşlem desteklenmiyor.'},405);
  const type=url.searchParams.get('type'),month=url.searchParams.get('month');
  if(!Object.hasOwn(calSheetIds,type)||!calendarDays(month).length)return reply({error:'Geçerli takvim ve ay seç.'},400);
  const key=type+'-'+month.slice(0,4);const now=Date.now();let saved=calMemory.get(key);
  const force=url.searchParams.get('fresh')==='1';
  if(!saved||saved.expires<=now||force&&now-saved.readAt>3500){
    let active=calInflight.get(key);
    if(!active){
      active=(async()=>{
        let records,live=true;
        try{records=await calendarLive(env,type,month.slice(0,4));}catch{live=false;records=await calendarSnapshot(env,type);}
        const result={records,live,checked:live?new Date().toISOString():env['ROTA_CAL_'+type.toUpperCase()+'_DATE']||env.ROTA_CAL_SNAPSHOT_DATE||'',readAt:Date.now(),expires:Date.now()+(live?120000:60000)};
        if(calMemory.size>=18)calMemory.clear();
        calMemory.set(key,result);return result;
      })();
      calInflight.set(key,active);
    }
    try{saved=await active;}catch{return reply({error:'Bu takvimin kaynağı şu anda okunamıyor.'},503);}finally{calInflight.delete(key);}
  }
  let records=calendarFilter(saved.records,month);
  if(type==='bolge')try{const {state}=await groupReadObject(env),manual=(state.regionEntries||[]).filter(row=>row.date.startsWith(month+'-'));const keys=new Set(manual.map(row=>row.date+'|'+rotaNorm(row.name)+'|'+row.region));records=records.filter(row=>!keys.has(row[0]+'|'+rotaNorm(row[1])+'|'+row[6]));records.push(...manual.map(row=>{const group=state.groups.find(item=>item.id===row.groupId);return [row.date,row.name,row.pax??null,row.total??null,row.restaurant||'',row.status||'',row.region,'',row.guide||group?.guides||group?.guide||'']}));records=records.sort((a,b)=>a[0].localeCompare(b[0])||a[1].localeCompare(b[1],'tr'));if(url.searchParams.get('details')==='1')records=calendarRegionDetails(records,state.groups,manual,state.regionRestaurantOverrides)}catch{}
  return reply({month,records,live:saved.live,checked:saved.checked});
}
