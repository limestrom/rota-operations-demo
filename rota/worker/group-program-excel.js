const $=id=>document.getElementById(id),gpCols=[['name','Grup kodu',true],['pnr','Reservation code',false],['arrival','Geliş tarihi',true],['departure','Dönüş tarihi',true],['agency','Acente',false],['pax','PAX',true],['guide','Rehber',false],['responsible','Hazırlayan',false],['status','Durum',false],['market','Pazar',false],['country','Ülke',false],['notes','Notlar',false]];
let groups=[],revision='',book=null,rows=[],draft=[],gpVersion=0,gpSaving=false;
function gpInvalidate(){draft=[];$('previewPanel').hidden=true;$('apply').disabled=true;}
function gpLock(locked){gpSaving=locked;for(const id of ['file','sheet','header','preview'])$(id).disabled=locked;for(const input of $('mapping').querySelectorAll('select'))input.disabled=locked;}
const gpKey=s=>tiKey(String(s??'')),gpSay=(id,s='')=>$(id).textContent=s;
function gpDate(raw){return tiDate(String(raw??'').trim(),book?.date1904)||''}
function gpAliases(k){return ({name:['group code','group','grup kodu','grup','grup adı'],pnr:['reservation code','res code','pnr','rezervasyon kodu'],arrival:['arrival','geliş','geliş tarihi','arrival date'],departure:['departure','dönüş','dönüş tarihi','departure date'],agency:['agency','acente'],pax:['pax','pax.','kişi sayısı'],guide:['guide','rehber'],responsible:['who made?','responsible','hazırlayan','sorumlu'],status:['status','durum'],market:['market','pazar'],country:['country','ülke'],notes:['notes','notlar','note']})[k]||[]}
function gpMap(){const h=rows[Number($('header').value)-1];$('mapping').replaceChildren();if(!h)return;const width=Math.max(...rows.slice(Number($('header').value)-1).map(r=>r.length)),heads=Array.from({length:width},(_,i)=>h[i]??'');for(const [k,label,required] of gpCols){const l=document.createElement('label'),s=document.createElement('select');l.append(label+(required?' *':''));s.dataset.col=k;s.append(new Option('Eşleme yok','-1'),...heads.map((v,i)=>new Option(tiExcelCol(i)+' · '+(v||'Başlıksız'),String(i))));s.value=String(heads.findIndex(v=>gpAliases(k).map(gpKey).includes(gpKey(v))));l.append(s);$('mapping').append(l)}}
async function gpLoadFile(){
  const run=++gpVersion,file=$('file').files[0];book=null;rows=[];gpInvalidate();$('setup').hidden=true;gpSay('error');gpSay('status');
  if(!file)return;
  try{
    if(file.size>12e6)throw Error('Dosya 12 MB sınırını aşıyor.');
    gpSay('status','Dosya okunuyor…');
    const opened=await tiOpenBook(new Uint8Array(await file.arrayBuffer()),file.name);
    if(run!==gpVersion)return;
    book=opened;$('sheet').replaceChildren(...book.names.map((n,i)=>new Option(n,String(i))));
    await gpSheet(0,run);
  }catch(err){if(run===gpVersion){gpSay('status');gpSay('error',err.message||'Dosya okunamadı.');}}
}
async function gpSheet(i,run=++gpVersion){
  const source=book;
  if(!source)return;
  rows=[];gpInvalidate();$('preview').disabled=true;$('mapping').replaceChildren();gpSay('error');
  try{
    const candidate=await source.read(i);
    if(run!==gpVersion)return;
    const first=candidate.findIndex(r=>r.some(v=>String(v??'').trim()));
    if(first<0)throw Error('Sayfa boş.');
    rows=candidate;$('header').value=String(first+1);$('header').max=String(rows.length);gpMap();
    gpSay('status');$('preview').disabled=false;
  }catch(err){if(run===gpVersion){gpSay('status');gpSay('error',err.message);}}
  finally{if(run===gpVersion)$('setup').hidden=false}
}
function gpPreview(){if(gpSaving||!rows.length)return;gpInvalidate();gpSay('error');const header=Number($('header').value);if(!Number.isInteger(header)||header<1||header>rows.length){gpSay('error','Geçerli bir başlık satırı seç.');return;}const map=Object.fromEntries([...$('mapping').querySelectorAll('select')].map(s=>[s.dataset.col,Number(s.value)])),required=gpCols.filter(c=>c[2]).map(c=>c[0]).filter(k=>map[k]<0);if(required.length){gpSay('error','Eşlenmesi gereken alanlar: '+required.map(k=>gpCols.find(c=>c[0]===k)[1]).join(', '));return}const index=Number($('header').value),seen=groups.flatMap(g=>[g.name,...String(g.name).split(/[\/|]/)].map(alias=>({key:gpKey(alias),arrival:g.arrival,departure:g.departure}))),gpClash=(alias,arrival,departure)=>seen.some(x=>x.key===gpKey(alias)&&(!x.arrival||!x.departure||x.arrival<=departure&&arrival<=x.departure));for(const [n,row] of rows.slice(index).entries()){const pick=k=>map[k]>=0?String(row[map[k]]??'').trim():'';if(!gpCols.some(c=>pick(c[0])))continue;const code=pick('name'),pnr=pick('pnr'),name=pnr?[pnr,code].filter(Boolean).join(' / '):code,arrival=gpDate(pick('arrival')),departure=gpDate(pick('departure')),pax=Number(pick('pax')),exists=!!arrival&&!!departure&&[name,code,...name.split(/[\/|]/)].some(alias=>gpClash(alias,arrival,departure));let error='';if(!code||!arrival||!departure||departure<arrival||!Number.isSafeInteger(pax)||pax<1||pax>9999)error='Grup kodu, tarih veya PAX geçersiz';else if(exists)error='Grup kodu aynı tarihlerde zaten kayıtlı';else{for(const alias of [name,code,...name.split(/[\/|]/)])seen.push({key:gpKey(alias),arrival,departure})}draft.push({line:n+index+1,value:{name,arrival,departure,pax,agency:pick('agency'),guides:pick('guide'),responsible:pick('responsible'),status:pick('status'),market:pick('market'),country:pick('country'),notes:pick('notes'),groupType:'Other',operationType:'Turkey',roomCategory:'Standard Room'},error})}const valid=draft.filter(r=>!r.error);gpSay('summary',draft.length+' satır · '+valid.length+' yeni grup · '+(draft.length-valid.length)+' atlanacak');const t=document.createElement('table'),thead=document.createElement('thead'),tr=document.createElement('tr');for(const x of ['Satır','Grup kodu','Tarih','PAX','Acente','Sonuç']){const th=document.createElement('th');th.textContent=x;tr.append(th)}thead.append(tr);const body=document.createElement('tbody');for(const r of draft.slice(0,150)){const tr=document.createElement('tr');for(const x of [r.line,r.value.name,r.value.arrival+' – '+r.value.departure,r.value.pax,r.value.agency||'—',r.error||'Eklenecek']){const td=document.createElement('td');td.textContent=String(x);tr.append(td)}body.append(tr)}t.append(thead,body);$('table').replaceChildren(t);$('previewPanel').hidden=false;$('apply').disabled=!valid.length||valid.length>500;$('apply').textContent=valid.length+' grubu aktar'}
async function gpLoad(persist=true){const r=await fetch('/api/groups',{cache:'no-store'}),d=await r.json();if(!r.ok)throw Error(d.error||'Gruplar yüklenemedi.');if(persist){groups=d.groups;revision=d.revision}return d.groups}
$('file').onchange=gpLoadFile;$('sheet').onchange=()=>gpSheet(Number($('sheet').value));$('header').onchange=()=>{gpInvalidate();gpMap()};$('mapping').onchange=gpInvalidate;
$('preview').onclick=async()=>{if(gpSaving||!rows.length)return;const run=gpVersion;gpInvalidate();gpLock(true);try{await gpLoad()}catch(err){gpSay('error',err.message);return}finally{gpLock(false)}if(run===gpVersion)gpPreview()};
$('apply').onclick=async()=>{
  if(gpSaving||$('apply').disabled)return;
  const items=draft.filter(r=>!r.error).map(r=>r.value);
  if(!items.length||items.length>500)return;
  gpLock(true);$('apply').disabled=true;gpSay('error');
  try{
    const r=await fetch('/api/groups/import',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision,rows:items})}),d=await r.json();
    if(!r.ok)throw Error((d.error||'Aktarım başarısız.')+' Önizlemeyi yenile.');
    revision=d.revision;gpInvalidate();gpSay('status',d.added+' grup eklendi.');
  }catch(err){gpInvalidate();gpSay('error',err.message||'Aktarım başarısız. Önizlemeyi yenile.');}
  finally{gpLock(false)}
};
function gpDownload(sheets,name){const url=URL.createObjectURL(tiSimpleWorkbook(sheets)),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000)}
$('export').onclick=async()=>{try{const groups=await gpLoad(false);const h=['Grup kodu','Görünen ad','Acente','Geliş tarihi','Dönüş tarihi','PAX','Rehber','Sorumlu','Durum','Pazar','Ülke','Grup türü','Notlar'];const core=[h,...groups.map(g=>[g.name,g.displayName||'',g.agency||'',g.arrival,g.departure,g.pax,g.guides||'',g.responsible||'',g.status||'',g.market||'',g.country||'',g.groupType||'',g.notes||''])];const hotels=[['Grup kodu','Giriş','Çıkış','Otel','Şehir','PAX'],...groups.flatMap(g=>[...(g.route||[]).map(x=>[g.name,x.from,x.to,x.hotel,x.city,g.pax]),...(g.operationalPlan?.hotels||[]).map(x=>[g.name,x.checkIn,x.checkOut,x.hotel,x.city,x.pax||g.pax])])];const flights=[['Grup kodu','Tür','Tarih','Saat','Uçuş','Nereden','Nereye','PAX'],...groups.flatMap(g=>(g.operationalPlan?.flights||[]).map(x=>[g.name,x.kind,x.date,x.time,x.flight,x.from,x.to,x.pax||g.pax]))];const days=[['Grup kodu','Tarih','Tür','Saat','Başlık','Konum','Öğün','Not'],...groups.flatMap(g=>(g.operationalPlan?.days||[]).map(x=>[g.name,x.date,x.type,x.time,x.title,x.location,x.meal,x.note]))];const tours=[['Grup kodu','Tur','Tarih','Saat','Bölge','Fiyat','Döviz','Satın alanlar'],...groups.flatMap(g=>(g.operationalPlan?.optionalTours||[]).map(x=>[g.name,x.name,x.date,x.time,x.location,x.price,x.currency,(x.purchasers||[]).join(', ')]))];const regions=[['Grup kodu','Tarih','Bölge','Restoran'],...groups.flatMap(g=>(g.regionInfo?.entries||[]).filter(x=>x.type==='region').map(x=>[g.name,x.date,x.label||x.region,x.restaurant]))];gpDownload([['Gruplar',core],['Oteller',hotels],['Uçuşlar',flights],['Tur programı',days],['Opsiyonel turlar',tours],['Bölge girişleri',regions]],'Rota-Aylik-Gruplar.xlsx');gpSay('exportStatus',groups.length+' grup Excel dosyasına aktarıldı.')}catch(err){gpSay('exportStatus',err.message)}};
$('template').onclick=()=>gpDownload([['Gruplar',[gpCols.map(c=>c[1]),['ÖRNEK-GRUP','','01.02.2027','05.02.2027','Acente adı',25,'Rehber adı','Sorumlu','Waiting','LATAM','Uruguay','']]],['Notlar',[['Zorunlu alanlar: Grup kodu, Geliş tarihi, Dönüş tarihi, PAX'],['Tarihleri GG.AA.YYYY veya YYYY-AA-GG biçiminde gir.'],['Mevcut grup kodları eklenmez.']]]],'Rota-Grup-Sablonu.xlsx');
