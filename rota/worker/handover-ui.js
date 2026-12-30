let handoverData={records:[],revision:''},handoverReady=false,handoverBusy=false,handoverEditing='',handoverTransfer='';
function drawHandover(){
  const day=selectedDate();
  const rows=handoverForDay(handoverData.records,day);
  $('deskList').innerHTML=!handoverReady?'<p class="empty">'+(handoverBusy?'Devir listesi yükleniyor…':'Devir listesi okunamadı.')+'</p>':rows.length?rows.map(row=>{
    const title=row.type==='task'?'Son zaman: '+confirmFormat(row.due):confirmFormat(row.start)+' → '+confirmFormat(row.due);
    return '<article class="desk-entry"><div><strong>'+esc(row.title)+'</strong><span>'+esc(handoverTypes[row.type]+' · '+row.owner)+'</span><span>'+esc(title)+'</span>'+(row.next?'<span class="program-preserve">'+esc((row.type==='task'?'Sonraki adım: ':'')+row.next)+'</span>':'')+(row.transferId?'<span>Transferden devredildi</span>':'')+'</div><span class="desk-badge">'+esc(handoverStates[row.status])+'</span><button type="button" class="secondary-button" data-handover-edit="'+esc(row.id)+'">Düzenle</button></article>';
  }).join(''):'<p class="empty">Bu güne ait vardiya, izin veya açık iş yok.</p>';
  $('deskHandoverAdd').disabled=!handoverReady||handoverBusy;
}
async function readHandover(){
  const res=await fetch('/api/handover',{cache:'no-store'}),result=await res.json();
  if(!res.ok)throw Error(result.error);
  handoverData=result;handoverReady=true;
}
async function reloadHandover(){
  if(handoverBusy)return;
  handoverBusy=true;$('deskError').textContent='';drawOperationsDesk();
  try{await readHandover();}
  catch(error){$('deskError').textContent=error.message||'Vardiya listesi yüklenemedi.';}
  finally{handoverBusy=false;drawOperationsDesk();}
}
function handoverFormMode(){
  const f=$('handoverForm').elements,task=f.type.value==='task';
  $('handoverStartField').hidden=task;f.start.disabled=task;f.start.required=!task;
  $('handoverDueLabel').textContent=task?'Son zaman (İstanbul)':'Bitiş (İstanbul)';
  $('handoverNextLabel').textContent=task?'Sonraki adım':'Not';
  f.next.required=task;
}
async function openHandover(item,transfer){
  if(handoverBusy)return;
  if(!handoverReady){await reloadHandover();if(!handoverReady)return;}
  if(transfer){
    const existing=handoverData.records.find(r=>r.transferId===transfer.id&&r.status!=='done');
    if(existing){openHandover(existing);return;}
  }
  const form=$('handoverForm'),fields=form.elements;
  form.reset();handoverEditing=item?.id||'';handoverTransfer=item?.transferId||transfer?.id||'';
  const pickup=transfer?transferWindow(transfer):null;
  const day=pickup?.day||selectedDate();
  const defaults=item||{day,type:'task',status:'open',title:transfer?transfer.groupName+' · Transfer':'',owner:'',start:day+'T09:00',due:day+'T'+(pickup?.time||'18:00'),next:transfer?(transferMissing(transfer).join('; ')||'Transfer durumunu kontrol et.'):''};
  for(const [key,value] of Object.entries(defaults))if(fields.namedItem(key))fields.namedItem(key).value=value;
  fields.type.disabled=!!handoverTransfer;
  $('handoverError').textContent='';handoverFormMode();$('handoverDialog').showModal();
}
$('deskHandoverAdd').onclick=()=>openHandover();
$('handoverForm').elements.type.onchange=handoverFormMode;
$('handoverCancel').onclick=()=>{if(!handoverBusy)$('handoverDialog').close();};
$('handoverDialog').addEventListener('cancel',e=>{if(handoverBusy)e.preventDefault();});
$('handoverForm').addEventListener('submit',async event=>{
  event.preventDefault();if(handoverBusy)return;
  const f=event.target.elements;
  const draft=handoverRecord({id:handoverEditing||crypto.randomUUID(),type:handoverTransfer?'task':f.type.value,status:f.status.value,day:f.day.value,due:f.due.value,start:f.start.disabled?'':f.start.value,title:f.title.value,owner:f.owner.value,next:f.next.value,transferId:handoverTransfer});
  if(!draft){$('handoverError').textContent='Kayıt alanlarını ve tarihleri kontrol et.';return;}
  handoverBusy=true;$('handoverSave').disabled=true;$('handoverError').textContent='';
  try{
    const response=await fetch('/api/handover',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision:handoverData.revision,record:draft})});
    const result=await response.json();
    if(response.status===409){await readHandover();throw Error('Güncel liste yüklendi. Formu kontrol edip tekrar kaydet.');}
    if(!response.ok)throw Error(result.error);
    handoverData=result;$('handoverDialog').close();showToast('Vardiya kaydı kaydedildi.');
  }catch(error){$('handoverError').textContent=error.message||'Vardiya kaydı kaydedilemedi.';}
  finally{handoverBusy=false;$('handoverSave').disabled=false;drawOperationsDesk();}
});
