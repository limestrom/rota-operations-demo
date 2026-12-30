const raIntentLabels={overview:'Grup özeti',dates:'Tur tarihleri',pax:'Plan PAX',guide:'Rehber',hotel:'Otel giriş ve çıkışları',region:'Bölge girişleri',meal:'Restoranlar',transfer:'Transferler'};
function raIntents(question){
  const q=question.toLocaleLowerCase('tr-TR').normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/ı/g,'i');
  if(/\b(?:sil|degistir|gonder|iptal et|rezervasyon yap|rezervasyon olustur|odeme yap|ma(il|ilini) at)\b/u.test(q))return [];
  const tests={overview:/\b(?:ozet\w*|genel|bilgi\w*)\b/,dates:/\b(?:gelis\w*|donus\w*|ayrilis\w*|tur tarih\w*)\b/,pax:/\b(?:pax|kisi\w*|misafir say\w*|kac yolcu)\b/,guide:/\b(?:rehber\w*|kilavuz\w*)\b/,hotel:/\b(?:otel\w*|konakla\w*|check[ -]?(?:in|out))\b/,region:/\b(?:bolge\w*|sehir giris\w*)\b/,meal:/\b(?:restoran\w*|yemek\w*|ogle\w*|aksam yemegi)\b/,transfer:/\b(?:transfer\w*|alis saat\w*|ucus\w*|havali\w*)\b/};
  return Object.keys(tests).filter(k=>tests[k].test(q));
}
const raText=x=>docText(x,150);
const raDate=x=>docDate(x)||'';
function raJoin(...bits){return bits.filter(Boolean).join(' · ');}
function raRows(group,intents,{extra=[],transfers=[],errors=[]}={}){
  const doc=docGroup(group),link='/belgeler?grup='+encodeURIComponent(group.id);
  const rows=[];
  const add=(kind,lines,label,url,warning='')=>rows.push({kind,title:raIntentLabels[kind],lines,source:{label,url},warning});
  const pax=(typeof group.pax==='number'||typeof group.pax==='string'&&group.pax.trim()!=='')&&Number.isSafeInteger(Number(group.pax))&&Number(group.pax)>=0?Number(group.pax):null;
  const planned=pax===null?'Planlanan kişi adedi kayıtlı değil.':pax+' kişi (plan PAX; gerçekleşen sayı değil).';
  const guide=doc.guide?doc.guide:'Rehber adı kayıtlı değil.';
  const dates=[doc.arrival?'Geliş: '+doc.arrival:'Geliş tarihi kayıtlı değil.',doc.departure?'Ayrılış: '+doc.departure:'Ayrılış tarihi kayıtlı değil.'];
  for(const type of intents){
    if(type==='overview'){add(type,[...dates,planned,'Rehber: '+guide],'Rota grup dosyası',link);continue;}
    if(type==='pax'){add(type,[planned],'Rota grup dosyası',link);continue;}
    if(type==='dates'){add(type,dates,'Rota grup dosyası',link);continue;}
    if(type==='guide'){add(type,[guide],'Rota grup dosyası',link);continue;}
    if(type==='hotel'){
      const label=(h,s)=>raJoin(h.hotel||'Otel adı yok',h.city,(h.from||'Giriş bilinmiyor')+' → '+(h.to||'Çıkış bilinmiyor'),s);
      const stays=[...doc.route.map(h=>label(h,'Grup rotası')),...extra.slice(0,160).map(h=>label({hotel:raText(h.hotel),city:raText(h.city),from:raDate(h.from),to:raDate(h.to)},'Otel Excel kaydı'))];
      add(type,[...new Set(stays)],'Grup belgeleri · Konaklama',link,errors.includes(type)?'Excel konaklama kayıtları okunamadı; sonuç eksik olabilir.':'');continue;
    }
    if(type==='region'){
      add(type,doc.region.map(x=>raJoin(x.from,x.city)),'Grup dosyasındaki bölge bilgisi',link);continue;
    }
    if(type==='meal'){
      add(type,doc.restaurants.map(x=>raJoin(x.date,x.city,x.name)),'Grup dosyasındaki restoran bilgisi',link);continue;
    }
    if(type==='transfer'){
      const lines=transfers.filter(t=>t.groupId===group.id).map(normalizeTransfer).filter(Boolean).map(t=>({t,w:transferWindow(t)}))
        .sort((a,b)=>a.w.start-b.w.start).map(({t,w})=>raJoin(w.day+' '+w.time,t.kind==='arrival'?'Varış':'Kalkış',t.flight,t.from+' → '+t.to,transferStates[t.status]));
      add(type,lines.slice(0,100),'Plan · Transfer kayıtları','/#operasyon-masasi',errors.includes(type)?'Transfer kaynağı okunamadı.':lines.length>100?'İlk 100 kayıt gösteriliyor.':'');
    }
  }
  return rows;
}
async function rotaAssistantRequest(request,env,url,user,identity){
  if(!['owner','operator'].includes(identity.role))return teamReply({error:teamNoAccess},403);
  if(!['GET','POST'].includes(request.method))return teamReply({error:'İşlem desteklenmiyor.'},405);
  if(request.method==='POST'&&request.headers.get('Origin')!==url.origin)return teamReply({error:'İstek doğrulanamadı.'},403);
  try{
    if(request.method==='GET')return teamReply({groups:teamGroups(await loadSharedState(env)),examples:raIntentLabels});
    const raw=await request.text();if(raw.length>1100)return teamReply({error:'Soru çok uzun.'},413);
    let input;try{input=JSON.parse(raw);}catch{return teamReply({error:'Geçersiz soru.'},400);}
    if(!Number.isSafeInteger(input?.group)||input.group<1||typeof input?.question!=='string'||!input.question.trim()||input.question.length>240)
      return teamReply({error:'Grup seç ve en fazla 240 karakterlik bir soru yaz.'},400);
    const shared=await loadSharedState(env);
    const group=shared.groups.find(g=>g.id===input.group&&!g.sheetInactive);
    if(!group)return teamReply({error:'Grup bulunamadı.'},404);
    const intents=raIntents(input.question);const scope={extra:[],transfers:[],errors:[]};
    await Promise.all(intents.map(async k=>{
      if(k==='hotel')try{const a=await readGroupImport(env,group.id);scope.extra=a.records.hotels;}catch{scope.errors.push(k);}
      if(k==='transfer')try{const prior=await env.BUCKET.get('rota-transfers-v1.json'),value=prior?JSON.parse(await prior.text()):[];
        const items=Array.isArray(value)?value:value?.items;if(!Array.isArray(items))throw Error('Invalid transfer store');
        scope.transfers=items.filter(x=>x.groupId===group.id);}catch{scope.errors.push(k);}
    }));
    return teamReply({group:{id:group.id,name:raText(group.name)},records:raRows(group,intents,scope),
      note:intents.length?'Yanıt yalnız seçili grubun Rota kayıtlarından geliyor.':'Bu soru tipi desteklenmiyor. Otel, bölge, restoran, rehber, kişi adedi, tur tarihi veya transfer sorabilirsin. Bu ekran kayıtlarda değişiklik yapmaz.'});
  }catch{return teamReply({error:'Rota kayıtları şu anda okunamadı.'},503);}
}
