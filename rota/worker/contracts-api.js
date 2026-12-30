const contractText=(v,max)=>typeof v==='string'&&v.trim().length<=max?v.trim():null;
const contractDate=v=>!v||/^20\d\d-(0[1-9]|1[0-2])-([0-2]\d|3[01])$/.test(v)&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
function contractNormalize(raw,old={}){
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
  const limits={kind:12,name:180,city:100,contact:180,contactInfo:240,menuName:180,meal:40,includes:1600,roomType:120,board:60,rateTerms:1800,currency:3,status:20};
  const out={};for(const [key,max] of Object.entries(limits)){out[key]=contractText(raw[key]??old[key]??'',max);if(out[key]===null)return null;}
  if(!['restaurant','hotel'].includes(out.kind)||!out.name||!out.city||!out.currency||!/^[A-Z]{3}$/.test(out.currency)||!['Aktif','Pasif'].includes(out.status||'Aktif'))return null;
  const validFrom=String(raw.validFrom??old.validFrom??''),validTo=String(raw.validTo??old.validTo??'');
  if(!contractDate(validFrom)||!contractDate(validTo)||validFrom&&validTo&&validFrom>validTo)return null;
  out.validFrom=validFrom;out.validTo=validTo;out.status=out.status||'Aktif';
  for(const key of ['price','singleRate','doubleRate','tripleRate']){const v=raw[key]??old[key]??'';if(v===''||v===null){out[key]=null;continue;}const n=Number(v);if(!Number.isFinite(n)||n<0||n>99999999)return null;out[key]=Math.round(n*100)/100;}
  if(out.kind==='restaurant'&&(!out.menuName||out.price==null))return null;
  if(out.kind==='hotel'&&!out.roomType)return null;
  return out;
}
async function contractsRequest(request,env,url,user,identity){
  const reply=(value,status=200,headers={})=>Response.json(value,{status,headers:{'Cache-Control':'no-store',...headers}});
  if(!['owner','operator'].includes(identity.role))return reply({error:teamNoAccess},403);
  const key='rota-contracts-v1.json';
  try{
    const object=await env.BUCKET.get(key),items=object?JSON.parse(await object.text()):[
      {...contractNormalize({kind:'restaurant',name:'Örnek Vadi Restoranı',city:'Kapadokya',menuName:'Örnek Menü A',meal:'Öğle',currency:'EUR',price:24,validFrom:demoDay(-3),validTo:demoDay(90)}),id:'demo-menu',archived:false},
      {...contractNormalize({kind:'hotel',name:'Örnek Kıyı Oteli',city:'İstanbul',roomType:'Standart',board:'BB',currency:'EUR',singleRate:52,doubleRate:74,tripleRate:98,validFrom:demoDay(-3),validTo:demoDay(90)}),id:'demo-hotel',archived:false}
    ];
    if(!Array.isArray(items))return reply({error:'Kontrat veritabanı okunamadı.'},503);
    if(request.method==='GET')return reply({items,revision:object?.etag||'new'});
    if(!['POST','PUT','DELETE'].includes(request.method))return reply({error:'İşlem desteklenmiyor.'},405);
    if(request.headers.get('Origin')!==url.origin)return reply({error:'İstek doğrulanamadı.'},403);
    const bodyText=await request.text();if(bodyText.length>40000)return reply({error:'Kayıt çok büyük.'},413);
    let body;try{body=JSON.parse(bodyText||'{}')}catch{return reply({error:'Geçersiz veri.'},400)}
    if(String(body.revision||'')!==(object?.etag||'new'))return reply({error:'Kontrat veritabanı güncellendi. Yenileyip tekrar dene.',conflict:true},409);
    const actor=String(user.displayName||user.email||'Rota kullanıcısı').slice(0,120),now=new Date().toISOString();
    let next=items;
    if(request.method==='POST'){
      const value=contractNormalize(body.item);if(!value)return reply({error:'Zorunlu alanları ve fiyat bilgilerini kontrol et.'},400);
      next=[...items,{...value,id:crypto.randomUUID(),createdAt:now,createdBy:actor,updatedAt:now,updatedBy:actor,archived:false}];
    }else{
      const id=String(body.id||''),index=items.findIndex(x=>x.id===id);if(index<0)return reply({error:'Kontrat kaydı bulunamadı.'},404);
      next=[...items];
      if(request.method==='DELETE')next[index]={...items[index],archived:true,updatedAt:now,updatedBy:actor};
      else {const value=contractNormalize(body.item,items[index]);if(!value)return reply({error:'Zorunlu alanları ve fiyat bilgilerini kontrol et.'},400);next[index]={...items[index],...value,archived:body.restore===true?false:items[index].archived,updatedAt:now,updatedBy:actor};}
    }
    const saved=await env.BUCKET.put(key,JSON.stringify(next),{onlyIf:object?{etagMatches:object.etag}:{etagDoesNotMatch:'*'}});
    if(!saved)return reply({error:'Kontrat listesi eşzamanlı değişti. Yenileyip tekrar dene.',conflict:true},409);
    return reply({ok:true,items:next,revision:saved.etag});
  }catch{return reply({error:'Kontrat veritabanına ulaşılamadı.'},503)}
}
