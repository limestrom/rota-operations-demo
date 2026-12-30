const docLanguages={
 es:{welcome:'¡Bienvenidos a Türkiye!',intro:'Nos alegra recibirles. Aquí encontrarán los datos para su estancia.',group:'Grupo',dates:'Fechas del viaje',contact:'Contacto y emergencias',guide:'Guía',phone:'Teléfono del guía',emergency:'Contacto de emergencia',arrival:'Llegada y punto de encuentro',hotel:'Alojamiento',address:'Dirección del primer hotel',hotelPhone:'Teléfono del primer hotel',tours:'Excursiones opcionales',out:'Traslado de salida',notes:'Información adicional',in:'Entrada',exit:'Salida'},
 en:{welcome:'Welcome to Türkiye!',intro:'We’re glad to have you here. Below are the details for your stay.',group:'Group',dates:'Travel dates',contact:'Contact and emergencies',guide:'Guide',phone:'Guide phone',emergency:'Emergency contact',arrival:'Arrival and meeting point',hotel:'Accommodation',address:'First hotel address',hotelPhone:'First hotel phone',tours:'Optional tours',out:'Departure transfer',notes:'Additional information',in:'Check-in',exit:'Check-out'},
 tr:{welcome:'Türkiye’ye hoş geldiniz!',intro:'Sizi ağırlamaktan mutluluk duyuyoruz. Konaklamanıza ilişkin bilgileri aşağıda bulabilirsiniz.',group:'Grup',dates:'Tur tarihleri',contact:'İletişim ve acil durum',guide:'Rehber',phone:'Rehber telefonu',emergency:'Acil durum irtibatı',arrival:'Varış ve buluşma noktası',hotel:'Konaklama',address:'İlk otelin adresi',hotelPhone:'İlk otelin telefonu',tours:'İsteğe bağlı turlar',out:'Dönüş transferi',notes:'Ek bilgiler',in:'Giriş',exit:'Çıkış'}
};
const docSendKeys={es:'Welcome Letter · Español',en:'Welcome Letter · English',tr:'Welcome Letter · Türkçe',cover:'Grup kapağı',rooming:'Rooming listesi'};
const docSendStatus={draft:'Taslak',ready:'İletime hazır',sent:'Manuel iletildi'};
const docRoomTypes={SGL:'SGL',DBL:'DBL',TWN:'TWN',TRP:'TRP',QUAD:'QUAD',OTHER:'Diğer'};
function docDate(v){
  if(typeof v!=='string'||!/^20\d\d-\d\d-\d\d$/.test(v))return '';
  const t=Date.parse(v+'T00:00:00Z');return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===v?v:'';
}
function docForm(value){
  if(!value||typeof value!=='object'||Array.isArray(value))return null;
  const read=(v,max)=>typeof v==='string'&&v.length<=max?v.trim():v==null?'':null;
  let valid=true;
  const fields=(obj,schema)=>Object.fromEntries(Object.entries(schema).map(([key,max])=>{const v=read(obj?.[key],max);if(v===null)valid=false;return [key,v??''];}));
  const contact=fields(value.contact,{guidePhone:120,emergency:140,hotelAddress:300,hotelPhone:120});
  const letters=Object.fromEntries(Object.keys(docLanguages).map(lang=>[lang,fields(value.letters?.[lang],{arrival:1200,tours:1400,out:1000,notes:1200})]));
  const cover=fields(value.cover,{tipTax:160,restaurants:2200,shops:1500,extras:1500});
  if(value.rooms!=null&&(!Array.isArray(value.rooms)||value.rooms.length>250))return null;
  const rooms=[];
  for(const room of value.rooms??[]){
    const r=fields(room,{number:40,hotel:160,name:170,note:300});
    if(!r.name&&!r.hotel&&!r.number&&!r.note&&!room?.type)continue;
    if(!r.name||(room.type&&!Object.hasOwn(docRoomTypes,room.type)))valid=false;
    rooms.push({...r,type:room.type||''});
  }
  const deliveries=Object.fromEntries(Object.keys(docSendKeys).map(k=>{
    const src=value.deliveries?.[k]??{},status=src.status??'draft',row=fields(src,{target:160,channel:80,note:300,date:10});
    if(!Object.hasOwn(docSendStatus,status)||(row.date&&!docDate(row.date))||(status==='sent'&&(!row.target||!row.channel||!row.date)))valid=false;
    return [k,{...row,status}];
  }));
  return valid?{contact,letters,cover,rooms,deliveries}:null;
}
function docText(v,n=180){return typeof v==='string'?v.trim().slice(0,n):'';}
function docGroup(g){
  const route=(Array.isArray(g.route)?g.route:[]).slice(0,80).map(s=>({city:docText(s?.city),hotel:docText(s?.hotel),from:docDate(s?.from),to:docDate(s?.to)})).filter(x=>x.hotel||x.city).sort((a,b)=>(a.from||'9999').localeCompare(b.from||'9999'));
  const region=(Array.isArray(g.regionInfo?.entries)?g.regionInfo.entries:[]).filter(r=>r?.type==='region').slice(0,100)
   .map(r=>({city:docText(r.city),from:docDate(r.date)})).filter(r=>r.city&&r.from);
  const restaurants=(Array.isArray(g.regionInfo?.entries)?g.regionInfo.entries:[]).filter(r=>r?.type==='meal'||r?.type==='restaurant'||r?.restaurant).slice(0,100)
   .map(r=>({name:docText(r.restaurant||r.hotel||r.venue||r.name),city:docText(r.city),date:docDate(r.date)})).filter(r=>r.name);
  return {id:g.id,name:docText(g.name),guide:docText(g.guide),agency:docText(g.agency),pax:Number.isSafeInteger(Number(g.pax))?Number(g.pax):null,arrival:docDate(g.arrival),departure:docDate(g.departure),route,region,restaurants};
}
function docRoomRows(group,rooms){
  return [['Grup','Otel','Oda no','Oda tipi','Misafir adı','Not'],...rooms.map(r=>[group.name,r.hotel,r.number,r.type,r.name,r.note])];
}
