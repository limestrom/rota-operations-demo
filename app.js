'use strict';
const m=globalThis.Rota;
const q=id=>document.getElementById(id);
const search=q('search'), status=q('status'), groupList=q('groups'), detail=q('detail'), notice=q('notice');
const dateFmt=new Intl.DateTimeFormat('tr-TR',{day:'numeric',month:'short',timeZone:'UTC'});
const dates=g=>[g.start,g.end].map(d=>dateFmt.format(new Date(d+'T00:00:00Z'))).join(' – ');
let selection=m.groups[0].id;
function node(tag, text, className){
  const el=document.createElement(tag);
  if(text!==undefined) el.textContent=text;
  if(className) el.className=className;
  return el;
}
function download(g){
  const url=URL.createObjectURL(new Blob([m.guideCsv(g)],{type:'text/csv;charset=utf-8'}));
  const a=node('a');a.href=url;a.download=g.id+'-rehber.csv';
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
  notice.textContent=g.id+' rehber dosyası CSV olarak hazırlandı.';
}
function show(g){
  detail.replaceChildren();
  if(!g){detail.append(node('p','Eşleşen grup yok. Filtreleri değiştirerek tekrar deneyin.','empty'));return;}
  const warnings=m.issues(g);
  const packet=node('article',undefined,'packet');packet.id='print-packet';
  const lead=node('div',undefined,'packet-lead');
  lead.append(node('span',g.id+' / '+dates(g),'packet-meta'),node('h3',g.route),node('p',g.pax+' misafir · '+(warnings.length?'Kontrol gerekli':'Dosya hazır')));
  packet.append(lead);
  const list=node('dl',undefined,'facts');
  for(const [key,label] of m.fields) {
    const row=node('div');row.append(node('dt',label),node('dd',g[key]||'Eksik',g[key]?'':'missing'));list.append(row);
  }
  packet.append(list);
  if(warnings.length){
    const warn=node('section',undefined,'warning');warn.append(node('h4','Göndermeden önce kontrol et'));
    const ul=node('ul');warnings.forEach(w=>ul.append(node('li',w)));warn.append(ul);packet.append(warn);
  }
  packet.append(node('p','Kurgusal portföy verisi. Operasyon için kullanılmaz.','print-label'));
  detail.append(packet);
  const actions=node('div',undefined,'actions');
  const csv=node('button','Rehber CSV indir','primary');csv.type='button';csv.addEventListener('click',()=>download(g));
  const print=node('button','Yazdır / PDF','secondary');print.type='button';print.addEventListener('click',()=>window.print());
  actions.append(csv,print);detail.append(actions);
}
function render(focusId){
  const list=m.filter(search.value,status.value), counts=m.metrics(list);
  for(const [key,id] of Object.entries({groups:'groupCount',pax:'paxCount',ready:'readyCount',review:'reviewCount'})) q(id).textContent=counts[key];
  if(!list.some(g=>g.id===selection)) selection=list[0]?.id;
  groupList.replaceChildren();
  if(!list.length) groupList.append(node('p','Grup bulunamadı.','empty'));
  for(const g of list){
    const button=node('button',undefined,'group');button.type='button';button.setAttribute('aria-pressed',String(selection===g.id));
    const issue=m.issues(g).length>0;
    const head=node('span',undefined,'group-head');head.append(node('b',g.id),node('span',issue?'Kontrol':'Hazır',issue?'pill review':'pill'));
    button.append(head,node('strong',g.route),node('span',dates(g)+' · '+g.pax+' misafir','group-meta'));
    button.addEventListener('click',()=>{selection=g.id;notice.textContent='';render(g.id);});
    groupList.append(button);if(g.id===focusId) button.focus();
  }
  show(list.find(g=>g.id===selection));
}
search.addEventListener('input',()=>{notice.textContent='';render();});
status.addEventListener('change',()=>{notice.textContent='';render();});
search.form.addEventListener('submit',e=>e.preventDefault());
render();
