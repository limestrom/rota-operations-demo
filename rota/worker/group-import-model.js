const gxLabels={group:'Grup / PNR',hotel:'Otel',city:'Şehir',from:'Giriş tarihi',to:'Çıkış tarihi',item:'Tutar açıklaması',amount:'Tutar',currency:'Para birimi',date:'Hizmet tarihi',ref:'Belge / teklif no'};
const gxModes={hotels:['group','hotel','city','from','to'],amounts:['group','item','amount','currency','date','ref']};
const gxRequired={hotels:['hotel','city','from','to'],amounts:['item','amount','currency']};
const gxAlias={group:['Group','Group code','PNR','Grup','Grup kodu'],hotel:['Hotel','Otel adı'],city:['City','Bölge'],from:['Check-in','Check in','Giriş','Check in date'],to:['Check-out','Check out','Çıkış','Check out date'],item:['Açıklama','Description','Service','Hizmet','Kalem','Otel'],amount:['Amount','Total','Fiyat','Toplam','Net tutar'],currency:['Currency','Döviz','Kur cinsi'],date:['Tarih','Date','Service date'],ref:['Reference','Ref','Belge no','Teklif no','Invoice']};
const gxText=(value,limit)=>typeof value==='string'&&value.trim().length<=limit?value.trim():null;
const gxCurrency=v=>({TL:'TRY','₺':'TRY','€':'EUR','£':'GBP'}[v]||v);
const gxKnown=new Set(Intl.supportedValuesOf('currency'));
function gxMoney(raw,currency,format='plain'){
  const unit=gxCurrency(String(currency??'').trim().toUpperCase());
  if(!gxKnown.has(unit))return null;
  const digits=new Intl.NumberFormat('en',{style:'currency',currency:unit}).resolvedOptions().maximumFractionDigits;
  let s=String(raw??'').trim();
  if(format==='tr'){if(!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d+)?$/.test(s))return null;s=s.replace(/\./g,'').replace(',','.');}
  else if(format==='en'){if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(s))return null;s=s.replace(/,/g,'');}
  else if(!/^\d+(?:\.\d+)?$/.test(s))return null;
  const [a,b='']=s.split('.');
  if(a.length>10||b.length>digits)return null;
  const minor=Number(a+b.padEnd(digits,'0'));
  return Number.isSafeInteger(minor)&&minor>0&&minor<=9999999999999?{currency:unit,minor,digits}:null;
}
function gxShowMoney(v){
  const n=String(v.minor).padStart(v.digits+1,'0');
  return v.currency+' '+(v.digits?n.slice(0,-v.digits)+'.'+n.slice(-v.digits):n);
}
function gxMatch(value,g){
  const key=tiKey(value);
  return !!key&&[g.name,g.code,g.groupCode,g.pnr,g.reservationCode].some(x=>x&&(tiKey(x)===key||String(x).split(/[\/|]/).some(v=>tiKey(v)===key)));
}
function gxHotel(raw){
  const hotel=gxText(raw.hotel,160),city=gxText(raw.city,120),from=docDate(raw.from),to=docDate(raw.to);
  if(!hotel||!city||!from||!to||from>=to||!tiKey(hotel)||!tiKey(city))return null;
  return {hotel,city,from,to};
}
function gxCost(raw){
  const item=gxText(raw.item,180),ref=gxText(raw.ref??'',120),date=raw.date?docDate(raw.date):'';
  if(!item||!tiKey(item)||ref===null||raw.date&&!date)return null;
  const currency=raw.currency;
  if(!gxKnown.has(currency)||!Number.isSafeInteger(raw.minor)||raw.minor<=0||raw.minor>9999999999999)return null;
  const digits=new Intl.NumberFormat('en',{style:'currency',currency}).resolvedOptions().maximumFractionDigits;
  return {item,ref,date,currency,minor:raw.minor,digits};
}
function gxHotelKey(r){return [tiKey(r.city),tiKey(r.hotel),r.from,r.to].join('|');}
function gxCostKey(r){return [tiKey(r.item),tiKey(r.ref),r.date,r.currency].join('|');}
function gxHotelConflict(a,b){
  if(!a.from&&!a.to)return false;
  if(a.from&&!a.to)return a.from>=b.from&&a.from<b.to;
  if(!a.from&&a.to)return a.to>b.from&&a.to<=b.to;
  return a.from<b.to&&b.from<a.to;
}
function gxCheck(rows,kind,prior){
  const staged=[];
  return rows.map(r=>{
    if(!r.value||r.error)return r;
    const v=r.value,all=[...prior,...staged];
    const match=kind==='hotels'?all.find(x=>gxHotelKey(x)===gxHotelKey(v))??all.find(x=>gxHotelConflict(x,v)):all.find(x=>gxCostKey(x)===gxCostKey(v));
    if(match){
      const duplicate=kind==='hotels'?gxHotelKey(match)===gxHotelKey(v):match.minor===v.minor;
      return {...r,match,error:duplicate?'Mükerrer; kayıt zaten var':kind==='hotels'?'Mevcut konaklamayla tarih çakışıyor':'Aynı kalem / referans / para biriminde farklı tutar'};
    }
    staged.push(v);return r;
  });
}
function gxDraft(rows,map,g,kind,prior,{offset=2,date1904=false,format='plain'}={}){
  return gxCheck(rows.flatMap((row,i)=>{
    const pick=key=>String(row[map[key]]??'').trim();
    if(!gxModes[kind].some(key=>pick(key)))return [];
    const base={line:i+offset,sourceGroup:pick('group'),match:null,error:''};
    if(map.group>=0&&!gxMatch(base.sourceGroup,g))return [{...base,value:null,error:'Grup kodu hedef grupla eşleşmiyor'}];
    if(kind==='hotels'){
      const raw={city:pick('city'),hotel:pick('hotel'),from:tiDate(pick('from'),date1904),to:tiDate(pick('to'),date1904)};
      const value=gxHotel(raw);
      return [{...base,value,error:value?'':'Şehir, otel veya giriş / çıkış tarihi geçersiz'}];
    }
    const money=gxMoney(pick('amount'),pick('currency'),format),date=pick('date'),rawDate=tiDate(date,date1904);
    const value=money&&(!date||rawDate)?gxCost({item:pick('item'),ref:pick('ref'),date:rawDate,...money}):null;
    return [{...base,value,error:value?'':'Açıklama, tutar, para birimi veya tarih geçersiz'}];
  }),kind,prior);
}
