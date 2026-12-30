async function documentsRequest(request,env,url,user,identity){
  if(!['owner','operator'].includes(identity?.role))return teamReply({error:teamNoAccess},403);
  if(!['GET','PUT'].includes(request.method))return teamReply({error:'İşlem desteklenmiyor.'},405);
  if(request.method==='PUT'&&request.headers.get('Origin')!==url.origin)return teamReply({error:'İstek doğrulanamadı.'},403);
  try{
    const shared=await loadSharedState(env),groups=shared.groups.filter(g=>!g.sheetInactive&&Number.isSafeInteger(g.id)&&g.id>0);
    if(request.method==='GET'&&!url.searchParams.has('group'))return teamReply({groups:teamGroups(shared)});
    const id=url.searchParams.get('group');
    if(!/^[1-9]\d{0,14}$/.test(id??''))return teamReply({error:'Geçerli grup seç.'},400);
    const group=groups.find(g=>g.id===Number(id));
    if(!group)return teamReply({error:'Grup bulunamadı.'},404);
    const shaped=docGroup(group),imported=await readGroupImport(env,group.id);
    shaped.route=gxMergedStay(shaped.route,imported.records.hotels);
    const key='rota-documents-v1/'+group.id+'.json',object=await env.BUCKET.get(key),revision=object?.etag||'';
    if(request.method==='GET'){
      const stored=object?JSON.parse(await object.text()):null;
      const form=docForm(stored?.form??{});
      if(!form)throw Error('Invalid group document store');
      return teamReply({group:shaped,form,revision,updatedAt:stored?.updatedAt??'',updatedBy:stored?.updatedBy??''});
    }
    const raw=await request.text();
    if(raw.length>300000)return teamReply({error:'Belge kaydı çok büyük.'},413);
    let body;try{body=JSON.parse(raw);}catch{return teamReply({error:'Geçersiz belge kaydı.'},400);}
    if(typeof body?.revision!=='string'||body.revision!==revision)return teamReply({error:'Bu grup başka bir sekmede değişti. Yenileyip kontrol et.'},409);
    const form=docForm(body.form);
    if(!form)return teamReply({error:'Misafir adı, oda tipi, alan sınırları ve iletim tarihini kontrol et.'},400);
    const stored={form,updatedAt:new Date().toISOString(),updatedBy:docText(user.displayName,150)};
    const saved=await env.BUCKET.put(key,JSON.stringify(stored),{onlyIf:revision?{etagMatches:revision}:{etagDoesNotMatch:'*'}});
    if(!saved)return teamReply({error:'Bu grup başka bir sekmede değişti. Yenileyip kontrol et.'},409);
    return teamReply({group:shaped,...stored,revision:saved.etag});
  }catch{return teamReply({error:'Grup belgeleri şu anda okunamıyor.'},503);}
}
