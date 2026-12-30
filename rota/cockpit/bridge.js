function cockpitGroupRow(raw,revision){
  const g=groupDerived(raw,[]);
  return {id:Number(g.id),code:g.name,display_name:g.displayName,agency:g.agency||'',status:g.status,arrival:g.arrival||'',departure:g.departure||'',pax:Number(g.pax)||0,responsible:g.responsible,guides:g.guides,sheet_inactive:!!g.sheetInactive,version:revision};
}
function cockpitPlan(raw){
  const p=raw.operationalPlan||{},list=key=>Array.isArray(p[key])?p[key]:[];
  return {
    hotels:list('hotels').map(h=>({...h,check_in:h.checkIn,check_out:h.checkOut})),
    flights:list('flights').map(f=>({...f,flight_date:f.date,flight_time:f.time,flight_code:f.flight,origin:f.from,destination:f.to})),
    days:list('days').map(d=>({...d,event_date:d.date,event_time:d.time,event_type:d.type,link_id:d.linkId})),
    optionalTours:list('optionalTours').map(t=>({...t,tour_date:t.date,tour_time:t.time,link_id:t.linkId,price_minor:Math.round(Number(t.price||0)*100),purchasers_json:JSON.stringify(t.purchasers||[])}))
  };
}
async function cockpitGroupRequest(request,env,url,user,identity){
  try{
    const base='/api/rota-cockpit/groups', match=url.pathname.match(/^\/api\/rota-cockpit\/groups\/(\d+)(\/operations)?$/);
    if(url.pathname!==base&&!match)return groupReply({error:'Kayıt yolu bulunamadı.'},404);
    const id=match?Number(match[1]):null;
    if(request.method==='GET'){
      const {state,revision}=await groupReadObject(env);
      if(id){
        const row=state.groups.find(g=>Number(g.id)===id);
        if(!row)return groupReply({error:'Grup bulunamadı.'},404);
        return groupReply({group:cockpitGroupRow(row,revision),operationalPlan:cockpitPlan(row)});
      }
      const status=url.searchParams.get('status');
      const groups=state.groups.filter(g=>g&&!g.archived&&Number.isSafeInteger(Number(g.id)))
        .map(g=>cockpitGroupRow(g,revision)).filter(g=>!status||g.status===status)
        .sort((a,b)=>a.arrival.localeCompare(b.arrival)||a.code.localeCompare(b.code,'tr'));
      return groupReply({groups,revision});
    }
    if(request.headers.get('Origin')!==url.origin)return groupReply({error:'İstek doğrulanamadı.'},403);
    const create=request.method==='POST'&&url.pathname===base, plan=request.method==='PUT'&&match?.[2];
    if(!create&&!plan)return groupReply({error:'İşlem desteklenmiyor.'},405);
    const text=await request.text();
    if(text.length>(create?15000:750000))return groupReply({error:'Kayıt çok büyük.'},413);
    let data;try{data=JSON.parse(text)}catch{return groupReply({error:'Kayıt biçimi geçersiz.'},400)}
    if(!data||typeof data!=='object'||Array.isArray(data))return groupReply({error:'Kayıt biçimi geçersiz.'},400);
    const target=new URL(create?'/api/groups':'/api/groups/'+id+'/operations',url);
    const body=create?{revision:data.revision,group:{name:data.code,agency:data.agency,arrival:data.arrival,departure:data.departure,pax:data.pax,responsible:data.responsible,guides:data.guides}}:{
      revision:data.version,
      plan:{hotels:data.hotels,flights:data.flights,days:data.days,optionalTours:Array.isArray(data.optionalTours)?data.optionalTours.map(t=>({...t,price:Number(t.priceMinor)/100})):data.optionalTours}
    };
    const forwarded=new Request(target,{method:request.method,headers:{Origin:url.origin,'Content-Type':'application/json'},body:JSON.stringify(body)});
    const response=await groupsRequest(forwarded,env,target,user,identity);
    const result=await response.json();
    if(!response.ok)return groupReply({...result,...(result.conflict?{code:'VERSION_CONFLICT'}:{})},response.status);
    return create?groupReply({ok:true,group:cockpitGroupRow(result.group,result.revision)},201):groupReply({ok:true,version:result.revision});
  }catch{return groupReply({error:'Grup kayıtları şu anda açılamıyor.'},503)}
}
