// The dashboard reads the same authenticated stores used by the working modules.
const rdNumber=new Intl.NumberFormat('tr-TR');
const rdMonthFmt=new Intl.DateTimeFormat('tr-TR',{month:'long',year:'numeric'});
const rdTone={arrival:'green',departure:'orange',hotel:'blue',field:'orange'};
const rdLabels={arrival:'Geliş',departure:'Dönüş',hotel:'Otel',field:'Saha'};
let rdMode='calendar',rdRequestKey='',rdRequestSequence=0,rdSources={};
let rdInitialized=false;
function rdCount(n){return rdNumber.format(n)}
function rdDayDate(n){return localISO(new Date(n.getFullYear(),n.getMonth(),n.getDate()));}
function rdCurrent(){return new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())}
function rdOpenDate(date){if(!/^20\d\d-\d\d-\d\d$/.test(date))return;$('date').value=date;const url=new URL(location.href);url.searchParams.set('ay',date.slice(0,7));url.searchParams.set('gun',date);history.replaceState(null,'',url);renderAll();}
function rdBuildMonthView(date,eventByDay,list){
  if(rdMode==='gantt'){
    const dates=Array.from({length:7},(_,i)=>addDays(date,i));
    const rows=list.filter(g=>g.arrival<=dates[6]&&g.departure>=date).sort((a,b)=>a.arrival.localeCompare(b.arrival)||String(a.name).localeCompare(String(b.name),'tr'));
    return '<div class="rd-gantt-wrap"><div class="rd-gantt-row rd-gantt-label"><span>Grup</span>'+dates.map(d=>'<span>'+shortDate(d)+'</span>').join('')+'</div>'+
      (rows.length?rows.map(g=>{const start=Math.max(0,dayDiff(date,g.arrival)),end=Math.min(6,dayDiff(date,g.departure));return '<a class="rd-gantt-row rd-gantt-item" href="/gruplar/'+Number(g.id)+'" aria-label="'+esc(g.name)+' · '+shortDate(g.arrival)+' – '+shortDate(g.departure)+'"><span>'+esc(g.name)+'</span><span class="rd-gantt-bar" style="grid-column:'+(start+2)+' / '+(end+3)+'">'+rdCount(Number(g.pax)||0)+' PAX</span></a>'}).join(''):'<p class="rd-state">Seçili 7 günde planlı grup yok.</p>')+'</div>';
  }
  const month=parseDate(date),first=new Date(month.getFullYear(),month.getMonth(),1),start=addDays(rdDayDate(first),-((first.getDay()+6)%7)),last=new Date(month.getFullYear(),month.getMonth()+1,0).getDate();
  const cells=Math.ceil((((first.getDay()+6)%7)+last)/7)*7,today=rdCurrent();
  return '<div class="rd-cal-grid">'+['Pzt','Sal','Çar','Per','Cum','Cmt','Paz'].map(label=>'<span class="rd-dow">'+label+'</span>').join('')+
    Array.from({length:cells},(_,i)=>{const d=addDays(start,i),events=eventByDay.get(d)||[],types=[...new Set(events.map(e=>e.kind))];return '<button type="button" class="rd-day'+(d===date?' is-selected':'')+(d.slice(0,7)!==date.slice(0,7)?' is-outside':'')+'" data-rd-date="'+d+'" aria-label="'+esc(longDate(d))+', '+events.length+' hareket" aria-pressed="'+(d===date)+'"'+(d===today?' aria-current="date"':'')+'><span>'+Number(d.slice(-2))+'</span>'+(d===today?'<small>Bugün</small>':'')+'<span class="rd-dots" aria-hidden="true">'+types.map(t=>'<i class="rd-'+rdTone[t]+'"></i>').join('')+'</span></button>'}).join('')+'</div>';
}
function rdEvents(list,transfers,saha,start,end){
  const byDay=new Map();
  const dictionary=new Map(list.map(g=>[Number(g.id),g]));
  const covered=new Set();
  const push=(day,event)=>{if(day<start||day>end)return;if(!byDay.has(day))byDay.set(day,[]);byDay.get(day).push(event);};
  for(const item of transfers||[]){
    if(item.status==='cancelled'||!dictionary.has(Number(item.groupId)))continue;
    const when=transferWindow(item);if(!when)continue;
    const group=dictionary.get(Number(item.groupId));covered.add(group.id+'|'+item.kind+'|'+item.date);
    push(when.day,{kind:item.kind,time:when.time||'',title:rdLabels[item.kind],detail:[group.name,group.pax?rdCount(group.pax)+' PAX':'',item.flight].filter(Boolean).join(' · '),href:'/transferler?gun='+when.day,warning:item.vehicle?'':'Araç bekliyor',groupId:group.id});
  }
  for(const group of list){
    if(group.departure<start||group.arrival>end)continue;
    for(const [kind,day] of [['arrival',group.arrival],['departure',group.departure]]){
      if(!day||covered.has(group.id+'|'+kind+'|'+day))continue;
      push(day,{kind,time:'',title:rdLabels[kind],detail:[group.name,group.pax?rdCount(group.pax)+' PAX':''].filter(Boolean).join(' · '),href:'/gruplar/'+Number(group.id),groupId:group.id});
    }
    const plan=(group.operationalPlan?.hotels||[]);
    if(plan.some(h=>h.checkIn||h.checkOut)){
      for(const h of plan)for(const [day,title] of [[h.checkIn,'Otel giriş'],[h.checkOut,'Otel çıkış']]){
        if(day)push(day,{kind:'hotel',time:'',title,detail:[h.hotel,h.city,group.name].filter(Boolean).join(' · '),href:'/gruplar/'+Number(group.id),groupId:group.id});
      }
    }else{
      const from=group.arrival&&group.arrival>start?group.arrival:start,to=group.departure&&group.departure<end?group.departure:end;
      if(from<=to)for(let d=from;d<=to;d=addDays(d,1))for(const h of hotelMoves([group],d))push(d,{kind:'hotel',time:'',title:'Otel '+h.kind,detail:[h.hotel,h.city,group.name].filter(Boolean).join(' · '),href:'/gruplar/'+Number(group.id),groupId:group.id});
    }
  }
  for(const row of saha||[]){if(!row.start||row.type!=='program')continue;const day=row.start.slice(0,10);
    push(day,{kind:'field',time:row.start.slice(11,16),title:row.title,detail:[row.venue,row.group].filter(Boolean).join(' · '),href:'/transferler?sekme=saha&gun='+day,warning:row.status==='waiting'?'Teyit bekliyor':''});}
  for(const values of byDay.values())values.sort((a,b)=>(a.time||'99:99').localeCompare(b.time||'99:99')||a.title.localeCompare(b.title,'tr'));
  return byDay;
}
function rdDrawRegions(month){
  const dots=rdSources.bolge?.records,stats=new Map();
  for(const r of dots||[]){const name=calendarSources[r[6]]?.[2]||r[6]; if(name)stats.set(name,(stats.get(name)||0)+1);}
  const rows=[...stats].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'tr')).slice(0,5),peak=Math.max(1,...rows.map(r=>r[1]));
  const regions='<div class="rd-region-bars">'+(rows.length?rows.map(([name,num])=>'<a class="rd-region-row" href="/bolge-girisi?ay='+month+'"><span>'+esc(name)+'</span><span class="rd-bar-track"><i style="width:'+Math.round(num/peak*100)+'%"></i></span><b>'+rdCount(num)+'</b></a>').join(''):'<p class="rd-state">'+(Array.isArray(dots)?'Seçili ayda bölge girişi yok.':rdSources.bolge===null?'Bölge kaynağı okunamadı.':'Bölge girişleri yükleniyor…')+'</p>')+'</div>';
  const tours='<div class="rd-tour-list">'+[['balon','Kapadokya Balon','/opsiyonel-turlar?tur=balon&ay='],['chios','Chios Turu','/opsiyonel-turlar?ay=']].map(([key,label,href])=>{
    const source=rdSources[key]?.records;
    const entries=key==='balon'&&source?source.filter(row=>row[6]!=='p26'):source;
    const sales=(entries||[]).filter(row=>Number.isFinite(row[2])),withCapacity=sales.filter(row=>Number.isFinite(row[3])&&row[3]>0);
    const pax=sales.reduce((sum,row)=>sum+row[2],0),booked=withCapacity.reduce((sum,row)=>sum+row[2],0),total=withCapacity.reduce((sum,row)=>sum+row[3],0),percent=total?Math.round(booked/total*100):null;
    const summary=!entries?(rdSources[key]===null?'Kaynak okunamadı':'Yükleniyor…'):!entries.length?'Kayıt yok':(sales.length?rdCount(pax)+' PAX':'PAX bilgisi yok')+(percent===null?'':' · %'+rdCount(percent));
    return '<a class="rd-tour" href="'+href+month+'"><i class="rd-ring" style="--value:'+Math.min(100,Math.max(0,percent??0))+'%" aria-hidden="true"></i><span><strong>'+label+'</strong><small>'+summary+'</small></span></a>';
  }).join('')+'</div>';
  $('rdRegionTours').innerHTML=regions+tours;
}
function rdDrawWeek(date,byDay){
  const days=Array.from({length:7},(_,i)=>addDays(date,i));
  const kinds=['arrival','departure','hotel'];
  const counts=days.map(d=>kinds.map(t=>(byDay.get(d)||[]).filter(e=>e.kind===t).length));
  const ceiling=Math.max(1,...counts.flat());
  $('rdWeek').innerHTML='<div class="rd-week-grid">'+counts.map((arr,i)=>'<button type="button" data-rd-date="'+days[i]+'" class="rd-week-day" aria-label="'+shortDate(days[i])+': '+arr.map((n,j)=>rdLabels[kinds[j]]+' '+n).join(', ')+'"><span class="rd-week-bars">'+arr.map((n,j)=>'<i class="rd-'+rdTone[kinds[j]]+'" style="--bar:'+Math.round(n/ceiling*100)+'%" title="'+rdLabels[kinds[j]]+': '+n+'"></i>').join('')+'</span><small>'+shortDate(days[i])+'</small></button>').join('')+'</div><div class="rd-legend">'+kinds.map(k=>'<span><i class="rd-'+rdTone[k]+'"></i>'+rdLabels[k]+'</span>').join('')+'</div>';
}
function rdRender(){
  if(activeSection!=='todaySection')return;
  const date=selectedDate(),month=date.slice(0,7),monthLabel=rdMonthFmt.format(parseDate(date)),list=groups().filter(g=>!g.archived),active=list.filter(group=>isActive(group,date));
  const all=data.groups.filter(g=>!g.sheetInactive&&!g.sheetCancelled&&!g.archived&&!groupCancelled(g.pax));
  const transferData=transferReady?transferItems:rdSources.transfers?.items;
  const start=addDays(month+'-01',-7),end=addDays(localISO(new Date(parseDate(date).getFullYear(),parseDate(date).getMonth()+1,0)),7);
  const byDay=rdEvents(all,transferData,rdSources.field?.records,start,end);
  for(const entry of rdSources.bolge?.records||[]){
    const [day,name,,, , ,source]=entry;
    if(!day||!name||day<start||day>end)continue;
    if(!byDay.has(day))byDay.set(day,[]);
    byDay.get(day).push({kind:'field',time:'',title:calendarSources[source]?.[2]||'Bölge girişi',detail:name,href:'/bolge-girisi?ay='+month});
  }
  const events=byDay.get(date)||[];
  const pax=active.reduce((a,g)=>a+(Number(g.pax)||0),0),ratio=list.length?Math.round(active.length/list.length*100):0;
  const gaps=list.filter(g=>g.departure>=date&&!isReady(g)).length;
  const eligible=(transferData||[]).filter(row=>row.status==='confirmed').map(row=>({...row,vehicle:String(row.vehicle||''),driver:String(row.driver||'')}));
  const accepted=eligible.filter(row=>transferWindow(row)?.day===date);
  const conflictIds=new Set(accepted.flatMap(row=>transferConflicts(row,eligible).length?[row.id]:[]));
  const conflicts=conflictIds.size;
  const showConflicts=globalThis.rotaPrefs?.get('warnConflict')!==false,showPrep=globalThis.rotaPrefs?.get('warnPreparation')!==false;
  const alerts=(showConflicts?conflicts:0)+(showPrep?gaps:0),alertSub=[showPrep?rdCount(gaps)+' eksik hazırlık':'',showConflicts?(transferData?rdCount(conflicts)+' çakışan transfer':'Transfer durumu bilinmiyor'):''].filter(Boolean).join(' · ')||'Uyarı özeti kapalı';
  const completeness=transferData?'':' · Transferler '+(rdSources.transfers===null?'okunamadı':'yükleniyor');
  const mix=events.length?['departure','arrival','hotel'].map(k=>events.filter(e=>e.kind===k).length/events.length*100):[0,0,0];
  const stops=[mix[0],mix[0]+mix[1],mix[0]+mix[1]+mix[2]].map(n=>Math.min(100,Math.round(n)));
  const motionRing='<i class="rd-ring rd-multi-ring" aria-hidden="true" style="--a:'+stops[0]+'%;--b:'+stops[1]+'%;--c:'+stops[2]+'%"></i>';
  $('rdDayTitle').textContent=longDate(date)+' · İstanbul saati';
  $('rdMonth').value=month;$('rdCalTitle').textContent=monthLabel;$('rdRegionMonth').textContent=monthLabel;
  $('rdKpis').innerHTML=[
    ['Aktif Turda',groupsReady?rdCount(active.length)+' / '+rdCount(list.length):'—','Grup','<i class="rd-ring" style="--value:'+ratio+'%" aria-hidden="true"></i>','/gruplar?filtre=aktif&ay='+month+'&gun='+date,''],
    ['Turdaki Yolcu',groupsReady?rdCount(pax)+' PAX':'—','Aktif gruplardaki toplam',rdPaxCurve(all,date),'/gruplar?filtre=aktif&ay='+month+'&gun='+date,''],
    [date===rdCurrent()?'Bugünkü Hareket':'Seçili Günün Hareketi',groupsReady?rdCount(events.length):'—','Geliş · Dönüş · Otel · Saha'+completeness,motionRing,'/transferler?gun='+date,''],
    ['Müdahale Gereken',groupsReady?rdCount(alerts)+' Uyarı':'—',alertSub,'','/gruplar?filtre=bekleyen&ay='+month,'rd-warning']
  ].map(([name,count,sub,chart,href,extra])=>'<a class="rd-kpi '+extra+'" href="'+href+'"><div><span>'+name+'</span><strong>'+count+'</strong><small>'+sub+'</small></div>'+chart+'</a>').join('');
  $('rdTimelineDate').textContent=longDate(date)+' · İstanbul saati';
  $('rdTimeline').innerHTML=events.length?events.map(e=>'<a class="rd-event" href="'+e.href+'"><time>'+(e.time||'—')+'</time><i class="rd-'+rdTone[e.kind]+'" aria-hidden="true"></i><span class="rd-event-main"><strong>'+esc(e.title)+'</strong><small>'+esc(e.detail)+'</small></span>'+(e.warning?'<b>'+esc(e.warning)+'</b>':'')+'</a>').join(''):
    '<p class="rd-state">'+(!groupsReady?'Grup kayıtları yükleniyor…':transferData?'Seçili gün için hareket bulunamadı.':'Bilinen hareket yok. Transfer kaynağı '+(rdSources.transfers===null?'okunamadı.':'yükleniyor…'))+'</p>';
  $('rdCalendarMode').setAttribute('aria-pressed',String(rdMode==='calendar'));$('rdGanttMode').setAttribute('aria-pressed',String(rdMode==='gantt'));
  $('rdCalendar').innerHTML=rdBuildMonthView(date,byDay,all);rdDrawWeek(date,byDay);rdDrawRegions(month);
}
function rdPaxCurve(groups,date){
  const pts=Array.from({length:7},(_,i)=>groups.filter(g=>isActive(g,addDays(date,i-6))).reduce((t,g)=>t+(Number(g.pax)||0),0));
  const max=Math.max(1,...pts);
  const path=pts.map((n,i)=>(i?'L':'M')+(4+i*14)+' '+(31-n/max*26)).join(' ');
  return '<svg class="rd-spark" viewBox="0 0 90 36" aria-hidden="true" fill="none"><path d="'+path+'"/></svg>';
}
function rdLoad(){
  if(activeSection!=='todaySection')return;
  const month=selectedDate().slice(0,7);
  if(rdRequestKey===month)return;
  rdRequestKey=month;rdSources={};const seq=++rdRequestSequence;
  for(const [key,url] of [['transfers','/api/transfers'],['field','/api/field'],...['bolge','balon','chios'].map(k=>[k,'/api/operations-calendar?type='+k+'&month='+month])]){
    fetch(url,{cache:'no-store'}).then(r=>{if(!r.ok)throw Error();return r.json()})
      .then(result=>{if(seq===rdRequestSequence){rdSources[key]=result;rdRender()}},()=>{if(seq===rdRequestSequence){rdSources[key]=null;rdRender()}});
  }
}
function rdSetup(){
  if(rdInitialized)return;rdInitialized=true;
  $('rdMonth').addEventListener('change',e=>pickMonth(e.target.value));
  $('rdToday').addEventListener('click',()=>rdOpenDate(rdCurrent()));
  $('rdCalendarMode').addEventListener('click',()=>{rdMode='calendar';rdRender()});
  $('rdGanttMode').addEventListener('click',()=>{rdMode='gantt';rdRender()});
  $('referenceDashboard').addEventListener('click',e=>{const btn=e.target.closest('[data-rd-date]');if(btn){
    const day=btn.dataset.rdDate;rdOpenDate(day);$('referenceDashboard').querySelector('[data-rd-date="'+day+'"]')?.focus({preventScroll:true});
  }});
}
