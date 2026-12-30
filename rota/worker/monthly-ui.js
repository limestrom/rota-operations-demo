function ownerBadge(owner){
  const [background,ink]=monthlyOwnerColor(owner);
  return '<span class="owner-badge" style="--owner-bg:'+background+';--owner-ink:'+ink+'">'+esc(owner||'Belirtilmemiş')+'</span>';
}
let programData=null,programLoading=false,programMonth='',programSelected=null,programDay='',programMetric='groups',programTransfers=null,programTransferFailed=false,programTransferLoading=false;
const programMonthLabel=value=>new Intl.DateTimeFormat('tr-TR',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(value+'-01T00:00:00Z'));
const programDayLabel=value=>value?new Intl.DateTimeFormat('tr-TR',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(value+'T00:00:00Z')):'Belirtilmemiş';
function currentIstanbulDay(){
  const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts();
  const part=key=>parts.find(p=>p.type===key).value;
  return part('year')+'-'+part('month')+'-'+part('day');
}
function programStatus(row){
  const today=currentIstanbulDay();
  return row.start>today?'Yaklaşan':row.end<today?'Tamamlandı':'Turda';
}
function setProgramMonth(month){
  programMonth=month;programDay='';$('programMonth').value=month;drawProgram();
}
async function applyDecemberGuideGroups(){
  try{
    const response=await fetch('/api/monthly-program',{cache:'no-store'});
    if(!response.ok)return;
    const result=await response.json();
    if(!Array.isArray(result.groups))return;
    const december=[...result.groups,...(result.cancelled||[])].filter(row=>row.start?.startsWith('2026-12-'));
    for(const group of data.groups){
      const matching=december.filter(row=>row.start===group.arrival&&row.end===group.departure);
      const match=monthlyGroupMatches(group,matching);
      const exact=match.length===1?match[0]:matching.find(row=>rotaNorm(row.name)===rotaNorm(group.name));
      if(exact){group.programBundle=exact.bundle||'';group.sheetCancelled=!!result.cancelled?.some(row=>row.name===exact.name&&row.start===exact.start);}
    }
    renderAll(false);
  }catch{/* Existing stored grouping remains available when the source is offline. */}
}
function programAgencyOptions(){
  const selector=$('programAgency'),old=selector.value;
  const agencies=[...new Set(programData.groups.map(r=>r.agency).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'tr'));
  selector.replaceChildren(new Option('Tüm acenteler',''),...agencies.map(a=>new Option(a,a)));
  if(agencies.includes(old))selector.value=old;
}
function programOwnerOptions(){
  const selector=$('programOwner'),old=selector.value;
  const owners=monthlyOwnerOptions(programData.groups);
  selector.replaceChildren(new Option('Tüm sorumlular',''),...owners.map(([key,name])=>new Option(name,key)),new Option('Sorumlu belirtilmemiş','unassigned'));
  if(old==='unassigned'||owners.some(([key])=>key===old))selector.value=old;
}
function programMoreOptions(){
  const guide=$('programGuide'),selectedGuide=guide.value;
  const names=[...new Map(programData.groups.filter(row=>row.guide).map(row=>[rotaNorm(row.guide),row.guide]))]
    .sort((a,b)=>a[1].localeCompare(b[1],'tr'));
  guide.replaceChildren(new Option('Tüm rehberler',''),...names.map(([key,label])=>new Option(label,key)));
  guide.value=names.some(([key])=>key===selectedGuide)?selectedGuide:'';
  const region=$('programRegion'),current=region.value;
  region.replaceChildren(new Option('Tüm bölgeler',''),...Object.entries(regionLabels).map(([key,label])=>new Option(label,key)));
  if(Object.hasOwn(regionLabels,current))region.value=current;
}
function programMonthOptions(){
  const selector=$('programMonth');
  const dates=[...new Set([...programData.groups.map(g=>g.month),...programData.tabs.map(tab=>{
    const i=rotaMonths.findIndex(x=>rotaNorm(x)===rotaNorm(tab));
    return i<0?'':(i===11&&programData.groups.some(g=>g.tab==='ARALIK'&&g.month==='2026-12')?'2026':'2027')+'-'+String(i+1).padStart(2,'0');
  })].filter(Boolean))].sort();
  if(!programMonth&&!programData.visited){const requested=new URLSearchParams(location.search).get('ay');programMonth=dates.includes(requested)?requested:dates.includes('2026-12')?'2026-12':dates[0]||'';}
  if(programMonth&&!dates.includes(programMonth))programMonth=dates[0]||'';
  selector.replaceChildren(new Option('Tüm aylar',''),...dates.map(m=>new Option(programMonthLabel(m),m)));
  selector.value=programMonth;programData.visited=true;
}
async function loadMonthlyProgram(force=false){
  if(programLoading||programData&&!force)return;
  programLoading=true;$('programReload').disabled=true;$('programAlert').textContent='';
  if(!programData)$('programCount').textContent='Aylık program okunuyor…';
  try{
    const response=await fetch('/api/monthly-program'+(force?'?fresh=1':''),{cache:'no-store'});
    const result=await response.json();
    if(!response.ok)throw Error(result.error);
    if(!Array.isArray(result.groups)||!Array.isArray(result.regions))throw Error('Program verisi doğrulanamadı.');
    programData={...result,visited:!!programData};
    programMonthOptions();programAgencyOptions();programOwnerOptions();programMoreOptions();drawProgram();
    if(force)showToast(result.live?'Aylık program Sheets’ten güncellendi.':'Canlı okuma yapılamadı; tarihli kaynak kopyası gösteriliyor.');
  }catch(error){
    $('programAlert').textContent=error.message||'Program yüklenemedi.';
    if(!programData)$('programCount').textContent='Kayıtlar yüklenemedi.';
  }finally{programLoading=false;$('programReload').disabled=false;}
}
function filteredProgram(ignoreDay=false){
  const query=rotaNorm($('programSearch').value),status=$('programStatus').value;
  const filters={query,month:programMonth,agency:$('programAgency').value,owner:$('programOwner').value,
    guide:$('programGuide').value,region:$('programRegion').value,prep:$('programPrep').value,from:$('programFrom').value,to:$('programTo').value};
  if(filters.from&&filters.to&&filters.from>filters.to)return [];
  return programData.groups.filter(row=>(!status||programStatus(row)===status)&&(ignoreDay||!programDay||row.start===programDay)&&
    monthlyMatchesFilters(row,filters,monthlyOperation(row,data.groups),programData.regions.filter(r=>rotaNorm(r.name)===rotaNorm(row.name)&&r.date>=row.start&&r.date<=row.end)));
}
function drawProgramChart(rows){
  const counts=monthlyCounts(rows,programMonth,programMetric);
  const max=Math.max(1,...counts.map(([,n])=>n));
  $('programChartTitle').textContent=(programMonth?'Günlere göre ':'Aylara göre ')+(programMetric==='pax'?'kayıtlı yolcu gelişi':'grup gelişi');
  $('programChart').innerHTML=counts.length?counts.map(([key,count])=>{
    const label=programMonth?key.slice(-2)+' '+programMonthLabel(programMonth):programMonthLabel(key);
    return '<button type="button" class="program-bar" style="--pct:'+Math.round(count*100/max)+'%" data-program-bar="'+key+'" aria-label="'+esc(label+' · '+count+(programMetric==='pax'?' yolcu':' grup'))+'" aria-pressed="'+(programDay===key)+'"><span>'+esc(programMonth?key.slice(-2):programMonthLabel(key))+'</span><span class="program-bar-track" aria-hidden="true"><span></span></span><strong>'+count+'</strong></button>';
  }).join(''):'<p class="empty">Grafikte gösterilecek grup yok.</p>';
}
function drawProgram(){
  if(!programData)return;
  $('programDateError').textContent=$('programFrom').value&&$('programTo').value&&$('programFrom').value>$('programTo').value?'Başlangıç tarihi bitiş tarihinden sonra olamaz.':'';
  const all=filteredProgram(true), rows=filteredProgram();
  const total=rows.reduce((v,r)=>v+(r.pax??0),0);
  $('programCount').textContent=rows.length+' grup · '+new Intl.NumberFormat('tr-TR').format(total)+' kayıtlı yolcu';
  $('programSource').textContent=programData.live?'Google Sheets · '+new Intl.DateTimeFormat('tr-TR',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Istanbul'}).format(new Date(programData.fetchedAt)):'Program: '+programDayLabel(programData.checked)+' tarihli doğrulanmış kopya.';
  $('programClearDay').hidden=!programDay;
  $('programClearDay').textContent=programDay?programDayLabel(programDay)+' filtresini kaldır':'';
  drawProgramChart(all);
  const grouped=monthlyTableRows(rows,programData.groups);
  if(grouped.length!==rows.length)$('programCount').textContent=grouped.length+' operasyon · '+rows.length+' grup · '+new Intl.NumberFormat('tr-TR').format(total)+' kayıtlı yolcu';
  $('programTableBody').innerHTML=grouped.length?grouped.map(({first:r,members,matching,total,start,end})=>{
    const combined=members.length>1;
    const codes=combined?members.map(member=>esc(member.name)).join('<br>'):esc(r.name);
    const agencies=[...new Set(members.map(m=>m.agency).filter(Boolean))];
    const owners=[...new Set(members.map(m=>m.owner).filter(Boolean))];
    const status=programStatus({start,end});
    const badge=combined?members.length+' grup · Ortak rehber ve araç'+(matching.length<members.length?' · '+matching.length+' grup filtreye uyuyor':''):r.tab+(r.operationsOnly?' · Operasyon':'');
    const pax=members.some(m=>m.pax!=null)?total:'—';
    return '<tr data-program-row="'+r.id+'"><th scope="row"><button type="button" class="text-button program-group-code" data-program-id="'+r.id+'">'+codes+'</button><span class="program-tiny">'+esc(badge)+'</span></th><td>'+esc(agencies.join(' · ')||'—')+'</td><td>'+programDayLabel(start)+'</td><td>'+programDayLabel(end)+'</td><td>'+String(pax)+'</td><td>'+esc(r.guide||'—')+'</td><td>'+(owners.length?owners.map(ownerBadge).join(' '):ownerBadge(''))+'</td><td><span class="desk-badge">'+status+'</span></td></tr>';
  }).join(''):'<tr><td colspan="8">Bu filtrelere uyan grup bulunamadı.</td></tr>';
}
function drawProgramDetail(row){
  const detail=monthlyDetails(row,data.groups,programData.regions);
  const route=[...detail.hotels.filter(h=>h.from).map(h=>({date:h.from,label:h.city||h.hotel,type:'Otel girişi'})),
    ...detail.regions.map(r=>({date:r.date,label:regionLabels[r.region]||r.region,type:'Bölge girişi'}))].sort((a,b)=>a.date.localeCompare(b.date));
  const timeline=route.length?'<ol class="program-timeline">'+route.map(r=>'<li><time>'+programDayLabel(r.date)+'</time><strong>'+esc(r.label)+'</strong><span>'+r.type+'</span></li>').join('')+'</ol>':'<p class="empty">Doğrulanmış otel veya bölge hareketi yok.</p>';
  function list(items, empty){return items.length?'<ul class="program-detail-list">'+items.map(x=>'<li>'+x+'</li>').join('')+'</ul>':'<p class="empty">'+empty+'</p>';}
  const transfers=detail.operation.item&&programTransfers?programTransfers.filter(t=>t.groupId===detail.operation.item.id&&t.date>=row.start&&t.date<=row.end):[];
  const flightLabel=programTransferFailed?'Transfer kayıtları okunamadı.':programTransferLoading||!programTransfers?'Transferler yükleniyor…':'Bilgi yok.';
  const transferHTML=transfers.map(item=>{
    const window=transferWindow(item);
    return '<strong>'+esc(item.flight)+'</strong> · '+programDayLabel(item.date)+' '+esc(item.flightTime)
      +'<br>'+esc(item.from)+' → '+esc(item.to)+(window?' · Alış: '+programDayLabel(window.day)+' '+window.time:'')+' · '+esc(transferStates[item.status]||'');
  });
  $('programDetailName').textContent=row.name;
  const companions=row.bundle?programData.groups.filter(g=>g.bundle===row.bundle):[];
  const groupNav=companions.length>1?'<section class="program-bundle"><strong>Ortak operasyon · '+companions.length+' grup</strong><p>Ortak rehber: '+esc(row.guide||'Belirtilmemiş')+'</p><div class="member-pills">'+companions.map(g=>'<button type="button" class="member-pill '+(g.id===row.id?'active':'')+'" data-program-member="'+g.id+'" aria-pressed="'+(g.id===row.id)+'">'+esc(g.name)+'</button>').join('')+'</div></section>':'';
  $('programDetailBody').innerHTML=groupNav+'<p class="program-subtitle">'+esc(row.agency||'Acente belirtilmemiş')+' · '+(row.pax??'—')+' yolcu · '+esc(row.guide||'Rehber belirtilmemiş')+'</p>'
    +'<p><strong>Sorumlu:</strong> '+esc(row.owner||'Belirtilmemiş')+' · <strong>Hazırlık:</strong> '+monthlyPrep(detail.operation)+'</p>'
    +'<p><strong>'+programDayLabel(row.start)+' – '+programDayLabel(row.end)+'</strong> · '+programStatus(row)+'</p>'
    +(row.operational?.length?'<h3>Operasyon tablosundaki karşılık</h3>'+list(row.operational.map(item=>'<strong>'+esc(item.name)+'</strong> · '+programDayLabel(item.start)+' – '+programDayLabel(item.end)+(item.pax==null?'':' · '+item.pax+' yolcu')),''):'')
    +'<button class="secondary-button" type="button" id="programConfirm">Teyitler ve teslim</button>'
    +'<h3>Zaman çizelgesi</h3>'+timeline
    +'<div class="program-detail-grid"><section><h3>Otel giriş ve çıkışları</h3>'+list(detail.hotels.map(h=>'<strong>'+esc(h.hotel)+'</strong> '+esc(h.city)+'<br>Giriş: '+programDayLabel(h.from)+' · Çıkış: '+programDayLabel(h.to)),'Rota’da bu gruba bağlı doğrulanmış otel kaydı yok.')+'</section>'
    +'<section><h3>Bölge girişleri</h3>'+list(detail.regions.map(r=>'<strong>'+esc(regionLabels[r.region]||r.region)+'</strong> · '+programDayLabel(r.date)),'Bölge tablosunda bu gruba kesin eşleşme bulunamadı.')+'</section>'
    +'<section><h3>Restoranlar</h3>'+list(detail.restaurants.map(r=>'<strong>'+esc(r.restaurant)+'</strong><br>'+programDayLabel(r.date)+' · '+esc(regionLabels[r.region]||r.region)),'Bölge tablosunda doğrulanmış restoran adı yok.')+'</section></div>'
    +'<div class="program-detail-grid"><section><h3>Uçuş ve transferler</h3>'+list(transferHTML,flightLabel)+'</section><section><h3>Tur programı</h3>'+(detail.itinerary?'<p class="program-preserve">'+esc(detail.itinerary)+'</p>':'<p class="empty">Bilgi yok.</p>')+'</section><section><h3>Operasyon notları</h3>'+list(detail.notes.map(note=>'<span class="program-preserve">'+esc(note)+'</span>'),'Bilgi yok.')+'</section></div>'
    +'<p class="program-tiny">Kaynaklar: Aylık program · '+esc(row.tab)+' / Rota hazırlık, otel ve transfer kayıtları / Bölge Girişi 2026'+(programData.checked?' · '+programDayLabel(programData.checked):'')+'. Outlook kayıtları dahil değil.</p>';
  $('programConfirm').onclick=()=>openConfirmations(detail.operation.item||row);
}
$('programMonth').addEventListener('change',event=>setProgramMonth(event.target.value));
$('programSearch').addEventListener('input',drawProgram);
$('programAgency').addEventListener('change',drawProgram);
$('programOwner').addEventListener('change',drawProgram);
$('programStatus').addEventListener('change',drawProgram);
for(const control of ['programGuide','programRegion','programPrep','programFrom','programTo'])$(control).addEventListener('change',drawProgram);
$('programMetric').addEventListener('change',event=>{programMetric=event.target.value;drawProgram();});
async function readProgramTransfers(){
  if(programTransferLoading)return;
  programTransferLoading=true;programTransferFailed=false;
  try{
    const response=await fetch('/api/transfers',{cache:'no-store'});
    if(!response.ok)throw Error();
    const result=await response.json();
    if(!Array.isArray(result.items))throw Error();
    programTransfers=result.items;
  }catch{programTransferFailed=true;}
  finally{programTransferLoading=false;if(programSelected)drawProgramDetail(programSelected);}
}
$('programReload').addEventListener('click',()=>loadMonthlyProgram(true));
$('programClearDay').addEventListener('click',()=>{programDay='';drawProgram();});
$('programChart').addEventListener('click',event=>{
  const button=event.target.closest('[data-program-bar]');if(!button)return;
  const k=button.dataset.programBar;
  if(!programMonth){setProgramMonth(k);return;}
  programDay=programDay===k?'':k;drawProgram();
});
function showProgramRow(id){
  const row=programData?.groups.find(x=>x.id===id);if(!row)return;
  programSelected=row;drawProgramDetail(row);
  if(!$('programDialog').open)$('programDialog').showModal();
  readProgramTransfers();readExtraProgramRegions(row);
}
$('programTableBody').addEventListener('click',event=>{
  const target=event.target.closest('[data-program-row]');
  if(target)showProgramRow(Number(target.dataset.programRow));
});
$('programDetailBody').addEventListener('click',event=>{
  const target=event.target.closest('[data-program-member]');
  if(target){showProgramRow(Number(target.dataset.programMember));$('programDialog').querySelector('[data-program-member="'+target.dataset.programMember+'"]')?.focus();}
});
$('programDialog').addEventListener('close',()=>{programSelected=null;});
$('programClose').addEventListener('click',()=>$('programDialog').close());
