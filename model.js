(function (root, factory) {
  const model = factory();
  if (typeof module === 'object' && module.exports) module.exports = model;
  else root.Rota = model;
})(globalThis, function () {
  'use strict';
  const groups = [
    {id:'DEMO-101', route:'İstanbul · Kapadokya', start:'2027-02-03', end:'2027-02-06', pax:24, guide:'Rehber A', vehicle:'Araç 12', hotel:'Taş Avlu (kurgu)', restaurant:'Avlu Mutfağı (kurgu)', shop:'Atölye Ziyareti (kurgu)', meeting:'09:00 · Otel lobisi'},
    {id:'DEMO-102', route:'Pamukkale · Efes', start:'2027-02-05', end:'2027-02-07', pax:18, guide:'Rehber A', vehicle:'Araç 30', hotel:'Traverten Evi (kurgu)', restaurant:'', shop:'Yerel üretim durağı (kurgu)', meeting:'08:30 · Otel lobisi'},
    {id:'DEMO-103', route:'İstanbul · Boğaz', start:'2027-02-08', end:'2027-02-09', pax:12, guide:'Rehber C', vehicle:'Araç 18', hotel:'Kıyı Konak (kurgu)', restaurant:'Liman Sofrası (kurgu)', shop:'Planlanmadı', meeting:'10:00 · Otel lobisi'},
    {id:'DEMO-104', route:'Kapadokya · Avanos', start:'2027-02-11', end:'2027-02-13', pax:30, guide:'Rehber D', vehicle:'Araç 26', hotel:'Vadi Teras (kurgu)', restaurant:'Vadi Mutfağı (kurgu)', shop:'Seramik atölyesi (kurgu)', meeting:'09:30 · Otel lobisi'},
    {id:'DEMO-105', route:'Efes · Şirince', start:'2027-02-12', end:'2027-02-14', pax:16, guide:'Rehber E', vehicle:'Araç 26', hotel:'Zeytin Konak (kurgu)', restaurant:'Köy Sofrası (kurgu)', shop:'Planlanmadı', meeting:'08:45 · Otel lobisi'},
    {id:'DEMO-106', route:'Pamukkale · Denizli', start:'2027-02-18', end:'2027-02-20', pax:20, guide:'Rehber F', vehicle:'Araç 12', hotel:'Su Bahçesi (kurgu)', restaurant:'Bahçe Sofrası (kurgu)', shop:'Planlanmadı', meeting:'08:15 · Otel lobisi'}
  ];
  const fields = [['guide','Rehber'],['vehicle','Araç'],['hotel','Otel'],['restaurant','Restoran'],['shop','Mağaza / ziyaret'],['meeting','Buluşma']];
  const overlap = (a,b) => a.start <= b.end && b.start <= a.end;
  const normalize = value => value.trim().toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replaceAll('ı','i');
  function issues(g, all=groups) {
    const list = fields.filter(([key])=>key!=='shop' && !g[key]).map(([,label])=>label+' bilgisi eksik');
    for (const [key,label] of fields.slice(0,2)) {
      for (const other of all) {
        if (g.id!==other.id && g[key] && g[key]===other[key] && overlap(g,other)) list.push(label+' çakışması: '+other.id);
      }
    }
    return list;
  }
  function filter(query='', status='', all=groups) {
    const q=normalize(query);
    return all.filter(g => (!q || q.split(/\s+/).every(term=>normalize([g.id,g.route,g.guide].join(' ')).includes(term)))
      && (!status || status===(issues(g,all).length?'review':'ready')));
  }
  function metrics(set, all=groups) {
    const ready=set.filter(g=>!issues(g,all).length).length;
    return {groups:set.length,pax:set.reduce((n,g)=>n+g.pax,0),ready,review:set.length-ready};
  }
  const escapeCell = (v) => '"' + String(v ?? '').replaceAll('"','""') + '"';
  function guideCsv(g, all=groups) {
    const warnings=issues(g,all);
    return '\ufeff'+[['Alan','Değer'],['Grup',g.id],['Rota',g.route],['Başlangıç',g.start],['Bitiş',g.end],['Misafir',g.pax],
      ...fields.map(([key,label])=>[label,g[key]||'Eksik']),['Durum',warnings.length?'Kontrol gerekli':'Hazır'],
      ...warnings.map(w=>['Uyarı',w]),['Veri türü','Kurgusal portföy verisi']]
      .map(row=>row.map(escapeCell).join(';')).join('\r\n')+'\r\n';
  }
  return {groups, fields, issues, filter, metrics, guideCsv, overlap};
});
