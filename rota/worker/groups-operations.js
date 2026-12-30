let planDirty=false;
let planEditedLinks={};
let registeredTransfermen=[];
let operationPlan={hotels:[],flights:[],days:[],optionalTours:[]};
const planConfigs={
  hotels:{title:'Otel rezervasyonu',fields:[['hotel','Otel','text','ops-span-4'],['city','Bölge','text','ops-span-2'],['supplier','Tedarikçi','text','ops-span-3'],['board','Pansiyon','text','ops-span-3'],['checkIn','Giriş','date','ops-span-2'],['checkOut','Çıkış','date','ops-span-2'],['pax','PAX','number','ops-span-2'],['status','Durum','select:Taslak|Onay bekliyor|Onaylı|İptal','ops-span-3'],['confirmation','Onay no','text','ops-span-3'],['note','Not','text','ops-span-12']]},
  flights:{title:'Uçuş',fields:[['kind','Uçuş türü','select:Geliş|Dönüş|İç hat','ops-span-2'],['date','Tarih','date','ops-span-2'],['time','Saat','time','ops-span-2'],['flight','Uçuş kodu','text','ops-span-2'],['from','Nereden','text','ops-span-2'],['to','Nereye','text','ops-span-2'],['pax','PAX','number','ops-span-2'],['greeter','Grubu karşılayacak kişi · rehber veya kayıtlı transferman','person','ops-span-4'],['note','Not','text','ops-span-4']]},
  days:{title:'Program etkinliği',fields:[['date','Tarih','date','ops-span-2'],['time','Saat','time','ops-span-2'],['type','Etkinlik türü','select:Tur|Opsiyonel tur|Müze|Mağaza|Transfer|Diğer','ops-span-2'],['meal','Öğün','select:Kahvaltı|Öğle yemeği|Akşam yemeği','ops-span-3'],['title','Program / yer','text','ops-span-3'],['location','Adres / bölge','text','ops-span-3'],['note','Not / menü','text','ops-span-12']]},
  optionalTours:{title:'Opsiyonel tur satışı',fields:[['name','Tur adı','text','ops-span-3'],['date','Tur tarihi','date','ops-span-2'],['time','Saat','time','ops-span-2'],['location','Bölge','text','ops-span-2'],['price','Satış tutarı / kişi','number','ops-span-1'],['currency','Döviz','text','ops-span-2'],['note','Not','text','ops-span-12'],['purchasers','Satın alan misafirler · her satıra bir isim','textarea','ops-span-12']]}
};
function newPlanLink(){return 'tour-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,9)}
function planDefault(collection){const start=editing?.arrival||'';if(collection==='hotels')return {hotel:'',city:'',supplier:'',board:'BB',checkIn:start,checkOut:editing?.departure||'',pax:editing?.pax||0,status:'Taslak',confirmation:'',note:''};if(collection==='flights')return {kind:'Geliş',date:start,time:'',flight:'',from:'',to:'',pax:editing?.pax||0,greeter:'',note:''};if(collection==='days')return {linkId:'',date:start,time:'',type:'Tur',meal:'Kahvaltı',title:'',location:'',note:''};return {linkId:newPlanLink(),name:'',date:start,time:'',location:'',price:0,currency:'USD',note:'',purchasers:[]}}
function planControl(key,label,type,span,value){
  if(key==='purchasers')return '<label class="field '+span+'">'+esc(label)+'<textarea data-field="'+key+'" rows="4" placeholder="Her satıra bir misafir adı">'+esc(Array.isArray(value)?value.join('\n'):'')+'</textarea></label>';
  if(type==='person'){const guides=String(editing?.guides||editing?.guide||'').split(/[;,/\n]+/).map(x=>x.trim()).filter(Boolean),options=[...guides.map(x=>'Rehber · '+x),...registeredTransfermen.map(x=>'Transferman · '+x)];if(value&&!options.includes(value))options.unshift(value);return '<label class="field '+span+'">'+esc(label)+'<select data-field="'+key+'"><option value="">Karşılayacak kişi seç</option>'+[...new Set(options)].map(option=>'<option value="'+esc(option)+'" '+(option===value?'selected':'')+'>'+esc(option)+'</option>').join('')+'</select></label>'}
  if(type.startsWith('select:'))return '<label class="field '+span+'">'+esc(label)+'<select data-field="'+key+'">'+type.slice(7).split('|').map(option=>'<option '+(option===value?'selected':'')+'>'+esc(option)+'</option>').join('')+'</select></label>';
  const inputType=type==='time'?'time':type==='date'?'date':type==='number'?'number':'text';
  return '<label class="field '+span+'">'+esc(label)+'<input data-field="'+key+'" type="'+inputType+'" '+(inputType==='number'?'min="0" step="0.01"':'')+' value="'+esc(value??'')+'" '+(inputType==='text'?'maxlength="300"':'')+'></label>'
}
function hotelNights(checkIn,checkOut){if(!checkIn||!checkOut||checkOut<checkIn)return 0;return Math.round((Date.parse(checkOut+'T00:00:00Z')-Date.parse(checkIn+'T00:00:00Z'))/86400000)}
function collectOperationalPlan(){
  const result={hotels:[],flights:[],days:[],optionalTours:[]};
  document.querySelectorAll('[data-plan-row]').forEach(card=>{const row={};card.querySelectorAll('[data-field]').forEach(input=>{const key=input.dataset.field;row[key]=key==='purchasers'?input.value.split(/\r?\n/).map(name=>name.trim()).filter(Boolean):input.value});result[card.dataset.planRow].push(row)});
  return result
}
function syncOptionalSections(plan,editedLinks=planEditedLinks){
  const days=plan.days,tours=plan.optionalTours,linked=new Set();
  for(const event of days.filter(row=>row.type==='Opsiyonel tur')){
    if(!event.title&&!event.linkId)continue;
    let tour=event.linkId&&tours.find(row=>row.linkId===event.linkId);
    if(!tour&&event.title)tour=tours.find(row=>!linked.has(row.linkId)&&row.name?.trim().toLocaleLowerCase('tr-TR')===event.title.trim().toLocaleLowerCase('tr-TR')&&row.date===event.date);
    if(!tour){event.linkId=event.linkId||newPlanLink();tour={linkId:event.linkId,name:event.title||'',date:event.date||'',time:event.time||'',location:event.location||'',price:0,currency:'USD',note:event.note||'',purchasers:[]};tours.push(tour)}
    event.linkId=tour.linkId=tour.linkId||event.linkId||newPlanLink();linked.add(tour.linkId);
    const source=editedLinks[event.linkId];
    if(source==='days'){tour.name=event.title;tour.date=event.date;tour.time=event.time||'';tour.location=event.location||'';tour.note=event.note||''}
    else {event.title=tour.name;event.date=tour.date;event.time=tour.time||'';event.location=tour.location||'';event.note=tour.note||''}
  }
  for(const tour of tours){
    if(!tour.name||!tour.date)continue;
    let event=tour.linkId&&days.find(row=>row.type==='Opsiyonel tur'&&row.linkId===tour.linkId);
    if(!event)event=days.find(row=>row.type==='Opsiyonel tur'&&!linked.has(row.linkId)&&row.title?.trim().toLocaleLowerCase('tr-TR')===tour.name.trim().toLocaleLowerCase('tr-TR')&&row.date===tour.date);
    if(!event){event={linkId:tour.linkId||newPlanLink(),date:tour.date,time:tour.time||'',type:'Opsiyonel tur',meal:'Kahvaltı',title:tour.name,location:tour.location||'',note:tour.note||''};days.push(event)}
    event.linkId=tour.linkId=event.linkId||tour.linkId||newPlanLink();linked.add(tour.linkId);
    const source=editedLinks[tour.linkId];
    if(source==='days'){tour.name=event.title;tour.date=event.date;tour.time=event.time||'';tour.location=event.location||'';tour.note=event.note||''}
    else {event.title=tour.name;event.date=tour.date;event.time=tour.time||'';event.location=tour.location||'';event.note=tour.note||''}
  }
}
function dayEvents(date,plan){
  const result=[];
  for(const hotel of plan.hotels)if(hotel.hotel&&hotel.checkIn===date)result.push({time:'',type:'Konaklama',title:'Otele giriş · '+hotel.hotel,location:hotel.city,note:hotelNights(hotel.checkIn,hotel.checkOut)+' gece'});
  for(const hotel of plan.hotels)if(hotel.hotel&&hotel.checkOut===date)result.push({time:'',type:'Konaklama',title:'Otelden çıkış · '+hotel.hotel,location:hotel.city,note:''});
  for(const flight of plan.flights)if(flight.flight&&flight.date===date)result.push({time:flight.time,type:'Uçuş',title:flight.kind+' · '+flight.flight,location:(flight.from||'')+(flight.to?' → '+flight.to:''),note:''});
  for(const event of plan.days)if(event.date===date&&event.title)result.push(event);
  return result.sort((a,b)=>(a.time||'').localeCompare(b.time||''))
}
function geBookingSummary(kind,row){
  if(kind==='hotels')return [row.hotel||'Otel rezervasyonu',[row.checkIn,row.checkOut].filter(Boolean).map(dateText).join(' – '),row.status||'Taslak'];
  return [row.flight||'Uçuş',row.date?dateText(row.date):'',row.kind||'Geliş'];
}
const geBookingOpen={hotels:new Set(),flights:new Set()};
function geUpdateBookingSummary(card){
  const row=Object.fromEntries([...card.querySelectorAll('[data-field]')].map(input=>[input.dataset.field,input.value]));
  const values=geBookingSummary(card.dataset.planRow,row);
  card.querySelectorAll('[data-ge-booking-label]').forEach((label,i)=>label.textContent=values[i]);
}
function renderOperationalPlan(){
  const plan=operationPlan||{hotels:[],flights:[],days:[],optionalTours:[]};
  syncOptionalSections(plan);
  for(const [collection,config] of Object.entries(planConfigs)){
    if(collection==='days')continue;
    const list=document.querySelector('[data-plan-list="'+collection+'"]'),rows=Array.isArray(plan[collection])?plan[collection]:[];
    if(!rows.length){list.innerHTML='<div class="ops-empty">Henüz kayıt yok. “'+(collection==='hotels'?'Otel ekle':collection==='flights'?'Uçuş ekle':collection==='days'?'Programa ekle':'Tur satışı ekle')+'” ile başlayabilirsin.</div>';continue}
    list.innerHTML=rows.map((row,index)=>{
      let header=config.title;if(collection==='hotels')header=(row.hotel||config.title)+' · '+hotelNights(row.checkIn,row.checkOut)+' gece';if(collection==='flights')header=(row.kind||'Uçuş')+(row.flight?' · '+row.flight:'');if(collection==='days')header=(row.date?dateText(row.date)+' · ':'')+(row.title||config.title);if(collection==='optionalTours')header=(row.name||config.title)+' · '+(row.purchasers?.length||0)+' misafir';
      if(collection==='hotels'||collection==='flights'){
        const [title,date,status]=geBookingSummary(collection,row);
        const show=!window.matchMedia('(max-width: 600px)').matches||geBookingOpen[collection].has(index);
        const controls=config.fields.map(([key,label,type,span])=>planControl(key,label,type,span,row[key])).join('');
        const footer=collection==='hotels'?'<div class="ops-meta ops-span-12" data-ge-stay></div>':'';
        return '<details class="ge-booking" data-plan-row="'+collection+'" data-booking-index="'+index+'"'+(show?' open':'')+'><summary><strong data-ge-booking-label>'+esc(title)+'</strong><span data-ge-booking-label>'+esc(date)+'</span><small data-ge-booking-label>'+esc(status)+'</small></summary><div class="ops-item"><div class="ops-row-head"><button class="btn danger" type="button" data-plan-remove="'+collection+'" data-index="'+index+'">Sil</button></div>'+controls+footer+'</div></details>';
      }
      return '<article class="ops-item" data-plan-row="'+collection+'">'+(collection==='optionalTours'?'<input type="hidden" data-field="linkId" value="'+esc(row.linkId||'')+'">':'')+'<div class="ops-row-head"><strong>'+esc(header)+'</strong><button class="btn danger" type="button" data-plan-remove="'+collection+'" data-index="'+index+'">Sil</button></div>'+config.fields.map(([key,label,type,span])=>planControl(key,label,type,span,row[key])).join('')+(collection==='hotels'?'<div class="ops-meta ops-span-12" data-ge-stay>Konaklama süresi: '+hotelNights(row.checkIn,row.checkOut)+' gece</div>':'')+(collection==='optionalTours'?'<div class="ops-meta ops-span-12" data-ge-sale>Satın alan kişi sayısı: '+(row.purchasers?.length||0)+'</div>':'')+'</article>'
    }).join('')
  }
  renderDayPlanner(plan);refreshPlanSummary(plan);
  document.querySelectorAll('[data-ops-tab]').forEach(button=>{
    let badge=button.querySelector('.ge-tab-count');
    if(!badge){badge=document.createElement('span');badge.className='ge-tab-count';button.append(badge)}
    badge.textContent=plan[button.dataset.opsTab].length;
  });
}
function planDateRange(){
  const start=editing?.arrival,end=editing?.departure;if(!start||!end||end<start)return [];
  const dates=[];for(let value=start;value<=end&&dates.length<370;){dates.push(value);const date=new Date(value+'T00:00:00Z');date.setUTCDate(date.getUTCDate()+1);value=date.toISOString().slice(0,10)}return dates
}
function renderDayPlanner(plan){
  const list=document.querySelector('[data-plan-list="days"]'),meals=['Kahvaltı','Öğle yemeği','Akşam yemeği'],mealRank={'Kahvaltı':0,'Öğle yemeği':1,'Akşam yemeği':2};
  plan.days.sort((a,b)=>a.date.localeCompare(b.date)||(a.type==='Restoran')-(b.type==='Restoran')||(mealRank[a.meal||'Öğle yemeği']??0)-(mealRank[b.meal||'Öğle yemeği']??0)||(a.time||'').localeCompare(b.time||''));
  const dates=[...new Set([...planDateRange(),...plan.days.map(row=>row.date||'')])].sort();
  if(!dates.length){list.innerHTML='<div class="ops-empty">Günlük programı göstermek için önce grup geliş ve ayrılış tarihlerini girip kaydet.</div>';return}
  list.innerHTML=dates.map((date,dayIndex)=>{
    const stamp=new Date(date+'T12:00:00'),label=Number.isFinite(+stamp)?new Intl.DateTimeFormat('tr-TR',{weekday:'long'}).format(stamp):'Tarih gerekli';
    const hotels=plan.hotels.filter(row=>row.hotel&&row.checkIn&&row.checkOut&&row.checkIn<=date&&date<row.checkOut);
    const checkouts=plan.hotels.filter(row=>row.hotel&&row.checkOut===date),flights=plan.flights.filter(row=>row.flight&&row.date===date);
    const activities=plan.days.map((row,index)=>({row,index})).filter(x=>x.row.date===date&&x.row.type!=='Restoran');
    const hotelRows=hotels.map(row=>'<div class="day-auto-item"><strong>'+esc(row.hotel)+(row.checkIn===date?' · Giriş':' · Konaklama')+'</strong><small>'+esc(row.city||'')+' · '+dateText(row.checkIn)+' – '+dateText(row.checkOut)+' · '+hotelNights(row.checkIn,row.checkOut)+' gece</small></div>').join('');
    const exitRows=checkouts.map(row=>'<div class="day-auto-item"><strong>'+esc(row.hotel)+' · Çıkış</strong><small>'+dateText(date)+(row.city?' · '+esc(row.city):'')+'</small></div>').join('');
    const flightRows=flights.map(row=>'<div class="day-auto-item"><strong>'+esc(row.kind)+' · '+esc(row.flight)+(row.time?' · '+esc(row.time):'')+'</strong><small>'+esc(row.from||'')+(row.to?' → '+esc(row.to):'')+'</small></div>').join('');
    const auto=hotelRows+exitRows+flightRows;
    const activityRows=activities.map(({row,index})=>'<article class="day-activity" data-plan-row="days"><input type="hidden" data-field="linkId" value="'+esc(row.linkId||'')+'"><div class="ops-row-head"><strong>'+esc(row.time||row.type)+(row.title?' · '+esc(row.title):'')+'</strong><button class="btn danger" type="button" data-plan-remove="days" data-index="'+index+'">Sil</button></div>'+planConfigs.days.fields.filter(([key])=>key!=='meal'||row.type==='Restoran').map(([key,title,type,span])=>planControl(key,title,type,span,row[key])).join('')+'</article>').join('');
    const mealRows=meals.map(meal=>{const entries=plan.days.map((row,index)=>({row,index})).filter(x=>x.row.date===date&&x.row.type==='Restoran'&&(x.row.meal||'Öğle yemeği')===meal);const cards=entries.map(({row,index})=>'<article class="meal-row" data-plan-row="days"><input type="hidden" data-field="date" value="'+esc(row.date)+'"><input type="hidden" data-field="type" value="Restoran"><input type="hidden" data-field="meal" value="'+esc(row.meal||'Öğle yemeği')+'"><div><strong>'+esc(row.title||'Restoran seçilmedi')+'</strong><small>'+esc(row.time||'Saat girilmedi')+(row.location?' · '+esc(row.location):'')+(row.note?' · '+esc(row.note):'')+'</small></div><button class="btn danger" type="button" data-plan-remove="days" data-index="'+index+'">Sil</button><div class="meal-edit">'+planConfigs.days.fields.filter(([key])=>['time','title','location','note'].includes(key)).map(([key,title,type])=>'<label class="field">'+esc(title)+'<input data-field="'+key+'" type="'+(type==='time'?'time':'text')+'" value="'+esc(row[key]??'')+'" maxlength="300"></label>').join('')+'</div></article>').join('');return '<div class="meal-slot"><div class="meal-slot-head"><span>'+meal+'</span><button class="btn" type="button" data-day-add="restaurant" data-date="'+date+'" data-meal="'+meal+'">＋ Ekle</button></div>'+(cards||'<div class="day-empty">Henüz restoran girilmedi.</div>')+'</div>'}).join('');
    return '<section class="day-card"><header class="day-card-head"><span class="day-number">'+(dayIndex+1)+'</span><div><strong>'+dateText(date)+'</strong><small>'+esc(label)+'</small></div></header><div class="day-columns"><section class="day-column"><h3 class="day-column-title">Gün programı</h3><div class="day-auto">'+(auto||'')+'</div>'+(activities.length?activityRows:'<div class="day-empty">Ek hizmet veya ziyaret yok.</div>')+'<div class="day-add-row"><button class="btn" type="button" data-day-add="activity" data-date="'+date+'" data-type="Tur">＋ Tur</button><button class="btn" type="button" data-day-add="activity" data-date="'+date+'" data-type="Müze">＋ Müze</button><button class="btn" type="button" data-day-add="activity" data-date="'+date+'" data-type="Mağaza">＋ Mağaza</button><button class="btn" type="button" data-day-add="activity" data-date="'+date+'" data-type="Opsiyonel tur">＋ Opsiyonel tur</button></div></section><section class="day-column"><h3 class="day-column-title">Yemek planı</h3>'+mealRows+'</section></div></section>'
  }).join('')
}
function printTourProgram(){
  if(!editing)return;
  const form=$('groupForm'),plan=collectOperationalPlan();syncOptionalSections(plan);const value={...editing};
  for(const key of ['name','displayName','agency','responsible','guides','arrival','departure','quoteRef'])value[key]=form.elements[key]?.value??value[key]??'';
  value.pax=totalOf(counts(form.elements,paxKeys));
  const dates=[];if(value.arrival&&value.departure&&value.departure>=value.arrival){for(let date=value.arrival;date<=value.departure&&dates.length<370;){dates.push(date);const next=new Date(date+'T00:00:00Z');next.setUTCDate(next.getUTCDate()+1);date=next.toISOString().slice(0,10)}}
  const stays=plan.hotels.filter(row=>row.hotel&&row.checkIn&&row.checkOut),flightTable=plan.flights.filter(row=>row.flight).map(row=>'<tr><td>'+dateText(row.date)+'</td><td>'+esc((row.from||'')+(row.to?' – '+row.to:''))+'</td><td>'+esc(row.flight)+'</td><td>'+esc(row.time||'—')+'</td><td>'+esc(row.pax||'—')+'</td></tr>').join('');
  const mealCell=(date,meal)=>plan.days.filter(row=>row.type==='Restoran'&&row.date===date&&(row.meal||'Öğle yemeği')===meal).map(row=>[row.title,row.time,row.location,row.note].filter(Boolean).map(esc).join(' · ')).join('<br>')||'—';
  const serviceCell=date=>{
    const lines=[];
    for(const hotel of stays){if(hotel.checkIn===date)lines.push('Otel check-in: '+hotel.hotel+(hotel.checkOut?' · Check-out '+dateText(hotel.checkOut):''));else if(hotel.checkOut===date)lines.push('Otel check-out: '+hotel.hotel);else if(hotel.checkIn<date&&date<hotel.checkOut)lines.push('Otel: '+hotel.hotel+' · '+dateText(hotel.checkIn)+'–'+dateText(hotel.checkOut))}
    for(const flight of plan.flights.filter(row=>row.flight&&row.date===date))lines.push([flight.kind,flight.flight,flight.time,[flight.from,flight.to].filter(Boolean).join(' – ')].filter(Boolean).join(' · '));
    for(const row of plan.days.filter(item=>item.date===date&&item.type!=='Restoran'&&item.title))lines.push([row.time,row.type,row.title,row.location,row.note].filter(Boolean).join(' · '));
    return lines.length?lines.map(esc).join('<br>'):'—'
  };
  const dayRows=dates.map((date,index)=>'<tr><td class="print-day">Day '+(index+1)+'<span class="print-sub">'+dateText(date)+' · '+esc(new Intl.DateTimeFormat('en-GB',{weekday:'long'}).format(new Date(date+'T12:00:00')) )+'</span></td><td>'+serviceCell(date)+'</td><td>'+mealCell(date,'Kahvaltı')+'</td><td>'+mealCell(date,'Öğle yemeği')+'</td><td>'+mealCell(date,'Akşam yemeği')+'</td></tr>').join('');
  const printedDays=new Set(dates);
  const supplemental=plan.days.filter(row=>!printedDays.has(row.date)&&[row.title,row.time,row.location,row.note].some(value=>String(value??'').trim()))
    .sort((a,b)=>(a.date||'9999-99-99').localeCompare(b.date||'9999-99-99')||(a.time||'').localeCompare(b.time||''));
  const supplementalSection=supplemental.length?'<h2 class="print-section">Additional program entries</h2><p>These entries fall outside the printed itinerary dates or have no date. Their stored dates were not changed.</p><table class="print-table"><thead><tr><th>Date</th><th>Time</th><th>Type</th><th>Program / place</th><th>Location / notes</th></tr></thead><tbody>'+supplemental.map(row=>'<tr><td>'+esc(dateText(row.date))+'</td><td>'+esc(row.time||'—')+'</td><td>'+esc([row.type,row.type==='Restoran'?row.meal:''].filter(Boolean).join(' · ')||'—')+'</td><td>'+esc(row.title||'—')+'</td><td>'+esc([row.location,row.note].filter(Boolean).join(' · ')||'—')+'</td></tr>').join('')+'</tbody></table>':'';
  const hotelRows=stays.map(row=>'<tr><td>'+dateText(row.checkIn)+'</td><td>'+dateText(row.checkOut)+'</td><td>'+esc(row.hotel)+'</td><td>'+hotelNights(row.checkIn,row.checkOut)+'</td><td>'+esc(row.pax||value.pax)+'</td></tr>').join('');
  $('printProgramDoc').innerHTML='<header class="print-brand"><strong>ROTA DEMO</strong><span class="print-eyebrow">Demo tour program</span></header><div class="print-title"><h1>GROUP ITINERARY</h1><h2>'+esc(value.displayName||value.agency||'Tour program')+'</h2></div><section class="print-meta"><div><b>Group code</b><span>'+esc(value.name)+'</span></div><div><b>Customer</b><span>'+esc(value.agency||'—')+'</span></div><div><b>Responsible</b><span>'+esc(value.responsible||'—')+'</span></div><div><b>Arrival</b><span>'+dateText(value.arrival)+'</span></div><div><b>Departure</b><span>'+dateText(value.departure)+'</span></div><div><b>PAX</b><span>'+esc(value.pax)+'</span></div><div><b>Tour leader</b><span>'+esc(value.tourLeader||'—')+'</span></div><div><b>Guide</b><span>'+esc(value.guides||'—')+'</span></div><div><b>Reference</b><span>'+esc(value.quoteRef||'—')+'</span></div></section><h2 class="print-section">Flights</h2><table class="print-table"><thead><tr><th>Date</th><th>Route</th><th>Flight number</th><th>Time</th><th>PAX</th></tr></thead><tbody>'+(flightTable||'<tr><td colspan="5">No flight information entered</td></tr>')+'</tbody></table><h2 class="print-section">Day / date · Services · Meals</h2><table class="print-table"><thead><tr><th style="width:14%">Day / date</th><th style="width:34%">Services</th><th style="width:17%">Breakfast</th><th style="width:17%">Lunch</th><th style="width:18%">Dinner</th></tr></thead><tbody>'+(dayRows||'<tr><td colspan="5">Group dates are missing</td></tr>')+'</tbody></table>'+supplementalSection+'<h2 class="print-section">Hotels</h2><table class="print-table"><thead><tr><th style="width:18%">Check-in</th><th style="width:18%">Check-out</th><th>Hotel</th><th style="width:10%">Nights</th><th style="width:10%">PAX</th></tr></thead><tbody>'+(hotelRows||'<tr><td colspan="5">No hotel reservations entered</td></tr>')+'</tbody></table><footer class="print-footer">Rota Demo · '+esc(value.name)+' · '+dateText(value.arrival)+' – '+dateText(value.departure)+'</footer>';
  window.print()
}
const geMoney=(amount)=>new Intl.NumberFormat('tr-TR',{minimumFractionDigits:2,maximumFractionDigits:2}).format(amount);
function refreshPlanSummary(plan=collectOperationalPlan()){
  const hotels=plan.hotels,stays=$('geHotelTotal');
  stays.hidden=!hotels.length;
  stays.textContent=hotels.length+' otel · '+hotels.reduce((sum,row)=>sum+hotelNights(row.checkIn,row.checkOut),0)+' gece';
  document.querySelectorAll('[data-ge-stay]').forEach((node,i)=>{const row=hotels[i];node.textContent='Konaklama süresi: '+hotelNights(row.checkIn,row.checkOut)+' gece'});
  const totals=new Map();
  const sales=plan.optionalTours.map(row=>{
    const count=row.purchasers?.length||0,price=Number(row.price),currency=String(row.currency||'').trim().toUpperCase();
    const total=count*(Number.isFinite(price)&&price>=0?price:0);
    if(currency)totals.set(currency,(totals.get(currency)||0)+total);
    return count+' misafir · '+geMoney(total)+(currency?' '+currency:'');
  });
  document.querySelectorAll('[data-ge-sale]').forEach((node,i)=>{node.textContent=sales[i]});
  const output=$('geSalesTotal');
  output.hidden=!totals.size;
  output.textContent='Satış toplamı: '+[...totals].map(([currency,total])=>geMoney(total)+' '+currency).join(' · ');
}
function geMarkPlan(){
  planDirty=true;$('planMessage').className='message';$('planMessage').textContent='Plan değiştirildi';geActions();
}
function switchPlanTab(name,collect=true){
  if(collect&&planDirty){operationPlan=collectOperationalPlan();renderOperationalPlan()}
  document.querySelectorAll('[data-ops-tab]').forEach(button=>{const active=button.dataset.opsTab===name;button.classList.toggle('active',active);button.setAttribute('aria-pressed',String(active))});
  document.querySelectorAll('[data-ops-panel]').forEach(panel=>panel.hidden=panel.dataset.opsPanel!==name);
}
async function saveOperationalPlan(){
  if(!editing||!planDirty||geSaving)return;
  const message=$('planMessage'),plan=collectOperationalPlan();
  syncOptionalSections(plan,planEditedLinks);geSetSaving(true);message.textContent='Plan kaydediliyor…';message.className='message';
  try{
    const result=await api('/api/groups/'+editing.id+'/operations',{method:'PUT',body:JSON.stringify({revision:state.revision,plan,base:gePlanBase})});
    operationPlan=result.plan;gePlanBase=gePlanSnapshot(result.plan);editing.operationalPlan=result.plan;state.revision=result.revision;planDirty=false;planEditedLinks={};renderOperationalPlan();
    message.textContent='Plan kaydedildi';geUpdateConflictLink('plan',false);toast('Plan kaydedildi.');svcGroupChanged();
  }catch(error){message.textContent=geErrorText(error);message.className='message error';geConflict(error,'plan')}finally{geSetSaving(false)}
}
function initOperationalPlan(){
  document.querySelectorAll('[data-ops-tab]').forEach(button=>button.onclick=()=>switchPlanTab(button.dataset.opsTab));
  document.querySelectorAll('[data-plan-add]').forEach(button=>button.onclick=()=>{operationPlan=collectOperationalPlan();const collection=button.dataset.planAdd,row=planDefault(collection);operationPlan[collection].push(row);geBookingOpen[collection]?.add(operationPlan[collection].length-1);if(row.linkId)planEditedLinks[row.linkId]=collection;renderOperationalPlan();geMarkPlan()});
  $('operationsArea').addEventListener('click',event=>{const button=event.target.closest('[data-plan-remove]');if(!button)return;operationPlan=collectOperationalPlan();const collection=button.dataset.planRemove,removed=operationPlan[collection].splice(Number(button.dataset.index),1)[0];if(geBookingOpen[collection]){const index=Number(button.dataset.index);geBookingOpen[collection]=new Set([...geBookingOpen[collection]].filter(i=>i!==index).map(i=>i>index?i-1:i))}if(removed?.linkId&&collection==='days')operationPlan.optionalTours=operationPlan.optionalTours.filter(row=>row.linkId!==removed.linkId);if(removed?.linkId&&collection==='optionalTours')operationPlan.days=operationPlan.days.filter(row=>row.linkId!==removed.linkId);if(removed?.linkId)delete planEditedLinks[removed.linkId];renderOperationalPlan();geMarkPlan()});
  $('operationsArea').addEventListener('click',event=>{const button=event.target.closest('[data-day-add]');if(!button)return;operationPlan=collectOperationalPlan();const restaurant=button.dataset.dayAdd==='restaurant',type=restaurant?'Restoran':button.dataset.type,linkId=type==='Opsiyonel tur'?newPlanLink():'';operationPlan.days.push({linkId,date:button.dataset.date,time:'',type,meal:button.dataset.meal||'Kahvaltı',title:'',location:'',note:''});if(linkId)planEditedLinks[linkId]='days';renderOperationalPlan();geMarkPlan()});
  const markPlanEdit=event=>{const row=event.target.closest('[data-plan-row]');if(row){const linkId=row.querySelector('[data-field="linkId"]')?.value;if(linkId)planEditedLinks[linkId]=row.dataset.planRow}geMarkPlan();if(row?.matches('.ge-booking'))geUpdateBookingSummary(row);if(row&&['hotels','optionalTours'].includes(row.dataset.planRow))refreshPlanSummary()};
  $('operationsArea').addEventListener('toggle',event=>{const card=event.target;if(!card.matches('.ge-booking')||!card.isConnected)return;const set=geBookingOpen[card.dataset.planRow],index=Number(card.dataset.bookingIndex);if(card.open)set.add(index);else set.delete(index)},true);
  $('operationsArea').addEventListener('input',markPlanEdit);$('operationsArea').addEventListener('change',markPlanEdit);$('savePlan').onclick=saveOperationalPlan;$('printProgram').onclick=printTourProgram
}
initOperationalPlan();
fetch('/api/transfers',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(data=>{registeredTransfermen=[...new Set((data?.items||[]).map(item=>String(item.driver||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'tr'));if(editing&&$('operationsArea')?.isConnected){
  const selects=$('operationsArea').querySelectorAll('select[data-field="greeter"]');
  selects.forEach(select=>{for(const name of registeredTransfermen){const value='Transferman · '+name;if(![...select.options].some(option=>option.value===value))select.add(new Option(value,value))}});
}}).catch(()=>{});
