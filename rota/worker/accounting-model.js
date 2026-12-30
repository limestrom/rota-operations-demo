// Pure rules, shared by the server and the Muhasebe screen.
const accSides={customer:'Müşteri',vendor:'Tedarikçi'};
const accCategories={package:'Tur paketi',optional:'Opsiyonel tur',commission:'Mağaza komisyonu',hotel:'Otel',restaurant:'Restoran',entrance:'Giriş / müze',transfer:'Transfer',flight:'Uçuş',guide:'Rehber',tour:'Tur',other:'Diğer'};
const accAccounts={'600':'Yurt içi satışlar','601':'Yurt dışı satışlar','602':'Diğer gelirler','740':'Hizmet üretim maliyeti','760':'Pazarlama, satış ve dağıtım','770':'Genel yönetim giderleri','100':'Kasa','102':'Bankalar','108':'Diğer hazır değerler','120':'Alıcılar','191':'İndirilecek KDV','320':'Satıcılar','391':'Hesaplanan KDV','610':'Satıştan iadeler','649':'Diğer olağan gelir ve kârlar','659':'Diğer olağan gider ve zararlar'};
const accLineAccounts={customer:['601','600','602'],vendor:['740','760','770']};
const accMethods={bank:'Banka havalesi',cash:'Nakit',card:'Kredi kartı',mailorder:'Mail order'};
const accMethodAccount={bank:'102',cash:'100',card:'108',mailorder:'108'};
const accInvoiceStates={draft:'Taslak',confirmed:'Onaylı',cancelled:'İptal'};
const accCreditStates={pending:'Onay bekliyor',confirmed:'Onaylı',rejected:'Reddedildi',cancelled:'Geri alındı'};
const accCurrencies=['USD','EUR','TRY','GBP'];
const accDigits=currency=>new Intl.NumberFormat('en',{style:'currency',currency}).resolvedOptions().maximumFractionDigits;
const accInt=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
// Half-up division on whole numbers: no floating point in money.
function accDiv(a,b){const x=BigInt(a),y=BigInt(b),neg=x<0n,q=((neg?-x:x)*2n+y)/(2n*y);return Number(neg?-q:q);}
// "1.250,50", "1250,5", "1250.50" → whole units of 10^-digits. null when unclear.
function accParse(raw,digits,min=1){
  let s=String(raw??'').trim().replace(/\s/g,'');
  if(s.includes(',')){if(!/^(?:\d+|\d{1,3}(?:\.\d{3})+),\d+$/.test(s))return null;s=s.replace(/\./g,'').replace(',','.');}
  else if(/^\d{1,3}(?:\.\d{3}){2,}$/.test(s))s=s.replace(/\./g,'');
  else if(!/^\d+(?:\.\d+)?$/.test(s)||/^[1-9]\d{0,2}\.\d{3}$/.test(s)&&digits<3)return null;
  const [a,b='']=s.split('.');if(b.length>digits||a.length>11)return null;
  const n=Number(a+b.padEnd(digits,'0'));return Number.isSafeInteger(n)&&n>=min?n:null;
}
function accTotals(lines,mode,bp){
  const totals=lines.map(l=>accDiv(BigInt(l.qty)*BigInt(l.price)*BigInt(10000-l.discount),10000000n)),sum=totals.reduce((a,b)=>a+b,0);
  const subtotal=mode==='included'?accDiv(BigInt(sum)*10000n,10000+bp):sum,total=mode==='included'?sum:sum+accDiv(BigInt(sum)*BigInt(bp),10000);
  return {lines:totals,subtotal,tax:total-subtotal,total};
}
// Returns {value} or {error}. Prices and quantities arrive as whole numbers.
function accInvoice(raw){
  const text=(v,max)=>typeof v==='string'&&v.trim().length<=max?v.trim():null,no=error=>({error});
  if(!raw||!Object.hasOwn(accSides,raw.side))return no('Fatura türü geçersiz.');
  const date=docDate(raw.date),due=docDate(raw.due),currency=raw.currency,externalNo=text(raw.externalNo??'',60),taxNote=text(raw.taxNote??'',160),note=text(raw.note??'',500);
  if(!date||!due)return no('Fatura ve vade tarihini gir.');
  if(due<date)return no('Vade, fatura tarihinden önce olamaz.');
  if(!accCurrencies.includes(currency))return no('Para birimini seç.');
  if(externalNo===null||taxNote===null||note===null)return no('Metin alanlarından biri çok uzun.');
  if(!['included','excluded'].includes(raw.taxMode)||!accInt(raw.taxBp,0,10000))return no('Vergi oranı 0–100 arasında olmalı.');
  if(!Array.isArray(raw.lines)||!raw.lines.length||raw.lines.length>200)return no('En az bir fatura satırı ekle.');
  const lines=[];
  for(const [i,l] of raw.lines.entries()){
    const item=text(l?.item,200);
    if(!item||!accInt(l.qty,1,100000000)||!accInt(l.price,0,99999999999)||!accInt(l.discount??0,0,10000)||!Object.hasOwn(accCategories,l.category)||!accLineAccounts[raw.side].includes(l.account))return no((i+1)+'. satırı kontrol et: açıklama, miktar, fiyat ve hesap gerekli.');
    lines.push({item,qty:l.qty,price:l.price,discount:l.discount??0,category:l.category,account:l.account});
  }
  const sums=accTotals(lines,raw.taxMode,raw.taxBp);
  if(!accInt(sums.total,1,9999999999999))return no('Fatura toplamı sıfırdan büyük olmalı.');
  return {value:{side:raw.side,date,due,currency,digits:accDigits(currency),externalNo,taxNote,note,taxMode:raw.taxMode,taxBp:raw.taxBp,lines:lines.map((l,i)=>({...l,pos:i+1,total:sums.lines[i]})),subtotal:sums.subtotal,tax:sums.tax,total:sums.total}};
}
// The rate of the day, or the closest earlier one within 10 days (weekends, holidays).
function accRate(rates,currency,date){
  if(currency==='TRY')return {rate:1,date,source:''};
  const min=new Date(Date.parse(date+'T00:00:00Z')-10*86400000).toISOString().slice(0,10);let best=null;
  for(const r of rates)if(r.currency===currency&&r.date<=date&&r.date>=min&&(!best||r.date>best.date))best=r;
  return best;
}
function accConvert(rates,minor,currency,date,to='USD'){
  if(currency===to)return {minor,note:''};
  const a=accRate(rates,currency,date),b=accRate(rates,to,date);
  if(!a||!b)return {minor:null,note:'Kur yok'};
  const factor=a.rate/b.rate;
  return {minor:Math.round(minor/10**accDigits(currency)*factor*10**accDigits(to)),note:'1 '+currency+' = '+factor.toFixed(4)+' '+to+' · '+(currency==='TRY'?b:a).date};
}
const accShare=(minor,part,whole)=>whole?accDiv(BigInt(minor)*BigInt(part),whole):0;
// Sales, costs and commissions, net of tax. scope: {groupId} or {from,to}.
function accProfit(data,scope={},to='USD'){
  const hit=(groupId,date)=>(scope.groupId==null||groupId===scope.groupId)&&(!scope.from||date>=scope.from)&&(!scope.to||date<=scope.to);
  const rows=[],add=(part,row)=>{const c=accConvert(data.rates,row.minor,row.currency,row.date,to);rows.push({part,...row,base:c.minor,rateNote:c.note});};
  const byId=new Map(data.invoices.map(i=>[i.id,i]));
  for(const i of data.invoices){
    if(i.status!=='confirmed'||!hit(i.groupId,i.date))continue;
    let left=i.subtotal;
    i.lines.forEach((l,n)=>{const sum=i.lines.reduce((a,b)=>a+b.total,0),net=n===i.lines.length-1?left:accShare(i.subtotal,l.total,sum);left-=net;
      add(i.side==='vendor'?'cost':l.category==='commission'?'commission':'sale',{no:i.no,name:i.partyName,item:l.item,category:l.category,groupId:i.groupId,date:i.date,currency:i.currency,digits:i.digits,minor:net,state:'Fatura'});});
  }
  for(const c of data.credits){
    const i=byId.get(c.invoiceId);if(!i||c.status!=='confirmed'||!hit(i.groupId,c.date))continue;
    add(i.side==='vendor'?'cost':'sale',{no:c.no+' · '+i.no,name:i.partyName,item:c.reason,category:'other',groupId:i.groupId,date:c.date,currency:i.currency,digits:i.digits,minor:-accShare(c.minor,i.subtotal,i.total),state:c.kind==='credit'?'Dekont':'Kayıttan düşme'});
  }
  const linked=new Set(data.invoices.filter(i=>i.entryId&&i.status!=='cancelled').map(i=>i.entryId));
  for(const e of data.entries){
    if(e.stage!=='actual'||linked.has(e.id)||!hit(e.groupId,e.date))continue;
    add(e.kind==='income'?'sale':'cost',{no:'—',name:'Grup finansı',item:e.item,category:e.kind==='staff'?'guide':'other',groupId:e.groupId,entryId:e.id,date:e.date,currency:e.currency,digits:e.digits,minor:e.minor,state:'Finans kalemi'});
  }
  // Group rows are estimates: the confirmed invoice made from them takes their place.
  let pending=0,pendingMissing=0;
  for(const s of data.services||[]){
    const date=s.date||s.arrival;if(!date||!hit(s.groupId,date))continue;
    const row={no:'—',name:s.supplier||(s.kind==='commission'?s.name:''),item:s.name,category:s.kind,groupId:s.groupId,date,state:'Grup maliyeti'};
    if(s.costTotal&&s.costInvoice?.status!=='confirmed')add('cost',{...row,currency:s.costCurrency,digits:accDigits(s.costCurrency),minor:s.costTotal});
    if(s.saleTotal&&s.saleInvoice?.status!=='confirmed'){
      if(s.kind==='commission')add('commission',{...row,state:'Mağaza satırı',currency:s.saleCurrency,digits:accDigits(s.saleCurrency),minor:s.saleTotal});
      else{const c=accConvert(data.rates,s.saleTotal,s.saleCurrency,date,to).minor;if(c===null)pendingMissing++;else pending+=c;}
    }
  }
  const total=part=>rows.filter(r=>r.part===part).reduce((a,r)=>a+(r.base??0),0),sale=total('sale'),cost=total('cost'),commission=total('commission');
  return {rows,sale,cost,commission,profit:sale+commission-cost,pending,missing:rows.filter(r=>r.base===null).length+pendingMissing};
}
function accAging(invoices,side,today){
  const result=new Map();
  for(const i of invoices){
    if(i.side!==side||i.status!=='confirmed'||i.open<=0)continue;
    const key=i.partyId+'|'+i.currency,late=Math.round((Date.parse(today)-Date.parse(i.due))/86400000);
    if(!result.has(key))result.set(key,{partyId:i.partyId,name:i.partyName,currency:i.currency,digits:i.digits,buckets:[0,0,0,0],total:0});
    const row=result.get(key);row.buckets[late<=0?0:late<=30?1:late<=60?2:3]+=i.open;row.total+=i.open;
  }
  return [...result.values()].sort((a,b)=>a.name.localeCompare(b.name,'tr')||a.currency.localeCompare(b.currency));
}
// Double entry, worked out from the documents. Every slip balances.
function accJournal(data){
  const slips=[],byId=new Map(data.invoices.map(i=>[i.id,i]));
  const slip=(date,no,text,doc,rows)=>slips.push({date,no,text,currency:doc.currency,digits:doc.digits,rows:rows.filter(r=>r[1]||r[2]).map(([account,debit,credit])=>({account,debit,credit}))});
  for(const i of data.invoices){
    if(i.status!=='confirmed')continue;
    const sum=i.lines.reduce((a,l)=>a+l.total,0),nets=new Map();let left=i.subtotal;
    i.lines.forEach((l,n)=>{const net=n===i.lines.length-1?left:accShare(i.subtotal,l.total,sum);left-=net;nets.set(l.account,(nets.get(l.account)||0)+net);});
    slip(i.date,i.no,(i.side==='customer'?'Satış faturası · ':'Alış faturası · ')+i.partyName,i,i.side==='customer'
      ?[['120',i.total,0],...[...nets].map(([a,n])=>[a,0,n]),['391',0,i.tax]]
      :[...[...nets].map(([a,n])=>[a,n,0]),['191',i.tax,0],['320',0,i.total]]);
  }
  for(const p of data.payments){
    if(p.voided)continue;
    const cash=accMethodAccount[p.method],party=p.side==='customer'?'120':'320',incoming=(p.side==='customer')===(p.kind==='payment');
    slip(p.date,p.no,(p.kind==='refund'?'İade · ':incoming?'Tahsilat · ':'Ödeme · ')+p.partyName,p,incoming?[[cash,p.minor,0],[party,0,p.minor]]:[[party,p.minor,0],[cash,0,p.minor]]);
  }
  for(const c of data.credits){
    const i=byId.get(c.invoiceId);if(!i||c.status!=='confirmed')continue;
    if(c.kind==='writeoff')slip(c.date,c.no,'Kayıttan düşme · '+i.partyName,i,i.side==='customer'?[['659',c.minor,0],['120',0,c.minor]]:[['320',c.minor,0],['649',0,c.minor]]);
    else{const net=accShare(c.minor,i.subtotal,i.total),tax=c.minor-net;
      slip(c.date,c.no,(i.side==='customer'?'Alacak dekontu · ':'Tedarikçi iade faturası · ')+i.partyName,i,i.side==='customer'?[['610',net,0],['391',tax,0],['120',0,c.minor]]:[['320',c.minor,0],[i.lines[0].account,0,net],['191',0,tax]]);}
  }
  return slips.sort((a,b)=>b.date.localeCompare(a.date)||b.no.localeCompare(a.no));
}
// TCMB daily XML: forex buying, per one unit.
function accTcmb(xml){
  const out={};
  for(const block of String(xml).matchAll(/<Currency\b([^>]*)>([\s\S]*?)<\/Currency>/g)){
    const code=/CurrencyCode="([A-Z]{3})"/.exec(block[1])?.[1],unit=Number(/<Unit>\s*(\d+)/.exec(block[2])?.[1]||1),rate=Number(/<ForexBuying>\s*([\d.]+)/.exec(block[2])?.[1]);
    if(code&&rate>0&&unit>0)out[code]=rate/unit;
  }
  return out;
}
