// Routes shared by the operational modules, group editor, and quick-list bundle.
export const rotaNav = [
  {key:'home',label:'Anasayfa',url:'/'},
  {key:'groups',label:'Gruplar',url:'/gruplar'},
  {key:'regions',label:'Bölge Girişi',url:'/bolge-girisi'},
  {key:'transfers',label:'Transferler',url:'/transferler'},
  {key:'fleet',label:'Araç',url:'/arac'},
  {key:'contracts',label:'Kontratlar',url:'/kontratlar'},
  {key:'accounting',label:'Muhasebe',url:'/muhasebe'},
  {key:'settings',label:'Ayarlar',url:'/ayarlar'},
  {key:'confirmations',label:'Teyit ve Saha',url:'/transferler?sekme=saha',more:true},
  {key:'handover',label:'Vardiya Devri',url:'/transferler?sekme=devir',more:true},
  {key:'finance',label:'Grup Finansı',url:'/grup-finans',more:true},
  {key:'docs',label:'Grup Belgeleri',url:'/belgeler',more:true},
  {key:'team',label:'Ekip',url:'/ekip',more:true,owner:true},
  {key:'fieldInbox',label:'Saha Gelen Kutusu',url:'/saha-gelen',more:true},
  {key:'audit',label:'İşlem Geçmişi',url:'/islem-gecmisi',more:true},
  {key:'projects',label:'İş Takibi',url:'/is-takibi',more:true},
  {key:'assistant',label:'Operasyon Asistanı',url:'/operasyon-asistani',more:true},
  {key:'personal',label:'Kişisel Araçlar',url:'/kisisel',more:true},
  {key:'feedback',label:'Geri Bildirim',url:'/geri-bildirim',more:true},
];
export const rotaDashboardTabs = {
  '#bolge-girisi':'regions','#chios':'regions','#balon':'regions','#arac':'fleet',
  '#ayarlar':'settings','#aylik-program':'groups','#operasyon-masasi':'transfers',
  '#gece-transferleri':'transfers','#program-saha':'confirmations',
  '#vardiya-devir':'handover','#projeler':'projects','#is-takibi':'projects',
};
