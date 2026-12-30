let tiLoad=0,tiBook=null,tiRows=[],tiDraft=[],tiRev='',tiWorking=false,tiView='all';
const tiForm=$('tiDialog');
function tiResetPreview(){
  tiDraft=[];tiRev='';$('tiResult').textContent='';$('tiPreviewBody').replaceChildren();$('tiPreviewPanel').hidden=true;$('tiApply').disabled=true;
}
function tiError(message=''){$('tiError').textContent=message;}
async function tiSheet(index,input=++tiLoad){
  tiRows=[];tiResetPreview();$('tiMap').replaceChildren();$('tiBuild').disabled=true;
  try{
    const rows=await tiBook.read(index);if(input!==tiLoad)return;tiRows=rows;
    const first=rows.findIndex(row=>row.some(x=>String(x??'').trim()));
    if(first<0){tiError('Seçili belge sayfası boş.');return;}
    $('tiHeader').max=String(rows.length);$('tiHeader').value=String(first+1);const direction=tiKind(tiBook.names[index]);
    $('tiDirection').value=direction||'';tiDrawMapping();tiError();
  }catch(e){if(input===tiLoad)tiError(e.message||'Sayfa okunamadı.');}
}
function tiDrawMapping(){
  tiResetPreview();const n=Number($('tiHeader').value),head=tiRows[n-1];
  $('tiMap').replaceChildren();$('tiBuild').disabled=!Number.isInteger(n)||!head?.some(x=>String(x??'').trim());
  if($('tiBuild').disabled)return;
  const w=Math.max(...tiRows.slice(n-1).map(row=>row.length)),headers=Array.from({length:w},(_,j)=>head[j]??''),mapping=tiMap(headers);
  for(const [key,label] of Object.entries(tiFields)){
    const l=document.createElement('label'),s=document.createElement('select');l.className='field';l.append(label+(tiRequired.includes(key)?' *':''));s.dataset.tiColumn=key;
    s.replaceChildren(new Option('Eşleme yok','-1'),...headers.map((h,j)=>new Option(tiExcelCol(j)+' · '+(h||'Başlıksız'),String(j))));
    s.value=String(mapping[key]);s.onchange=()=>{tiResetPreview();tiError();};l.append(s);$('tiMap').append(l);
  }
}
function tiShow(){
  const valid=tiDraft.filter(x=>!x.error),errors=tiDraft.length-valid.length,visible=tiDraft.filter(x=>tiView==='all'||(tiView==='errors'?x.error:!x.error)).slice(0,100);
  $('tiResult').textContent=tiDraft.length+' satır · '+valid.length+' eklenebilir · '+errors+' atlanacak'+(valid.length>500?' · Bir seferde en fazla 500 kayıt eklenebilir.':'')+(tiDraft.length>100?' · Görünüm ilk 100 eşleşmeyle sınırlı.':'');
  $('tiPreviewBody').innerHTML=visible.map(r=>'<tr><td>'+r.line+'</td><td>'+esc(r.item?.groupName||r.rawGroup||'–')+'</td><td>'+esc(r.item?(r.item.kind==='arrival'?'ARR':'DEP')+' · '+r.item.date+' '+r.item.flightTime+' · '+r.item.flight:'–')+'</td><td>'+esc(r.item?r.item.from+' / '+r.item.to:'–')+'</td><td>'+esc(r.error||r.warning||'Eklenebilir')+'</td></tr>').join('');
  $('tiPreviewPanel').hidden=false;$('tiApply').disabled=tiWorking||!valid.length||valid.length>500;
  $('tiApply').textContent=valid.length?valid.length+' uygun satırı ekle':'Uygun satır yok';
}
$('tiFile').onchange=async e=>{
  const id=++tiLoad,file=e.target.files[0];tiBook=null;tiRows=[];tiResetPreview();$('tiMap').replaceChildren();$('tiBuild').disabled=true;$('tiFileOptions').hidden=true;tiError();
  if(!file)return;
  if(file.size>12e6){tiError('Dosya 12 MB sınırını aşıyor.');return;}
  try{
    const book=await tiOpenBook(new Uint8Array(await file.arrayBuffer()),file.name);if(id!==tiLoad)return;
    tiBook=book;$('tiSheet').replaceChildren(...book.names.map((n,i)=>new Option(n,String(i))));$('tiFileOptions').hidden=false;
    const first=book.names.findIndex(n=>tiKey(n)==='final');$('tiSheet').value=String(Math.max(0,first));await tiSheet(Number($('tiSheet').value),id);
  }catch(e){if(id===tiLoad)tiError(e.message||'Dosya okunamadı.');}
};
$('tiSheet').onchange=e=>tiSheet(Number(e.target.value));
$('tiHeader').onchange=()=>{tiDrawMapping();tiError();};
$('tiDirection').onchange=()=>{tiResetPreview();tiError();};
$('tiBuild').onclick=()=>{
  if(tiWorking)return;tiError();tiResetPreview();
  const map=Object.fromEntries(Array.from($('tiMap').querySelectorAll('select'),s=>[s.dataset.tiColumn,Number(s.value)])),dir=$('tiDirection').value;
  const missing=tiRequired.filter(k=>map[k]<0);if(map.kind<0&&!dir)missing.push('kind');
  if(missing.length){tiError('Eşleme gerekli: '+missing.map(k=>tiFields[k]).join(', '));return;}
  const indexes=Object.values(map).filter(i=>i>=0);
  if(new Set(indexes).size!==indexes.length){tiError('Bir sütun birden fazla alana eşlenemez.');return;}
  const h=Number($('tiHeader').value);
  tiDraft=tiBuild(tiRows.slice(h),map,data.groups,transferItems,{direction:dir,date1904:tiBook.date1904,header:h-1});
  tiRev=transferRevision;tiView='all';$('tiFilter').value='all';tiShow();
};
$('tiFilter').onchange=e=>{tiView=e.target.value;tiShow();};
$('tiApply').onclick=async()=>{
  if(tiWorking||transferBusy||$('tiApply').disabled)return;
  if(tiRev!==transferRevision){tiResetPreview();tiError('Transfer listesi değişti. Yeni önizleme oluştur.');return;}
  const items=tiDraft.filter(r=>r.item&&!r.error).map(r=>({...r.item,id:crypto.randomUUID()}));if(!items.length||items.length>500)return;
  tiWorking=true;transferBusy=true;$('tiApply').disabled=true;$('tiClose').disabled=true;$('tiInputs').disabled=true;tiError();
  try{
    const res=await fetch('/api/transfers',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision:tiRev,items})}),result=await res.json();
    if(res.status===409||res.status===422){await readTransferList();tiResetPreview();throw Error(result.error+' Önizlemeyi yeniden oluştur.');}
    if(!res.ok)throw Error(result.error);
    const linked=new Map(transferItems.filter(t=>t.linkedFlight).map(t=>[t.id,t]));
    const manual=result.items.filter(t=>!linked.has(t.id));
    const importedKeys=new Set(manual.map(transferIdentity).filter(Boolean));
    transferItems=[...manual,...[...linked.values()].filter(t=>!importedKeys.has(transferIdentity(t)))];transferHistory=result.history;transferRevision=result.revision;tiResetPreview();tiForm.close();showToast(result.added+' transfer eklendi.');
  }catch(e){tiError(e.message||'Transferler kaydedilemedi.');}
  finally{tiWorking=false;transferBusy=false;$('tiClose').disabled=false;$('tiInputs').disabled=false;if(tiDraft.length)tiShow();drawOperationsDesk();}
};
$('tiClose').onclick=()=>{if(!tiWorking)tiForm.close();};
tiForm.addEventListener('cancel',e=>{if(tiWorking)e.preventDefault();});
function tiOpenDialog(){
  if(!transferReady||!groupsReady||transferBusy)return;
  tiLoad++;tiRows=[];tiBook=null;$('tiFile').value='';$('tiFileOptions').hidden=true;$('tiMap').replaceChildren();$('tiBuild').disabled=true;tiResetPreview();tiError();
  $('tiMonthLabel').textContent=$('month').value;tiForm.showModal();
}
$('deskExcel').onclick=tiOpenDialog;
for(const id of ['tiArr','tiDep','tiFinal','tiTemplate'])$(id).onclick=()=>{
  const month=$('month').value;
  const list=(id==='tiTemplate'?[]:transferItems).filter(x=>x.date.startsWith(month+'-')).sort((a,b)=>(a.date+a.flightTime).localeCompare(b.date+b.flightTime));
  const arr=list.filter(x=>x.kind==='arrival'),dep=list.filter(x=>x.kind==='departure');
  const book=id==='tiArr'?[['ARR',arr]]:id==='tiDep'?[['DEP',dep]]:[['ARR',arr],['DEP',dep],['Final',list]];
  const label=id==='tiTemplate'?'Sablon':id.slice(2);
  const url=URL.createObjectURL(tiExport(book));const el=document.createElement('a');el.href=url;el.download='Rota-Transfer-'+label+'-'+month+'.xlsx';el.click();setTimeout(()=>URL.revokeObjectURL(url),10000);
};
