async function monthlyProgramRequest(request){
  if(!request.headers.get('x-rota-internal-user-id'))return groupReply({error:'Oturum aç.'},401);
  if(request.method!=='GET')return groupReply({error:'İşlem desteklenmiyor.'},405);
  const groups=demoProgramRows(),regions=demoCalendarRows('bolge').map(r=>({date:r[0],name:r[1],region:r[6],restaurant:r[4],guide:r[8],pax:r[3]}));
  return groupReply({groups,cancelled:[],regions,live:false,tabs:[...new Set(groups.map(g=>g.tab))].map(title=>({title})),checked:new Date().toISOString()});
}

function syncDecemberGroups(state,rows){
  let added=0,changed=0,restored=0,unmatched=0;
  let nextId=state.groups.reduce((max,group)=>Math.max(max,Number(group.id)||0),0)+1;
  const claimed=new Set();
  for(const row of rows){
    const available=state.groups.filter(group=>group.manual!==true&&!claimed.has(group.id)).map(group=>({...group,name:groupSheetBasis(group,'name'),arrival:groupSheetBasis(group,'arrival'),departure:groupSheetBasis(group,'departure'),agency:groupSheetBasis(group,'agency')}));
    const exact=available.filter(group=>rotaNorm(group.name)===rotaNorm(row.name));
    const dated=exact.filter(group=>group.arrival===row.start&&group.departure===row.end);
    const sameMonth=exact.filter(group=>group.arrival?.startsWith('2026-12-'));
    const datedCandidates=available.filter(group=>group.arrival===row.start&&group.departure===row.end);
    const match=monthlyOperation(row,datedCandidates).item;
    const aliases=monthlyGroupMatches(row,datedCandidates);
    const matched=(dated.length===1?dated[0]:null)||match||(sameMonth.length===1?sameMonth[0]:null)||
      (aliases.length===1&&aliases[0].sheetInactive?aliases[0]:null);
    if(!matched&&(exact.length>1||aliases.length>1)){unmatched++;continue;}
    const existing=matched&&state.groups.find(group=>group.id===matched.id);
    if(groupCancelled(row.pax)){
      if(existing){claimed.add(existing.id);if(!existing.sheetCancelled){existing.sheetCancelled=true;changed++;}}
      continue;
    }
    const fields={
      sheetCancelled:false,owner:row.owner||'',programBundle:row.bundle||'',
      sheetNotes:row.notes||''
    };
    if(existing){
      claimed.add(existing.id);
      const next=groupApplySheet(existing,{...fields,arrival:row.start,departure:row.end,
        sourceN:row.sourceN||existing.sourceN||String(row.line||''),
        agency:row.agency||existing.agency,pax:row.pax??existing.pax,
        guide:existing.guide||row.guide||'',vehicle:existing.vehicle||row.vehicle||''},
        {name:row.name,arrival:row.start,departure:row.end,...(row.agency?{agency:row.agency}:{}),pax:row.pax,
          ...(row.guide?{guide:row.guide}:{}),...(row.vehicle?{vehicle:row.vehicle}:{}),...(row.notes?{notes:row.notes}:{})});
      if(existing.sheetInactive){delete next.sheetInactive;delete existing.sheetInactive;restored++;}
      if(JSON.stringify(next)!==JSON.stringify(existing)){Object.assign(existing,next);changed++;}
    }else{
      const id=nextId++;
      state.groups.push({...fields,id,name:row.name,agency:row.agency,arrival:row.start,departure:row.end,
        sourceN:row.sourceN||String(row.line||''),pax:row.pax,guide:row.guide||'',vehicle:row.vehicle||'',
        checks:[false,false,false,false],route:[],itinerary:'',notes:'',regionInfo:null});
      claimed.add(id);
      added++;
    }
  }
  return {added,changed,restored,removed:0,total:rows.length,unmatched};
}
