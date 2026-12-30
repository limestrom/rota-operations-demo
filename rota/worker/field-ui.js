let fieldData={records:[],revision:''},fieldReady=false,fieldBusy=false,fieldEdit='',fieldGroup='';
const fieldLabels={
  program:['group','start','end','venue','owner'],
  closure:['start','end','venue','source'],
  ticket:['group','start','owner','source','next'],
  option:['group','start','owner','source','next'],
  meal:['group','start','venue','menu','guests','crew','water','owner'],
  request:['group','start','planned','owner','next','source'],
  incident:['group','start','planned','observed','source','owner','next'],
  noshow:['group','start','planned','observed','source','owner','next']
};
function fieldCard(row){
  const line=(label,value)=>!value?'':'<span class="program-preserve">'+esc(label+': '+value)+'</span>';
  return '<article class="desk-entry"><div><strong>'+esc(row.title)+'</strong><span>'+esc([fieldTypes[row.type],row.group,confirmFormat(row.start),row.end&&confirmFormat(row.end)].filter(Boolean).join(' · '))+'</span>'+
  line('Mekân',row.venue)+line('Sorumlu',row.owner)+line('Planlanan / talep',row.planned)+line('Sahada gözlenen',row.observed)+line('Teyit kaynağı',row.source)+line('Sonraki adım',row.next)+
  (row.type==='meal'?line('Menü',row.menu)+line('Servis',row.guests+' misafir · '+row.crew+' ekip · '+row.water+' su'):'')+'</div><span class="desk-badge">'+esc(fieldStatuses[row.status])+'</span>'+
  '<div class="desk-actions">'+(row.type==='meal'?'<button type="button" class="text-button" data-field-print="'+esc(row.id)+'">Fişi aç</button>':'')+'<button type="button" class="secondary-button" data-field-edit="'+esc(row.id)+'">Düzenle</button></div></article>';
}
function drawField(){
  $('deskFieldAdd').disabled=!fieldReady||fieldBusy;
  if(!fieldReady){$('deskList').innerHTML='<p class="empty">'+(fieldBusy?'Saha kayıtları yükleniyor…':'Saha kayıtları henüz okunamadı.')+'</p>';return;}
  const day=selectedDate(),ids=[...new Set(fieldData.records.map(r=>r.group).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'tr'));
  const {daily,scheduled,follow,conflicts}=fieldView(fieldData.records,day,fieldGroup);
  const list=(heading,rows,empty)=>'<section class="field-block"><h3>'+heading+'</h3>'+(rows.length?rows.map(fieldCard).join(''):'<p class="empty">'+empty+'</p>')+'</section>';
  $('deskList').innerHTML='<label class="field">Gruba göre filtrele<select id="fieldGroupFilter"><option value="">Tüm gruplar</option>'+ids.map(x=>'<option value="'+esc(x)+'">'+esc(x)+'</option>').join('')+'</select></label>'+
    '<section class="field-block"><h3>Program uyarıları</h3>'+(conflicts.length?conflicts.map(({reason,a,b})=>'<article class="desk-entry"><div><strong class="desk-warning">'+esc(reason)+'</strong><span>'+esc(a.group+' · '+a.title+' / '+b.title)+'</span><span>'+esc([b.venue,b.source].filter(Boolean).join(' · '))+'</span></div></article>').join(''):'<p class="empty">Girilen program saatlerinde veya teyitli kapanışlarda çakışma yok.</p>')+'</section>'+
    list('Bilet ve opsiyon son tarihleri',scheduled,'Açık son tarih yok.')+
    list('Önceki günlerden açık saha kayıtları',follow,'Devreden olay veya talep yok.')+
    list('Seçili günün kayıtları',daily,'Program saati, servis fişi veya saha kaydı yok.');
  $('fieldGroupFilter').value=fieldGroup;
  $('fieldGroupFilter').onchange=e=>{fieldGroup=e.target.value;drawField();$('fieldGroupFilter').focus();};
}
async function readField(){
  const res=await fetch('/api/field',{cache:'no-store'}),body=await res.json();
  if(!res.ok)throw Error(body.error);
  fieldData=body;fieldReady=true;
}
async function reloadField(){
  if(fieldBusy)return;fieldBusy=true;$('deskError').textContent='';drawOperationsDesk();
  try{await readField();}catch(e){$('deskError').textContent=e.message||'Saha listesi okunamadı.';}
  finally{fieldBusy=false;drawOperationsDesk();}
}
function fieldFormMode(){
  const f=$('fieldForm').elements, type=f.type.value, visible=fieldLabels[type];
  const required=type==='program'?['group','start','end']:type==='closure'?visible:type==='meal'?visible.filter(x=>x!=='owner'):['incident','noshow'].includes(type)?visible:type==='request'?visible.filter(x=>x!=='source'):['group','start'];
  for(const label of $('fieldForm').querySelectorAll('[data-field-key]')){
    const key=label.dataset.fieldKey;
    label.hidden=!visible.includes(key);f[key].disabled=label.hidden;f[key].required=required.includes(key);
  }
  $('fieldStartLabel').textContent=['ticket','option'].includes(type)?'Son tarih (İstanbul)':'Tarih / saat (İstanbul)';
  $('fieldClosureNote').hidden=type!=='closure';
}
function openField(row){
  if(!fieldReady||fieldBusy)return;
  const form=$('fieldForm'),f=form.elements;form.reset();fieldEdit=row?.id||'';
  const day=selectedDate(), defaults=row||{start:day+'T09:00',end:day+'T10:00',type:'program',status:'open',group:fieldGroup};
  for(const [key,value] of Object.entries(defaults))if(f.namedItem(key))f.namedItem(key).value=value;
  const names=[...new Set([...(data.groups||[]).filter(g=>!g.sheetInactive).map(g=>g.name),...fieldData.records.map(r=>r.group)].filter(Boolean))].sort((a,b)=>a.localeCompare(b,'tr'));
  $('fieldGroupOptions').replaceChildren(...names.map(x=>Object.assign(document.createElement('option'),{value:x})));
  $('fieldTitle').textContent=row?'Saha kaydını düzenle':'Program / saha kaydı ekle';
  $('fieldError').textContent='';fieldFormMode();$('fieldDialog').showModal();
}
$('deskFieldAdd').onclick=()=>openField();
$('fieldForm').elements.type.onchange=e=>{if(e.target.value==='closure')$('fieldForm').elements.status.value='waiting';fieldFormMode();};
$('fieldCancel').onclick=()=>{if(!fieldBusy)$('fieldDialog').close();};
$('fieldDialog').addEventListener('cancel',e=>{if(fieldBusy)e.preventDefault();});
$('deskList').addEventListener('click',event=>{
  const edit=event.target.closest('[data-field-edit]'),print=event.target.closest('[data-field-print]');
  if(edit){const row=fieldData.records.find(r=>r.id===edit.dataset.fieldEdit);if(row)openField(row);}
  if(print){
    const row=fieldData.records.find(r=>r.id===print.dataset.fieldPrint&&r.type==='meal');
    if(!row)return;
    $('fieldSlipBody').innerHTML='<h3>'+esc(row.title)+'</h3><p>'+esc(row.venue+' · '+row.group+' · '+confirmFormat(row.start))+'</p>'+
    '<dl>'+[['Menü',row.menu],['Misafir',row.guests],['Ekip',row.crew],['Su',row.water]].map(([k,v])=>'<dt>'+k+'</dt><dd>'+esc(String(v))+'</dd>').join('')+'</dl>';
    $('fieldSlip').showModal();
  }
});
$('fieldSlipPrint').onclick=()=>window.print();
$('fieldForm').addEventListener('submit',async e=>{
  e.preventDefault();if(fieldBusy)return;
  const draft=fieldRecord({...Object.fromEntries(new FormData(e.target)),id:fieldEdit||crypto.randomUUID()});
  if(!draft){$('fieldError').textContent='Tarihleri ve zorunlu alanları kontrol et.';return;}
  fieldBusy=true;$('fieldSave').disabled=true;$('fieldError').textContent='';
  try{
    const res=await fetch('/api/field',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision:fieldData.revision,record:draft})});
    const result=await res.json();
    if(res.status===409){await readField();throw Error('Güncel liste yüklendi. Kaydı kontrol edip tekrar dene.');}
    if(!res.ok)throw Error(result.error);
    fieldData=result;$('fieldDialog').close();showToast('Saha kaydı kaydedildi.');
  }catch(err){$('fieldError').textContent=err.message||'Saha kaydı kaydedilemedi.';}
  finally{fieldBusy=false;$('fieldSave').disabled=false;drawOperationsDesk();}
});
