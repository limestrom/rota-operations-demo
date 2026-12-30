let confirmStore={records:[],delivery:[],revision:''},confirmReady=false,confirmOpening=false,confirmBusy=false,confirmGroup=null,confirmId=null;
function confirmTime(){
  const values=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts();
  const get=k=>values.find(p=>p.type===k).value;
  return get('year')+'-'+get('month')+'-'+get('day')+'T'+get('hour')+':'+get('minute');
}
function confirmFormat(date){
  return date?programDayLabel(date.slice(0,10))+(date.length>10?' · '+date.slice(11):''):'Belirtilmemiş';
}
function drawConfirmAlerts(){
  if(!confirmReady)return;
  for(const [id,date] of [['confirmToday',selectedDate()],['confirmTomorrow',addDays(selectedDate(),1)]]){
    if(!$(id))continue;
    const before=confirmTime();
    const records=confirmationAlerts(confirmStore.records,date,before);
    const deadline=addDays(date,7);
    const missing=confirmStore.delivery.filter(d=>d.group.start>=date&&d.group.start<=deadline&&!Object.values(d.checks).every(Boolean));
    $(id).innerHTML=records.slice(0,8).map(r=>'<button type="button" class="text-button" data-confirm-record="'+esc(r.id)+'">'+esc(r.group.name)+' · '+esc(confirmationServices[r.service])+' · '+esc(confirmationStates[r.status])+'</button>').join('')
      +missing.slice(0,5).map((d,i)=>'<button type="button" class="text-button" data-confirm-delivery="'+confirmStore.delivery.indexOf(d)+'">'+esc(d.group.name)+' · Teslim eksik</button>').join('')
      +(records.length>8||missing.length>5?'<p class="program-tiny">İlk bekleyen kayıtlar gösteriliyor.</p>':'');
    $(id).hidden=!records.length&&!missing.length;
  }
}
async function refreshConfirmations(){
  if(confirmBusy)return;
  const response=await fetch('/api/confirmations',{cache:'no-store'});
  if(!response.ok)throw Error('Teyit kayıtları yüklenemedi.');
  const json=await response.json();
  if(!Array.isArray(json.records)||!Array.isArray(json.delivery))throw Error('Geçersiz kayıt listesi.');
  confirmStore=json;confirmReady=true;drawConfirmAlerts();
}
function drawConfirmGroup(){
  const group=confirmGroup;if(!group)return;
  const key=group.groupKey;
  const rows=confirmStore.records.filter(r=>r.group.groupKey===key).sort((a,b)=>a.date.localeCompare(b.date)||a.service.localeCompare(b.service));
  $('confirmRows').innerHTML=rows.length?rows.map(r=>'<article class="desk-entry"><div><strong>'+esc(confirmationServices[r.service])+' · '+confirmFormat(r.date)+'</strong><span>'+esc(r.owner||'Sorumlu belirtilmemiş')+' · '+esc(confirmationStates[r.status])+'</span><span>Son süre: '+confirmFormat(r.deadline)+' · Son teyit: '+confirmFormat(r.confirmedAt)+'</span>'+(r.source?'<span>Kaynak: '+esc(r.source)+'</span>':'')+(r.note?'<span class="program-preserve">'+esc(r.note)+'</span>':'')+'</div><button type="button" class="secondary-button" data-record-edit="'+esc(r.id)+'">Düzenle</button></article>').join(''):'<p class="empty">Bu grup için teyit kaydı girilmemiş.</p>';
  const delivery=confirmStore.delivery.find(d=>d.group.groupKey===key);
  $('confirmChecks').innerHTML=Object.entries(deliveryChecks).map(([field,label])=>'<label class="check-item"><input type="checkbox" name="'+field+'" '+(delivery?.checks[field]?'checked':'')+'>'+esc(label)+'</label>').join('');
}
async function openConfirmations(raw,recordId){
  if(confirmOpening)return;
  const group=confirmationGroup(raw);
  if(!group){showToast('Grubun kodu veya tarihleri eksik.');return;}
  confirmOpening=true;confirmGroup=group;
  $('confirmTitle').textContent=group.name+' · Teyitler';
  $('confirmError').textContent='';
  $('confirmRows').textContent='Teyit kayıtları yükleniyor…';
  $('confirmChecks').textContent='';
  $('confirmAdd').disabled=true;$('confirmSaveDelivery').disabled=true;
  if(!$('confirmDialog').open)$('confirmDialog').showModal();
  try{
    await refreshConfirmations();
    drawConfirmGroup();$('confirmAdd').disabled=false;$('confirmSaveDelivery').disabled=false;
    const r=recordId?confirmStore.records.find(row=>row.id===recordId):null;
    if(r&&$('confirmDialog').open)openConfirmRecord(r);
  }catch(e){$('confirmError').textContent=e.message;}
  finally{confirmOpening=false;}
}
function openConfirmRecord(item){
  const form=$('confirmRecordForm');
  form.reset();confirmId=item?.id||'';
  const fields=form.elements;
  fields.date.min=confirmGroup.start;fields.date.max=confirmGroup.end;
  const defaults=item||{date:selectedDate()>=confirmGroup.start&&selectedDate()<=confirmGroup.end?selectedDate():confirmGroup.start,status:'pending'};
  for(const [key,value] of Object.entries(defaults))if(fields.namedItem(key))fields.namedItem(key).value=value;
  $('confirmRecordError').textContent='';
  $('confirmRecordDialog').showModal();toggleConfirmedFields();
}
function toggleConfirmedFields(){
  const form=$('confirmRecordForm'), fields=form.elements;
  const confirmed=fields.status.value==='confirmed';
  fields.confirmedAt.required=confirmed;fields.source.required=confirmed;
  $('confirmTimeField').hidden=!confirmed;
  if(confirmed&&!fields.confirmedAt.value)fields.confirmedAt.value=confirmTime();
}
async function saveConfirmations(records,delivery){
  if(confirmBusy)throw Error('Kaydetme sürüyor.');
  confirmBusy=true;
  try{
    const response=await fetch('/api/confirmations',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({records,delivery,revision:confirmStore.revision})});
    const json=await response.json();
    if(response.status===409){confirmBusy=false;await refreshConfirmations();drawConfirmGroup();throw Error('Kayıt değişmiş. Güncel liste yüklendi. Başka oturumun değişikliklerini kontrol edip tekrar dene.');}
    if(!response.ok)throw Error(json.error||'Kaydedilemedi.');
    confirmStore=json;drawConfirmGroup();drawConfirmAlerts();
  }finally{confirmBusy=false;}
}
function initConfirmationUI(){
  $('confirmRecordForm').elements.service.replaceChildren(...Object.entries(confirmationServices).map(([key,label])=>new Option(label,key)));
  $('confirmRecordForm').elements.status.replaceChildren(...Object.entries(confirmationStates).map(([key,label])=>new Option(label,key)));
  $('confirmRecordForm').elements.status.onchange=toggleConfirmedFields;
  $('confirmAdd').onclick=()=>openConfirmRecord();
  $('confirmClose').onclick=()=>$('confirmDialog').close();
  $('confirmRecordCancel').onclick=()=>{if(!confirmBusy)$('confirmRecordDialog').close();};
  $('confirmRecordDialog').addEventListener('cancel',event=>{if(confirmBusy)event.preventDefault();});
  $('confirmRows').onclick=event=>{
    const btn=event.target.closest('[data-record-edit]');
    const r=btn&&confirmStore.records.find(item=>item.id===btn.dataset.recordEdit);
    if(r)openConfirmRecord(r);
  };
  for(const id of ['confirmToday','confirmTomorrow'])if($(id))$(id).onclick=event=>{
    const record=event.target.closest('[data-confirm-record]');
    const delivery=event.target.closest('[data-confirm-delivery]');
    const r=record&&confirmStore.records.find(x=>x.id===record.dataset.confirmRecord);
    if(r)openConfirmations(r.group,r.id);
    if(delivery){const d=confirmStore.delivery[Number(delivery.dataset.confirmDelivery)];if(d)openConfirmations(d.group);}
  };
  $('confirmDeliveryForm').onsubmit=async event=>{
    event.preventDefault();const error=$('confirmError');error.textContent='';
    const checks=Object.fromEntries(Object.keys(deliveryChecks).map(k=>[k,!!event.target.elements.namedItem(k)?.checked]));
    const row=deliveryRecord({group:confirmGroup,checks});
    const button=$('confirmSaveDelivery');button.disabled=true;
    try{await saveConfirmations(confirmStore.records,[...confirmStore.delivery.filter(d=>d.group.groupKey!==row.group.groupKey),row]);showToast('Teslim kontrolü kaydedildi.');}
    catch(e){error.textContent=e.message;}
    finally{button.disabled=false;}
  };
  $('confirmRecordForm').onsubmit=async event=>{
    event.preventDefault();const error=$('confirmRecordError');error.textContent='';
    const fields=Object.fromEntries(new FormData(event.target));
    const record=confirmationRecord({...fields,id:confirmId||crypto.randomUUID(),group:confirmGroup});
    if(!record){error.textContent='Hizmet günü, teyit saati ve kaynak alanlarını kontrol et.';return;}
    const button=$('confirmRecordSave');button.disabled=true;
    try{await saveConfirmations([...confirmStore.records.filter(r=>r.id!==record.id),record],confirmStore.delivery);$('confirmRecordDialog').close();showToast('Hizmet teyidi kaydedildi.');}
    catch(e){error.textContent=e.message;}
    finally{button.disabled=false;}
  };
}
initConfirmationUI();
