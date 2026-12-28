'use strict';
(()=>{
 const G=globalThis.Rota.groups, names={tr:'Türkçe',en:'English',es:'Español',pt:'Português',ja:'日本語','zh-Hans':'简体中文',fr:'Français',de:'Deutsch'};
 const ent=(tag,txt,cls)=>{const x=document.createElement(tag);if(txt!=null)x.textContent=txt;if(cls)x.className=cls;return x};
 const save=(k,v)=>{try{localStorage.setItem('rota-demo:'+k,v)}catch{}};
 const read=k=>{try{return localStorage.getItem('rota-demo:'+k)}catch{return null}};
 let lang=read('language'),theme=read('theme')==='dark'?'dark':'light';
 if(!Object.hasOwn(names,lang))lang='tr';
 const tt=k=>demoTexts[k]?.[Object.keys(names).indexOf(lang)-1]??k;
 const root=document.querySelector('#demoViews'),links=[...document.querySelectorAll('[data-panel]')],folder=document.querySelector('#demoGroups');
 const date=x=>new Intl.DateTimeFormat(lang,{dateStyle:'medium',timeZone:'UTC'}).format(new Date(x+'T00:00:00Z'));
 const projection=G.map((g,i)=>({g,kind:i===0||i===3?'balon':i===4?'chios':'',count:[12,0,0,16,6,0][i]}));
 const regionTitle='Bölge Girişleri ve Opsiyonel Turlar';
 const category={home:'Operasyon özeti',regions:regionTitle,transfers:'Transferler',fleet:'Araç',contracts:'Kontratlar',settings:'Ayarlar'};
 const state={regions:'all',day:0,direction:'Geliş',contract:'Restoranlar'};
 function button(k,active,action){const e=ent('button',tt(k));e.type='button';e.setAttribute('aria-pressed',String(active));e.onclick=action;return e}
 function table(head,rows){
  const box=ent('div',null,'demo-table-wrap'),t=ent('table'),h=t.createTHead().insertRow();
  for(const k of head){const th=ent('th',tt(k));th.scope='col';h.append(th)}
  const b=t.createTBody();
  for(const row of rows){const tr=b.insertRow();for(const cell of row)tr.insertCell().textContent=String(cell)}
  box.append(t);return box;
 }
 function cards(items){const box=ent('div',null,'demo-cards');items.forEach(([title,data],i)=>{const a=ent('article',null,['demo-card-turquoise','demo-card-purple','demo-card-orange'][i%3]);a.append(ent('h3',tt(title)),ent('p',data));box.append(a)});return box}
 function render(){
  document.documentElement.dataset.demoTheme=theme;
  for(const el of document.querySelectorAll('[data-copy]')){el.textContent=tt(el.dataset.copy);el.lang=lang}
  const panel=links.some(a=>a.hash===location.hash)?location.hash.slice(1):'home';
  for(const a of links){if(a.dataset.panel===panel)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')}
  root.replaceChildren();folder.hidden=!['home','groups'].includes(panel);
  if(panel==='groups')return;
  const view=ent('section',null,'panel demo-view');root.append(view);const h=ent('h2',tt(category[panel]));h.lang=lang;view.append(h);
  const bar=ent('div',null,'demo-bar');
  if(panel==='home')view.append(cards([['Gruplar',String(G.length)],['Yolcu sayısı',String(G.reduce((n,g)=>n+g.pax,0))],['Hazır',String(G.filter(g=>!Rota.issues(g).length).length)]]));
  if(panel==='regions'){
   for(const [key,text] of [['all','Tümü'],['balon','Sadece Balon'],['chios','Sadece Chios']])bar.append(button(text,state.regions===key,()=>{state.regions=key;state.day=0;render()}));
   const grid=ent('div',null,'demo-calendar');grid.setAttribute('aria-label',tt('Takvim'));
   const visible=projection.filter(({kind})=>state.regions==='all'||state.regions===kind);
   for(let day=1;day<=28;day++){const b=button(String(day),state.day===day,()=>{state.day=state.day===day?0:day;render()});if(visible.some(({g})=>+g.start.slice(-2)===day))b.dataset.entry='';grid.append(b)}
   view.append(bar,grid,table(['Takvim','Grup','Bölge Girişi','Restoranlar','Yolcu sayısı'],visible.filter(({g})=>!state.day||+g.start.slice(-2)===state.day).map(({g,kind,count})=>[date(g.start),g.id,g.route,g.restaurant||'—',kind?(kind==='balon'?'🎈 ':'⛴ ')+count:g.pax])));
  }
  if(panel==='transfers'){
   for(const k of ['Geliş','Dönüş'])bar.append(button(k,state.direction===k,()=>{state.direction=k;render()}));
   const arrival=state.direction==='Geliş';
   view.append(bar,table(['Grup','Takvim','Uçuş kodu','Uçuş saati','Sorumlu','Yolcu sayısı'],G.map((g,i)=>[g.id,date(arrival?g.start:g.end),'DEMO-'+(arrival?'A':'D')+(i+1),arrival?'09:30':'17:45',g.guide,g.pax])));
  }
  if(panel==='fleet')view.append(table(['Grup','Araç','Yolcu sayısı','Çakışma'],G.map(g=>[g.id,g.vehicle,g.pax,G.filter(other=>other!==g&&other.vehicle===g.vehicle&&Rota.overlap(g,other)).map(x=>x.id).join(', ')||'—'])));
  if(panel==='contracts'){
   for(const k of ['Restoranlar','Oteller'])bar.append(button(k,state.contract===k,()=>{state.contract=k;render()}));
   const hotel=state.contract==='Oteller';view.append(bar,table([state.contract,'Para birimi','Kişi başı fiyat'],G.flatMap((g,i)=>g[hotel?'hotel':'restaurant']?[[g[hotel?'hotel':'restaurant'],'EUR',hotel?52+i*3:18+i*2]]:[])));
  }
  if(panel==='settings'){
   view.append(ent('h3',tt('Görünüm')));
   for(const [key,items,current,change] of [
    ['Site dili',Object.entries(names),lang,v=>{lang=v;save('language',v)}],
    ['Tema',[['light',tt('Açık tema')],['dark',tt('Koyu tema')]],theme,v=>{theme=v;save('theme',v)}]
   ]){
    const label=ent('label',null,'demo-settings-row'),select=ent('select');label.append(ent('strong',tt(key)),select);
    for(const [value,name] of items)select.append(new Option(name,value,false,value===current));
    select.onchange=()=>{change(select.value);render();root.querySelectorAll('select')[key==='Site dili'?0:1]?.focus()};view.append(label);
   }
   view.append(ent('h3',tt('Veri Yönetimi')),ent('p','Bu portföy demosunda canlı kaynak veya içe aktarma yok. Kurgusal rehber dosyalarını Gruplar’dan indirebilirsin.'));
  }
 }
 window.addEventListener('hashchange',render);render();
})();
