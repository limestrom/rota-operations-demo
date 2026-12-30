const rotaRegionDesign=(()=>{
    const state = {
      monthKey: '',
      region: 'Tümü',
      tour: '',
      search: '',
      selectedDate: null,
      isHovered: false,
      isPinned: false,
      isMobileExpanded: false,
      mobileWeekIdx: 0
    };

    const DAY_NAMES = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
    const DAY_SHORT = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
    const MONTH_NAMES = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];

    const isMobileViewport = () => window.matchMedia('(max-width: 820px)').matches;

    let recordsRaw=[],status='',requestNo=0,loading=false,error=false;
    const sourceNames={JOYAS:'Joyas',BOSFORO:'Bosforo',CAP:'Kapadokya',PAM:'Pamukkale',KUS:'Kuşadası',BUR:'Bursa'};
    const REGIONS=['Tümü',...Object.values(sourceNames)];
    const tourChoices=[['','Tüm gruplar'],['balon','Sadece balon'],['chios','Sadece Chios']];
    const normalize=value=>String(value??'').trim().toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i').replace(/\s+/g,' ');
    const iconPaths={
      'Tümü':'<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/>',
      'Joyas':'<path d="M3 20h18M5 20v-9h3v9M16 20v-9h3v9M8 11l4-5 4 5M12 6V3M10 20v-4a2 2 0 0 1 4 0v4"/>',
      'Bosforo':'<path d="M2 13h20M6 6v11m12-11v11M6 7c3 5 9 5 12 0M2 20q2-2 4 0t4 0 4 0 4 0 4 0"/>',
      'Kapadokya':'<path d="M3 21h18M5 21l1-9-2-1 3-4 3 4-2 1 1 9m4 0 1-12-2-1 4-5 4 5-2 1 1 12"/>',
      'Pamukkale':'<path d="M3 7q5 2 10 0h8M3 12q5 2 10 0h8M3 17q5 2 10 0h8M4 5v13m7-11v12m7-12v10"/>',
      'Kuşadası':'<path d="M3 19h18M5 16h14l-2-4H7zM12 12V5m0 0c3 1 5 3 6 5h-6M4 22h16"/>',
      'Bursa':'<path d="m3 19 7-13 3 5 2-3 6 11zM8 10l2 2 2-2m-7 9h14"/>',
      balon:'<path d="M9 17h6m-5 0-1-4m5 4 1-4M10 20h4v2h-4zM18 8c0 3-2.8 6-6 6S6 11 6 8a6 6 0 1 1 12 0Zm-6-6c-2 2-2 9 0 12m0-12c2 2 2 9 0 12"/>',
      chios:'<path d="M3 16h18l-2 3H5zM7 16v-5h10v5m-8-5V7h4v4M2 22q2-1.5 4 0t4 0 4 0 4 0 4 0"/>',
      edit:'<path d="m15 5 4 4M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15z"/>'
    };
    function regionIcon(name){return '<svg class="rg-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round">'+(iconPaths[name]||iconPaths['Tümü'])+'</svg>'}
    function getBizStyle(name) {
      if(globalThis.rotaPrefs?.get('businessColors')===false)return '--biz-bg:var(--bg-card-soft);--biz-bd:var(--border-strong);--biz-fg:var(--text-1)';
      let hash=0;for(const ch of normalize(name))hash=(Math.imul(hash,31)+ch.codePointAt(0))>>>0;
      const i=hash%10,hue=hash%360;
      return `--biz-bg:var(--biz-${i}-bg); --biz-bd:color-mix(in srgb,var(--biz-${i}-bd),hsl(${hue} 65% 50%) 18%); --biz-fg:var(--biz-${i}-fg);`;
    }
    function getMonthMeta() {
      const [year,m]=state.monthKey.split('-').map(Number);
      return {year,month:m-1,label:MONTH_NAMES[m-1]+' '+year};
    }
    function mergeTourRecords(regional,sources){
      const key=(date,region,code)=>date+'|'+region+'|'+String(code??'').trim().replace(/\s+/g,' ').toLocaleUpperCase('tr');
      const byDayGroup=new Map(),onlyTour=new Map();
      for(const entry of regional){
        const id=key(entry.date,entry.region,entry.code);
        if(!byDayGroup.has(id))byDayGroup.set(id,[]);
        byDayGroup.get(id).push(entry);
      }
      for(const [kind,records] of sources){
        for(const r of records){
          if(!r[0]||!r[1])continue;
          const region=kind==='chios'?'Kuşadası':r[6]==='p26'?'Pamukkale':'Kapadokya';
          const id=key(r[0],region,r[1]),exact=byDayGroup.get(id)||[];
          let entry=exact.length===1?exact[0]:onlyTour.get(id);
          if(!entry){
            entry={date:r[0],code:r[1],groupName:r[1],groupId:null,pax:r[3],guide:r[8]||'',region,status:'',restaurants:[],shops:[],tours:[],tourOnly:true};
            onlyTour.set(id,entry);
          }
          const count=Number.isSafeInteger(r[2])&&r[2]>=0?r[2]:null;
          const item={kind,count,status:r[5]||'',provider:kind==='balon'?r[4]||'':'',planned:r[7]||''};
          if(!entry.tours.some(t=>t.kind===item.kind&&t.count===item.count&&t.status===item.status&&t.provider===item.provider&&t.planned===item.planned))entry.tours.push(item);
        }
      }
      return [...regional,...onlyTour.values()];
    }
    async function loadMonth(forceRegion=false){
      const month=state.monthKey,seq=++requestNo;
      loading=true;error=false;recordsRaw=[];status='Kayıtlar yükleniyor…';renderAll();
      const kinds=[['bolge','Bölge Girişi'],['balon','Balon'],['chios','Chios']];
      const results=new Map();
      function updateView(){
        if(seq!==requestNo)return;
        const rows=results.get('bolge')?.payload?.records||[];
        const regional=rows.filter(r=>Array.isArray(r)&&typeof r[0]==='string'&&r[1]).map(r=>{
          const extra=r[9]||{};
          return {date:r[0],code:r[1],groupName:extra.displayName||r[1],groupId:Number.isSafeInteger(extra.id)&&extra.id>0?extra.id:null,
            pax:r[3],guide:r[8]||'',region:sourceNames[r[6]]||'Bölge girişi',sourceKey:r[6],status:r[5]||'',tours:[],restaurantVersion:extra.restaurantVersion||'',restaurantOverride:extra.restaurantOverride===true,
            restaurants:Array.isArray(extra.restaurants)?extra.restaurants:[r[4]].filter(Boolean),shops:Array.isArray(extra.shops)?extra.shops:[]};
        });
        recordsRaw=mergeTourRecords(regional,kinds.slice(1).map(([kind])=>[kind,(results.get(kind)?.payload?.records||[]).filter(Array.isArray)]));
        const anyReady=[...results.values()].some(result=>result.payload);
        loading=!anyReady&&results.size<kinds.length;
        error=!anyReady&&results.size===kinds.length;
        status=error?'Kayıtlar yüklenemedi.':'Kayıtlar yükleniyor…';
        renderAll();
      }
      await Promise.all(kinds.map(async ([type])=>{
        try{
          const response=await fetch('/api/operations-calendar?type='+type+'&month='+encodeURIComponent(month)+(type==='bolge'?'&details=1'+(forceRegion===true?'&fresh=1':''):''),{cache:'no-store',signal:AbortSignal.timeout(12000)});
          const payload=await response.json();
          if(!response.ok||!Array.isArray(payload.records))throw Error('Kaynak okunamadı.');
          results.set(type,{payload});
        }catch{results.set(type,{})}
        updateView();
      }));
    }
    function show(month){
      document.title='Bölge Girişi · Rota Tur Operasyon';
      const q=new URLSearchParams(location.search),day=q.get('gun'),kind=q.get('bolge');
      const pref=globalThis.rotaPrefs;
      state.region=sourceNames[kind]||(q.has('tur')?'Tümü':sourceNames[pref?.get('region')]||'Tümü');
      const tour=q.has('tur')?q.get('tur'):pref?.get('regionTour');
      state.tour=['balon','chios'].includes(tour)?tour:'';
      if(!state.monthKey&&pref?.get('calendarMode')==='pinned')state.isPinned=true;
      state.monthKey=calendarDays(month||'').length?month:currentIstanbulDay().slice(0,7);
      const today=currentIstanbulDay();
      const chosen=day||(pref?.get('calendarToday')&&today.startsWith(state.monthKey+'-')?today:null);
      state.selectedDate=calendarDays(state.monthKey).includes(chosen)?chosen:null;
      syncCalendarClass();
      loadMonth();
    }

    function pad2(n) { return String(n).padStart(2, '0'); }

    function formatDateHeading(iso) {
      const [y, m, d] = iso.split('-').map(Number);
      const dt = new Date(y, m - 1, d);
      return `${pad2(d)} ${MONTH_NAMES[m - 1]} ${DAY_NAMES[dt.getDay()]}`;
    }

    function getFilteredMonthRecords() {
      const q = normalize(state.search);
      return recordsRaw.filter(r => {
        if (!r.date.startsWith(state.monthKey)) return false;
        if (state.region !== 'Tümü' && r.region !== state.region) return false;
        if (state.tour && !r.tours.some(t=>t.kind===state.tour&&t.count>0&&!/(iptal|cancel|no[ -]?show)/i.test(normalize(t.status)))) return false;
        if (q) {
          const hay = normalize([r.code,r.groupName,r.region,r.guide,r.status,...r.restaurants,...r.shops,...r.tours.flatMap(t=>[t.kind,t.provider,t.status])].join(' '));
          if (!hay.includes(q)) return false;
        }
        return true;
      }).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
    }

    /* =========================================================
       TAKVİM ETKİLEŞİMLERİ (Hover, Sabitle, Esc, Ay Oku, Gün Seçimi)
       ========================================================= */
    function syncCalendarClass() {
      const w = document.getElementById('rgCalWidget');
      const pin = document.getElementById('rgPinBtn');
      const mobBtn = document.getElementById('rgMobileCalBtn');
      const expanded = !isMobileViewport() && (state.isPinned || state.isHovered);

      w.classList.toggle('expanded', expanded);
      w.classList.toggle('mobile-expanded', isMobileViewport() && state.isMobileExpanded);

      pin.classList.toggle('pinned', state.isPinned);
      pin.setAttribute('aria-pressed', String(state.isPinned));
      pin.textContent = state.isPinned ? 'Sabitlendi' : 'Sabitle';

      mobBtn.setAttribute('aria-expanded', String(state.isMobileExpanded));
      mobBtn.textContent = state.isMobileExpanded ? 'Takvimi küçült' : 'Takvimi büyüt';
    }

    function onCalEnter() {
      const mode=globalThis.rotaPrefs?.get('calendarMode');
      if (isMobileViewport()||mode==='click') return;
      state.isHovered = true;
      syncCalendarClass();
    }

    function onCalLeave() {
      if (isMobileViewport()) return;
      state.isHovered = false;
      syncCalendarClass();
    }

    function onCalFrameClick(e) {
      if (isMobileViewport()) return;
      if (e.target.closest('button')) return;
      state.isPinned = !state.isPinned;
      if (!state.isPinned) state.isHovered = false;
      syncCalendarClass();
    }

    function togglePin(e) {
      e.stopPropagation();
      state.isPinned = !state.isPinned;
      if (!state.isPinned) state.isHovered = false;
      syncCalendarClass();
    }

    function toggleMobileCal(e) {
      e.stopPropagation();
      state.isMobileExpanded = !state.isMobileExpanded;
      syncCalendarClass();
      if (state.isMobileExpanded) renderMobileWeeks(getFilteredMonthRecords());
    }

    function stepMonth(e, delta) {
      e.stopPropagation();
      const {year,month}=getMonthMeta();
      setMonth(new Date(Date.UTC(year,month+delta,1)).toISOString().slice(0,7));
    }

    function selectDay(e, iso) {
      e.stopPropagation();
      state.selectedDate = (state.selectedDate === iso) ? null : iso;
      renderAll();
      if (state.selectedDate) {
        if (isMobileViewport() && state.isMobileExpanded) {
          state.isMobileExpanded = false;
          syncCalendarClass();
        }
        requestAnimationFrame(() => {
          document.getElementById('day-' + iso)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      }
    }

    function setMonth(key) {
      if(!calendarDays(key).length)return;
      state.monthKey = key;
      state.selectedDate = null;
      state.mobileWeekIdx = 0;
      const url=new URL(location.href);url.searchParams.set('ay',key);url.searchParams.delete('gun');history.replaceState(null,'',url);
      if(typeof pickMonth==='function')pickMonth(key);
      loadMonth();
    }

    function setRegion(reg) {
      state.region = reg;
      renderAll();
    }

    function setTour(kind){
      state.tour=tourChoices.some(([value])=>value===kind)?kind:'';
      if(kind==='chios'&&state.region!=='Kuşadası'||kind==='balon'&&!['Kapadokya','Pamukkale'].includes(state.region))state.region='Tümü';
      state.selectedDate=null;
      const url=new URL(location.href);
      if(state.tour)url.searchParams.set('tur',state.tour);else url.searchParams.delete('tur');
      url.searchParams.delete('gun');
      history.replaceState(null,'',url);renderAll();
    }
    function tourText(t){
      const name=t.kind==='chios'?'Chios':'Balon';
      return name+' · '+(t.count==null?'satış PAX belirtilmemiş':t.count+' satış PAX');
    }
    function calendarRecordText(row){
      const tours=row.tours.filter(t=>!state.tour||t.kind===state.tour).map(t=>t.kind==='chios'?'Chios':'Balon');
      const labels=[...new Set(tours)];
      return (labels.length?(row.tourOnly||state.tour?'':row.region+' / ')+labels.join(' / '):row.region)+' · '+row.code;
    }
    function setSearch(val) {
      state.search = val;
      const inp = document.getElementById('rgSearchInput');
      if (inp.value !== val) inp.value = val;
      document.getElementById('rgSearchClear').style.display = val ? 'block' : 'none';
      renderAll();
    }

    function clearSelectedDate() {
      state.selectedDate = null;
      renderAll();
    }

    function renderAll() {
      const records = getFilteredMonthRecords();
      const meta = getMonthMeta();

      document.getElementById('rgCalMonthTitle').textContent = meta.label;
      document.getElementById('rgResultCount').textContent = `${meta.label} · ${records.length} kayıt`;

      document.getElementById('rgTourPills').innerHTML=tourChoices.map(([value,label])=>`<button type="button" class="r-pill ${state.tour===value?'active':''}" aria-pressed="${state.tour===value}" onclick="rotaRegionDesign.setTour('${value}')">${regionIcon(value||'Tümü')}${label}</button>`).join('');
      // Bölge filtre hapları
      document.getElementById('rgRegionPills').innerHTML = REGIONS.map(r => `
        <button type="button" class="r-pill ${state.region === r ? 'active' : ''}" aria-pressed="${state.region===r}" onclick="rotaRegionDesign.setRegion('${r}')">${regionIcon(r)}${r}</button>
      `).join('');

      // Aktif gün odağı çubuğu
      const focusBar = document.getElementById('rgActiveFocusBar');
      if (state.selectedDate) {
        const dayCnt = records.filter(r => r.date === state.selectedDate).length;
        focusBar.innerHTML = `
          <span>Seçili gün: <strong style="color:var(--text-1);">${formatDateHeading(state.selectedDate)}</strong> (${dayCnt} kayıt)</span>
          <button type="button" class="btn-mini" onclick="rotaRegionDesign.clearSelectedDate()">Tüm ayı göster</button>
        `;
      } else {
        focusBar.innerHTML = `<span class="subtle">Takvimde güne tıklayarak ilgili gün kayıtlarına odaklanabilirsiniz.</span>`;
      }

      renderCalendarGrid(meta, records);
      renderMobileWeeks(records);
      renderList(records);
      syncCalendarClass();
    }

    function renderCalendarGrid(meta, records) {
      const byDate = {};
      records.forEach(r => {
        if (!byDate[r.date]) byDate[r.date] = [];
        byDate[r.date].push(r);
      });

      const firstDayJs = new Date(meta.year, meta.month, 1).getDay();
      const mondayOffset = (firstDayJs + 6) % 7; // Pzt = 0
      const daysInMonth = new Date(meta.year, meta.month + 1, 0).getDate();

      let html = '';
      for (let i = 0; i < mondayOffset; i++) html += '<div class="cal-empty"></div>';

      for (let d = 1; d <= daysInMonth; d++) {
        const iso = `${meta.year}-${pad2(meta.month + 1)}-${pad2(d)}`;
        const items = byDate[iso] || [];
        const isSel = state.selectedDate === iso;
        const visibleTags = items.slice(0, 2);
        const extra = items.length - visibleTags.length;

        html += `
          <button
            type="button"
            class="cal-day ${items.length ? 'has-items' : ''} ${isSel ? 'selected' : ''}"
            onclick="rotaRegionDesign.selectDay(event, '${iso}')"
            aria-label="${formatDateHeading(iso)}, ${items.length} kayıt"
          >
            <span class="cal-day-num tabular">${d}</span>
            ${items.length ? '<span class="mini-bar" aria-hidden="true"></span>' : ''}
            <div class="day-tags">
              ${visibleTags.map(it => `<span class="rg-cal-tag">${esc(calendarRecordText(it))}</span>`).join('')}
              ${extra > 0 ? `<span class="cal-more tabular">+${extra}</span>` : ''}
              ${!items.length ? `<span class="cal-empty-label">—</span>` : ''}
            </div>
          </button>
        `;
      }

      document.getElementById('rgCalGrid').innerHTML = html;
    }

    function renderMobileWeeks(records) {
      const meta = getMonthMeta();
      const daysInMonth = new Date(meta.year, meta.month + 1, 0).getDate();
      const byDate = {};
      records.forEach(r => { (byDate[r.date] ||= []).push(r); });

      // Pazartesi bazlı haftalara böl
      const weeks = [];
      let curWeek = [];
      for (let d = 1; d <= daysInMonth; d++) {
        const dt = new Date(meta.year, meta.month, d);
        const iso = `${meta.year}-${pad2(meta.month + 1)}-${pad2(d)}`;
        if (d > 1 && dt.getDay() === 1) { weeks.push(curWeek); curWeek = []; }
        curWeek.push({ d, iso, dayShort: DAY_SHORT[dt.getDay()], items: byDate[iso] || [] });
      }
      if (curWeek.length) weeks.push(curWeek);

      if (state.mobileWeekIdx >= weeks.length) state.mobileWeekIdx = 0;
      const activeWeek = weeks[state.mobileWeekIdx] || [];

      document.getElementById('rgMobileWeekView').innerHTML = `
        <div class="week-tabs">
          ${weeks.map((wk, idx) => `
            <button type="button" class="week-tab tabular ${idx === state.mobileWeekIdx ? 'active' : ''}" onclick="rotaRegionDesign.setMobileWeek(event, ${idx})">
              ${wk[0].d}–${wk[wk.length - 1].d}
            </button>
          `).join('')}
        </div>
        ${activeWeek.map(day => {
          const shown = day.items.slice(0, 2);
          const extra = day.items.length - shown.length;
          return `
            <button type="button" class="m-day-row ${state.selectedDate === day.iso ? 'selected' : ''}" onclick="rotaRegionDesign.selectDay(event, '${day.iso}')">
              <div class="m-day-head tabular">
                <span>${pad2(day.d)} ${MONTH_NAMES[meta.month]} ${day.dayShort}</span>
                <span class="subtle">${day.items.length ? day.items.length + ' kayıt' : 'Boş'}</span>
              </div>
              ${day.items.length ? `
                <div class="m-day-tags">
                  ${shown.map(it => `<span class="rg-cal-tag">${esc(calendarRecordText(it))}</span>`).join('')}
                  ${extra > 0 ? `<span class="cal-more">+${extra} kayıt daha</span>` : ''}
                </div>
              ` : ''}
            </button>
          `;
        }).join('')}
      `;
    }

    function setMobileWeek(e, idx) {
      e.stopPropagation();
      state.mobileWeekIdx = idx;
      renderMobileWeeks(getFilteredMonthRecords());
    }

    function renderBizCard(typeLabel, name) {
      name=String(name??'').trim();
      if (!name || /^(?:[-–—]+|atanmamış)$/iu.test(name)) return '';
      return `
        <div class="biz-card" style="${getBizStyle(name)}">
          <span class="biz-type">${typeLabel}</span>
          <span class="entity-name">${esc(name)}</span>
        </div>
      `;
    }

    function renderList(records) {
      const container = document.getElementById('rgListSection');
      const byDate = new Map();

      records.forEach(r => {
        if (!byDate.has(r.date)) byDate.set(r.date, []);
        byDate.get(r.date).push(r);
      });

      if(loading||error){
        container.innerHTML='<div class="empty-day-card">'+esc(status)+(error?' <button type="button" class="btn-mini" onclick="rotaRegionDesign.reload()">Tekrar dene</button>':'')+'</div>';
        return;
      }
      if(state.selectedDate&&!byDate.has(state.selectedDate))byDate.set(state.selectedDate,[]);

      let dates = [...byDate.keys()].sort();
      if (state.selectedDate) {
        dates = [state.selectedDate];
      }

      if (!dates.length) {
        container.innerHTML = `
          <div class="empty-day-card">
            <span>Seçili ay ve filtreler için bölge girişi kaydı bulunamadı.</span>
            <button type="button" class="btn-mini" onclick="rotaRegionDesign.setRegion('Tümü'); rotaRegionDesign.setTour(''); rotaRegionDesign.setSearch(''); rotaRegionDesign.clearSelectedDate();">Filtreleri temizle</button>
          </div>
        `;
        return;
      }

      container.innerHTML = dates.map(iso => {
        const items = byDate.get(iso) || [];
        return `
          <div class="day-group ${state.selectedDate === iso ? 'focused-day' : ''}" id="day-${iso}">
            <div class="day-heading tabular">
              <span>${formatDateHeading(iso)}</span>
              <span class="subtle" style="font-weight:500;">${items.length ? items.length + ' kayıt' : 'Boş gün'}</span>
            </div>
            <div class="day-cards">
              ${items.length ? items.map(it => {
                const cards = it.restaurants.map(name=>renderBizCard('Restoran',name)).join('') +
                  it.shops.map(name=>renderBizCard('Mağaza',name)).join('');

                return `
                  <article class="entry-card">
                    <div class="entry-left">
                      <div class="entry-meta-top tabular">
                        <span class="tour-badge">${regionIcon(it.region)}${esc(it.region)}</span>
                        
                        ${it.pax==null?'':`<span>· ${esc(it.pax)} PAX</span>`}
                      </div>
                      <div class="group-line">
                        ${it.groupId?`<a class="entity-name" href="/gruplar/${it.groupId}">${esc(it.groupName)}</a>`:`<span class="entity-name">${esc(it.groupName)}</span>`}
                        ${it.groupName===it.code?'':`<span class="group-code tabular">${esc(it.code)}</span>`}
                      </div>
                      ${it.tours.length?`<div class="rg-tour-badges">${it.tours.map(t=>`<span class="rg-tour-badge" data-tour="${t.kind}">${esc(tourText(t))}${t.provider?' · '+esc(t.provider):''}${t.status?' · '+esc(t.status):''}${t.planned?' · Plan: '+esc(t.planned):''}</span>`).join('')}</div>`:''}
                      <div class="entry-sub">Rehber: ${esc(it.guide||'Belirtilmemiş')}${it.status?' · '+esc(it.status):''}</div>
                    </div>

                    ${it.tourOnly ? '<span class="entry-sub">Yalnızca opsiyonel tur kaydı</span>' : `
                      ${cards ? `<div class="biz-grid">${cards}</div>` : ''}
                      <button class="btn-mini rg-edit-rest" type="button" aria-label="Restoranı düzenle" data-rg-edit="${recordsRaw.indexOf(it)}">${regionIcon('edit')}</button>
                    `}
                  </article>
                `;
              }).join('') : `
                <div class="empty-day-card">
                  <span>Bu gün için planlı bölge girişi, restoran veya mağaza ataması yok.</span>
                  ${state.selectedDate ? `<button type="button" class="btn-mini" onclick="rotaRegionDesign.clearSelectedDate()">Tüm ayı göster</button>` : ''}
                </div>
              `}
            </div>
          </div>
        `;
      }).join('');
    }

    const regionDialog=document.getElementById('rgRestaurantDialog'),regionNotes=document.getElementById('rgRestaurantNames');
    const regionForm=document.getElementById('rgRestaurantForm'),regionError=document.getElementById('rgRestaurantError');
    const regionSelect=document.getElementById('rgRestaurantSelect'),regionSave=document.getElementById('rgRestaurantSave');
    const regionReset=document.getElementById('rgRestaurantReset'),regionCancel=document.getElementById('rgRestaurantCancel');
    let editedRestaurant=null,restaurantSaving=false;
    document.getElementById('rgListSection').addEventListener('click',event=>{
      const button=event.target.closest('[data-rg-edit]');
      if(!button)return;
      const entry=recordsRaw[Number(button.dataset.rgEdit)];
      if(!entry?.sourceKey||entry.tourOnly)return;
      editedRestaurant=entry;
      document.getElementById('rgRestaurantContext').textContent=entry.code+' · '+entry.region+' · '+formatDateHeading(entry.date);
      regionNotes.value=entry.restaurants.join('\n');regionError.textContent='';
      regionReset.hidden=!entry.restaurantOverride;
      const known=new Map();
      for(const item of recordsRaw)for(const name of item.restaurants)if(name)known.set(normalize(name),name);
      regionSelect.replaceChildren(new Option('Seç veya yukarıya yaz',''),...[...known.values()].sort((a,b)=>a.localeCompare(b,'tr')).map(name=>new Option(name,name)));
      regionDialog.showModal();regionNotes.focus();
    });
    regionSelect.onchange=()=>{
      const value=regionSelect.value;if(!value)return;
      const names=regionNotes.value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
      if(!names.some(n=>normalize(n)===normalize(value)))regionNotes.value=[...names,value].join('\n');
      regionSelect.value='';
    };
    async function saveRestaurant(reset=false){
      if(!editedRestaurant||restaurantSaving)return;
      const record=editedRestaurant,names=reset?null:regionNotes.value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
      if(names&&(names.length>12||names.some(n=>n.length>100))){regionError.textContent='En fazla 12 restoran ve her restoran için 100 karakter kullan.';return}
      restaurantSaving=true;regionSave.disabled=regionReset.disabled=regionCancel.disabled=regionNotes.disabled=regionSelect.disabled=true;
      regionError.textContent='Kaydediliyor…';
      try{
        const response=await fetch('/api/operations-calendar/restaurant',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({date:record.date,name:record.code,region:record.sourceKey,restaurants:names,version:record.restaurantVersion})});
        const result=await response.json();
        if(!response.ok)throw Error(result.error||'Restoran kaydedilemedi.');
        regionDialog.close();editedRestaurant=null;
        if(reset){loadMonth();return}
        for(const item of recordsRaw)if(item.date===record.date&&item.sourceKey===record.sourceKey&&item.code===record.code){
          item.restaurants=result.restaurants;item.restaurantVersion=result.version;item.restaurantOverride=true;
        }
        renderAll();
      }catch(e){regionError.textContent=e.message||'Restoran kaydedilemedi.'}
      finally{restaurantSaving=false;regionSave.disabled=regionReset.disabled=regionCancel.disabled=regionNotes.disabled=regionSelect.disabled=false}
    }
    regionForm.onsubmit=event=>{event.preventDefault();saveRestaurant()};
    regionReset.onclick=()=>saveRestaurant(true);
    regionCancel.onclick=()=>regionDialog.close();
    regionDialog.addEventListener('cancel',event=>{if(restaurantSaving)event.preventDefault()});
    /* Klavye: Esc ile büyümüş/sabitlenmiş takvimi kapat */
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape'&&!document.getElementById('rgView').hidden) {
        if (state.isPinned || state.isHovered || state.isMobileExpanded) {
          state.isPinned = false;
          state.isHovered = false;
          state.isMobileExpanded = false;
          syncCalendarClass();
        }
      }
    });

    window.addEventListener('resize',()=>{if(state.monthKey)syncCalendarClass()});
    return {show,stepMonth,setMonth,setRegion,setTour,setSearch,clearSelectedDate,onCalEnter,onCalLeave,onCalFrameClick,togglePin,toggleMobileCal,selectDay,setMobileWeek,reload:loadMonth};
  
})();
