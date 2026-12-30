const supplementaryCalendar={
  chiosDesk:{type:'chios',title:'Chios',source:'CHIOS AYLIK',url:'/ayarlar'},
  balloonDesk:{type:'balon',title:'Balon',source:'ÖRNEK BALON',url:'/ayarlar'},
  regionDesk:{type:'bolge',title:'Bölge girişleri',source:'ÖRNEK BÖLGE GİRİŞİ',url:'/ayarlar'}
};
const supplementaryState={};let supplementaryActive=null,calendarReadIndex=0;
function supplementaryData(section){
  if(!supplementaryState[section]){
    const fromUrl=new URLSearchParams(location.search).get('ay');
    supplementaryState[section]={month:calendarDays(fromUrl||'').length?fromUrl:currentIstanbulDay().slice(0,7),view:section==='regionDesk'?'list':'calendar',records:[],q:'',sub:'',checked:'',live:false,error:''};
  }
  return supplementaryState[section];
}
function changeSupplementaryMonth(month){
  if(!supplementaryActive||!calendarDays(month).length)return;
  const state=supplementaryData(supplementaryActive);state.month=month;pickMonth(month);
  const url=new URL(location.href);url.searchParams.set('ay',month);history.replaceState(null,'',url);
  loadSupplementaryCalendar(supplementaryActive);
}
function shiftSupplementaryMonth(steps){
  const state=supplementaryData(supplementaryActive);
  const [y,m]=state.month.split('-').map(Number);
  changeSupplementaryMonth(new Date(Date.UTC(y,m-1+steps,1)).toISOString().slice(0,7));
}
function openSupplementary(section){
  supplementaryActive=section;
  const redesigned=section==='regionDesk';
  $('rgView').hidden=!redesigned;$('rgLegacy').hidden=redesigned;
  if(redesigned){++calendarReadIndex;rotaRegionDesign.show(supplementaryData(section).month);return}
  const {title,source,url,type}=supplementaryCalendar[section],state=supplementaryData(section);
  state.month=selectedDate().slice(0,7);$('calTitle').textContent=type==='bolge'?'Bölge Girişi':'Opsiyonel Tur Takibi · '+title;
  $('calSourceLink').textContent=source+' dosyasını aç';$('calSourceLink').href=url;
  $('calSearch').value=state.q;
  const region=section==='regionDesk';
  $('regionTypeTabs').hidden=!region;$('calSubtypeField').hidden=region;
  const regionLabels={JOYAS:'Şehir turu',BOSFORO:'Boğaz turu',CAP:'Kapadokya',PAM:'Pamukkale',KUS:'Kuşadası',BUR:'Bursa'};
  $('calSubtype').replaceChildren(new Option('Tüm kayıt türleri',''),...Object.entries(calendarSources)
    .filter(([,config])=>config[0]===type).map(([key,config])=>new Option(config[2]+' · '+config[1].trim(),key)));
  if(region&&!state.sub)state.sub='JOYAS';
  $('calSubtype').value=state.sub;
  if(region){
    $('regionTypeTabs').innerHTML=Object.entries(regionLabels).map(([key,label])=>'<button type="button" role="tab" class="region-type-tab" data-region-source="'+key+'" aria-selected="'+(state.sub===key)+'">'+label+'</button>').join('');
    $('regionTypeTabs').querySelectorAll('[data-region-source]').forEach(button=>button.onclick=()=>{state.sub=button.dataset.regionSource;$('calSubtype').value=state.sub;drawSupplementary();});
  }
  $('calSubtitle').textContent=type==='bolge'?'Şehir ve bölge girişleri, varsa kayıtlı restoran adı.':'Takvimdeki bir kayıt tek başına satış veya saha teyidi anlamına gelmez.';
  loadSupplementaryCalendar(section);
}
async function loadSupplementaryCalendar(section,force=false){
  const seq=++calendarReadIndex,state=supplementaryData(section),{type}=supplementaryCalendar[section],month=state.month;
  state.loading=true;state.error='';state.records=[];state.checked='';drawSupplementary();
  try{
    const result=await fetch('/api/operations-calendar?type='+type+'&month='+month+(force?'&fresh=1':''),{cache:'no-store'});
    const payload=await result.json();
    if(!result.ok)throw Error(payload.error);
    if(seq!==calendarReadIndex||state.month!==month)return;
    state.records=payload.records;state.checked=payload.checked;state.live=payload.live;
    if(force)showToast(state.live?'Takvim Sheets’ten güncellendi.':'Canlı okuma yapılamadı; tarihli kaynak kopyası gösteriliyor.');
  }catch(e){if(seq===calendarReadIndex)state.error=e.message||'Takvim okunamadı.';}
  finally{if(seq===calendarReadIndex){state.loading=false;drawSupplementary();}}
}
function supplementaryLabels(row){
  const source=calendarSources[row[6]];
  const notes=[source?.[2],row[4],row[5]].filter(Boolean);
  if(row[7])notes.push('Plan: '+programDayLabel(row[7]));
  if(source?.[0]!=='bolge')notes.push(row[2]==null?'Satış PAX belirtilmemiş':'Satış: '+row[2]);
  if(row[3]!=null)notes.push('Grup PAX: '+row[3]);
  return notes;
}
function supplementaryRow(row){
  if(calendarSources[row[6]]?.[0]==='bolge'){
    const details=[calendarSources[row[6]][2],row[4]?'Restoran: '+row[4]:'',row[3]!=null?'PAX: '+row[3]:'',row[5]].filter(Boolean);
    return '<li class="region-entry"><div class="region-entry-main"><strong>'+esc(row[1])+'</strong><span>'+esc(details.join(' · '))+'</span></div><span class="region-guide"><small>REHBER</small><strong>'+esc(row[8]||'Rehber belirtilmemiş')+'</strong></span></li>';
  }
  return '<li><strong>'+esc(row[1])+'</strong><span>'+esc(supplementaryLabels(row).join(' · '))+'</span></li>';
}
function drawSupplementary(){
  if(!supplementaryActive)return;
  const state=supplementaryData(supplementaryActive),type=supplementaryCalendar[supplementaryActive].type;
  $('calReload').disabled=state.loading;
  $('calMonth').value=state.month;$('calMonthLabel').textContent=programMonthLabel(state.month);
  $('calViewCalendar').setAttribute('aria-pressed',String(state.view==='calendar'));
  $('regionTypeTabs').querySelectorAll('[data-region-source]').forEach(button=>button.setAttribute('aria-selected',String(button.dataset.regionSource===state.sub)));
  $('calViewList').setAttribute('aria-pressed',String(state.view==='list'));
  $('calError').textContent=state.error;
  $('calStatus').textContent=state.loading?'Kayıtlar yükleniyor…':state.checked?(state.live?'Google Sheets · canlı okuma':'Doğrulanmış kaynak kopyası · '+programDayLabel(state.checked.slice(0,10))):'';
  const rows=calendarFilter(state.records,state.month,state.q,state.sub),map=new Map();
  for(const row of rows){if(!map.has(row[0]))map.set(row[0],[]);map.get(row[0]).push(row);}
  const withSales=rows.filter(row=>row[2]!=null);
  const salesSummary=type==='bolge'||!rows.length?'':!withSales.length?' · Satış PAX belirtilmemiş':' · '+withSales.reduce((sum,row)=>sum+row[2],0)+' kayıtlı satış PAX'+(withSales.length<rows.length?' ('+(rows.length-withSales.length)+' kayıtta bilgi yok)':'');
  $('calCounts').textContent=state.loading?'':rows.length+' kayıt · '+map.size+' gün'+salesSummary;
  if(state.loading||state.error){$('calBody').innerHTML='';return;}
  if(state.view==='list'){
    $('calBody').innerHTML=map.size?[...map.entries()].map(([day,entries])=>'<section class="card section-card cal-list-day"><h3>'+programDayLabel(day)+'</h3><ul>'+entries.map(supplementaryRow).join('')+'</ul></section>').join(''):'<p class="empty">Bu ay ve filtreler için kaynakta kayıt yok.</p>';
  }else{
    $('calBody').innerHTML='<div class="cal-scroll" tabindex="0" aria-label="Aylık operasyon takvimi"><div class="cal-grid">'+calendarDayNames.map(n=>'<div class="cal-head">'+n+'</div>').join('')+calendarDays(state.month).map(date=>{
      if(!date)return '<div class="cal-blank" aria-hidden="true"></div>';
      const entries=map.get(date)||[],first=['chios','balon'].includes(type)?entries:entries.slice(0,4);
      const pax=entries.reduce((sum,row)=>sum+(row[3]??0),0);
      const count=['chios','balon'].includes(type)&&entries.length?'<span class="cal-day-count">'+entries.length+' grup'+
        (entries.every(row=>row[3]!=null)?' · '+pax+' kişi':'')+'</span>':'';
      return '<div class="cal-date"><span class="cal-date-num">'+Number(date.slice(-2))+'</span>'+count+first.map(row=>'<div class="cal-tag"><strong>'+esc(row[1])+'</strong><span>'+esc(type==='balon'?[row[3]!=null?row[3]+' grup PAX':'Grup PAX belirtilmemiş',row[2]!=null?'Satış: '+row[2]:'Satış girilmedi',calendarSources[row[6]]?.[2]].filter(Boolean).join(' · '):type==='chios'?[(row[3]!=null?row[3]+' kişi':'Grup sayısı girilmedi'),row[2]!=null?'Satış: '+row[2]:'Satış girilmedi'].join(' · '):[calendarSources[row[6]]?.[2],row[4]?'Restoran: '+row[4]:'',row[8]?'Rehber: '+row[8]:'Rehber belirtilmemiş',row[3]!=null?row[3]+' PAX':''].filter(Boolean).join(' · '))+'</span></div>').join('')
        +(entries.length?'<button class="text-button" type="button" data-cal-day="'+date+'" aria-label="'+programDayLabel(date)+' · '+entries.length+' kayıt">'+(!['chios','balon'].includes(type)&&entries.length>4?'+'+(entries.length-4)+' kayıt':'Günü aç')+'</button>':'')+'</div>';
    }).join('')+'</div></div>'+(map.size?'':'<p class="empty">Bu ay ve filtreler için kaynakta kayıt yok.</p>');
  }
}
const regionMonthsForDetails=new Map();
async function readExtraProgramRegions(group){
  const from=group.start.slice(0,7),to=group.end.slice(0,7),months=[];
  let [year,month]=from.split('-').map(Number);
  for(let i=0;i<4;i++){
    const k=new Date(Date.UTC(year,month-1+i,1)).toISOString().slice(0,7);
    if(k>to)break;months.push(k);
  }
  const responses=await Promise.all(months.map(async month=>{
    if(!regionMonthsForDetails.has(month)){
      const p=fetch('/api/operations-calendar?type=bolge&month='+month,{cache:'no-store'}).then(async res=>{
        if(!res.ok)throw Error();
        return (await res.json()).records;
      }).catch(()=>{regionMonthsForDetails.delete(month);return [];});
      regionMonthsForDetails.set(month,p);
    }
    return regionMonthsForDetails.get(month);
  }));
  if(!programData)return;
  for(const row of responses.flat()){
    const matches=monthlyGroupMatches({name:row[1]},programData.groups.filter(g=>g.start<=row[0]&&g.end>=row[0]));
    if(matches.length!==1||matches[0].name!==group.name)continue;
    const item={name:group.name,date:row[0],region:row[6],restaurant:['JOYAS','BOSFORO'].includes(row[6])?row[4]:''};
    if(!programData.regions.some(a=>a.name===item.name&&a.date===item.date&&a.region===item.region&&a.restaurant===item.restaurant))programData.regions.push(item);
  }
  if(programSelected?.id===group.id)drawProgramDetail(programSelected);
}
$('calReload').onclick=()=>loadSupplementaryCalendar(supplementaryActive,true);
$('calMonth').onchange=e=>changeSupplementaryMonth(e.target.value);
$('calPrev').onclick=()=>shiftSupplementaryMonth(-1);
$('calNext').onclick=()=>shiftSupplementaryMonth(1);
$('calJan').onclick=()=>changeSupplementaryMonth('2027-01');
$('calViewCalendar').onclick=()=>{supplementaryData(supplementaryActive).view='calendar';drawSupplementary();};
$('calViewList').onclick=()=>{supplementaryData(supplementaryActive).view='list';drawSupplementary();};
$('calSearch').oninput=e=>{supplementaryData(supplementaryActive).q=e.target.value;drawSupplementary();};
$('calSubtype').onchange=e=>{supplementaryData(supplementaryActive).sub=e.target.value;drawSupplementary();};
$('calBody').onclick=e=>{
  const button=e.target.closest('[data-cal-day]');if(!button)return;
  const state=supplementaryData(supplementaryActive),day=button.dataset.calDay;
  const entries=calendarFilter(state.records,state.month,state.q,state.sub).filter(r=>r[0]===day);
  $('calDayTitle').textContent=supplementaryCalendar[supplementaryActive].title+' · '+programDayLabel(day);
  $('calDayRows').innerHTML=entries.map(supplementaryRow).join('');
  $('calDayDialog').showModal();
};
$('calDayClose').onclick=()=>$('calDayDialog').close();
