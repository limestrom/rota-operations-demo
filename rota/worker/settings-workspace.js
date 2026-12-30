// Settings uses the same authorized records and editors as the operational views.
const rsToolsByKey={
  program:['Grup Programı · İçe Aktar','/grup-program-excel?ayar=1#file'],
  region:['Bölge Girişi · İçe Aktar','/bolge-excel?ayar=1#file'],
  group:['Tek Grup Dosyası · İçe Aktar','/grup-excel?ayar=1'],
  history:['İşlem Geçmişi','/islem-gecmisi?ayar=1']
};
const rsMonthPattern=/^20\d{2}-(0[1-9]|1[0-2])$/;
const rsMonthEnd=month=>month+'-'+String(new Date(Date.UTC(+month.slice(0,4),+month.slice(5),0)).getUTCDate());
const rsOverlaps=(from,to,month)=>(!from||from<=rsMonthEnd(month))&&(!to||to>=month+'-01');
const rsSearchText=value=>String(value??'').toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replaceAll('ı','i');
const rsRegionNames={JOYAS:'Şehir Turu',BOSFORO:'Boğaz Turu',CAP:'Kapadokya',PAM:'Pamukkale',KUS:'Kuşadası',BUR:'Bursa'};
const rsModuleUrls={groups:'/gruplar',region:'/bolge-girisi',transfers:'/transferler',fleet:'/arac',contracts:'/kontratlar'};
const rsPageSize=()=>Number(globalThis.rotaPrefs?.get('pageSize')||24);
let rsItems=[],rsReadToken=0,rsVisible=rsPageSize(),rsReady=false,rsImportBusy=false;
function rsDialog(title,url){
  if(globalThis.rotaPrefs?.get('toolWindow')==='tab'){
    const standalone=new URL(url,location.href);standalone.searchParams.delete('ayar');
    globalThis.open(standalone.href,'_blank','noopener');return;
  }
  const dialog=$('rsToolDialog'),frame=$('rsToolFrame');
  if(dialog.open)return;
  $('rsToolTitle').textContent=title;frame.title=title;
  const standalone=new URL(url,location.href);standalone.searchParams.delete('ayar');$('rsToolOpen').href=standalone.pathname+standalone.search+standalone.hash;
  if(frame.getAttribute('src')!==url)frame.setAttribute('src',url);
  dialog.showModal();
}
$('rsBackup').onclick=()=>{if(!groupsReady){$('rsBackupStatus').textContent='Operasyon verisi henüz yüklenmedi.';return}exportData();$('rsBackupStatus').textContent='JSON kopyası hazırlandı.'};
$('rsToolClose').onclick=()=>$('rsToolDialog').close();
$('rsToolDialog').addEventListener('close',()=>{
  if(!$('rs-edit').hidden&&!$('rsData').hidden)void rsLoadRecords();
});
rsRoot.addEventListener('click',event=>{
  const button=event.target.closest('button[data-rs-tool]');
  if(!button)return;
  const entry=rsToolsByKey[button.dataset.rsTool];
  if(entry)rsDialog(...entry);
});
async function rsGet(path){
  const r=await fetch(path,{cache:'no-store',signal:AbortSignal.timeout(16000)});
  if(!r.ok)throw Error('Veriler alınamadı. Tekrar deneyebilirsin.');
  return await r.json();
}
$('rsTransferImport').onclick=async()=>{
  if(rsImportBusy||transferBusy)return;
  const button=$('rsTransferImport'),status=$('rsImportStatus');
  rsImportBusy=true;button.disabled=true;status.textContent='Transfer kayıtları hazırlanıyor…';
  try{
    await readTransferList();
    if(!groupsReady)throw Error('Grup listesi açılmadı. Sayfayı yenileyip tekrar dene.');
    tiOpenDialog();
    status.textContent='Yalnızca yeni transferler eklenir. Mevcut kayıtlar korunur.';
  }catch(error){status.textContent=error.message||'Transfer aktarımı açılamadı.'}
  finally{rsImportBusy=false;button.disabled=false}
};
function rsMonthDefaults(){
  const base=currentIstanbulDay().slice(0,7),prefs=globalThis.rotaPrefs;
  const current=prefs?.month(base,prefs.get('dataMonth'))||base;
  for(const id of ['rsEditMonth','rsExportMonth'])$(id).value||=current;
}
async function rsRead(module,month){
  if(module==='groups'){
    const d=await rsGet('/api/groups');
    return d.groups.filter(g=>!g.archived&&!g.sheetInactive&&rsOverlaps(g.arrival,g.departure,month));
  }
  if(module==='transfers'){
    const d=await rsGet('/api/transfers');
    return d.items.filter(x=>String(x.date||'').startsWith(month+'-'));
  }
  if(module==='fleet'){
    const d=await rsGet('/api/fleet');
    return {vehicles:d.vehicles,jobs:d.jobs.filter(x=>rsOverlaps(x.start,x.end,month))};
  }
  if(module==='contracts'){
    const d=await rsGet('/api/contracts');
    return d.items.filter(x=>!x.archived&&rsOverlaps(x.validFrom,x.validTo,month));
  }
  const query=new URLSearchParams({type:module==='region'?'bolge':module,month,details:'1'});
  const d=await rsGet('/api/operations-calendar?'+query);
  return d.records;
}
const rsDesc=(...items)=>items.filter(x=>x!==''&&x!=null).join(' · ');
function rsRecordRows(module,records){
  const href=rsModuleUrls[module];
  if(module==='groups')return records.map(g=>({title:g.displayName||g.name,detail:rsDesc(g.displayName?g.name:'',g.arrival,g.departure,g.pax+' PAX'),href:'/gruplar/'+Number(g.id),embedded:true}));
  if(module==='region')return records.map(r=>({title:r[1],detail:rsDesc(r[0],rsRegionNames[r[6]],(r[9]?.restaurants||[r[4]]).filter(Boolean).join(', ')),href:href+'?'+new URLSearchParams({ay:r[0].slice(0,7),gun:r[0],bolge:r[6]})}));
  if(module==='transfers')return records.map(t=>({title:rsDesc(t.groupName,t.flight),detail:rsDesc(t.date,t.flightTime,t.from,t.to),href,transferId:t.id}));
  if(module==='contracts')return records.map(c=>({title:c.name,detail:rsDesc(c.city,c.kind==='hotel'?c.roomType:c.menuName,c.validFrom,c.validTo),href:href+'?'+new URLSearchParams({duzenle:c.id}),embedded:true}));
  return [
    ...records.jobs.map(x=>({title:rsDesc(x.code,x.route)||x.kind,detail:rsDesc(x.start,x.kind,x.plate),href})),
    ...records.vehicles.map(x=>({title:x.plate,detail:rsDesc(x.type,x.status),href}))
  ];
}
function rsRenderRecords(){
  if(!rsReady)return;
  const query=rsSearchText($('rsEditSearch').value).trim(),list=$('rsEditList');
  const found=query?rsItems.filter(r=>rsSearchText(r.title+' '+r.detail).includes(query)):rsItems;
  $('rsEditStatus').textContent=found.length?found.length+' kayıt'+(found.length>rsVisible?' · İlk '+rsVisible+' kayıt gösteriliyor':''):'Bu filtreye uyan kayıt yok.';
  $('rsEditMore').hidden=found.length<=rsVisible;
  list.replaceChildren(...found.slice(0,rsVisible).map(r=>{
    const li=document.createElement('li'),body=document.createElement('span'),title=document.createElement('strong'),detail=document.createElement('small');
    title.textContent=r.title||'Adsız kayıt';detail.textContent=r.detail;body.append(title,detail);
    if(r.embedded||r.transferId){
      const b=document.createElement('button');b.type='button';b.className='secondary-button';b.textContent='Düzenle';
      b.onclick=()=>{
        if(r.transferId){void rsEditTransfer(r.transferId,b);return}
        const url=new URL(r.href,location.href);url.searchParams.set('ayar','1');
        rsDialog(url.pathname==='/kontratlar'?'Kontratı düzenle':'Grubu düzenle',url.pathname+url.search);
      };li.append(body,b);
    }else{
      const a=document.createElement('a');a.href=r.href;a.textContent='Modülü aç';li.append(body,a);
    }
    return li;
  }));
}
async function rsEditTransfer(id,button){
  if(rsImportBusy||transferBusy)return;
  rsImportBusy=true;button.disabled=true;
  try{
    await readTransferList();
    const item=transferItems.find(t=>t.id===id);
    if(!item||!groupsReady)throw Error('Kayıt açılmadı. Listeyi yenileyip tekrar dene.');
    showTransferForm(item);
  }catch(error){$('rsEditStatus').textContent=error.message||'Transfer düzenleyicisi açılamadı.'}
  finally{rsImportBusy=false;button.disabled=false}
}
$('transferDialog').addEventListener('close',()=>{
  if(activeSection==='settings'&&!$('rs-edit').hidden&&!$('rsData').hidden)void rsLoadRecords();
});
async function rsLoadRecords(){
  rsMonthDefaults();
  const seq=++rsReadToken,module=$('rsEditModule').value,month=$('rsEditMonth').value;
  rsVisible=rsPageSize();rsReady=false;rsItems=[];$('rsEditList').replaceChildren();$('rsEditMore').hidden=true;
  $('rsEditModuleLink').href=rsModuleUrls[module];
  if(!rsMonthPattern.test(month)){$('rsEditStatus').textContent='Geçerli bir ay seç.';return}
  $('rsEditStatus').textContent='Kayıtlar yükleniyor…';
  try{
    const items=rsRecordRows(module,await rsRead(module,month));
    if(seq!==rsReadToken)return;
    rsItems=items;rsReady=true;rsRenderRecords();
  }catch(error){if(seq==rsReadToken)$('rsEditStatus').textContent=error.message||'Kayıtlar yüklenemedi.'}
}
for(const id of ['rsEditModule','rsEditMonth'])$(id).onchange=()=>void rsLoadRecords();
$('rsEditSearch').oninput=()=>{rsVisible=rsPageSize();rsRenderRecords()};
$('rsEditMore').onclick=()=>{rsVisible+=rsPageSize();rsRenderRecords()};
function rsExcel(module,records,month){
  const sheet=(name,heading,data)=>[name,[heading,...data]];
  if(module==='groups')return [
    sheet('Gruplar',['Grup kodu','Görünen ad','Acente','Geliş tarihi','Dönüş tarihi','PAX','Durum'],records.map(g=>[g.name,g.displayName,g.agency,g.arrival,g.departure,g.pax,g.status])),
    sheet('Oteller',['Grup kodu','Otel','Şehir','Giriş','Çıkış'],records.flatMap(g=>[
      ...(g.route||[]).map(x=>[g.name,x.hotel,x.city,x.from,x.to]),
      ...(g.operationalPlan?.hotels||[]).map(x=>[g.name,x.hotel,x.city,x.checkIn,x.checkOut])
    ].filter(row=>rsOverlaps(row[3],row[4],month)))),
    sheet('Uçuşlar',['Grup kodu','Tür','Tarih','Saat','Uçuş','Nereden','Nereye'],records.flatMap(g=>(g.operationalPlan?.flights||[]).filter(x=>x.date?.startsWith(month+'-')).map(x=>[g.name,x.kind,x.date,x.time,x.flight,x.from,x.to]))),
    sheet('Tur Programı',['Grup kodu','Tarih','Saat','Tür','Başlık','Konum'],records.flatMap(g=>(g.operationalPlan?.days||[]).filter(x=>x.date?.startsWith(month+'-')).map(x=>[g.name,x.date,x.time,x.type,x.title,x.location]))),
    sheet('Opsiyonel Turlar',['Grup kodu','Tarih','Tur','Fiyat','Döviz','Katılımcı sayısı'],records.flatMap(g=>(g.operationalPlan?.optionalTours||[]).filter(x=>x.date?.startsWith(month+'-')).map(x=>[g.name,x.date,x.name,x.price,x.currency,x.purchasers?.length??null])))
  ];
  if(module==='region')return [sheet('Bölge Girişi',['Tarih','Grup kodu','Bölge','Satış PAX','Toplam PAX','Restoranlar','Mağazalar'],records.map(r=>[r[0],r[1],rsRegionNames[r[6]]||r[6],r[2],r[3],(r[9]?.restaurants||[r[4]]).filter(Boolean).join(', '),(r[9]?.shops||[]).join(', ')]))];
  if(module==='balon'||module==='chios')return [sheet(module==='balon'?'Balon':'Chios',['Tarih','Grup kodu','Satış PAX','Toplam PAX','Planlanan tarih'],records.map(r=>[r[0],r[1],r[2],r[3],r[7]]))];
  if(module==='transfers')return [sheet('Transferler',['Grup kodu','Tarih','Saat','Tür','Uçuş','Nereden','Nereye','Araç','Durum'],records.map(r=>[r.groupName,r.date,r.flightTime,r.kind==='arrival'?'Geliş':'Dönüş',r.flight,r.from,r.to,r.vehicle,r.status]))];
  if(module==='fleet')return [
    sheet('Araçlar',['Plaka','Tür','Kapasite','Durum'],records.vehicles.map(x=>[x.plate,x.type,x.cap,x.status])),
    sheet('Araç İşleri',['Başlangıç','Bitiş','Saat','Tür','Grup kodu','Rota','Plaka','PAX','Durum'],records.jobs.map(x=>[x.start,x.end,x.time,x.kind,x.code,x.route,x.plate,x.pax,x.status]))
  ];
  return [
    sheet('Restoranlar',['İşletme','Şehir','Menü','Öğün','Kişi başı fiyat','Döviz','Başlangıç','Bitiş','Durum'],records.filter(x=>x.kind==='restaurant').map(x=>[x.name,x.city,x.menuName,x.meal,x.price,x.currency,x.validFrom,x.validTo,x.status])),
    sheet('Oteller',['İşletme','Şehir','Oda türü','Pansiyon','Tek','Çift','Üç','Döviz','Başlangıç','Bitiş','Durum'],records.filter(x=>x.kind==='hotel').map(x=>[x.name,x.city,x.roomType,x.board,x.singleRate,x.doubleRate,x.tripleRate,x.currency,x.validFrom,x.validTo,x.status]))
  ];
}
const rsNames={groups:'Gruplar',region:'Bölge',balon:'Balon',chios:'Chios',transfers:'Transfer',fleet:'Araç',contracts:'Kontrat'};
for(const [code,name] of Object.entries(rsNames)){
 const label=document.createElement('label'),input=document.createElement('input');
 input.type='checkbox';input.value=code;label.append(input,name);$('rsExtraModules').append(label);
}
$('rsExportFormat').onchange=()=>{$('rsExtraModules').hidden=$('rsExportFormat').value==='csv'};
function rsCsv(rows){
 const quote=value=>{
  let cell=String(value??'');
  if(typeof value==='string'&&/^[\s\u0000-\u001f]*[=+@-]/u.test(cell))cell="'"+cell;
  return '"'+cell.replaceAll('"','""')+'"';
 };
 return new Blob(['\uFEFF'+rows.map(row=>row.map(quote).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'});
}
$('rsExportForm').onsubmit=async event=>{
  event.preventDefault();
  const module=$('rsExportModule').value,month=$('rsExportMonth').value,format=$('rsExportFormat').value,button=$('rsExportGo'),status=$('rsExportStatus');
  if(button.disabled||!rsMonthPattern.test(month)||!Object.hasOwn(rsNames,module))return;
  button.disabled=true;status.textContent='Dosya hazırlanıyor…';
  const extras=format==='xlsx'?[...$('rsExtraModules').querySelectorAll('input:checked')].map(x=>x.value):[],modules=[...new Set([module,...extras])];
  try{
    const sheets=(await Promise.all(modules.map(async code=>{
      const result=rsExcel(code,await rsRead(code,month),month);
      if((code==='groups'&&globalThis.rotaPrefs?.get('groupExcel')==='summary')||format==='csv')result.splice(1);
      return result.map(([name,rows])=>[modules.length>1?(rsNames[code]+' - '+name).slice(0,31):name,rows]);
    }))).flat();
    const count=sheets.reduce((sum,[,rows])=>sum+rows.length-1,0);
    if(!count){status.textContent='Seçilen ay ve modüller için aktarılacak kayıt yok.';return}
    const url=URL.createObjectURL(format==='csv'?rsCsv(sheets[0][1]):tiSimpleWorkbook(sheets)),a=document.createElement('a');
    a.href=url;a.download='Rota-'+(modules.length>1?'operasyon':module)+'-'+month+'.'+format;a.click();
    globalThis.setTimeout(()=>URL.revokeObjectURL(url),10000);
    status.textContent=count+' satırlık '+(format==='csv'?'CSV':'Excel')+' dosyası hazırlandı.';
  }catch(error){status.textContent=error.message||'Dosya hazırlanamadı.'}
  finally{button.disabled=false}
};
const rsPickPrefs=globalThis.rotaPrefs;
function rsDrawPicklist(){
  const kind=$('rsPickKind').value,items=rsPickPrefs?.picks(kind)||[];
  const ul=$('rsPickList');ul.replaceChildren(...items.map(item=>{
    const li=document.createElement('li'),name=document.createElement('strong'),del=document.createElement('button');
    name.textContent=item;del.type='button';del.className='secondary-button';del.textContent='Öneriden kaldır';
    del.onclick=()=>{try{rsPickPrefs.setPicks(kind,items.filter(x=>x!==item));rsDrawPicklist();$('rsPickStatus').textContent='Öneri kaldırıldı.'}catch(e){$('rsPickStatus').textContent=e.message}};
    li.append(name,del);return li;
  }));
  if(!items.length){const li=document.createElement('li');li.textContent='Henüz ek öneri yok.';ul.append(li)}
}
$('rsPickKind').onchange=()=>{$('rsPickStatus').textContent='';rsDrawPicklist()};
$('rsPickForm').onsubmit=event=>{
  event.preventDefault();const kind=$('rsPickKind').value,input=$('rsPickText'),value=input.value.trim();if(!value||!rsPickPrefs)return;
  try{
    const items=rsPickPrefs.picks(kind);
    if(items.some(x=>rsSearchText(x)===rsSearchText(value)))throw Error('Bu öneri zaten listede.');
    rsPickPrefs.setPicks(kind,[...items,value]);input.value='';rsDrawPicklist();$('rsPickStatus').textContent='Öneri eklendi.';
  }catch(error){$('rsPickStatus').textContent=error.message}
};
rsDrawPicklist();
$('rsSourceCheck').onclick=async event=>{
 const button=event.currentTarget,month=$('settingsRegionMonth').value||currentIstanbulDay().slice(0,7),list=$('rsSourceList');
 if(!rsMonthPattern.test(month)||button.disabled)return;
 button.disabled=true;
 const create=(name,sub)=>{const row=document.createElement('li'),title=document.createElement('strong'),state=document.createElement('span');title.textContent=name;state.textContent=sub;row.append(title,state);return {row,state}};
 const typeList=[['Aylık Program','program'],['Bölge Girişi','bolge'],['Balon','balon'],['Chios','chios']];
 const rows=typeList.map(([name])=>create(name,'Kontrol ediliyor…'));list.replaceChildren(...rows.map(x=>x.row));
 try{await Promise.all(typeList.map(async([,type],i)=>{
  const state=rows[i].state;
  try{
   const d=await rsGet(type==='program'?'/api/monthly-program':'/api/operations-calendar?'+new URLSearchParams({type,month}));
   const date=d.checked&&Number.isFinite(Date.parse(d.checked))?' · '+new Date(d.checked).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul',dateStyle:'short',timeStyle:'short'}):'';
   state.textContent=(d.live?'Kaynak okunuyor':'Kayıtlı kopya kullanılıyor')+date;
  }catch{state.textContent='Kaynak okunamadı';}
 }))}finally{button.disabled=false}
};
function rsApplyDataPrefs(changed){
 const prefs=globalThis.rotaPrefs;
 if(!prefs)return;
 if(!changed||changed==='editModule')$('rsEditModule').value=prefs.get('editModule');
 if(!changed||changed==='exportModule')$('rsExportModule').value=prefs.get('exportModule');
 if(!changed||changed==='dataMonth'){
   $('rsEditMonth').value=$('rsExportMonth').value='';
   rsMonthDefaults();
 }
 if(!changed||['editModule','dataMonth','pageSize'].includes(changed)){
   rsVisible=rsPageSize();
   if(!$('rs-edit').hidden&&!$('rsData').hidden)void rsLoadRecords();
 }
}
rsApplyDataPrefs();

// Reference-design sandbox: these presets never drive exports or server permissions.
{
  const roles=['Yönetici','Operasyon','Rezervasyon','Salt Okunur'];
  const checks=['İçe Aktar','Toplu Düzenle','Hassas Dışa Aktar','Kayıt Sil'];
  const defaults=[[true,true,true,true],[true,true,false,false],[true,false,false,false],[false,false,false,false]];
  let active=1;
  const picked=$('rsPreviewRoles'), body=$('rsPreviewPermissions'), summary=$('rsPreviewExport');
  const rows=[], selections=[], buttons=[];
  function update(){
    rows.forEach((row,i)=>{
      row.classList.toggle('is-preview',i===active);
      buttons[i].setAttribute('aria-pressed',String(i===active));
    });
    summary.textContent=roles[active]+' rolüyle dışa aktarma örneği: '+(selections[active][2].checked?'iletişim ve fiyat alanları seçilebilir.':'iletişim ve fiyat alanları gizli.');
  }
  roles.forEach((label,i)=>{
    const b=document.createElement('button'),row=document.createElement('tr'),name=document.createElement('th');
    b.type='button';b.textContent=label;b.onclick=()=>{active=i;update()};buttons.push(b);picked.append(b);
    name.scope='row';name.textContent=label;row.append(name);
    selections.push(checks.map((check,j)=>{
      const cell=document.createElement('td'),input=document.createElement('input');
      input.type='checkbox';input.checked=defaults[i][j];input.setAttribute('aria-label',label+' · '+check);input.onchange=update;
      cell.append(input);row.append(cell);return input;
    }));
    rows.push(row);body.append(row);
  });
  $('rsPreviewReset').onclick=()=>{
    active=1;selections.forEach((row,i)=>row.forEach((input,j)=>input.checked=defaults[i][j]));update();
  };
  update();
}
