// Group cost and sale rows. Shared by the server, the group page and Muhasebe.
const svcKinds={package:'Tur paketi',hotel:'Otel',restaurant:'Restoran',entrance:'Giriş / müze',transfer:'Transfer',flight:'Uçuş',guide:'Rehber',tour:'Tur',optional:'Opsiyonel tur',commission:'Mağaza',other:'Diğer'};
const svcBases={person:'Kişi başı',group:'Grup başı',unit:'Adet'};
const svcStates={planned:'Planlandı',confirmed:'Onaylı',cancelled:'İptal',payable:'İptal · yine ödenecek'};
const svcFold=v=>String(v??'').trim().toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i').replace(/\s+/g,' ');
// Quantities are thousandths, prices are whole cents.
const svcQty=(row,pax)=>row.basis==='person'?Math.max(0,Number(pax)||0)*1000:row.basis==='group'?1000:row.qty;
const svcLive=row=>row.status!=='cancelled';
function svcTotals(row,pax){
  const qty=svcQty(row,pax),live=svcLive(row);
  return {qty,cost:live&&!['package','commission'].includes(row.kind)?accDiv(BigInt(qty)*BigInt(row.cost),1000):0,sale:live&&row.status!=='payable'?accDiv(BigInt(qty)*BigInt(row.sale),1000):0};
}
function svcRow(raw){
  const text=(v,max)=>typeof v==='string'&&v.trim().length<=max?v.trim():null,int=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
  if(!raw||!Object.hasOwn(svcKinds,raw.kind)||!Object.hasOwn(svcBases,raw.basis)||!Object.hasOwn(svcStates,raw.status))return null;
  const out={kind:raw.kind,basis:raw.basis,status:raw.status,name:text(raw.name,180),supplier:text(raw.supplier??'',180),guide:text(raw.guide??'',120),note:text(raw.note??'',300),sourceKey:text(raw.sourceKey??'',400),date:raw.date?docDate(raw.date):'',
    qty:raw.qty,cost:raw.cost,sale:raw.sale,turnover:raw.turnover??0,costCurrency:raw.costCurrency,saleCurrency:raw.saleCurrency,guidePaid:raw.guidePaid===true};
  if(!out.name||[out.supplier,out.guide,out.note,out.sourceKey].includes(null)||raw.date&&!out.date||!int(out.qty,1,100000000)||!['cost','sale','turnover'].every(k=>int(out[k],0,99999999999))||!accCurrencies.includes(out.costCurrency)||!accCurrencies.includes(out.saleCurrency))return null;
  if(['package','commission'].includes(out.kind)){out.cost=0;out.guidePaid=false;}
  if(out.kind!=='commission')out.turnover=0;
  return out;
}
const svcDays=(a,b)=>a&&b&&b>=a?Math.round((Date.parse(b)-Date.parse(a))/86400000):0;
// The contract price for a day; several different matches count as none, so nothing is guessed.
function svcContract(contracts,{kind,name,date,room,meal}){
  const hits=(contracts||[]).filter(c=>!c.archived&&c.kind===kind&&(c.status||'Aktif')==='Aktif'&&svcFold(c.name)===svcFold(name)&&accCurrencies.includes(c.currency)&&(!c.validFrom||date>=c.validFrom)&&(!c.validTo||date<=c.validTo)&&(kind!=='restaurant'||!c.meal||!meal||svcFold(meal).startsWith(svcFold(c.meal))||svcFold(c.meal).startsWith(svcFold(meal))));
  const prices=hits.map(c=>({currency:c.currency,value:kind==='restaurant'?c.price:{single:c.singleRate,double:c.doubleRate,twin:c.doubleRate,triple:c.tripleRate}[room]})).filter(p=>typeof p.value==='number'&&p.value>0);
  const unique=new Set(prices.map(p=>p.currency+p.value));
  return unique.size===1?{currency:prices[0].currency,minor:Math.round(prices[0].value*10**accDigits(prices[0].currency))}:null;
}
// What the operation plan says should be priced. Each row has a key, so a second run adds only what is new.
function svcFromPlan(group,contracts){
  const plan=group.plan||{},rows=[],add=(key,row)=>{if(!rows.some(r=>r.sourceKey===key))rows.push({supplier:'',guide:'',note:'',date:group.arrival||'',basis:'group',qty:1000,cost:0,costCurrency:'USD',sale:0,saleCurrency:'USD',turnover:0,guidePaid:false,status:'planned',priced:false,...row,sourceKey:key});};
  const rooms=[['single','SGL'],['twin','TWN'],['double','DBL'],['triple','TRP'],['quadruple','QUAD']].filter(([k])=>Number(group.rooms?.[k])>0);
  for(const h of plan.hotels||[]){
    if(!h?.hotel||h.status==='İptal')continue;
    const nights=svcDays(h.checkIn,h.checkOut);if(!nights)continue;
    const base={kind:'hotel',supplier:h.supplier||h.hotel,date:h.checkIn,basis:'unit',status:h.status==='Onaylı'?'confirmed':'planned'},key=['hotel',svcFold(h.hotel),h.checkIn];
    if(!rooms.length)add([...key,'-'].join('|'),{...base,name:h.hotel+' · '+nights+' gece',qty:nights*1000,note:'Oda dağılımı girilmemiş'});
    for(const [k,label] of rooms){const p=svcContract(contracts,{kind:'hotel',name:h.hotel,date:h.checkIn,room:k});add([...key,k].join('|'),{...base,name:h.hotel+' · '+label,qty:Number(group.rooms[k])*nights*1000,...(p?{cost:p.minor,costCurrency:p.currency,priced:true}:{})});}
  }
  for(const f of plan.flights||[])if(f?.kind==='İç hat'&&f.flight)add(['flight',svcFold(f.flight),f.date].join('|'),{kind:'flight',name:f.flight+(f.from||f.to?' · '+[f.from,f.to].filter(Boolean).join(' – '):''),date:f.date,basis:'person'});
  const types={Restoran:'restaurant','Müze':'entrance',Tur:'tour',Transfer:'transfer','Mağaza':'commission','Diğer':'other'};
  for(const d of plan.days||[]){
    const kind=types[d?.type];if(!kind||!d.title)continue;
    const meal=kind==='restaurant'?d.meal||'Öğle yemeği':'',p=kind==='restaurant'?svcContract(contracts,{kind:'restaurant',name:d.title,date:d.date,meal}):null;
    add([kind,svcFold(d.title),d.date,svcFold(meal)].join('|'),{kind,name:d.title+(meal?' · '+meal:''),supplier:['restaurant','commission'].includes(kind)?d.title:'',date:d.date,basis:['restaurant','entrance'].includes(kind)?'person':'group',...(p?{cost:p.minor,costCurrency:p.currency,priced:true}:{})});
  }
  for(const t of plan.optionalTours||[]){
    const count=t?.purchasers?.length||0;if(!t?.name||!count)continue;const currency=accCurrencies.includes(String(t.currency||'').toUpperCase())?t.currency.toUpperCase():'USD';
    add(['optional',t.linkId||svcFold(t.name)+'|'+t.date].join('|'),{kind:'optional',name:t.name,date:t.date,basis:'unit',qty:count*1000,sale:Math.round((Number(t.price)||0)*10**accDigits(currency)),saleCurrency:currency});
  }
  for(const name of String(group.guides||'').split(/[,;\n]+/).map(x=>x.trim()).filter(Boolean))add('guide|'+svcFold(name),{kind:'guide',name,supplier:name,guide:name,basis:'unit',qty:(svcDays(group.arrival,group.departure)+1)*1000});
  return rows.map(r=>({...r,date:docDate(r.date)}));
}
// Expected result of one group in one currency. Rows without a rate are counted, never guessed.
function svcSummary(rows,pax,rates,arrival,to='USD'){
  const out={cost:0,sale:0,commission:0,missing:0};
  for(const r of rows){
    const t=svcTotals(r,pax),date=r.date||arrival;
    for(const [part,minor,currency] of [['cost',t.cost,r.costCurrency],[r.kind==='commission'?'commission':'sale',t.sale,r.saleCurrency]]){if(!minor)continue;const c=accConvert(rates,minor,currency,date,to);if(c.minor===null)out.missing++;else out[part]+=c.minor;}
  }
  return {...out,profit:out.sale+out.commission-out.cost};
}
function svcAdvance(rows,pax){
  const m=new Map();
  for(const r of rows){if(!r.guidePaid)continue;const minor=svcTotals(r,pax).cost;if(!minor)continue;const guide=r.guide||'Rehber seçilmemiş',key=guide+'|'+r.costCurrency;if(!m.has(key))m.set(key,{guide,currency:r.costCurrency,minor:0,rows:[]});const x=m.get(key);x.minor+=minor;x.rows.push({name:r.name,date:r.date,minor});}
  return [...m.values()].sort((a,b)=>a.guide.localeCompare(b.guide,'tr'));
}
