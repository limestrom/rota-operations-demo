const gwParams=new URLSearchParams(location.search);
const gwPrefQuick=globalThis.rotaPrefs?.get('groupQuick');
let gwQuick=gwParams.has('filtre')?(({aktif:'active',bekleyen:'missing'})[gwParams.get('filtre')]||''):(gwPrefQuick==='all'?'':gwPrefQuick||'');
let gwSnapshot=null,gwProgramState='loading',gwData=[],gwUncertain=0,gwCurrentGroup=null,gwLaunch=null,gwPlanDirty=false,gwSaving=false;
const gwNumber=new Intl.NumberFormat('tr-TR');
const gwMonthLabel=new Intl.DateTimeFormat('tr-TR',{month:'long',year:'numeric',timeZone:'UTC'});
const gwToday=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const gwRelationLabels={main:'Ana grup',child:'Alt grup',operation:'Birlikte yürütülen operasyon',independent:'Bağımsız'};
function gwRegionValues(g){
 const aliases={ISTANBUL:'İstanbul',KAPADOKYA:'Kapadokya',CAP:'Kapadokya',PAM:'Pamukkale',PAMUKKALE:'Pamukkale',KUS:'Kuşadası',KUSADASI:'Kuşadası',BUR:'Bursa',BURSA:'Bursa',JOYAS:'İstanbul',BOSFORO:'İstanbul'};
 const values=[...(Array.isArray(g.route)?g.route:[]),...(g.operationalPlan?.hotels||[]),...(Array.isArray(g.regionEvents)?g.regionEvents:[])].map(x=>x.city||x.region||'');
 return [...new Set(values.filter(Boolean).map(v=>aliases[gwCode(v)]||v))];
}
function gwRelations(g){
 const keys=[];
 if(g.parentId)keys.push('child');else if(g.isMain)keys.push('main');
 if(g.programBundle||g.programRow?.bundle||g.operation?.number)keys.push('operation');
 return keys.length?keys:['independent'];
}
function gwFilterValues(g,key){
 if(key==='guides')return String(g.guides||g.guide||'').split(/[,;\n]+/).map(s=>s.trim()).filter(Boolean);
 if(key==='regions')return gwRegionValues(g);
 if(key==='readiness')return [gwReadiness(g)];
 if(key==='relation')return gwRelations(g);
 if(key==='status')return [gwStatus(g)];
 return [String(g[key]||'')];
}
function renderMonths(){
 const list=gwData.filter(g=>g.archived===$('archived').checked);
 const months=new Set();
 for(const g of list){
  if(!gwInterval(g.arrival,g.departure))continue;
  for(let key=g.arrival.slice(0,7),i=0;key<=g.departure.slice(0,7)&&i<36;i++){
   months.add(key);
   const [y,m]=key.split('-').map(Number);key=new Date(Date.UTC(y,m,1)).toISOString().slice(0,7);
  }
 }
 if(selectedMonth)months.add(selectedMonth);
 const options=['',...[...months].sort((a,b)=>b.localeCompare(a))];
 $('groupMonths').innerHTML=options.map(month=>{
  const title=month?gwMonthLabel.format(new Date(month+'-01T00:00:00Z')):'Tüm aylar';
  return '<button type="button" class="gw-month" data-gw-month="'+month+'" aria-pressed="'+(month===selectedMonth)+'">'+esc(title)+'</button>';
 }).join('');
}
function matching(){
 const q=gwCode($('q').value),from=$('from').value,to=$('to').value,archived=$('archived').checked,today=gwToday();
 return gwData.filter(g=>g.archived===archived&&gwMonthMatch(g,selectedMonth)
  &&(!q||gwCode([g.name,g.displayName,g.agency,g.guides,g.responsible,g.vehicle,g.quoteRef,...gwRegionValues(g)].join(' ')).includes(q))
  &&(!from||g.arrival>=from)&&(!to||g.arrival<=to)
  &&(!gwQuick||(gwStatus(g)!=='Cancelled'&&(gwQuick==='active'?gwPhase(g,today)==='Turda':gwQuick==='upcoming'?gwPhase(g,today)==='Yaklaşan':gwQuick==='ready'?gwReadiness(g)==='Hazır':gwReadiness(g)==='Eksik')))
  &&Object.entries(filters).every(([key,values])=>key==='groupBy'||!Array.isArray(values)||!values.length||values.some(v=>gwFilterValues(g,key).includes(v))));
}
function multiOptions(key){
 if(key==='relation')return Object.entries(gwRelationLabels);
 if(key==='groupBy')return ['country','agency','responsible','market','groupType','branch','status','createdBy','createdYear','createdMonth','createdDay'].map(v=>[v,labelMap[v]]);
 return [...new Set(gwData.flatMap(g=>gwFilterValues(g,key)).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'tr')).map(v=>[v,labelMap[v]||v]);
}
function gwNextStop(g,today){
 const route=(g.route||[]).filter(x=>x.from&&x.from>=today).sort((a,b)=>a.from.localeCompare(b.from));
 const stays=(g.operationalPlan?.hotels||[]).filter(x=>x.checkIn&&x.checkIn>=today).sort((a,b)=>a.checkIn.localeCompare(b.checkIn));
 const next=route[0]&&(!stays[0]||route[0].from<=stays[0].checkIn)?route[0]:stays[0];
 return next?.city||next?.hotel||'';
}
function gwTag(text,tone=''){return '<span class="gw-tag '+tone+'">'+esc(text)+'</span>';}
function gwRow(g,today,duplicate){
 const phase=gwPhase(g,today),ready=gwReadiness(g),pax=gwPax(g.pax);
 const meta=[g.agency,g.parentName?'Alt grup · '+g.parentName:g.isMain?'Ana grup':'',g.programBundle||g.operation?.number?'Birlikte operasyon':''].filter(Boolean).join(' · ');
 const next=[gwNextStop(g,today),g.vehicle].filter(Boolean).join(' · ');
 const mark=g.programOnly?gwTag('Aylık kaynak'):g.sheetInactive?gwTag('Kaynak dışında'):g.archived?gwTag('Arşiv'):'';
 const open='<button class="gw-open" type="button" data-gw-open="'+esc(g.id)+'" aria-label="'+esc(g.name)+' grup dosyası">'+esc(g.name)+'</button>';
 return '<article class="gw-row gw-grid'+(selected.has(g.id)?' is-selected':'')+'" data-gw-row="'+esc(g.id)+'"><div class="gw-check">'+(g.programOnly?'':'<input class="row-check" type="checkbox" data-gw-id="'+g.id+'" aria-label="'+esc(g.name)+' seç"'+(selected.has(g.id)?' checked':'')+'>')+
 '</div><div class="gw-identity"><div class="gw-main">'+open+(duplicate?gwTag('Aynı kod · ayrı kayıt','tone-amber'):'')+mark+'</div><div class="gw-sub">'+esc([g.displayName,meta].filter(Boolean).join(' · ')||'Acente belirtilmedi')+'</div></div>'+
 '<div class="gw-dates"><div class="gw-main">'+esc(dateText(g.arrival))+' – '+esc(dateText(g.departure))+'</div><div class="gw-sub">'+esc(next||'Durak veya araç belirtilmedi')+'</div></div>'+
 '<div class="gw-pax"><strong>'+(pax===null?'—':gwNumber.format(pax))+'</strong><small>'+(pax===null?'PAX bilinmiyor':'PAX')+'</small></div>'+
 '<div class="gw-team"><div class="gw-main">'+esc(g.responsible||'Sorumlu belirtilmedi')+'</div><div class="gw-sub">'+esc(g.guides||g.guide||'Rehber belirtilmedi')+'</div></div>'+
 '<div class="gw-status"><div class="gw-main">'+gwTag(phase,phase==='Turda'?'tone-blue':phase==='İptal'?'tone-red':'')+gwTag(ready,ready==='Hazır'?'tone-green':ready==='Eksik'?'tone-amber':'')+'</div>'+
 '<div class="gw-sub">'+esc(g.programOnly?'Salt okunur program':(labelMap[gwStatus(g)]||gwStatus(g)))+'</div></div></article>';
}
function gwGroupedRows(list,by,draw,path=''){
 if(!by.length)return list.map(draw).join('');
 const [key,...rest]=by,buckets=new Map();
 for(const g of list){const val=groupValue(g,key);if(!buckets.has(val))buckets.set(val,[]);buckets.get(val).push(g);}
 return [...buckets].sort((a,b)=>a[0].localeCompare(b[0],'tr')).map(([v,records])=>{
  const k=path+'/'+key+':'+v,closed=collapsedGroups.has(k);
  return '<button type="button" class="gw-group-head" data-gw-collapse="'+esc(k)+'" aria-expanded="'+!closed+'">'+esc(labelMap[key]||key)+': '+esc(labelMap[v]||v)+' · '+records.length+'</button>'+(closed?'':gwGroupedRows(records,rest,draw,k));
 }).join('');
}
function renderList(){
 const today=gwToday(),all=matching().sort((a,b)=>String(a.arrival||'9999').localeCompare(String(b.arrival||'9999'))||String(a.name).localeCompare(String(b.name),'tr')||String(a.id).localeCompare(String(b.id)));
 const by=filters.groupBy||[],frequencies=new Map();
 for(const g of gwData){const k=gwCode(g.name);frequencies.set(k,(frequencies.get(k)||0)+1);}
 size=Number($('size').value)||size;
 const total=Math.max(1,Math.ceil(all.length/size));page=Math.min(page,total);
 const visible=all.slice((page-1)*size,page*size),writable=visible.filter(g=>!g.programOnly);
 $('rows').innerHTML=visible.length?gwGroupedRows(visible,by,g=>gwRow(g,today,frequencies.get(gwCode(g.name))>1)):
 '<div class="gw-state"><strong>Gösterilecek grup bulunamadı</strong><p>Ayı veya filtreleri değiştir ya da yeni grup ekle.</p><button class="btn" type="button" data-gw-reset>Filtreleri temizle</button></div>';
 const eligible=all.filter(g=>gwStatus(g)!=='Cancelled'),pax=eligible.reduce((sum,g)=>sum+(gwPax(g.pax)??0),0),unknown=eligible.filter(g=>gwPax(g.pax)===null).length;
 $('gwSummary').innerHTML='<div><strong>'+gwNumber.format(all.length)+'</strong> '+($('archived').checked?'arşivli grup':'grup')+'</div><div><strong>'+gwNumber.format(pax)+'</strong> bilinen PAX'+(unknown?' <small>('+unknown+' grupta bilinmiyor)</small>':'')+'</div>'+
 '<div><strong>'+gwNumber.format(eligible.filter(g=>gwPhase(g,today)==='Turda').length)+'</strong> turda</div><div class="gw-summary-warn"><strong>'+gwNumber.format(eligible.filter(g=>gwReadiness(g)==='Eksik').length)+'</strong> hazırlığı eksik</div>';
 $('count').textContent=all.length+' grup · ayı aşanlar dahil';
 $('pageText').textContent=page+' / '+total;$('prev').disabled=page<=1;$('next').disabled=page>=total;
 $('checkAll').disabled=!writable.length;$('checkAll').checked=writable.length>0&&writable.every(g=>selected.has(g.id));
 $('checkAll').indeterminate=writable.some(g=>selected.has(g.id))&&!$('checkAll').checked;
 $('gwQuick').querySelectorAll('[data-gw-state]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.gwState===gwQuick)));
 const active=Object.entries(filters).filter(([key,values])=>key!=='groupBy'&&values.length).length+Number(!!$('from').value)+Number(!!$('to').value);
 $('gwApplied').textContent=active?active+' etkin filtre':'';
 const notices=[];
 if(gwProgramState==='error')notices.push('Aylık program okunamadı; yalnız kayıtlı gruplar gösteriliyor.');
 if(gwUncertain)notices.push(gwUncertain+' aylık program satırı güvenle eşleştirilemedi.');
 if($('archived').checked)notices.push('Arşiv görünümü açık.');
 $('gwSource').hidden=!notices.length;$('gwSource').textContent=notices.join(' ');
 refreshSelection();saveListState();
}
function refreshSelection(){
 const count=selected.size;$('gwBulk').hidden=!count;$('selection').hidden=!count;$('selection').textContent=count+' grup seçildi';
 $('archive').hidden=$('archived').checked;$('unarchive').hidden=!$('archived').checked;$('delete').hidden=state.role!=='owner';$('delete').disabled=state.role!=='owner';
}
function resetFilters(){
 filters=gwDefaultFilters();for(const id of ['q','from','to'])$(id).value='';
 gwQuick='';$('archived').checked=false;page=1;selected.clear();renderMonths();renderMultis();renderList();
}
function gwDef(rows){return '<dl class="gw-fields">'+rows.map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v===undefined||v===null||v===''?'—':v)+'</dd></div>').join('')+'</dl>';}
function gwDetails(title,content,opened=false){
 return '<details class="gw-detail-section"'+(opened?' open':'')+'><summary>'+esc(title)+'</summary><div>'+content+'</div></details>';
}
function gwRecords(items,heading,body){
 return Array.isArray(items)&&items.length?items.map(x=>'<article class="gw-detail-record"><strong>'+esc(heading(x))+'</strong>'+body(x)+'</article>').join(''):'<p class="gw-muted">Kayıt bulunmuyor.</p>';
}
function gwRenderDrawer(g){
 const pax=gwPax(g.pax),ops=g.operationalPlan||{},plan=g.programRow||{},id=Number(g.id),ready=gwReadiness(g);
 const sortDate=(list,key='date')=>[...list||[]].sort((a,b)=>String(a[key]||'9999').localeCompare(String(b[key]||'9999'))||String(a.time||'').localeCompare(String(b.time||'')));
 const publicPax=g.paxBreakdown||{},rooms=g.rooms||{};
 const action=g.programOnly?'':'<a class="btn primary" href="/gruplar/'+id+'">Düzenle</a>';
 const route=gwRecords(sortDate(g.route,'from'),x=>x.city||x.hotel||'Durak',x=>gwDef([['Otel',x.hotel],['Giriş',dateText(x.from)],['Çıkış',dateText(x.to)],['Restoran',x.restaurant]]));
 const stays=gwRecords(sortDate(ops.hotels,'checkIn'),x=>x.hotel||x.city||'Otel',x=>gwDef([['Şehir',x.city],['Giriş',dateText(x.checkIn)],['Çıkış',dateText(x.checkOut)],['Gece',x.checkIn&&x.checkOut?Math.round((Date.parse(x.checkOut)-Date.parse(x.checkIn))/864e5):null],['Pansiyon',x.board],['PAX',gwPax(x.pax)],['Teyit',x.status||x.confirmation],['Not',x.note]]));
 const flights=gwRecords(sortDate(ops.flights),x=>[x.kind,x.flight].filter(Boolean).join(' · ')||'Uçuş',x=>gwDef([['Tarih',dateText(x.date)],['Saat',x.time],['Kalkış',x.from],['Varış',x.to],['Karşılayan',x.greeter],['PAX',gwPax(x.pax)]]));
 const days=gwRecords(sortDate(ops.days),x=>[dateText(x.date),x.time,x.title||x.type].filter(Boolean).join(' · '),x=>gwDef([['Tür',x.type],['Öğün',x.type==='Restoran'?x.meal:''],['Konum',x.location],['Not',x.note]]));
 const tours=gwRecords(sortDate(ops.optionalTours),x=>x.name||'Opsiyonel tur',x=>gwDef([['Tarih',dateText(x.date)],['Saat',x.time],['Tutar',x.price==null?'':gwNumber.format(x.price)+' '+(x.currency||'')],['Katılımcı',x.purchasers?.length],['Not',x.note]]));
 const readiness=!g.programOnly?
  '<form id="gwPrep"><div class="gw-prep-checks">'+gwCheckNames.map((label,i)=>'<label><input type="checkbox" name="check'+i+'"'+(g.checks?.[i]?' checked':'')+'>'+label+'</label>').join('')+'</div><label class="field">Araç / plaka<input name="vehicle" maxlength="80" value="'+esc(g.vehicle||'')+'"></label><div class="gw-prep-footer"><span id="gwPrepStatus" role="status"></span><button class="btn" type="submit">Hazırlığı kaydet</button></div></form>':
  '<p class="gw-muted">Aylık kaynak satırı; düzenlenebilir grup kaydıyla eşleşmiyor.</p>';
 const diffs=Object.entries(g.sheetConflicts||{});
 $('gwDossierContent').innerHTML='<header class="gw-dossier-head"><div><p class="gw-kicker">GRUP DOSYASI</p><h2 id="gwDossierTitle">'+esc(g.name)+'</h2><p>'+esc(g.displayName||g.agency||'')+'</p><div class="gw-main">'+gwTag(gwPhase(g,gwToday()),'tone-blue')+gwTag(ready,ready==='Hazır'?'tone-green':'tone-amber')+(g.programOnly?gwTag('Aylık kaynak · salt okunur'):'')+'</div></div><div>'+action+' <button class="btn" type="button" data-gw-close autofocus aria-label="Grup dosyasını kapat">Kapat</button></div></header>'+
 '<div class="gw-dossier-body">'+(diffs.length?'<p class="gw-conflicts">Sheets farklı: '+diffs.map(([k,v])=>esc(({name:'Grup kodu',pax:'PAX',arrival:'Geliş',departure:'Dönüş',agency:'Acente',guide:'Rehber',vehicle:'Araç',notes:'Notlar'})[k]||k)+': '+esc(v||'—')).join(' · ')+'. Manuel bilgi korunuyor.</p>':'')+
 gwDetails('Grup özeti',gwDef([['Geliş',dateText(g.arrival)],['Dönüş',dateText(g.departure)],['PAX',pax],['Acente',g.agency],['Referans / PNR',g.quoteRef],['Sorumlu',g.responsible],['Rehber',g.guides||g.guide],['Araç',g.vehicle],['Şube',g.branch],['Pazar',g.market],['Ülke',g.country],['Tip',g.groupType],['Operasyon tipi',g.operationType],['Ana grup',g.parentName],['İlişki',gwRelations(g).map(k=>gwRelationLabels[k]).join(' · ')],['Sonraki durak',gwNextStop(g,gwToday())],['Notlar',g.notes],['Program notu',g.sheetNotes||plan.notes],['Programdaki rehber',plan.guide],['Programdaki araç',plan.vehicle],['Programdaki PAX',gwPax(plan.pax)]]),true)+
 gwDetails('Yolcu ve oda',gwDef(Object.entries({Yetişkin:publicPax.adults,Çocuk:publicPax.children,Rehber:publicPax.guideCount,'Tur lideri':publicPax.tourLeaders,Kaptan:publicPax.captains,Single:rooms.single,Twin:rooms.twin,Double:rooms.double,Triple:rooms.triple,Quadruple:rooms.quadruple,'Oda kategorisi':g.roomCategory})))+
 gwDetails('Rota ve konaklama',route+stays)+gwDetails('Uçuşlar ve transfer',flights+'<p><a class="btn" href="/transferler?gun='+esc(gwDate(g.arrival))+'">Transferleri aç</a></p>')+
 gwDetails('Gün gün program ve opsiyonel turlar',days+tours+(g.itinerary?'<p class="gw-text">'+esc(g.itinerary)+'</p>':'')+(!g.programOnly?'<p><a class="btn" href="/gruplar/'+id+'?plan=days">Programı aç / Yazdır</a></p>':''))+
 gwDetails('Hazırlık, teyitler ve belgeler',readiness+(!g.programOnly?'<div class="gw-dossier-actions"><a class="btn" href="/transferler?sekme=saha&teyit='+id+'">Hizmet teyitleri ve teslim</a><a class="btn" href="/belgeler?grup='+id+'">Grup belgeleri</a><a class="btn" href="/grup-finans?grup='+id+'">Grup finansı</a></div>':''),false)+
 '</div>';
}
function gwOpenDrawer(id,source){const g=gwData.find(row=>String(row.id)===String(id));if(!g)return;gwCurrentGroup=g;gwLaunch=source;gwPlanDirty=false;gwRenderDrawer(g);$('gwDossier').showModal();}
async function gwCloseDrawer(){
 if(gwSaving)return;
 if(gwPlanDirty&&!await askConfirm('Kaydedilmemiş değişiklikler','Bu grup dosyasındaki hazırlık değişiklikleri kaybolacak.','Kapat'))return;
 gwPlanDirty=false;$('gwDossier').close();gwCurrentGroup=null;gwLaunch?.focus({preventScroll:true});
}
function gwRenderLoadError(error){
 $('gwSummary').replaceChildren();$('rows').innerHTML='<div class="gw-state"><strong>Grup kayıtları okunamadı</strong><p>'+esc(error.message)+'</p><button class="btn" type="button" data-gw-retry>Tekrar dene</button></div>';$('count').textContent='Yüklenemedi';
}
const gwDefaultFilters=()=>({branch:[],market:[],country:[],groupType:[],responsible:[],agency:[],guides:[],regions:[],readiness:[],status:[],relation:[],groupBy:[]});
