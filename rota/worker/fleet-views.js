    function renderToday() {
      const d = state.date;
      const onDay = JOBS.filter(j => overlaps(j.start, j.end, d, d));
      const activeGroups = onDay.filter(j => j.kind === 'Grup');
      const upcomingGroups = JOBS.filter(j => j.kind === 'Grup' && j.start > d);
      const unassignedAll = JOBS.filter(j => j.end >= d && isUnassigned(j));
      const dailyTransfers = onDay.filter(j => j.kind === 'Transfer' || j.kind === 'Liman' || j.kind === 'Ofis');
      const oosToday = onDay.filter(j => isServiceKind(j.kind));

      const kpis = [
        ['active', 'Sahadaki grup', activeGroups.length, false],
        ['upcoming', 'Yaklaşan', upcomingGroups.length, false],
        ['unassigned', 'Araç atanmamış', unassignedAll.length, unassignedAll.length > 0],
        ['transfer', 'Günlük transfer', dailyTransfers.length, false],
        ['oos', 'Servis dışı', oosToday.length, oosToday.length > 0]
      ];

      let visibleGroups = activeGroups.filter(matchSearch);
      let visibleMisc = onDay.filter(j => j.kind !== 'Grup').filter(matchSearch).sort((a,b) => (a.time||'99:99').localeCompare(b.time||'99:99'));
      let attention = onDay.filter(j => jobIssues(j).length > 0).filter(matchSearch);

      if (state.todayFilter === 'upcoming') { visibleGroups = upcomingGroups.filter(matchSearch); visibleMisc = []; attention = []; }
      else if (state.todayFilter === 'unassigned') { visibleGroups = unassignedAll.filter(j => j.kind === 'Grup').filter(matchSearch); visibleMisc = unassignedAll.filter(j => j.kind !== 'Grup').filter(matchSearch); attention = unassignedAll.filter(matchSearch); }
      else if (state.todayFilter === 'transfer') { visibleGroups = []; visibleMisc = dailyTransfers.filter(matchSearch); attention = []; }
      else if (state.todayFilter === 'oos') { visibleGroups = []; visibleMisc = oosToday.filter(matchSearch); attention = []; }
      else if (state.todayFilter === 'active') { visibleMisc = []; }

      return `
        <section class="filter-bar">
          <div class="date-nav">
            <button class="btn-mini" type="button" aria-label="Önceki gün" onclick="rotaFleet.shiftDate(-1)">‹</button>
            <input class="control tabular" type="date" value="${d}" onchange="rotaFleet.setDate(this.value)" />
            <button class="btn-mini" type="button" aria-label="Sonraki gün" onclick="rotaFleet.shiftDate(1)">›</button>
            <button class="r-pill ${d===TODAY?'active':''}" type="button" onclick="rotaFleet.setDate(rotaFleet.TODAY)">Bugün</button>
          </div>
          <div class="search-wrap">
            <input id="mainSearch" class="control" type="text" value="${esc(state.search)}" placeholder="Grup, plaka, şoför, rehber veya güzergâh ara..." oninput="rotaFleet.setSearch(this.value)" />
            ${state.search ? `<button class="clear-x" type="button" onclick="rotaFleet.setSearch('')">×</button>` : ''}
          </div>
          ${state.todayFilter !== 'all' ? `<button class="btn-mini" type="button" onclick="rotaFleet.state.todayFilter='all';rotaFleet.render()">Özet filtresini temizle</button>` : ''}
        </section>

        <section class="kpi-row">
          ${kpis.map(([k, lbl, val, warn]) => `
            <button type="button" class="kpi-card ${warn?'warn':''} ${state.todayFilter===k?'active':''}" onclick="rotaFleet.state.todayFilter=rotaFleet.state.todayFilter==='${k}'?'all':'${k}';rotaFleet.render()">
              <span class="kpi-label">${lbl}</span>
              <span class="kpi-val tabular">${val}</span>
            </button>
          `).join('')}
        </section>

        ${attention.length ? `
          <section class="section-block">
            <div class="day-heading"><span>Dikkat gerekenler</span><span class="subtle tabular">${attention.length} kayıt</span></div>
            <div class="day-cards">
              ${attention.map(j => {
                const iss = jobIssues(j);
                const hasErr = iss.some(i => i.type === 'conflict');
                return `
                  <article tabindex="0" class="entry-card ${hasErr?'alert-row':'warn-row'} grid-today-job" onclick="rotaFleet.openDetailModal('${j.id}')">
                    <strong class="tabular">${esc(j.time || '—')}</strong>
                    <span class="chip ${j.kind==='Grup'?'copper':'blue'}">${esc(j.kind)}</span>
                    <div><div class="entity-name tabular">${esc(j.code)} · ${esc(j.program)}</div><div class="meta-row">${esc(j.route)}</div></div>
                    <div class="meta-row"><span>${j.plate ? esc(j.plate) : 'Araç yok'}</span><span>· ${esc(j.driver || 'Şoför yok')}</span></div>
                    <div class="tabular">${j.pax ? j.pax + ' PAX' : '—'}</div>
                    <div class="pills-row">${iss.map(i => `<span class="chip ${i.cls}">${esc(i.text)}</span>`).join('')}</div>
                  </article>
                `;
              }).join('')}
            </div>
          </section>
        ` : ''}

        <section class="section-block">
          <div class="day-heading">
            <span>${state.todayFilter==='upcoming' ? 'Yaklaşan gruplar' : 'Sahadaki gruplar'}</span>
            <span class="subtle tabular">${visibleGroups.length} grup</span>
          </div>
          <div class="day-cards">
            ${visibleGroups.length ? visibleGroups.map(j => {
              const totalDays = diffDays(j.start, j.end);
              const curDay = Math.max(1, Math.min(totalDays, diffDays(j.start, d)));
              const iss = jobIssues(j);
              return `
                <article tabindex="0" class="entry-card grid-today-grp" onclick="rotaFleet.openDetailModal('${j.id}')">
                  <div><strong class="tabular">${esc(j.time)}</strong><div class="subtle tabular" style="font-size:11px">${state.todayFilter==='upcoming' ? fmtShort(j.start) : curDay + '/' + totalDays + '. gün'}</div></div>
                  <div><div class="entity-name tabular">${esc(j.code)} · ${esc(j.agency)}</div><div class="meta-row">${esc(programOf(j,d))}</div></div>
                  <div><div class="entity-name tabular">${j.plate ? esc(j.plate) : '<span class="subtle">Atanmamış</span>'}</div><div class="meta-row">${esc(j.driver || 'Şoför atanmadı')}</div></div>
                  <div class="meta-row"><span>Rehber: ${esc(j.guide || '—')}</span></div>
                  <div class="tabular"><strong>${j.pax??'—'}</strong> PAX</div>
                  <div class="pills-row">${iss.length ? iss.map(i => `<span class="chip ${i.cls}">${esc(i.text)}</span>`).join('') : `<span class="chip ok">${esc(j.status)}</span>`}</div>
                </article>
              `;
            }).join('') : `<div class="empty-row"><span>Bu filtrede grup kaydı yok.</span></div>`}
          </div>
        </section>

        <section class="section-block">
          <div class="day-heading"><span>Transferler ve diğer işler (Saat sıralı)</span><span class="subtle tabular">${visibleMisc.length} iş</span></div>
          <div class="day-cards">
            ${visibleMisc.length ? visibleMisc.map(j => {
              const iss = jobIssues(j);
              const kindCls = isServiceKind(j.kind) ? 'svc' : 'blue';
              return `
                <article tabindex="0" class="entry-card grid-today-job" onclick="rotaFleet.openDetailModal('${j.id}')">
                  <strong class="tabular">${esc(j.time || '—')}</strong>
                  <span class="chip ${kindCls}">${esc(j.kind)}</span>
                  <div><div class="entity-name tabular">${j.code !== '—' ? esc(j.code) + ' · ' : ''}${esc(j.route)}</div><div class="meta-row">${esc(j.program)}</div></div>
                  <div><div class="meta-row"><strong>${esc(j.plate || j.supplier || 'Atanmamış')}</strong></div><div class="meta-row subtle">${esc(j.driver || j.guide || '—')}</div></div>
                  <div class="tabular">${j.pax ? j.pax + ' PAX' : '—'}</div>
                  <div class="pills-row">${iss.length ? iss.map(i => `<span class="chip ${i.cls}">${esc(i.text)}</span>`).join('') : `<span class="chip ${isServiceKind(j.kind)?'svc':(j.status==='Onaylı'?'ok':'warn')}">${esc(j.status)}</span>`}</div>
                </article>
              `;
            }).join('') : `<div class="empty-row"><span>Bu tarihte transfer veya servis işi yok.</span></div>`}
          </div>
        </section>
      `;
    }

    /* =========================================================
       2) ÇİZELGE GÖRÜNÜMÜ (Masaüstü Matris + 390px Günlük Ajanda)
       ========================================================= */
    function renderSchedule() {
      const [year,monthNumber]=state.monthKey.split('-').map(Number); const m={key:state.monthKey,year,month:monthNumber-1,label:new Intl.DateTimeFormat('tr-TR',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(Date.UTC(year,monthNumber-1,1)))};
      const daysInMonth = new Date(m.year, m.month + 1, 0).getDate();
      const monthStart = `${m.year}-${pad2(m.month+1)}-01`;
      const monthEnd = `${m.year}-${pad2(m.month+1)}-${pad2(daysInMonth)}`;
      const kinds = ['Tümü','Grup','Transfer','Liman','Ofis','Bakım','İzin'];

      const kindFilter = j => {
        if (state.schedKind === 'Tümü') return true;
        if (state.schedKind === 'Bakım') return isServiceKind(j.kind);
        return j.kind === state.schedKind;
      };

      const monthJobs = JOBS.filter(j => overlaps(j.start, j.end, monthStart, monthEnd) && kindFilter(j) && matchSearch(j));
      const unassigned = monthJobs.filter(j => isUnassigned(j));

      // Masaüstü tablo satırları: çok günlük iş tek bar (colspan)
      const rowsHtml = VEHICLES.length ? VEHICLES.map(v => {
        const list = monthJobs.filter(j=>plateKey(j.plate)===plateKey(v.plate)).sort((a,b)=>a.start.localeCompare(b.start)||a.time.localeCompare(b.time));
        const lanes=[[]];
        for(const j of list){let lane=lanes.find(l=>l.every(o=>o.end<j.start));if(!lane){lane=[];lanes.push(lane)}lane.push(j)}
        return lanes.map((lane,i)=>{
          let cells='',day=1;
          while(day<=daysInMonth){
            const iso=m.key+'-'+pad2(day),j=lane.find(x=>x.start<=iso&&x.end>=iso);
            if(!j){cells+=`<td class="sched-cell ${iso===TODAY?'today-col':''}">${i===0?`<button type="button" class="fleet-add-cell" aria-label="${esc(v.plate)} · ${iso} · Yeni iş" onclick="rotaFleet.openNewJobModal('${v.plate}','${iso}')">+</button>`:''}</td>`;day++;continue}
            const span=(j.end>=monthEnd?daysInMonth:Number(j.end.slice(8,10)))-day+1,issues=jobIssues(j),conf=issues.some(x=>x.type==='conflict'),short=issues.some(x=>x.type==='shortage');
            const badge=conf?'conflict':short?'shortage':isServiceKind(j.kind)?'service':j.kind==='Grup'?'':'transfer';
            cells+=`<td class="sched-cell" colspan="${span}"><button type="button" class="bar-block ${badge}" onclick="rotaFleet.openDetailModal('${j.id}')" title="${esc(j.program)}"><span>${conf?'Çakışma · ':short?'Koltuk · ':''}${esc(j.code==='—'?j.kind:j.code)}</span></button></td>`;
            day+=span;
          }
          return `<tr>${i===0?`<td class="veh-col" rowspan="${lanes.length}"><div class="entity-name">${esc(v.plate)}</div><small>${v.cap==null?'Kapasite girilmedi':v.cap+' koltuk'} · ${esc(v.status)}</small></td>`:''}${cells}</tr>`;
        }).join('');
      }).join('') : `<tr><td class="veh-col" colspan="${daysInMonth+1}">Araçlar menüsünden filo kaydı ekleyebilirsin.</td></tr>`;

      // 390px Mobil: Ayın tamamını sıkıştırmak yerine seçili günün okunabilir ajandası
      const mobDayJobs = JOBS.filter(j => overlaps(j.start, j.end, state.date, state.date) && kindFilter(j) && matchSearch(j));
      const mobHtml = `
        <div class="date-nav" style="margin-bottom:4px">
          <button class="btn-mini" type="button" onclick="rotaFleet.shiftDate(-1)">‹</button>
          <input class="control tabular" type="date" value="${state.date}" onchange="rotaFleet.setDate(this.value)" />
          <button class="btn-mini" type="button" onclick="rotaFleet.shiftDate(1)">›</button>
          <button class="r-pill ${state.date===TODAY?'active':''}" type="button" onclick="rotaFleet.setDate(rotaFleet.TODAY)">Bugün</button>
        </div>
        ${VEHICLES.map(v => {
          const items = mobDayJobs.filter(j => plateKey(j.plate) === plateKey(v.plate));
          return `
            <div class="entry-card" style="cursor:default">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <strong class="tabular">${esc(v.plate)} · ${v.cap==null?'Kapasite girilmedi':v.cap+' koltuk'}</strong>
                <span class="subtle" style="font-size:11.5px">${esc(v.driver)}</span>
              </div>
              ${items.length ? items.map(it => {
                const iss = jobIssues(it);
                return `<button type="button" class="bar-block ${iss.some(x=>x.type==='conflict')?'conflict':(isServiceKind(it.kind)?'service':(it.kind==='Grup'?'':'transfer'))}" onclick="rotaFleet.openDetailModal('${it.id}')"><span>${esc(it.time)} · ${esc(it.code!=='—'?it.code:it.kind)} · ${esc(it.program)}</span><span>${iss.length?'⚠':esc(it.pax?it.pax+'p':'')}</span></button>`;
              }).join('') : `<button class="btn-mini" type="button" onclick="rotaFleet.openNewJobModal('${v.plate}','${state.date}')">Boş · + Bu araca iş ekle</button>`}
            </div>`;
        }).join('')}
      `;

      return `
        <section class="filter-bar">
          <input class="control tabular" type="month" aria-label="Ay seçimi" value="${state.monthKey}" onchange="rotaFleet.setMonth(this.value)" />
          <div class="pills-row">
            ${kinds.map(k => `<button type="button" class="r-pill ${state.schedKind===k?'active':''}" onclick="rotaFleet.state.schedKind='${k}';rotaFleet.render()">${k==='Bakım'?'Bakım / İzin':k}</button>`).join('')}
          </div>
          <div class="search-wrap">
            <input id="mainSearch" class="control" type="text" value="${esc(state.search)}" placeholder="Plaka, grup veya iş ara..." oninput="rotaFleet.setSearch(this.value)" />
          </div>
        </section>

        <div class="meta-row" style="font-size:11.5px">
          <span class="chip copper">Grup (çok günlük bar)</span>
          <span class="chip blue">Transfer / Liman / Ofis</span>
          <span class="chip svc">İzin / Tamir / Muayene</span>
          <span class="chip err">⚠ Çakışma</span>
          <span class="chip warn">⚠ Yetersiz koltuk</span>
          <span class="subtle">· Boş hücreye tıkla → Yeni iş</span>
        </div>

        <section class="sched-wrap">
          <table class="sched-table">
            <thead>
              <tr>
                <th class="veh-col">Araç / Kapasite</th>
                ${Array.from({length:daysInMonth}, (_,i) => {
                  const dNum = i + 1;
                  const iso = `${m.year}-${pad2(m.month+1)}-${pad2(dNum)}`;
                  const wd = DAY_SHORT[new Date(m.year, m.month, dNum).getDay()];
                  return `<th class="tabular ${iso===TODAY?'today-col':''}">${dNum}<div style="font-size:9.5px;opacity:.75">${wd}</div></th>`;
                }).join('')}
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </section>

        <section class="sched-mobile-agenda">${mobHtml}</section>

        <section class="section-block">
          <div class="day-heading"><span>Atanmayanlar (${m.label})</span><span class="subtle tabular">${unassigned.length} kayıt</span></div>
          <div class="day-cards">
            ${unassigned.length ? unassigned.map(j => `
              <article tabindex="0" class="entry-card warn-row grid-today-job" onclick="rotaFleet.openAssignModal('${j.id}')">
                <strong class="tabular">${fmtShort(j.start)}</strong>
                <span class="chip miss">${esc(j.kind)}</span>
                <div><div class="entity-name tabular">${esc(j.code)} · ${esc(j.agency)}</div><div class="meta-row">${fmtShort(j.start)} – ${fmtShort(j.end)} · ${esc(j.program)}</div></div>
                <div class="meta-row">Rehber: ${esc(j.guide || '—')}</div>
                <div class="tabular"><strong>${j.pax??'—'}</strong> PAX</div>
                <div><button class="btn-mini accent" type="button">Araç ata</button></div>
              </article>
            `).join('') : `<div class="empty-row"><span>Bu ayda aracı atanmamış kayıt yok.</span></div>`}
          </div>
        </section>
      `;
    }

    /* =========================================================
       3) GRUPLAR GÖRÜNÜMÜ
       ========================================================= */
    function renderGroups() {
      const groups = JOBS.filter(j => j.kind === 'Grup').filter(j => {
        if (state.groupScope === 'active') return j.end >= TODAY;
        if (state.groupScope === 'past') return j.end < TODAY;
        return true;
      }).filter(matchSearch).sort((a,b) => a.start.localeCompare(b.start));

      return `
        <section class="filter-bar">
          <div class="pills-row">
            ${[['active','Yaklaşan ve sahadaki'],['past','Geçmiş'],['all','Tümü']].map(([k,l]) => `
              <button type="button" class="r-pill ${state.groupScope===k?'active':''}" onclick="rotaFleet.state.groupScope='${k}';rotaFleet.render()">${l}</button>
            `).join('')}
          </div>
          <div class="search-wrap">
            <input id="mainSearch" class="control" type="text" value="${esc(state.search)}" placeholder="Grup, talep no, acente, plaka veya tedarikçi ara..." oninput="rotaFleet.setSearch(this.value)" />
            ${state.search ? `<button class="clear-x" type="button" onclick="rotaFleet.setSearch('')">×</button>` : ''}
          </div>
        </section>

        <section class="section-block">
          <div class="day-heading"><span>Araç Operasyon Grupları</span><span class="subtle tabular">${groups.length} grup</span></div>
          <div class="day-cards">
            ${groups.length ? groups.map(j => {
              const days = diffDays(j.start, j.end);
              const iss = jobIssues(j);
              const unassigned = isUnassigned(j);
              return `
                <article tabindex="0" class="entry-card ${unassigned?'warn-row':''} grid-groups-list" onclick="rotaFleet.openDetailModal('${j.id}')">
                  <div>
                    <div class="entity-name tabular">${esc(j.code)} <span class="subtle" style="font-size:11.5px;font-weight:500">${esc(j.reqNo)}</span></div>
                    <div class="meta-row">${esc(j.agency)}</div>
                  </div>
                  <div class="tabular"><div>${fmtShort(j.start)} – ${fmtShort(j.end)}</div><div class="subtle" style="font-size:11.5px">${days} gün</div></div>
                  <div class="tabular"><strong>${j.pax??'—'}</strong> PAX</div>
                  <div>
                    <div class="entity-name tabular">${j.plate ? esc(j.plate) : '<span style="color:var(--copper)">Atanmamış</span>'}</div>
                    <div class="meta-row">${esc(j.supplier || 'Tedarikçi yok')}</div>
                  </div>
                  <div>
                    <div class="meta-row">Şoför: ${esc(j.driver || '—')}</div>
                    <div class="meta-row subtle">Rehber: ${esc(j.guide || '—')}</div>
                  </div>
                  <div class="pills-row" onclick="event.stopPropagation()">
                    ${iss.length ? iss.map(i => `<span class="chip ${i.cls}">${esc(i.text)}</span>`).join('') : `<span class="chip ok">${esc(j.status)}</span>`}
                    <button class="btn-mini ${unassigned?'accent':''}" type="button" onclick="rotaFleet.openAssignModal('${j.id}')">${unassigned?'Araç ata':'Değiştir'}</button>
                  </div>
                </article>
              `;
            }).join('') : `<div class="empty-row"><span>Arama veya kapsamla eşleşen grup yok.</span></div>`}
          </div>
        </section>
      `;
    }

