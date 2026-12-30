    function rsArtTheme(mode) {
      const dark = mode === 'dark';
      const bg = dark ? '#0E1014' : '#F3F1EC';
      const surf = dark ? '#161A23' : '#FFFFFF';
      const elev = dark ? '#1F2430' : '#EFECE5';
      const bd = dark ? '#2D3342' : '#DDD8CE';
      const tx = dark ? '#F2ECE1' : '#1C1A17';
      return `<svg viewBox="0 0 220 96" fill="none" aria-hidden="true">
        <rect width="220" height="96" fill="${bg}"/>
        <rect x="44" y="8" width="132" height="12" rx="6" fill="${surf}" stroke="${bd}"/>
        <rect x="134" y="10.5" width="24" height="7" rx="3.5" fill="#D9823B" opacity=".55"/>
        <rect x="10" y="27" width="46" height="60" rx="6" fill="${surf}" stroke="${bd}"/>
        <rect x="15" y="34" width="36" height="8" rx="3" fill="#14B8A6" opacity=".45"/>
        <rect x="15" y="46" width="30" height="5" rx="2" fill="#8B5CF6" opacity=".45"/>
        <rect x="15" y="55" width="34" height="5" rx="2" fill="#F59E0B" opacity=".45"/>
        <rect x="15" y="64" width="26" height="5" rx="2" fill="${elev}"/>
        <rect x="62" y="27" width="148" height="26" rx="6" fill="${surf}" stroke="${bd}"/>
        <rect x="69" y="33" width="44" height="14" rx="3.5" fill="#14B8A6" opacity=".45"/>
        <rect x="118" y="33" width="41" height="14" rx="3.5" fill="#8B5CF6" opacity=".42"/>
        <rect x="164" y="33" width="39" height="14" rx="3.5" fill="#F97316" opacity=".44"/>
        <rect x="62" y="58" width="148" height="29" rx="6" fill="${surf}" stroke="${bd}"/>
        <rect x="70" y="65" width="70" height="5" rx="2" fill="${tx}" opacity=".75"/>
        <rect x="70" y="75" width="128" height="5" rx="2" fill="${elev}"/>
      </svg>`;
    }

    function rsArtDoc(kind, lang) {
      const titles = {
        cover: { TR:'REHBER KAPAĞI', EN:'GUIDE COVER', ES:'PORTADA GUÍA' },
        welcome: { TR:'HOŞ GELDİNİZ', EN:'WELCOME LETTER', ES:'BIENVENIDOS' },
        rooming: { TR:'ODA LİSTESİ', EN:'ROOMING LIST', ES:'LISTA DE HAB.' }
      };
      const t = titles[kind][lang] || titles[kind].TR;
      if (kind === 'cover') return `<svg viewBox="0 0 150 116" fill="none" aria-hidden="true">
        <defs><linearGradient id="gDocCov" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#0F766E"/><stop offset="100%" stop-color="#059669"/></linearGradient></defs>
        <rect width="150" height="116" fill="#FAF8F3"/>
        <rect width="150" height="28" fill="url(#gDocCov)"/>
        <rect x="10" y="9" width="12" height="10" rx="2.5" fill="#F59E0B"/>
        <text x="27" y="17" fill="#FFFFFF" font-size="8" font-weight="700">${t}</text>
        <rect x="122" y="8" width="19" height="12" rx="3" fill="rgba(255,255,255,.22)"/>
        <text x="126" y="16.5" fill="#FFFFFF" font-size="7.2" font-weight="700">${lang}</text>
        <text x="12" y="45" fill="#1C1A17" font-size="11" font-weight="700">DEMO-101</text>
        <text x="12" y="57" fill="#57524A" font-size="7.5">06.01 – 12.01.2027 · 28 PAX</text>
        <rect x="12" y="65" width="126" height="1" fill="#E3DDD2"/>
        <circle cx="18" cy="78" r="3.5" fill="#0D9488"/><rect x="27" y="75.5" width="76" height="4.5" rx="2" fill="#C9E7E1"/>
        <circle cx="18" cy="91" r="3.5" fill="#7C3AED"/><rect x="27" y="88.5" width="92" height="4.5" rx="2" fill="#DDD2FA"/>
        <circle cx="18" cy="104" r="3.5" fill="#EA580C"/><rect x="27" y="101.5" width="64" height="4.5" rx="2" fill="#FADAC5"/>
      </svg>`;
      if (kind === 'welcome') return `<svg viewBox="0 0 150 116" fill="none" aria-hidden="true">
        <defs><linearGradient id="gDocWel" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#D97706"/><stop offset="100%" stop-color="#EA580C"/></linearGradient></defs>
        <rect width="150" height="116" fill="#FAF8F3"/>
        <rect width="150" height="7" fill="url(#gDocWel)"/>
        <text x="12" y="25" fill="#7A3306" font-size="9.5" font-weight="700">${t}</text>
        <rect x="122" y="15" width="19" height="12" rx="3" fill="#FEF0D9"/>
        <text x="126" y="23.5" fill="#7A3306" font-size="7.2" font-weight="700">${lang}</text>
        <rect x="12" y="34" width="124" height="4.5" rx="2" fill="#E6D5C0"/>
        <rect x="12" y="43" width="114" height="4.5" rx="2" fill="#ECE4D8"/>
        <rect x="12" y="52" width="120" height="4.5" rx="2" fill="#ECE4D8"/>
        <rect x="12" y="64" width="126" height="28" rx="6" fill="#FEF3E2" stroke="#F3B474"/>
        <text x="18" y="76" fill="#7A3306" font-size="7.2" font-weight="700">Örnek Rehber 1 · Buluşma 08:30</text>
        <rect x="18" y="82" width="84" height="4" rx="2" fill="#E6BE94"/>
        <rect x="94" y="101" width="44" height="5" rx="2.5" fill="url(#gDocWel)"/>
      </svg>`;
      return `<svg viewBox="0 0 150 116" fill="none" aria-hidden="true">
        <defs><linearGradient id="gDocRm" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#6D28D9"/><stop offset="100%" stop-color="#4F46E5"/></linearGradient></defs>
        <rect width="150" height="116" fill="#FAF8F3"/>
        <text x="12" y="17" fill="#3B1E8C" font-size="8.5" font-weight="700">${t} · DEMO-101</text>
        <rect x="122" y="8" width="19" height="12" rx="3" fill="#ECE6FF"/>
        <text x="126" y="16.5" fill="#3B1E8C" font-size="7.2" font-weight="700">${lang}</text>
        <rect x="10" y="24" width="130" height="14" rx="3.5" fill="url(#gDocRm)"/>
        <text x="16" y="33.5" fill="#FFFFFF" font-size="7" font-weight="600">Oda   Misafir               Tip</text>
        <rect x="10" y="42" width="130" height="14" rx="2.5" fill="#F2EEFF"/>
        <text x="16" y="51" fill="#1C1A17" font-size="7">101   Örnek Yolcu 1-2     DBL</text>
        <rect x="10" y="59" width="130" height="14" rx="2.5" fill="#FFFFFF" stroke="#E0D8FA"/>
        <text x="16" y="68" fill="#1C1A17" font-size="7">102   Örnek Yolcu 3       SGL</text>
        <rect x="10" y="76" width="130" height="14" rx="2.5" fill="#F2EEFF"/>
        <text x="16" y="85" fill="#1C1A17" font-size="7">103   Örnek Yolcu 4-5     TWN</text>
        <rect x="10" y="95" width="130" height="13" rx="3.5" fill="#DCF6F1" stroke="#5CCBB9"/>
        <text x="16" y="104" fill="#0B5248" font-size="7" font-weight="700">Toplam: 12 Oda · 28 PAX</text>
      </svg>`;
    }

const rsPrefs=globalThis.rotaPrefs;
if(rsPrefs){
  const search=$('rsSettingsSearch'),results=$('rsSettingsMatches'),summary=$('rsSettingsSummary');
  const controls=new Map(),nav=rsRoot.querySelector('.rs-rail');
  const fold=s=>String(s).toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replaceAll('ı','i');
  const say=text=>{summary.textContent=text};
  const front={
    appearance:['interfaceLanguage','theme','density','motion'],
    groups:['requireAgency','requireGuide'],
    operations:['arrivalWait','departureLead','transferDuration','fleetView'],
    contracts:['expiryDays','contractCurrency'],
    calendar:['businessColors','regionTour'],
    docs:['docType','docLang'],
    notifications:['warnConflict','warnPreparation','warnExpiry']
  };
  const advancedTitles={appearance:'Gelişmiş görünüm ayarları',groups:'Gelişmiş grup kuralları',operations:'Gelişmiş filo kuralları',contracts:'Gelişmiş kontrat kuralları',calendar:'Gelişmiş bölge seçenekleri'};
  const writePreference=(key,value,label)=>{
    try{rsPrefs.set({[key]:value});say(label+' kaydedildi.');}
    catch{say('Tarayıcı tercihi kaydedemedi.')}
  };
  function radioPills(items,current,select,label){
    const pill=document.createElement('div');pill.className='rs-data-pills rs-pref-pills';
    pill.setAttribute('role','group');pill.setAttribute('aria-label',label);
    items.forEach(([value,name])=>{
      const b=document.createElement('button');b.type='button';b.textContent=name;
      b.dataset.rsChoice=value;b.setAttribute('aria-pressed',String(current===value));b.onclick=()=>select(value);pill.append(b);
    });
    return pill;
  }
  function markPills(pill,value){
    for(const b of pill.children)b.setAttribute('aria-pressed',String(b.dataset.rsChoice===value));
  }
  function themeCards(area){
    const cards=document.createElement('div');cards.className='rs-preview-cards rs-theme-cards';
    const system=radioPills([['system','Cihazı izle']],rsPrefs.get('theme'),value=>writePreference('theme',value,'Tema'),'Otomatik tema');
    const buttons=['dark','light'].map((mode,i)=>{
      const b=document.createElement('button');b.type='button';b.className='rs-preview-card';
      b.innerHTML=rsArtTheme(mode)+'<span><strong>'+['Koyu Tema (Kömür / Füme)','Açık Tema (Sıcak Taş)'][i]+'</strong><small>Aktif</small></span>';
      b.onclick=()=>writePreference('theme',mode,'Tema');cards.append(b);return b;
    });
    function draw(){
      buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(rsPrefs.get('theme')===['dark','light'][i])));
      markPills(system,rsPrefs.get('theme'));
    }
    area.append(cards,system);draw();window.addEventListener('rota:preferences',draw);
    return buttons[0];
  }
  function docCards(area){
    let lang=rsPrefs.get('docLang').toUpperCase();
    const bar=document.createElement('div');bar.className='rs-preview-language';
    const label=document.createElement('strong');label.textContent='Örnek belge dili';
    const pills=radioPills([['TR','TR Önizle'],['EN','EN Önizle'],['ES','ES Önizle']],lang,value=>{lang=value;draw()},'Örnek belge dili');
    const cards=document.createElement('div');cards.className='rs-preview-cards rs-doc-cards';
    const docs=[['cover','Rehber Kapağı'],['welcome','Welcome Letter'],['rooming','Rooming List']];
    const buttons=docs.map(([kind,name])=>{
      const b=document.createElement('button');b.type='button';b.className='rs-preview-card';
      b.onclick=()=>writePreference('docType',kind,'Varsayılan belge');b.setAttribute('aria-label',name+' varsayılan belge olsun');cards.append(b);return b;
    });
    function draw(){
      markPills(pills,lang);buttons.forEach((b,i)=>{
        const [kind,name]=docs[i];
        b.innerHTML=rsArtDoc(kind,lang)+'<span><strong>'+name+'</strong><small>Varsayılan</small></span>';
        b.setAttribute('aria-pressed',String(rsPrefs.get('docType')===kind));
      });
    }
    bar.append(label,pills);area.append(bar,cards);draw();window.addEventListener('rota:preferences',draw);
    return buttons[0];
  }
  for(const group of rsPrefs.groups){
    const area=rsRoot.querySelector('[data-rs-pref="'+group.id+'"]');
    if(!area)continue;
    const grid=document.createElement('div');grid.className='rp-grid';
    const advanced=document.createElement('details'),advancedGrid=document.createElement('div'),legend=document.createElement('summary');
    advanced.className='rs-advanced';advancedGrid.className='rp-grid';
    legend.textContent=advancedTitles[group.id]||'Diğer tercihler';advanced.append(legend,advancedGrid);
    const primary=front[group.id];
    if(primary)area.classList.add('rs-ref-'+group.id);
    const drawFirst=group.id==='appearance'?themeCards(area):group.id==='docs'?docCards(area):null;
    const fields=primary?[...primary.map(key=>group.fields.find(f=>f[0]===key)),...group.fields.filter(f=>!primary.includes(f[0]))]:group.fields;
    for(const [key,label,detail,initial,choices,number] of fields){
      if(drawFirst&&['theme','docType'].includes(key)){
        controls.set(key,{control:drawFirst,write:()=>{},label,detail,group:group.id});continue;
      }
      if(key==='density'){
        const row=document.createElement('div');row.className='rp-field';
        const text=document.createElement('span'),strong=document.createElement('strong'),small=document.createElement('small');
        strong.textContent='Yoğunluk';small.textContent=detail;text.append(strong,small);
        const pill=radioPills(choices,rsPrefs.get(key),value=>writePreference(key,value,label),'Yoğunluk');
        row.append(text,pill);grid.append(row);controls.set(key,{control:pill.firstChild,write:()=>markPills(pill,rsPrefs.get(key)),label,detail,group:group.id});
        continue;
      }
      const row=document.createElement('label');row.className='rp-field';row.dataset.prefKey=key;
      const text=document.createElement('span'),lead=document.createElement('strong'),sub=document.createElement('small');
      lead.textContent=label;sub.textContent=detail;text.append(lead,sub);
      let control;
      if(number||!choices){
        control=document.createElement('input');
        control.type=number?'number':'checkbox';
        if(number){[control.min,control.max]=choices;control.step='1';control.required=true;control.inputMode='numeric'}
      }else{
        control=document.createElement('select');
        control.append(...choices.map(([id,name])=>new Option(name,id)));
      }
      control.id='rota-pref-'+key;
      if(key==='interfaceLanguage')lead.dataset.rotaCopy='Site dili';
      if(number){const unit=document.createElement('small');unit.className='rp-limit';unit.textContent=choices.join('–');text.append(unit)}
      const write=()=>{const v=rsPrefs.get(key);if(control.type==='checkbox')control.checked=v;else control.value=String(v)};
      write();
      control.onchange=()=>{
        if(!control.reportValidity())return;
        try{
          rsPrefs.set({[key]:number?control.valueAsNumber:control.type==='checkbox'?control.checked:control.value});
          rsApplyDataPrefs(key);
          say(label+' kaydedildi.');
        }catch{write();say('Tarayıcı tercihi kaydedemedi.')}
      };
      controls.set(key,{control,write,label,detail,group:group.id});
      row.append(text,control);(primary&&!primary.includes(key)?advancedGrid:grid).append(row);
    }
    const foot=document.createElement('div'),reset=document.createElement('button');
    foot.className='rp-actions';reset.className='secondary-button';reset.type='button';reset.textContent='Bu bölümün varsayılanlarına dön';
    reset.onclick=()=>{
      try{
        rsPrefs.set(Object.fromEntries(group.fields.map(([k,,,v])=>[k,v])));
        if(group.id==='workflow')rsApplyDataPrefs();
        say(group.title+' varsayılan değerlerine döndü.');
      }catch{say('Tarayıcı tercihi kaydedemedi.')}
    };
    foot.append(reset);area.append(grid);if(advancedGrid.childElementCount)area.append(advanced);area.append(foot);
  }
  window.addEventListener('rota:preferences',()=>{for(const {write} of controls.values())write()});
  search.oninput=()=>{
    const query=fold(search.value.trim()),terms=query.split(/\s+/);
    results.replaceChildren();results.hidden=!query;
    if(!query)return;
    const matches=[...controls.values()].filter(row=>{
      const group=rsPrefs.groups.find(g=>g.id===row.group)?.title||'';
      return terms.every(t=>fold(row.label+' '+row.detail+' '+group).includes(t));
    });
    if(!matches.length){const p=document.createElement('p');p.textContent='Bu aramaya uygun ayar yok.';results.append(p);return}
    for(const row of matches){
      const b=document.createElement('button');b.type='button';b.className='rs-link';
      b.textContent=row.label;
      b.onclick=()=>{
        if(row.group==='workflow'){
          nav.querySelector('[data-rs-view="data"]').click();
          rsRoot.querySelector('[data-rs-action="workflow"]').click();
        }else nav.querySelector('[data-rs-view="'+row.group+'"]')?.click();
        search.value='';results.hidden=true;const details=row.control.closest('details');if(details)details.open=true;row.control.focus();
      };
      results.append(b);
    }
  };
}
