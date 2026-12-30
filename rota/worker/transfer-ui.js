const transferDefaultOffset=kind=>kind==='arrival'?(globalThis.rotaPrefs?.get('arrivalWait')??45):(globalThis.rotaPrefs?.get('departureLead')??180);
const transferDefaultDuration=()=>globalThis.rotaPrefs?.get('transferDuration')??60;
function transferDefaultTab(query){
 if(query.has('sekme'))return ({gece:'night',devir:'handover',saha:'field',otel:'hotels',liste:'transfers'})[query.get('sekme')]||'transfers';
 return globalThis.rotaPrefs?.get('transferTab')||'transfers';
}
let transferItems=[],transferRevision='',transferReady=false,transferBusy=false,groupsReady=false,transferEditing=null,transferMode=initialHash==='#gece-transferleri'?'night':initialHash==='#vardiya-devir'?'handover':initialHash==='#program-saha'?'field':transferDefaultTab(rotaQuery),transferHistory=[],scenarioItem=null;
const opsPanel=$('operationsDesk');
let tdAirport='',tdQuery='',tdFlightsById=new Map();
const tdNormalize=value=>String(value??'').toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i').trim();
const tdAirports=[
 ['IST',/\bist\b|istanbul (?:airport|havalimani)/],
 ['SAW',/\bsaw\b|sabiha gokcen/],['ADB',/\badb\b|adnan menderes/],
 ['NAV',/\bnav\b|nevsehir (?:kapadokya|havalimani)/],['ASR',/\basr\b|erkilet|kayseri (?:airport|havalimani)/],
 ['AYT',/\bayt\b|antalya (?:airport|havalimani)/],['DLM',/\bdlm\b|dalaman/],
 ['BJV',/\bbjv\b|milas.bodrum/],['DNZ',/\bdnz\b|cardak/],['ESB',/\besb\b|esenboga/],
 ['ISL',/\bisl\b|ataturk (?:airport|havalimani)/]
];
function tdAirportFor(item){
 const place=tdNormalize(item.kind==='arrival'?item.from:item.to);
 return tdAirports.find(([,rule])=>rule.test(place))?.[0]||'';
}
function tdCode(value){return String(value||'').toUpperCase().replace(/[^A-Z0-9]/g,'')}
const tdFlightKey=transferIdentity;
function tdShift(date,days){const minute=transferDay(date);return minute==null?'':new Date((minute+days*1440)*60000).toISOString().slice(0,10)}
function tdIsTime(value){return /^([01]\d|2[0-3]):[0-5]\d$/.test(value||'')}
function tdPlanFlights(date){
 const result=[],linkedById=new Map(transferItems.map(item=>[item.id,item]));
 for(const group of data.groups||[]){
  if(group.sheetInactive||group.archived)continue;
  for(const [index,flight] of (group.operationalPlan?.flights||[]).entries()){
   const kind=flight.kind==='Geliş'?'arrival':flight.kind==='Dönüş'?'departure':null;
   if(!kind||transferDay(flight.date)===null||!tdCode(flight.flight))continue;
   const id='flight-'+group.id+'-'+(index+1),item={id,groupId:group.id,groupName:group.name,kind,date:flight.date,flightTime:flight.time,
    flight:flight.flight,from:flight.from||'',to:flight.to||'',greeter:flight.greeter||'',note:flight.note||'',pax:Number.isInteger(flight.pax)&&flight.pax>0?flight.pax:null,
    offset:transferDefaultOffset(kind),duration:transferDefaultDuration(),status:'planned'};
   const linked=linkedById.get(id),span=transferWindow(linked||item);
   if((span?.day||item.date)!==date)continue;
   result.push({item,group,linked,span});
  }
 }
 return result.sort((a,b)=>(a.span?.time||a.item.flightTime||'99:99').localeCompare(b.span?.time||b.item.flightTime||'99:99'));
}
function tdLabel(item){return item.kind==='arrival'?'Geliş':'Dönüş'}
function tdPax(value){return value!==null&&value!==''&&Number.isInteger(Number(value))&&Number(value)>0?String(Number(value))+' PAX':'PAX belirtilmedi'}
function tdMatches(item,group,flight){
 const airport=tdAirportFor(item);
 return (!tdAirport||airport===tdAirport)&&(!tdQuery||tdNormalize([
  item.groupName,group?.name,group?.displayName,item.flight,item.from,item.to,item.company,item.contact,item.greeter,item.vehicle,tdGroupDetails(group),item.note,flight?.note,airport
 ].join(' ')).includes(tdQuery));
}
function tdGroupDetails(group){return [group?.guide,...(Array.isArray(group?.guides)?group.guides:[])].filter((x,i,a)=>x&&a.indexOf(x)===i).join(', ')}
function tdStatus(item){return item.status==='done'||item.status==='confirmed'?'':item.status==='cancelled'?'miss':'warn'}
function tdTag(airport){return airport?'<span class="tour-badge">'+esc(airport)+'</span>':''}
function tdCard(row,group,flight){
 const {item,window:span}=row,airport=tdAirportFor(item),pax=item.pax??flight?.pax,guide=tdGroupDetails(group);
 const collisions=transferConflicts(item,transferItems);
 const missing=['planned','confirmed'].includes(item.status)?[!item.vehicle&&'Araç atanmadı',!(item.contact||item.greeter)&&'Karşılayan atanmadı'].filter(Boolean):[];
 const route=[item.from,item.to].filter(Boolean).join(' → ');
 const action=(label,key)=>'<button type="button" class="btn-mini" data-desk-'+key+'="'+esc(item.id)+'">'+label+'</button>';
 return '<article class="entry-card" data-td-row="'+esc(item.id)+'"><div class="time-box tabular">'+esc(span.time)+'<div class="td-subtle">Alış</div></div>'+
  '<div><div class="entity-name tabular">'+esc(item.groupName)+'</div><div class="meta-row tabular">'+tdTag(airport)+'<span>'+esc(item.flight)+' · '+esc(tdPax(pax))+'</span></div><div class="meta-row">'+esc(route)+'</div>'+
  '<div class="td-subtle">Uçuş: '+esc(shortDate(item.date))+' · '+esc(item.flightTime)+(item.linkedFlight?' · Grup planından':'')+'</div></div>'+
  '<div><div class="meta-row">'+esc(guide?'Rehber: '+guide:'Rehber belirtilmedi')+'</div><div class="meta-row">'+esc(['Karşılayan: '+(item.contact||item.greeter||'—'),[item.vehicle,item.driver,item.company].filter(Boolean).join(' · ')].filter(Boolean).join(' · '))+'</div>'+
  (item.note||flight?.note?'<div class="td-subtle">'+esc(item.note||flight.note)+'</div>':'')+
  (missing.length?'<div class="desk-warning">'+esc(missing.join(' · '))+'</div>':'')+
  (collisions.length?'<div class="desk-warning">Araç veya şoför çakışması: '+esc(collisions.map(x=>x.groupName).join(', '))+'</div>':'')+'</div>'+
  '<div class="td-row-actions"><span class="status-chip '+tdStatus(item)+'">'+esc(transferStates[item.status]||'Durum belirtilmedi')+'</span>'+action('Düzenle','edit')+
  '<details><summary>Diğer işlemler</summary><div>'+action('Saat senaryosu','scenario')+action('Geçmiş','history')+(!['cancelled','done'].includes(item.status)?action('Devret','handover'):'')+'</div></details></div></article>';
}
function tdQueueCard({item,group}){
 const valid=tdIsTime(item.flightTime), qgroup=Number(item.groupId);
 return '<article class="entry-card"><div class="time-box tabular">'+esc(item.flightTime||'—')+'<div class="td-subtle">Uçuş</div></div><div><div class="entity-name">'+esc(item.groupName)+'</div><div class="meta-row">'+tdTag(tdAirportFor(item))+esc(tdLabel(item)+' · '+item.flight+' · '+tdPax(item.pax))+'</div><div class="meta-row">'+esc([item.from,item.to].filter(Boolean).join(' → '))+'</div></div><div class="meta-row">'+esc(tdGroupDetails(group))+'</div><div>'+
 (valid?'<button type="button" class="btn-mini accent" data-td-draft="'+esc(item.id)+'">Transfer aç</button>':'<a class="btn-mini" href="/gruplar/'+qgroup+'">Uçuş saatini tamamla</a>')+'</div></article>';
}
function tdSection(title,rows,render,empty,extra=''){
 return '<section class="day-group '+extra+'"><h2 class="day-heading tabular"><span>'+title+'</span><span class="td-subtle">'+rows.length+' kayıt</span></h2><div class="day-cards">'+(rows.length?rows.map(render).join(''):'<p class="empty-row">'+empty+'</p>')+'</div></section>';
}
function tdSetDate(date){
 if(transferDay(date)===null)return;
 $('date').value=date;$('month').value=date.slice(0,7);
 showSection('operationsDesk',false);
}
function tdRender(rows,date){
 const flights=groupsReady?tdPlanFlights(date):[];
 const groupMap=new Map((data.groups||[]).map(g=>[Number(g.id),g]));
 const planByKey=new Map(flights.map(({item})=>[tdFlightKey(item),item]).filter(([key])=>key));
 const transferKeys=new Set(transferItems.map(tdFlightKey).filter(Boolean));
 const unopened=flights.filter(({item,linked})=>!linked&&!transferKeys.has(tdFlightKey(item)));
 tdFlightsById=new Map(unopened.map(x=>[x.item.id,x.item]));
 const allAirports=[...new Set([...rows.map(x=>x.item),...unopened.map(x=>x.item)].map(tdAirportFor).filter(Boolean))].sort();
 if(tdAirport&&!allAirports.includes(tdAirport))tdAirport='';
 const airportNode=$('tdAirports'),airKey=allAirports.join('|')+';'+tdAirport;
 if(airportNode.dataset.renderKey!==airKey){
  airportNode.dataset.renderKey=airKey;
  airportNode.innerHTML=['',...allAirports].map(code=>'<button type="button" class="r-pill '+(code===tdAirport?'active':'')+'" aria-pressed="'+(code===tdAirport)+'" data-td-airport="'+esc(code)+'">'+(code||'Tüm havalimanları')+'</button>').join('');
 }
 const rowsFiltered=rows.filter(({item})=>tdMatches(item,groupMap.get(item.groupId),planByKey.get(tdFlightKey(item))));
 const queue=unopened.filter(({item,group})=>tdMatches(item,group,item));
 const today=currentIstanbulDay();$('tdDate').value=date;
 for(const [id,active] of [['tdToday',date===today],['tdTomorrow',date===tdShift(today,1)]]){
  $(id).setAttribute('aria-pressed',String(active));$(id).classList.toggle('active',active);
 }
 $('tdSummary').textContent=longDate(date)+(transferReady?' · '+rowsFiltered.length+' transfer'+(groupsReady?' · '+queue.length+' açılmamış uçuş':''):'');
 if(!transferReady){$('deskList').innerHTML='<p class="empty-row">'+(transferBusy?'Transferler yükleniyor…':'Transfer listesi yüklenemedi.')+'</p>';return}
 const card=x=>tdCard(x,groupMap.get(x.item.groupId),planByKey.get(tdFlightKey(x.item)));
 $('deskList').innerHTML='<div class="list-section">'+
  tdSection('Geliş · Havalimanı → Otel',rowsFiltered.filter(x=>x.item.kind==='arrival'),card,'Bu tarih ve filtrelerde geliş transferi yok.')+
  tdSection('Dönüş · Otel → Havalimanı',rowsFiltered.filter(x=>x.item.kind==='departure'),card,'Bu tarih ve filtrelerde dönüş transferi yok.')+
  tdSection('Transferi açılmamış uçuşlar',queue,tdQueueCard,groupsReady?'Bu tarih ve filtrelerde transferi açılmamış uçuş yok.':'Grup uçuşları henüz yüklenmedi.','td-queue')+'</div>';
}
function tdOpenCatalog(){
 const date=selectedDate(),rows=tdPlanFlights(date);
 $('tdCatalogList').innerHTML=rows.length?rows.map(({item})=>'<article class="desk-entry"><div><strong>'+esc(item.flight+' · '+tdLabel(item))+'</strong><span>'+esc(item.groupName+' · Uçuş: '+shortDate(item.date)+' '+(item.flightTime||'—')+' · '+tdPax(item.pax))+'</span><span>'+esc([item.from,item.to].filter(Boolean).join(' → '))+'</span></div><a class="secondary-button" href="/gruplar/'+Number(item.groupId)+'">Grubu aç</a></article>').join(''):'<p class="empty">Seçili günde grup planına kayıtlı geliş veya dönüş uçuşu yok.</p>';
 $('tdCatalogDialog').showModal();
}
function drawOperationsDesk(){
  if(activeSection!=='operationsDesk')return;
  const date=selectedDate();
  $('deskDate').textContent=longDate(date)+' · İstanbul saati';
  const redesigned=transferMode==='transfers',actions=$(redesigned?'tdActions':'deskLegacyActions');
  opsPanel.classList.toggle('td-live',redesigned);
  $('deskBoard').className=redesigned?'td-board':'card section-card';
  $('deskLegacyHero').hidden=redesigned;$('deskLegacyTools').hidden=redesigned;
  $('tdHeader').hidden=$('tdFilters').hidden=!redesigned;
  opsPanel.setAttribute('aria-labelledby',redesigned?'tdTitle':'deskTitle');
  if($('deskRefresh').parentNode!==actions)actions.append($('deskRefresh'),$('deskExcel'),$('tdCatalog'),$('deskAdd'));
  $('tdCatalog').hidden=!redesigned;$('tdCatalog').disabled=!groupsReady;

  $('deskExcel').hidden=!['transfers','night'].includes(transferMode);
  $('deskExcel').disabled=!transferReady||!groupsReady||transferBusy;
  $('deskAdd').hidden=!['transfers','night'].includes(transferMode);
  $('deskHandoverAdd').hidden=transferMode!=='handover';
  $('deskAdd').disabled=!transferReady||!groupsReady||transferBusy;
  $('deskTransfers').setAttribute('aria-pressed',String(transferMode==='transfers'));
  $('deskHotels').setAttribute('aria-pressed',String(transferMode==='hotels'));
  $('deskNight').setAttribute('aria-pressed',String(transferMode==='night'));
  $('deskHandover').setAttribute('aria-pressed',String(transferMode==='handover'));
  const isField=transferMode==='field';
  $('deskFieldAdd').hidden=!isField;
  $('deskField').setAttribute('aria-pressed',String(isField));
  $('deskTitle').textContent=isField?'Program ve saha':'Havalimanı Transferleri';
  $('deskDescription').textContent=isField?'Program saatleri, teyitli kapanışlar, son tarihler, servis fişleri ve saha takibi.':'Uçuşa göre alış saatlerini hesapla, araç ve şoför atamalarını ve otel hareketlerini izle.';
  if(isField){drawField();return;}
  if(transferMode==='handover'){drawHandover();return;}
  if(transferMode==='hotels'){
    const moves=hotelMoves(data.groups,date);
    $('deskList').innerHTML=!groupsReady?'<p class="empty">Grup kayıtları henüz yüklenmedi.</p>':moves.length?moves.map(m=>'<article class="desk-entry"><div><strong>'+esc(m.hotel)+'</strong><span>'+esc([m.city,m.groupName].filter(Boolean).join(' · '))+'</span></div><span class="desk-badge">'+m.kind+'</span><button type="button" class="secondary-button" data-desk-group="'+m.groupId+'">Grubu aç</button></article>').join(''):'<p class="empty">Seçili tarihte Rota’ya işlenmiş otel giriş veya çıkışı yok.</p>';
    return;
  }
  const rows=transferMode==='night'?transferNight(transferItems,date):transferItems.map(item=>({item,window:transferWindow(item)})).filter(row=>row.window?.day===date).sort((a,b)=>a.window.start-b.window.start);
  if(redesigned){tdRender(rows,date);return;}
  $('deskList').innerHTML=!transferReady?'<p class="empty">'+(transferBusy?'Transferler yükleniyor…':'Transfer listesi yüklenemedi.')+'</p>':rows.length?rows.map(({item,window})=>{
    const collisions=transferConflicts(item,transferItems);
    const alert=[...new Set(collisions.flatMap(other=>[...(other.vehicle?['Araç']:[]),...(other.driver?['Şoför']:[])]))].join(' ve ');
    const assignment=[item.vehicle&&'Araç: '+item.vehicle,item.driver&&'Şoför: '+item.driver,(item.contact||item.greeter)&&'Karşılayacak: '+(item.contact||item.greeter)].filter(Boolean).join(' · ');
    const missing=transferMode==='night'?transferMissing(item):[];
    return '<article class="desk-entry"><div><strong>'+window.time+' · '+(item.kind==='arrival'?'Geliş':'Gidiş')+' · '+esc(item.groupName)+'</strong><span>'+esc(item.from)+' → '+esc(item.to)+'</span><span>Alış '+shortDate(window.day)+' '+window.time+' · '+esc(item.flight)+' uçuş '+shortDate(item.date)+' '+item.flightTime+' · '+item.duration+' dk</span><span>'+esc(assignment||'Araç ve şoför atanmadı')+'</span>'+(missing.length?'<span class="desk-warning">'+esc(missing.join(' · '))+'</span>':'')+(alert?'<span class="desk-warning">'+alert+' çakışması: '+esc(collisions.map(x=>x.groupName).join(', '))+'</span>':'')+'</div><span class="desk-badge">'+(item.linkedFlight?'Uçuştan eşitlendi · ':'')+transferStates[item.status]+'</span><div class="desk-actions"><button type="button" class="text-button" data-desk-scenario="'+esc(item.id)+'">Saat senaryosu</button><button type="button" class="text-button" data-desk-history="'+esc(item.id)+'">Geçmiş</button>'+(item.status!=='cancelled'&&item.status!=='done'?'<button type="button" class="text-button" data-desk-handover="'+esc(item.id)+'">Devret</button>':'')+'<button type="button" class="secondary-button" data-desk-edit="'+esc(item.id)+'">Düzenle</button></div></article>';
  }).join(''):'<p class="empty">'+(transferMode==='night'?'Seçili alış gününde 00.00–05.59 arasında transfer yok.':'Seçili güne planlanmış transfer yok.')+'</p>';
}
function showTransferScenario(item){
  scenarioItem=item;$('scenarioTitle').textContent=item.groupName+' · Saat senaryosu';$('scenarioMinutes').value=0;
  $('transferScenarioDialog').showModal();drawTransferScenario();
}
function drawTransferScenario(){
  const result=scenarioItem&&transferScenario(scenarioItem,transferItems,$('scenarioMinutes').valueAsNumber);
  $('scenarioResult').textContent=result?'Mevcut alış: '+programDayLabel(result.original.day)+' '+result.original.time+' · Senaryo: '+programDayLabel(result.window.day)+' '+result.window.time+' (İstanbul)':'−720 ile +720 arasında tam dakika gir.';
  $('scenarioConflict').textContent=result?(result.collisions.length?'Çakışma: '+result.collisions.map(c=>c.groupName+' ('+[c.vehicle?'araç':'',c.driver?'şoför':''].filter(Boolean).join(', ')+')').join(' · '):'Bu senaryoda araç veya şoför çakışması bulunmadı.'):'';
}
function showTransferHistory(item){
  const format=(key,v)=>key==='status'?(transferStates[v]||v):key==='kind'?(v==='arrival'?'Varış':'Kalkış'):v===''?'Belirtilmemiş':v;
  const entries=transferHistory.filter(row=>row.id===item.id).slice(-30).reverse();
  $('transferHistoryTitle').textContent=item.groupName+' · Değişiklik geçmişi';
  $('transferHistoryBody').innerHTML=entries.length?entries.map(row=>'<section class="transfer-history-row"><strong>'+esc(new Intl.DateTimeFormat('tr-TR',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Istanbul'}).format(new Date(row.at)))+' · '+esc(row.actor)+'</strong><p>'+esc(row.reason)+'</p><ul>'+row.changes.map(([key,old,newValue])=>'<li>'+esc(transferEditFields[key]||key)+': '+esc(format(key,old))+' → '+esc(format(key,newValue))+'</li>').join('')+'</ul></section>').join(''):'<p class="empty">Bu transfer için kaydedilmiş değişiklik yok.</p>';
  $('transferHistoryDialog').showModal();
}
$('scenarioForm').addEventListener('submit',event=>event.preventDefault());
$('scenarioMinutes').oninput=drawTransferScenario;
$('scenarioClose').onclick=()=>$('transferScenarioDialog').close();
$('transferHistoryClose').onclick=()=>$('transferHistoryDialog').close();

async function readTransferList(){
  const response=await fetch('/api/transfers',{cache:'no-store'});
  const result=await response.json();
  if(!response.ok)throw Error(result.error);
  transferItems=result.items;transferHistory=result.history||[];transferRevision=result.revision;transferReady=true;
}
async function reloadTransfers(){
  if(transferBusy)return;
  transferBusy=true;$('deskError').textContent='';drawOperationsDesk();
  try{await readTransferList();}
  catch(error){$('deskError').textContent=error.message||'Transfer listesi yüklenemedi.';}
  finally{transferBusy=false;drawOperationsDesk();}
}
function switchDesk(mode){
  transferMode=mode;showSection('operationsDesk',false);
}
function showTransferForm(item,initialDraft){
  if(transferBusy||!transferReady||!groupsReady)return;
  const dialog=$('transferDialog'), form=$('transferForm'), f=form.elements;
  transferEditing=item?.id||null;
  form.reset();
  $('transferReasonField').hidden=!item;f.reason.required=false;
  $('transferTitle').textContent=item?'Transferi düzenle':'Transfer ekle';
  const available=data.groups.filter(g=>!g.sheetInactive||g.id===item?.groupId);
  f.groupId.replaceChildren(new Option('Grup seç',''),...available.map(g=>new Option(g.name+' · '+shortDate(g.arrival),String(g.id))));
  if(item&&!available.some(g=>g.id===item.groupId))f.groupId.add(new Option(item.groupName,String(item.groupId)));
  const fields=item||initialDraft||{date:selectedDate(),kind:'arrival',offset:transferDefaultOffset('arrival'),duration:transferDefaultDuration(),status:'planned'};
  f.contact.placeholder=fields.greeter||'Belirtilmedi';
  if(initialDraft&&!item)f.contact.value=fields.greeter||'';
  for(const [key,value] of Object.entries(fields))if(form.elements.namedItem(key))form.elements.namedItem(key).value=value??'';
  $('transferError').textContent='';
  $('transferConflict').textContent='';
  dialog.showModal();drawTransferDraft();
}
function readTransferDraft(){
  const f=$('transferForm').elements, raw=Object.fromEntries(new FormData($('transferForm')));
  const id=transferEditing||'pending-draft';
  const groupId=Number(raw.groupId);
  const group=data.groups.find(g=>g.id===groupId)||transferItems.find(g=>g.groupId===groupId);
  return normalizeTransfer({...raw,id,groupId,groupName:group?.name||group?.groupName||'',offset:f.offset.valueAsNumber,duration:f.duration.valueAsNumber,greeter:transferItems.find(t=>t.id===transferEditing)?.greeter||'',pax:raw.pax===''?null:f.pax.valueAsNumber});
}
function drawTransferDraft(){
  const f=$('transferForm').elements;
  $('offsetLabel').textContent=f.kind.value==='arrival'?'Uçuştan sonra (dk)':'Uçuştan önce (dk)';
  const span=transferWindow({kind:f.kind.value,date:f.date.value,flightTime:f.flightTime.value,offset:f.offset.valueAsNumber||0,duration:f.duration.valueAsNumber||0});
  $('transferPreview').textContent=span?'Alış: '+shortDate(span.day)+' · '+span.time+' (İstanbul)':'Uçuş tarihi ve saatini girince alış saati hesaplanır.';
  const draft=readTransferDraft(), conflicts=draft?transferConflicts(draft,transferItems):[];
  const original=transferItems.find(item=>item.id===transferEditing);
  f.reason.required=!!(draft&&original&&transferChanges(original,draft).length);
  $('transferConflict').textContent=conflicts.length?'Olası araç veya şoför çakışması: '+conflicts.map(c=>c.groupName).join(', ')+'. Kaydetmeden önce atamayı kontrol et.':'';
}
$('deskTransfers').onclick=()=>switchDesk('transfers');
$('deskHotels').onclick=()=>switchDesk('hotels');
$('deskNight').onclick=()=>switchDesk('night');
$('deskHandover').onclick=()=>switchDesk('handover');
$('deskField').onclick=()=>switchDesk('field');
$('deskRefresh').onclick=()=>transferMode==='field'?reloadField():transferMode==='handover'?reloadHandover():transferMode==='hotels'?drawOperationsDesk():reloadTransfers();
$('deskAdd').onclick=()=>showTransferForm();
$('tdPrev').onclick=()=>tdSetDate(tdShift(selectedDate(),-1));
$('tdNext').onclick=()=>tdSetDate(tdShift(selectedDate(),1));
$('tdToday').onclick=()=>tdSetDate(currentIstanbulDay());
$('tdTomorrow').onclick=()=>tdSetDate(tdShift(currentIstanbulDay(),1));
$('tdDate').onchange=event=>tdSetDate(event.target.value);
$('tdSearch').oninput=event=>{tdQuery=tdNormalize(event.target.value);drawOperationsDesk();};
$('tdAirports').onclick=event=>{const button=event.target.closest('[data-td-airport]');if(!button)return;tdAirport=button.dataset.tdAirport;drawOperationsDesk();$('tdAirports').querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});};
$('tdCatalog').onclick=tdOpenCatalog;
$('tdCatalogClose').onclick=()=>$('tdCatalogDialog').close();
$('deskList').addEventListener('click',event=>{
  const draft=event.target.closest('[data-td-draft]');
  if(draft){const item=tdFlightsById.get(draft.dataset.tdDraft);if(item)showTransferForm(null,item);return}
  const row=event.target.closest('[data-td-row]');
  if(row&&!event.target.closest('button, a, summary, details')){const item=transferItems.find(t=>t.id===row.dataset.tdRow);if(item)showTransferForm(item);return}
  const edit=event.target.closest('[data-desk-edit]');
  const group=event.target.closest('[data-desk-group]');
  const scenario=event.target.closest('[data-desk-scenario]');
  const history=event.target.closest('[data-desk-history]');
  const handover=event.target.closest('[data-desk-handover]');
  const handoverEdit=event.target.closest('[data-handover-edit]');
  if(scenario){const item=transferItems.find(t=>t.id===scenario.dataset.deskScenario);if(item)showTransferScenario(item);}
  if(history){const item=transferItems.find(t=>t.id===history.dataset.deskHistory);if(item)showTransferHistory(item);}
  if(handover){const item=transferItems.find(t=>t.id===handover.dataset.deskHandover);if(item)openHandover(null,item);}
  if(handoverEdit){const item=handoverData.records.find(r=>r.id===handoverEdit.dataset.handoverEdit);if(item)openHandover(item);}
  if(edit){const item=transferItems.find(t=>t.id===edit.dataset.deskEdit);if(item)showTransferForm(item);}
  if(group){location.assign('/gruplar?grup='+Number(group.dataset.deskGroup));}
});
$('transferForm').addEventListener('input',drawTransferDraft);
$('transferForm').elements.kind.addEventListener('change',event=>{
  if(!transferEditing)$('transferForm').elements.offset.value=transferDefaultOffset(event.target.value);
  drawTransferDraft();
});
$('transferCancel').onclick=()=>$('transferDialog').close();
$('transferDialog').addEventListener('cancel',event=>{if(transferBusy)event.preventDefault();});
$('transferForm').addEventListener('submit',async event=>{
  event.preventDefault();if(transferBusy)return;
  const draft=readTransferDraft();
  if(!draft){$('transferError').textContent='Grup, uçuş ve transfer bilgilerini kontrol et.';return;}
  const item={...draft,id:transferEditing||crypto.randomUUID()};
  if(!transferEditing&&transferItems.some(t=>tdFlightKey(t)===tdFlightKey(item))){
    $('transferError').textContent='Bu grubun aynı uçuşu için transfer zaten var. Mevcut kaydı düzenle.';return;
  }
  if(transferConflicts(item,transferItems).length&&item.status==='confirmed'){
    $('transferError').textContent='Çakışma çözülmeden transfer teyit edilemez. Atamayı değiştir veya Planlandı olarak kaydet.';return;
  }
  const span=transferWindow(item);
  transferBusy=true;$('transferSave').disabled=true;$('transferCancel').disabled=true;$('transferError').textContent='';
  try{
    const response=await fetch('/api/transfers',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision:transferRevision,reason:event.target.elements.reason.value,items:[...transferItems.filter(t=>t.id!==item.id),item]})});
    const result=await response.json();
    if(response.status===409){
      await readTransferList();drawTransferDraft();
      throw Error('Liste yenilendi. Açık formdaki bilgileri kontrol edip tekrar kaydet.');
    }
    if(!response.ok)throw Error(result.error);
    const linkedIds=new Set(transferItems.filter(t=>t.linkedFlight).map(t=>t.id));
    transferItems=result.items.map(t=>linkedIds.has(t.id)?{...t,linkedFlight:true}:t);transferHistory=result.history||[];transferRevision=result.revision;
    $('transferDialog').close();
    if(span.day!==selectedDate()){$('date').value=span.day;renderAll();}
    showToast('Transfer kaydedildi.');
  }catch(error){$('transferError').textContent=error.message||'Transfer kaydedilemedi.';}
  finally{transferBusy=false;$('transferSave').disabled=false;$('transferCancel').disabled=false;drawOperationsDesk();}
});
