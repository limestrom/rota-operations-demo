const operationHistorySources={
  audit:{label:'Finans, ekip ve hesaplar',href:'/grup-finans',async load(env){
    if(!env.DB)return [];
    const rows=await env.DB.all('SELECT area,group_id,event,actor,at FROM rota_audit ORDER BY seq DESC LIMIT 1000');
    const names=new Map((await loadSharedState(env)).groups.map(g=>[Number(g.id),g.name]));
    return rows.map(r=>historyRow(r.at,names.get(r.group_id)||'',r.event,r.actor,{finance:'Grup finansı',accounting:'Muhasebe',services:'Grup maliyetleri',team:'Ekip ve roller',account:'Giriş hesapları'}[r.area]||''));
  }},
  transfer:{label:'Transfer geçmişi',href:'/#gece-transferleri',key:'rota-transfers-v1.json', rows(value){
    if(Array.isArray(value))return []; // Legacy transfer list has no history.
    if(!Array.isArray(value?.history))throw Error();
    return value.history.map(r=>historyRow(r?.at,r?.item?.groupName,'Transfer değişikliği',r?.actor,'Kaydedilen değişiklik'));
  }},
  field:{label:'Program ve saha',href:'/#program-saha',key:'rota-field-v1.json',rows(value){
    if(!Array.isArray(value))throw Error();
    return value.map(r=>historyRow(r?.updatedAt,r?.group,fieldTypes[r?.type],r?.updatedBy,'Son kayıt güncellemesi'));
  }},
  confirmation:{label:'Aylık program → Grup teyitleri',href:'/#aylik-program',key:'rota-confirmations-v1.json',rows(value){
    if(!Array.isArray(value?.records))throw Error();
    return value.records.filter(r=>r?.status==='confirmed'&&typeof r?.source==='string'&&r.source.trim()).map(r=>{
      const local=localOperationTime(r.confirmedAt);
      return local?historyRow(local+':00+03:00',r.group?.name,confirmationServices[r.service],null,'Girilen teyit zamanı'):null;
    });
  }}
};
function historyRow(when,group,event,actor,meaning){
  if(typeof when!=='string'||!/^20\d{2}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?(?:Z|\+03:00)$/.test(when)||!localOperationTime(when.slice(0,16))||!Number.isFinite(Date.parse(when))||typeof event!=='string')return null;
  const safe=(s,n)=>typeof s==='string'?s.trim().slice(0,n):'';
  return {at:new Date(when).toISOString(),group:safe(group,160),event,actor:typeof actor==='string'&&!actor.includes('@')?safe(actor,150):'',meaning};
}
async function operationHistoryRequest(request,env,identity){
  if(!['owner','operator'].includes(identity.role))return teamReply({error:teamNoAccess},403);
  if(request.method!=='GET')return teamReply({error:'Bu ekran salt okunur.'},405);
  const sources=await Promise.all(Object.entries(operationHistorySources).map(async([id,{key,label,href,rows,load}])=>{
    try{
      const object=load?null:await env.BUCKET.get(key);
      const events=(load?await load(env):object?rows(JSON.parse(await object.text())):[]).filter(Boolean).map(r=>({...r,source:id}));
      return {id,label,href,events,available:true};
    }catch{return {id,label,href,events:[],available:false};}
  }));
  const events=sources.flatMap(s=>s.events).sort((a,b)=>b.at.localeCompare(a.at));
  return teamReply({events,sources:sources.map(({events,...s})=>s)},sources.some(s=>s.available)?200:503);
}
