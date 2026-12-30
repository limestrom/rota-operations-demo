Object.assign(icons,{
 grid:'<rect x="3" y="3" width="7" height="8" rx="2"/><rect x="14" y="3" width="7" height="5" rx="2"/><rect x="3" y="15" width="7" height="6" rx="2"/><rect x="14" y="12" width="7" height="9" rx="2"/>',
 people:'<circle cx="9" cy="8" r="4"/><path d="M2 20v-1a7 5 0 0 1 14 0v1M16 5a3.5 3.5 0 0 1 0 7m2 3q4 1 4 5"/>',
 pin:'<path d="M20 10q0 5-8 12Q4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.8"/>',
 globeTour:'<path d="M9 17C-1 7 6 2 12 2s13 5 3 15zm0 0 1 5h4l1-5M12 2q-7 6-1 15M12 2q7 6 1 15"/>',
 plane:'<path d="m2 10 8-3 1-4a1.3 1.3 0 0 1 2.5 0l.5 4 8 4v2l-8-1 .1 6 3 2v1l-5-1-5 1v-1l3-2v-6l-8 1z"/>',
 coach:'<rect x="4" y="3" width="16" height="16" rx="4"/><path d="M4 12h16M4 7h16M7 19v3m10-3v3M8 15.5h1m6 0h1"/>',
 contract:'<path d="M7 3h7l4 4v14H7zM14 3v5h5M10 12h5m-5 4h5"/><path d="m4 7-2 2v12h14"/>',
 tune:'<path d="M3 7h4m5 0h9M3 17h10m5 0h3"/><circle cx="9.5" cy="7" r="2.5"/><circle cx="15.5" cy="17" r="2.5"/>',
 pulse:'<path d="M2 12h5l3-8 4 16 3-8h5"/>',tickRing:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
 clockRing:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/>',
 ferry:'<path d="M3 13l9-4 9 4-3 6M3 13l3 6M6 12V6h12v6M10 6V3h4v3M2 21q2-3 5 0 2-3 5 0 2-3 5 0 2-3 5 0"/>'
});
const navItems=[['todaySection','Anasayfa','grid'],['groupsSection','Gruplar','people','/gruplar'],['regionDesk','Bölge Girişi','pin'],['chiosDesk','Opsiyonel Tur Takibi','globeTour'],['operationsDesk','Havalimanı Transferleri','plane'],['fleet','Araç Operasyon','coach'],['contracts','Kontratlar','contract','/kontratlar'],['settings','Ayarlar','tune']];
function navigationState(){
 const current=activeSection==='balloonDesk'?'chiosDesk':activeSection==='workSection'?'settings':activeSection;
 document.querySelectorAll('[data-scroll]').forEach(b=>{b.classList.toggle('active',b.dataset.scroll===current);b.setAttribute('aria-current',b.dataset.scroll===current?'page':'false')});
 const home=current==='todaySection',group=current==='groupsSection',cal=!!supplementaryCalendar[activeSection];
 $('dashboardLayout').hidden=!(home||group||current==='settings'||current==='fleet');
 $('groupsSection').hidden=!group;
 $('todaySection').hidden=!home;
 $('backupSection').hidden=activeSection!=='settings';
 $('fleet').hidden=current!=='fleet';
 $('tourSwitch').hidden=current!=='chiosDesk';
 $('monthStrip').hidden=!group;
 $('topBar').hidden=home||cal||current==='settings'||current==='fleet';
 $('januaryLinks').hidden=true;
 if(current==='fleet')fleetOpen();
 if(current==='chiosDesk')$('tourSwitch').innerHTML=[['chiosDesk','Chios','ferry'],['balloonDesk','Balon','globeTour']].map(([id,label,i])=>'<button class="filter-chip" aria-pressed="'+(id===activeSection)+'" onclick="showSection(this.value)" value="'+id+'">'+icon(i)+label+'</button>').join('');
}
