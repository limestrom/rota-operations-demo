const fleetPage = (() => {
  const state={view:'today',date:'',monthKey:'',search:'',todayFilter:'all',schedKind:'Tümü',groupScope:'active'};
  let TODAY='',JOBS=[],VEHICLES=[],book=null,loading=false,submitting=false,error='',transferError='',focusReturn=null;
  const root=$('fleet'),modal=$('fleetModal');
  const DAY_SHORT=['Paz','Pzt','Sal','Çar','Per','Cum','Cmt'];
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const pad2=n=>String(n).padStart(2,'0'),fmtShort=s=>s?s.slice(8,10)+'.'+s.slice(5,7):'—';
  const diffDays=(a,b)=>(transferDay(b)-transferDay(a))/1440+1,overlaps=(a,b,c,d)=>a<=d&&c<=b;
  const isServiceKind=k=>['Bakım','İzin','Muayene'].includes(k);
  const plateKey=v=>String(v||'').toLocaleUpperCase('tr-TR').replace(/[ .-]+/g,'');
  const safePlate=v=>String(v||'').replace(/[^\p{L}\p{N} .-]/gu,'').trim().slice(0,80);
  const getVeh=p=>p?VEHICLES.find(v=>plateKey(v.plate)===plateKey(p)):null;
  const isUnassigned=j=>!j.plate&&!j.supplier&&!isServiceKind(j.kind);
  const programOf=(j,d)=>(j.group?.operationalPlan?.days||[]).filter(x=>x.date===d).map(x=>x.title||x.location).filter(Boolean).join(' · ')||(j.group?.route||[]).filter(x=>x.from&&x.to&&x.from<=d&&x.to>=d).map(x=>[x.city,x.hotel].filter(Boolean).join(' · ')).join(' / ')||j.program;
  function getConflicts(j,p=j.plate){
    return p?JOBS.filter(o=>o.id!==j.id&&plateKey(o.plate)===plateKey(p)&&overlaps(j.start,j.end,o.start,o.end)&&!(j.group&&o.group&&(j.group.parentId||j.group.id)===(o.group.parentId||o.group.id))&&(!j.window||!o.window||j.window.start<o.window.end&&o.window.start<j.window.end)):[];
  }
  function getShortage(j,p=j.plate){const v=getVeh(p);return v?.cap!=null&&j.pax!=null&&j.pax>v.cap?{cap:v.cap,pax:j.pax}:null;}
  function jobIssues(j,p=j.plate){
    const out=[],v=getVeh(p),conf=getConflicts(j,p),sh=getShortage(j,p);
    if(isUnassigned({...j,plate:p}))out.push({type:'unassigned',text:'Araç atanmamış',cls:'miss'});
    if(conf.length)out.push({type:'conflict',text:'Olası çakışma · '+conf.map(o=>o.code!=='—'?o.code:o.kind).join(', '),cls:'err'});
    if(sh)out.push({type:'shortage',text:'Yetersiz koltuk · '+sh.pax+'/'+sh.cap,cls:'warn'});
    if(v?.status==='Servis dışı'&&!isServiceKind(j.kind))out.push({type:'oos',text:'Araç servis dışı',cls:'err'});
    return out;
  }
  function matchSearch(j){return rotaNorm([j.code,j.reqNo,j.agency,j.plate,j.supplier,j.driver,j.guide,j.program,j.route,j.kind,programOf(j,state.date)].join(' ')).includes(rotaNorm(state.search.trim()));}
  function setView(v){state.view=v;render();if(v==='groups')$('fleetViewRoot').querySelector('input')?.focus();}
  function setDate(d){if(transferDay(d)===null)return;state.date=d;state.monthKey=d.slice(0,7);render();}
  function shiftDate(delta){const d=transferDay(state.date);if(d!==null)setDate(new Date((d+delta*1440)*60000).toISOString().slice(0,10));}
  function setMonth(v){if(/^20\d\d-(0[1-9]|1[0-2])$/.test(v))setDate(TODAY.startsWith(v)?TODAY:v+'-01');}
  function setSearch(v){
    const old=$('mainSearch');const a=old?.selectionStart,b=old?.selectionEnd;state.search=v;render();
    const next=$('mainSearch');next?.focus();if(a!=null&&next)next.setSelectionRange(a,b??a);
  }
  function toggleMore(event){event.stopPropagation();$('moreMenu').classList.toggle('open');}
  function closeMore(){$('moreMenu').classList.remove('open');}
  function openTransfers(){closeMore();if(window.rotaNavigate)window.rotaNavigate('/transferler?gun='+state.date);else location.assign('/transferler?gun='+state.date);}
  function buildRows(){
    const vehicles=new Map((book?.vehicles||[]).map(v=>[plateKey(v.plate),v]));
    const groupsById=new Map(data.groups.map(g=>[g.id,g]));
    const groups=data.groups.filter(g=>!g.archived&&!g.archivedAt&&!g.sheetInactive&&transferDay(g.arrival)!==null&&transferDay(g.departure)!==null&&g.departure>=g.arrival)
      .map(g=>({id:'g-'+g.id,kind:'Grup',group:g,code:g.name,agency:g.agency||'',reqNo:g.reference||g.quoteRef||'',start:g.arrival,end:g.departure,time:'',program:'Günlük program belirtilmedi',route:'',plate:safePlate(g.vehicle),supplier:g.fleetAssignment?.supplier||'',driver:g.fleetAssignment?.driver||'',guide:g.guide||'',pax:g.pax??null,status:g.vehicle||g.fleetAssignment?.supplier?'Araç planlandı':'Atanmamış'}));
    const moves=transferReady?transferItems.filter(t=>t.status!=='cancelled').flatMap(t=>{
      const w=transferWindow(t);if(!w)return [];
      const g=groupsById.get(t.groupId),flight=g?.operationalPlan?.flights?.find(f=>f.flight===t.flight&&f.time===t.flightTime&&f.date===t.date);
      return [{id:'t-'+t.id,kind:'Transfer',transfer:t,window:w,code:t.groupName,reqNo:t.flight,agency:g?.agency||'',start:w.day,end:new Date(Math.max(w.start,w.end-1)*60000).toISOString().slice(0,10),time:w.time,program:(t.kind==='arrival'?'Geliş':'Dönüş')+' · '+t.flight,route:[t.from,t.to].join(' → '),plate:safePlate(t.vehicle),supplier:t.company||'',driver:t.driver||'',guide:t.contact||t.greeter||'',pax:t.pax??(flight?.pax>0?flight.pax:null),status:transferStates[t.status]||'Planlandı'}];
    }):[];
    JOBS=[...groups,...moves,...(book?.jobs||[]).filter(j=>j.status!=='İptal').map(j=>({...j,id:'f-'+j.id,key:j.id,code:j.code||'—',agency:'',reqNo:'',program:j.kind}))];
    for(const j of JOBS)if(j.plate&&!vehicles.has(plateKey(j.plate)))vehicles.set(plateKey(j.plate),{plate:j.plate,cap:null,driver:j.driver,type:'Atamalardan',status:'Kayıt dışı'});
    VEHICLES=[...vehicles.values()].sort((a,b)=>a.plate.localeCompare(b.plate,'tr'));
  }
  function render(){
    if(root.hidden)return;
    buildRows();
    root.querySelectorAll('[data-view]').forEach(b=>{const on=b.dataset.view===state.view;b.classList.toggle('active',on);b.setAttribute('aria-selected',String(on));});
    const info=$('fleetLoad');
    info.textContent=loading?'Araç kayıtları yükleniyor…':error||transferError||(!groupsReady?'Grup kayıtları yükleniyor…':'');
    if(!loading&&(error||transferError)){const b=document.createElement('button');b.type='button';b.className='btn-mini';b.textContent='Tekrar dene';b.onclick=reload;info.append(' ',b);}
    $('fleetViewRoot').innerHTML=!book||!groupsReady?'':state.view==='today'?renderToday():state.view==='schedule'?renderSchedule():renderGroups();
  }
  async function reload(){
    if(loading)return;loading=true;error='';transferError='';render();
    await Promise.all([fetch('/api/fleet',{cache:'no-store'}).then(async r=>{if(!r.ok)throw Error();book=await r.json();}).catch(()=>{error='Araç kayıtları alınamadı.'}),
      readTransferList().catch(()=>{transferError='Transfer listesi yenilenemedi; araç işleri ve grup atamaları ayrı gösteriliyor.';})]);
    loading=false;render();
  }
  function open(){
    const opening=!state.date;TODAY=currentIstanbulDay();
    if(opening){state.view=globalThis.rotaPrefs?.get('fleetView')||'today';state.date=selectedDate();state.monthKey=state.date.slice(0,7);reload();}else render();
  }
  function canLeave(){if(submitting)return false;if(modal.open&&modal.querySelector('form')?.dataset.dirty==='1'&&!window.confirm('Kaydedilmemiş araç değişiklikleri var. Yine de ayrılmak istiyor musun?'))return false;if(modal.open)modal.close();return true;}
  const input=(l,n,v='',type='text',extra='')=>`<label class="f-field">${l}<input class="control" name="${n}" type="${type}" value="${esc(v)}" ${extra}></label>`;
  const select=(l,n,choices,v='')=>`<label class="f-field">${l}<select class="control" name="${n}">${choices.map(x=>{const [k,label]=Array.isArray(x)?x:[x,x];return `<option value="${esc(k)}" ${k===v?'selected':''}>${esc(label)}</option>`}).join('')}</select></label>`;
  function panel(title,content,submit){
    if(submitting)return;
    if(!modal.open)focusReturn=document.activeElement;
    modal.innerHTML=`<div class="day-heading"><span>${esc(title)}</span><button type="button" class="btn-mini" data-fleet-close aria-label="Kapat">×</button></div>${content}`;
    modal.querySelector('[data-fleet-close]').onclick=()=>{if(canLeave())modal.close();};
    const form=modal.querySelector('form');if(form){form.oninput=()=>{form.dataset.dirty='1';};form.onsubmit=e=>{e.preventDefault();submit(form);};}
    if(!modal.open)modal.showModal();
  }
  modal.addEventListener('cancel',e=>{e.preventDefault();canLeave();});
  modal.addEventListener('close',()=>{if(focusReturn?.isConnected)focusReturn.focus();});
  root.addEventListener('keydown',e=>{if(e.target.matches('article[onclick]')&&['Enter',' '].includes(e.key)){e.preventDefault();e.target.click();}});
  root.addEventListener('click',e=>{if(!e.target.closest('.dd-wrap'))closeMore();});
  $('transferDialog').addEventListener('close',()=>{if(!root.hidden)render();});
  const formBody=(html,label='Kaydet')=>`<form class="f-grid">${html}<p class="f-field full" data-fleet-feedback role="alert"></p><div class="f-field full"><button class="btn-mini accent" type="submit">${label}</button></div></form>`;
  function plateField(v){return input('Araç / plaka','plate',v,'text','list="fleetPlates" maxlength="80"')+'<datalist id="fleetPlates">'+VEHICLES.map(x=>'<option value="'+esc(x.plate)+'">').join('')+'</datalist>';}
  async function write(form,payload){
    if(submitting)return;
    const feedback=form.querySelector('[data-fleet-feedback]'),button=form.querySelector('[type=submit]');submitting=true;button.disabled=true;feedback.textContent='Kaydediliyor…';
    try{
      const r=await fetch('/api/fleet',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...payload,revision:payload.action==='group'?data.revision:book.revision})});
      const out=await r.json();if(!r.ok)throw Error(out.error||'Kayıt tamamlanmadı.');
      if(payload.action==='group'){const i=data.groups.findIndex(g=>g.id===out.group.id);if(i>=0)data.groups[i]=out.group;data.revision=out.revision;}
      else book=out;
      form.dataset.dirty='0';modal.close();render();showToast('Araç operasyon kaydı güncellendi.');
    }catch(e){feedback.textContent=e.message||'Kayıt yapılamadı. Taslak açık kaldı.';}
    finally{submitting=false;button.disabled=false;}
  }
  function openAssignModal(id){
    if(!groupsReady||!book||submitting)return;
    const candidates=JOBS.filter(j=>j.group&&j.end>=TODAY);
    const selected=JOBS.find(j=>j.id===id);
    if(selected?.transfer){if(modal.open)modal.close();showTransferForm(selected.transfer);return;}
    if(selected&&!selected.group){openJob(selected);return;}
    if(selected?.group&&!candidates.includes(selected))candidates.unshift(selected);
    const j=selected||candidates.find(isUnassigned)||candidates[0];
    if(!j){panel('Gruba araç ata','<p>Yaklaşan veya sahada olan grup yok.</p>');return;}
    const fields=select('Grup','groupId',candidates.map(c=>[c.id,c.code+' · '+fmtShort(c.start)+'–'+fmtShort(c.end)]),j.id)+plateField(j.plate)+input('Şoför','driver',j.driver,'text','maxlength="100"')+input('Tedarikçi / cari','supplier',j.supplier,'text','maxlength="140"')+(selected?'<a class="btn-mini strong" href="/gruplar/'+selected.group.id+'">Grup dosyasını aç</a>':'')+'<p class="f-field full" data-fleet-check aria-live="polite"></p>';
    panel('Gruba araç ata',formBody(fields,'Atamayı kaydet'),form=>{
      const f=form.elements,cur=candidates.find(c=>c.id===f.groupId.value);if(!cur)return;
      const issues=jobIssues({...cur,supplier:f.supplier.value},safePlate(f.plate.value)).filter(x=>x.type!=='unassigned');
      if(issues.length&&!window.confirm(issues.map(x=>x.text).join('\n')+'\nYine de atansın mı?'))return;
      write(form,{action:'group',groupId:cur.group.id,plate:f.plate.value,driver:f.driver.value,supplier:f.supplier.value});
    });
    const f=modal.querySelector('form')?.elements;if(!f)return;
    const check=()=>{const row=candidates.find(c=>c.id===f.groupId.value);if(!row)return;const issues=jobIssues({...row,supplier:f.supplier.value},safePlate(f.plate.value));modal.querySelector('[data-fleet-check]').textContent=issues.map(x=>x.text).join(' · ')||'Seçili aralıkta görünen çakışma yok.';};
    f.groupId.onchange=()=>{const row=candidates.find(c=>c.id===f.groupId.value);f.plate.value=row.plate;f.driver.value=row.driver;f.supplier.value=row.supplier;check();};
    f.plate.oninput=check;f.plate.onchange=()=>{const v=getVeh(f.plate.value);if(v?.driver)f.driver.value=v.driver;check();};f.supplier.oninput=check;check();
  }
  function openJob(j,plate='',date=state.date){
    if(!book)return;const a=j||{kind:'Transfer',start:date,end:date,plate,driver:getVeh(plate)?.driver||''};
    const kinds=['Transfer','Liman','Ofis','Bakım','İzin','Muayene'];
    const content=select('İş türü','kind',kinds,a.kind)+input('Saat','time',a.time,'time')+input('Başlangıç','start',a.start,'date','required')+input('Bitiş','end',a.end,'date','required')+plateField(a.plate)+input('Şoför','driver',a.driver,'text','maxlength="100"')+input('Tedarikçi','supplier',a.supplier,'text','maxlength="140"')+input('Karşılayan / rehber','guide',a.guide,'text','maxlength="160"')+input('Grup kodu (isteğe bağlı)','code',a.code==='—'?'':a.code,'text','maxlength="140"')+input('PAX','pax',a.pax,'number','min="0" max="10000"')+input('Güzergâh / açıklama','route',a.route,'text','required maxlength="240"')+input('Not','note',a.note,'text','maxlength="500"')+(j?'<label class="f-field full"><span><input type="checkbox" name="cancelled" style="width:auto"> Bu işi iptal et</span></label>':'');
    panel(j?'İşi düzenle':'Yeni iş',formBody(content),form=>{
      const d=Object.fromEntries(new FormData(form));const candidate={...d,id:j?.id,pax:d.pax===''?null:Number(d.pax),cancelled:d.cancelled==='on'};
      if(d.end<d.start){form.querySelector('[data-fleet-feedback]').textContent='Bitiş tarihi başlangıçtan önce olamaz.';return;}
      const issues=jobIssues(candidate,safePlate(d.plate)).filter(x=>x.type!=='unassigned');
      if(!candidate.cancelled&&issues.length&&!window.confirm(issues.map(x=>x.text).join('\n')+'\nYine de kaydedilsin mi?'))return;
      write(form,{action:'job',job:{...candidate,id:j?.key}});
    });
  }
  function openNewJobModal(p='',d=state.date){openJob(null,p,d);}
  function openDetailModal(id){const j=JOBS.find(x=>x.id===id);if(!j)return;if(j.group||j.transfer)openAssignModal(id);else openJob(j);}
  function openFleetModal(){
    if(!book)return;
    panel('Araçlar',`<button class="btn-mini accent" type="button" data-register>+ Araç ekle</button><div class="day-cards">${VEHICLES.map((v,i)=>`<button type="button" class="entry-card" data-vehicle="${i}" style="text-align:left;color:inherit"><strong>${esc(v.plate)}</strong><span>${esc(v.type)} · ${v.cap==null?'Kapasite girilmedi':v.cap+' koltuk'} · ${esc(v.status)}</span></button>`).join('')||'<p>Henüz araç kaydı yok.</p>'}</div>`);
    modal.querySelector('[data-register]').onclick=()=>register();
    modal.querySelectorAll('[data-vehicle]').forEach(b=>{b.onclick=()=>register(VEHICLES[Number(b.dataset.vehicle)]);});
  }
  function register(v){
    panel(v?'Araç bilgileri':'Yeni araç',formBody(input('Plaka','plate',v?.plate,'text','required maxlength="80" '+(v?'readonly':''))+input('Kapasite','cap',v?.cap,'number','min="1" max="999"')+input('Araç tipi','type',v?.type==='Atamalardan'?'':v?.type,'text','maxlength="70"')+input('Şoför','driver',v?.driver,'text','maxlength="100"')+select('Durum','status',['Aktif','Servis dışı'],v?.status||'Aktif')),form=>{
      const d=Object.fromEntries(new FormData(form));write(form,{action:'vehicle',...d,cap:d.cap===''?null:Number(d.cap)});
    });
  }
  function exportMonth(){
    closeMore();const m=state.monthKey,rows=JOBS.filter(j=>j.start.slice(0,7)<=m&&j.end.slice(0,7)>=m).sort((a,b)=>a.start.localeCompare(b.start)||a.time.localeCompare(b.time));
    const bytes=tiSimpleWorkbook([['Araç Çizelgesi',[['Başlangıç','Bitiş','Saat','Tür','Grup','Plaka','Şoför','Tedarikçi','PAX','Durum','Güzergâh'],...rows.map(j=>[j.start,j.end,j.time,j.kind,j.code,j.plate,j.driver,j.supplier,j.pax??'',j.status,j.route])]]]);
    const u=URL.createObjectURL(bytes),a=document.createElement('a');a.href=u;a.download='Rota-Arac-'+m+'.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(u),5000);
  }
  /* FLEET_VIEWS */
  const api={state,get TODAY(){return TODAY;},open,canLeave,setView,setDate,setMonth,shiftDate,setSearch,render,openDetailModal,openAssignModal,openNewJobModal,openFleetModal,toggleMore,closeMore,exportMonth,openTransfers};
  globalThis.rotaFleet=api;
  if(typeof routeScope!=='undefined')routeScope.clean(()=>{if(globalThis.rotaFleet===api)delete globalThis.rotaFleet});
  return api;
})();
function fleetOpen(){fleetPage.open();}
function fleetCanLeave(){return fleetPage.canLeave();}
