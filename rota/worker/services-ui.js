// "Maliyet ve satış" on the group page. Keeps its own draft and its own save button.
const svc={data:null,rows:[],removed:[],dirty:false,busy:false,group:null,base:'USD',filter:''};
const svcEl=(tag,props={},...kids)=>{const x=document.createElement(tag);for(const [k,v] of Object.entries(props)){if(k==='class')x.className=v;else if(k in x&&k!=='list')x[k]=v;else x.setAttribute(k,v);}x.append(...kids.flat(9).filter(k=>k!=null&&k!==false));return x;};
const svcCash=(minor,currency)=>new Intl.NumberFormat('tr-TR',{minimumFractionDigits:accDigits(currency),maximumFractionDigits:accDigits(currency)}).format(minor/10**accDigits(currency))+' '+currency;
const svcPlain=(n,d)=>(n/10**d).toFixed(d).replace('.',',');
const svcCount=n=>svcPlain(n,3).replace(/,?0+$/,'')||'0';
function svcMessage(text='',error=false){const m=$('svcMessage');m.textContent=text;m.className='message'+(error?' error':'');}
async function svcOpen(group){
  svc.group=group?.id||null;svc.data=null;svc.rows=[];svc.removed=[];svc.dirty=false;$('serviceArea').hidden=!group;if(!group)return;
  $('svcBody').replaceChildren();svcMessage('Maliyetler yükleniyor…');
  try{const data=await api('/api/group-services?group='+group.id);if(svc.group!==group.id)return;svcTake(data);svcMessage();}
  catch(error){if(svc.group===group.id)svcMessage(error.message,true);}
}
const svcTake=data=>{svc.data=data;svc.rows=data.rows.map(r=>({...r}));svc.removed=[];svc.dirty=false;svcDraw();};
function svcTouch(row){if(row)row.changed=true;svc.dirty=true;svcFoot();svcMessage('Kaydedilmemiş değişiklik var');}
// Price or quantity as typed; a wrong value stays on screen and blocks saving.
function svcNumber(row,key,digits,label,locked,min=0){
  const input=svcEl('input',{inputMode:'decimal',value:row.bad?.[key]??(row[key]||key==='qty'?key==='qty'?svcCount(row[key]):svcPlain(row[key],digits()):''),placeholder:key==='qty'?'':'0,00',disabled:locked,'aria-label':label});
  input.oninput=()=>{const n=input.value.trim()===''&&min===0?0:accParse(input.value,digits(),min);row.bad={...row.bad};if(n===null){row.bad[key]=input.value;input.setAttribute('aria-invalid','true');}else{delete row.bad[key];row[key]=n;input.removeAttribute('aria-invalid');}svcTouch(row);svcLine(row);};
  if(row.bad?.[key]!==undefined)input.setAttribute('aria-invalid','true');return input;
}
const svcSelectBox=(row,key,items,label,locked,redraw)=>{const s=svcEl('select',{disabled:locked,'aria-label':label},Object.entries(items).map(([k,v])=>new Option(v,k)));s.value=row[key];s.onchange=()=>{row[key]=s.value;svcTouch(row);redraw?svcDraw():svcLine(row);};return s;};
const svcText=(row,key,label,locked,extra={})=>{const i=svcEl('input',{value:row[key]||'','aria-label':label,placeholder:label,maxLength:180,disabled:locked,...extra});i.oninput=()=>{row[key]=i.value;svcTouch(row);};return i;};
function svcLine(row){
  const node=row.node;if(!node)return;const t=svcTotals(row,svc.data.group.pax);
  node.querySelector('[data-cost]').textContent=t.cost?svcCash(t.cost,row.costCurrency):'—';node.querySelector('[data-sale]').textContent=t.sale?svcCash(t.sale,row.saleCurrency):'—';
}
function svcCard(row,plan){
  const costLock=!!row.costInvoice,saleLock=!!row.saleInvoice,both=costLock||saleLock,money=Object.fromEntries(accCurrencies.map(c=>[c,c])),noCost=['package','commission'].includes(row.kind);
  const want=row.sourceKey?plan.get(row.sourceKey):null,qty=row.basis==='unit'?svcNumber(row,'qty',()=>3,'Miktar',both,1):svcEl('span',{class:'svc-auto'},row.basis==='person'?svc.data.group.pax+' kişi':'1 grup');
  const tags=[row.costInvoice&&svcEl('a',{class:'svc-tag',href:'/muhasebe?sekme=bills&grup='+svc.group},'Maliyet · '+row.costInvoice.no),row.saleInvoice&&svcEl('a',{class:'svc-tag',href:'/muhasebe?sekme=sales&grup='+svc.group},'Satış · '+row.saleInvoice.no),
    row.sourceKey&&!want&&svcEl('span',{class:'svc-tag warn'},'Artık planda yok'),
    want&&row.basis==='unit'&&want.basis==='unit'&&want.qty!==row.qty&&svcEl('button',{type:'button',class:'svc-tag warn',disabled:both,onclick:()=>{row.qty=want.qty;if(row.bad)delete row.bad.qty;svcTouch(row);svcDraw();}},'Planda '+svcCount(want.qty)+' · güncelle')];
  const node=svcEl('article',{class:'svc-row'+(svcLive(row)?'':' off')},
    svcEl('div',{class:'svc-cell'},svcSelectBox(row,'kind',svcKinds,'Tür',both,true),svcText(row,'date','Tarih',false,{type:'date'})),
    svcEl('div',{class:'svc-cell'},svcText(row,'name','Hizmet adı',false),noCost&&row.kind==='package'?null:svcText(row,'supplier',row.kind==='commission'?'Mağaza':'Tedarikçi',costLock)),
    svcEl('div',{class:'svc-cell'},svcSelectBox(row,'basis',svcBases,'Hesap',both,true),qty),
    svcEl('div',{class:'svc-cell'},noCost?row.kind==='commission'?[svcEl('div',{class:'svc-pair'},svcNumber(row,'turnover',()=>accDigits(row.saleCurrency),'Mağaza cirosu',false),svcEl('span',{class:'svc-auto'},row.saleCurrency)),svcEl('small',{},'Ciro (bilgi)')]:svcEl('small',{},'Maliyet hizmet satırlarından gelir'):svcEl('div',{class:'svc-pair'},svcNumber(row,'cost',()=>accDigits(row.costCurrency),'Birim maliyet',costLock),svcSelectBox(row,'costCurrency',money,'Maliyet para birimi',costLock)),svcEl('b',{'data-cost':'',hidden:noCost})),
    svcEl('div',{class:'svc-cell'},svcEl('div',{class:'svc-pair'},svcNumber(row,'sale',()=>accDigits(row.saleCurrency),row.kind==='commission'?'Birim komisyon':'Birim satış',saleLock),svcSelectBox(row,'saleCurrency',money,'Satış para birimi',saleLock)),svcEl('b',{'data-sale':''})),
    svcEl('div',{class:'svc-cell'},svcSelectBox(row,'status',svcStates,'Durum',false,true),noCost?null:svcEl('label',{class:'svc-check'},svcEl('input',{type:'checkbox',checked:row.guidePaid,onchange:e=>{row.guidePaid=e.target.checked;if(row.guidePaid&&!row.guide)row.guide=String(svc.data.group.guides).split(',')[0].trim();svcTouch(row);svcDraw();}}),'Rehber öder'),row.guidePaid?svcText(row,'guide','Ödeyecek rehber',false):null),
    svcEl('div',{class:'svc-cell svc-last'},svcText(row,'note','Not',false,{maxLength:300}),svcEl('button',{type:'button',class:'btn danger',disabled:both,'aria-label':'Satırı sil: '+(row.name||'adsız'),onclick:()=>{svc.rows=svc.rows.filter(r=>r!==row);if(row.id)svc.removed.push({id:row.id,rev:row.rev});svcTouch();svcDraw();}},'Sil')),
    tags.some(Boolean)?svcEl('div',{class:'svc-tags'},tags):null);
  row.node=node;svcLine(row);return node;
}
function svcFoot(){
  const g=svc.data.group,live=svc.rows,s=svcSummary(live,g.pax,svc.data.rates,g.arrival,svc.base),raw=part=>{const m=new Map();for(const r of live){const t=svcTotals(r,g.pax),v=part==='cost'?t.cost:t.sale,c=part==='cost'?r.costCurrency:r.saleCurrency;if(v)m.set(c,(m.get(c)||0)+v);}return [...m].map(([c,v])=>svcCash(v,c)).join(' · ')||'—';};
  const kpi=(t,v,sub,cls='')=>svcEl('div',{},svcEl('span',{},t),svcEl('b',{class:cls},v),svcEl('small',{},sub)),base=v=>svcCash(v,svc.base);
  $('svcTotals').replaceChildren(kpi('Toplam maliyet',base(s.cost),raw('cost')),kpi('Satış + komisyon',base(s.sale+s.commission),raw('sale')),kpi('Beklenen kâr',base(s.profit),g.pax?'Kişi başı '+base(Math.round(s.profit/g.pax)):'',s.profit<0?'svc-neg':'svc-pos'));
  $('svcMissing').hidden=!s.missing;$('svcMissing').textContent=s.missing+' tutarın kuru yok, toplamlara girmedi. Muhasebe › Kurlar bölümünden kur ekle.';
  const adv=svcAdvance(live,g.pax);$('svcAdvance').hidden=!adv.length;$('svcAdvance').textContent='Rehber avansı: '+adv.map(a=>a.guide+' '+svcCash(a.minor,a.currency)).join(' · ');
  $('svcSave').disabled=!svc.dirty||svc.busy;
}
function svcDraw(){
  const plan=new Map(svcFromPlan(svc.data.group,svc.data.contracts).map(r=>[r.sourceKey,r])),order=Object.keys(svcKinds),used=order.filter(k=>svc.rows.some(r=>r.kind===k));
  if(svc.filter&&!used.includes(svc.filter))svc.filter='';
  $('svcFilter').replaceChildren(...(used.length>1?['',...used]:[]).map(k=>svcEl('button',{type:'button',class:'btn'+(k===svc.filter?' active':''),'aria-pressed':String(k===svc.filter),onclick:()=>{svc.filter=k;svcDraw();}},k?svcKinds[k]+' '+svc.rows.filter(r=>r.kind===k).length:'Tümü '+svc.rows.length)));
  const fresh=[...plan.keys()].filter(k=>!svc.rows.some(r=>r.sourceKey===k)).length;$('svcPlan').textContent='Plandan getir'+(fresh?' ('+fresh+')':'');$('svcPlan').disabled=!fresh;
  const rows=svc.rows.filter(r=>!svc.filter||r.kind===svc.filter).map((r,i)=>[r,i]).sort((a,b)=>order.indexOf(a[0].kind)-order.indexOf(b[0].kind)||(a[0].date||'9').localeCompare(b[0].date||'9')||a[1]-b[1]).map(x=>x[0]);
  $('svcBody').replaceChildren(...(rows.length?[svcEl('div',{class:'svc-head','aria-hidden':'true'},['Tür / tarih','Hizmet / tedarikçi','Hesap / miktar','Birim maliyet','Birim satış','Durum','Not'].map(t=>svcEl('span',{},t))),...rows.map(r=>svcCard(r,plan))]:[svcEl('div',{class:'ops-empty'},fresh?'“Plandan getir” oteller, restoranlar, turlar ve rehberler için satırları açar. Kontratta fiyat varsa kendiliğinden gelir.':'Henüz satır yok. “Satır ekle” ile başlayabilirsin.')]));
  svcFoot();
}
function svcAdd(kind='other'){
  const g=svc.data.group;svc.rows.push({kind,name:kind==='package'?'Tur paketi':'',supplier:'',date:g.arrival||'',basis:kind==='package'?'person':'group',qty:1000,cost:0,costCurrency:svc.base,sale:0,saleCurrency:svc.base,turnover:0,guidePaid:false,guide:'',status:'planned',note:'',sourceKey:'',changed:true});
  svc.filter='';svcTouch();svcDraw();const node=svc.rows.at(-1).node;node.scrollIntoView({block:'center'});node.querySelector('[aria-label="Hizmet adı"]').focus();
}
async function svcSaveAll(){
  if(!svc.dirty||svc.busy)return false;
  const bad=svc.rows.find(r=>!r.name.trim()||Object.keys(r.bad||{}).length);
  if(bad){svc.filter='';svcDraw();bad.node.scrollIntoView({block:'center'});svcMessage(!bad.name.trim()?'Hizmet adı boş olan satır var.':bad.name+': tutarı 1250,50 gibi yaz.',true);return false;}
  svc.busy=true;svcFoot();svcMessage('Kaydediliyor…');const id=svc.group;
  try{
    const save=svc.rows.filter(r=>r.changed||!r.id).map(({node,bad,changed,costInvoice,saleInvoice,priced,...r})=>r);
    const data=await api('/api/group-services?group='+id,{method:'POST',body:JSON.stringify({save,remove:svc.removed})});
    svc.busy=false;if(svc.group===id){svcTake(data);svcMessage('Maliyet ve satış kaydedildi');}return true;
  }catch(error){svc.busy=false;if(svc.group===id){svcFoot();svcMessage(error.message,true);}return false;}
}
function svcExcel(){
  const g=svc.data.group,num=(v,c)=>v/10**accDigits(c),adv=svcAdvance(svc.rows,g.pax);
  const sheets=[['Maliyet ve satış',[['Tür','Tarih','Hizmet','Tedarikçi','Hesap','Miktar','Birim maliyet','Toplam maliyet','Maliyet para birimi','Birim satış','Toplam satış','Satış para birimi','Rehber öder','Durum','Not'],...svc.rows.map(r=>{const t=svcTotals(r,g.pax);return [svcKinds[r.kind],r.date,r.name,r.supplier,svcBases[r.basis],t.qty/1000,num(r.cost,r.costCurrency),num(t.cost,r.costCurrency),r.costCurrency,num(r.sale,r.saleCurrency),num(t.sale,r.saleCurrency),r.saleCurrency,r.guidePaid?r.guide||'Evet':'',svcStates[r.status],r.note];})]]];
  if(adv.length)sheets.push(['Rehber avansı',[['Rehber','Tarih','Hizmet','Tutar','Para birimi'],...adv.flatMap(a=>[...a.rows.map(r=>[a.guide,r.date,r.name,num(r.minor,a.currency),a.currency]),[a.guide,'','TOPLAM',num(a.minor,a.currency),a.currency]])]]);
  const url=URL.createObjectURL(tiSimpleWorkbook(sheets)),a=svcEl('a',{href:url,download:'rota-maliyet-'+svcFold(g.name).replace(/[^a-z0-9]+/g,'-')+'.xlsx'});a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);
}
$('svcPlan').onclick=async()=>{
  if(!svc.data)return;if(dirty||planDirty)return svcMessage('Önce grubu ve planı kaydet; satırlar kayıtlı plandan gelir.',true);
  // The plan or pax may have been saved since this section loaded.
  try{const data=await api('/api/group-services?group='+svc.group);svc.data={...svc.data,group:data.group,contracts:data.contracts,rates:data.rates};}catch(error){return svcMessage(error.message,true);}
  const fresh=svcFromPlan(svc.data.group,svc.data.contracts).filter(r=>!svc.rows.some(x=>x.sourceKey===r.sourceKey));if(!fresh.length){svcDraw();return svcMessage('Plandaki her hizmetin satırı var.');}
  svc.rows.push(...fresh.map(r=>({...r,changed:true})));svcTouch();svcDraw();svcMessage(fresh.length+' satır eklendi, '+fresh.filter(r=>r.priced).length+' tanesinin fiyatı kontrattan geldi. Kontrol edip kaydet.');
};
$('svcAdd').onclick=()=>svc.data&&svcAdd();$('svcPackage').onclick=()=>svc.data&&svcAdd('package');$('svcSave').onclick=svcSaveAll;$('svcExcel').onclick=()=>svc.data&&svcExcel();
$('svcBase').onchange=e=>{svc.base=e.target.value;if(svc.data)svcFoot();};
$('svcInvoice').onclick=async()=>{if(!svc.data)return;if(svc.dirty&&!await svcSaveAll())return;if((dirty||planDirty)&&!await askConfirm('Kaydedilmemiş değişiklikler','Grup veya plan değişikliklerin kaybolacak.','Devam et'))return;dirty=false;planDirty=false;location.assign('/muhasebe?sekme=reports&rapor=unbilled&grup='+svc.group);};
window.addEventListener('beforeunload',event=>{if(svc.dirty&&!$('formPage').hidden){event.preventDefault();event.returnValue='';}});
// Pax, rooms or the plan were saved: recalculate, and keep any unsaved cost rows.
async function svcGroupChanged(){
  if(!svc.data)return;const id=svc.group;
  try{const data=await api('/api/group-services?group='+id);if(svc.group!==id)return;if(svc.dirty){svc.data={...svc.data,group:data.group,contracts:data.contracts,rates:data.rates};svcDraw();}else svcTake(data);}catch{}
}
