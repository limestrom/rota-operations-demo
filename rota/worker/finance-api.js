async function financeRequest(request,env,url,user,identity){
  if(!['owner','operator','accounting'].includes(identity.role))return teamReply({error:teamNoAccess},403);
  if(!['GET','POST'].includes(request.method))return teamReply({error:'İşlem desteklenmiyor.'},405);
  if(request.method==='POST'&&request.headers.get('Origin')!==url.origin)return teamReply({error:'İstek doğrulanamadı.'},403);
  const problem=(error,status=422)=>teamReply({error},status);
  try{
    const shared=await loadSharedState(env),id=url.searchParams.get('group');
    if(request.method==='GET'&&!id)return teamReply({groups:teamGroups(shared)});
    if(!/^[1-9]\d{0,14}$/.test(id??''))return problem('Geçerli grup seç.',400);
    const group=shared.groups.find(g=>g.id===Number(id)&&!g.sheetInactive);
    if(!group)return problem('Grup bulunamadı.',404);
    if(!env.DB)return problem('Finans veritabanı hazır değil.',503);
    const gid=Number(id);
    await finImportLegacy(env,gid);
    const imports=await readGroupImport(env,gid),drafts=imports.records.amounts.map(r=>({...r,key:finDraftTag(r)}));
    const view=async()=>{const {state,revision}=await finLoad(env.DB,gid);return {group:finGroup(group),revision,importRevision:imports.revision,
      drafts:drafts.filter(r=>!state.entries.some(e=>e.draft===r.key&&!e.voided)),state,totals:finStats(state)};};
    if(request.method==='GET')return teamReply(await view());
    const raw=await request.text();
    if(raw.length>10000)return problem('Kayıt çok büyük.',413);
    let input;try{input=JSON.parse(raw);}catch{return problem('Geçersiz kayıt.',400);}
    const {state,revision}=await finLoad(env.DB,gid),newId=crypto.randomUUID(),now=new Date().toISOString(),actor=docText(user.displayName,150)||identity.email;
    const changed='Kayıt bu sırada değişti. Yenile ve tekrar dene.',action=input?.action;
    let write,event='',done,recordId=newId;
    // Each write is one guarded statement. The history line is added in the same transaction, only if the write took effect.
    if(action==='entry'||action==='draft'){
      if(state.entries.length>=2000)return problem('Bu grubun finans kalemi sınırına ulaşıldı.',413);
      let row=input.row,draft='';
      if(action==='draft'){
        if(input.importRevision!==imports.revision)return problem('Excel taslakları değişti. Yenile ve tekrar dene.',409);
        const d=drafts.find(x=>x.key===input.draft);
        if(!d||state.entries.some(e=>e.draft===d.key&&!e.voided))return problem('Taslak bulunamadı veya zaten sınıflandırıldı.',409);
        draft=d.key;
        row={...row,...d,date:d.date||row?.date,source:d.ref?'Excel · '+d.ref:'Excel tutar taslağı'};
      }
      const e=finRow(row);
      if(!e)return problem('Açıklama, tarih, tür ve tutarı kontrol et.');
      write=finInsertEntry(gid,{...e,id:newId,addedAt:now,actor,draft});
      done=['SELECT 1 FROM rota_fin_entries WHERE id = ?',[newId]];
      event=finStages[e.stage]+' · '+finKinds[e.kind]+' · '+e.item+' · '+gxShowMoney(e);
    }else if(action==='settlement'){
      const e=state.entries.find(r=>r.id===input.entryId&&!r.voided);
      if(!e||e.stage!=='actual')return problem('Yalnız gerçekleşen kayda tahsilat/ödeme işlenebilir.');
      if(await env.DB.get("SELECT 1 AS ok FROM rota_acc_invoices WHERE entry_id = ? AND status <> 'cancelled'",[e.id]))return problem('Bu kalem faturaya bağlandı. Ödemeyi Muhasebe ekranından işle.',409);
      const money=finValidMoney({currency:e.currency,minor:input.minor}),date=docDate(input.date),source=gxText(input.source,160);
      if(!money||!date||!source||money.minor>e.minor-finSettled(e,state))return problem('Tarih, teyit kaynağı ve tutarı kontrol et. Tutar açık bakiyeyi aşamaz.');
      write=['INSERT INTO rota_fin_settlements(id,entry_id,group_id,currency,minor,digits,date,source,actor,added_at) SELECT ?,e.id,e.group_id,?,?,?,?,?,?,? FROM rota_fin_entries e WHERE e.id = ? AND e.group_id = ? AND e.void_id IS NULL AND e.minor - (SELECT COALESCE(SUM(s.minor),0) FROM rota_fin_settlements s WHERE s.entry_id = e.id AND s.void_id IS NULL) >= ?',
        [newId,money.currency,money.minor,money.digits,date,source,actor,now,e.id,gid,money.minor]];
      done=['SELECT 1 FROM rota_fin_settlements WHERE id = ?',[newId]];
      event=(e.kind==='income'?'Tahsilat kaydı':'Ödeme kaydı')+' · '+e.item+' · '+gxShowMoney(money);
    }else if(action==='counts'){
      if(input.revision!==revision)return problem('Kapanış adedini başka biri değiştirdi. Yenile ve tekrar dene.',409);
      const pax=finCount(input.pax),balloon=finCount(input.balloon),source=gxText(input.source??'',160);
      if(pax===undefined||balloon===undefined||source===null||((pax!==null||balloon!==null)&&!source))return problem('Geçerli kişi adedi ve teyit kaynağı gir; bilinmiyorsa alanı boş bırak.');
      const previous=state.counts;
      write=['INSERT INTO rota_fin_counts(group_id,rev,pax,balloon,source,actor,added_at) SELECT ?,?,?,?,?,?,? WHERE COALESCE((SELECT rev FROM rota_fin_counts WHERE group_id = ?),\'\') = ? ON CONFLICT(group_id) DO UPDATE SET rev=excluded.rev,pax=excluded.pax,balloon=excluded.balloon,source=excluded.source,actor=excluded.actor,added_at=excluded.added_at',
        [gid,newId,pax,balloon,source,actor,now,gid,revision]];
      done=['SELECT 1 FROM rota_fin_counts WHERE rev = ?',[newId]];
      event='Kapanış adedi · PAX '+(previous?.pax??'—')+' → '+(pax??'—')+' · Balon '+(previous?.balloon??'—')+' → '+(balloon??'—')+(source?' · '+source:'');
    }else if(action==='void'){
      const list=input.target==='entry'?state.entries:input.target==='settlement'?state.settlements:[];
      const row=list.find(x=>x.id===input.id&&!x.voided),note=gxText(input.note,160);
      if(!row||!note)return problem('Kayıt ve düzeltme gerekçesi gerekli.');
      if(input.target==='entry'&&finSettled(row,state)>0)return problem('Önce bu kalemin tahsilat/ödeme kayıtlarını geri al.');
      const table=input.target==='entry'?'rota_fin_entries':'rota_fin_settlements';
      write=['UPDATE '+table+' SET void_id = ?, void_note = ?, void_at = ?, void_actor = ? WHERE id = ? AND group_id = ? AND void_id IS NULL'+(input.target==='entry'?' AND NOT EXISTS (SELECT 1 FROM rota_fin_settlements s WHERE s.entry_id = rota_fin_entries.id AND s.void_id IS NULL)':''),
        [newId,note,now,actor,row.id,gid]];
      done=['SELECT 1 FROM '+table+' WHERE void_id = ?',[newId]];recordId=row.id;
      event='Kayıt geri alındı · '+(row.item||gxShowMoney(row))+' · '+note;
    }else return problem('İşlem desteklenmiyor.',400);
    const auditId=crypto.randomUUID();
    try{await env.DB.batch([write,['INSERT INTO rota_audit(id,area,group_id,record_id,event,actor,at) SELECT ?,?,?,?,?,?,? WHERE EXISTS ('+done[0]+')',[auditId,'finance',gid,recordId,event,actor,now,...done[1]]]]);}
    catch(error){if(/UNIQUE/i.test(error.message))return problem(changed,409);throw error;}
    if(!await env.DB.get('SELECT 1 AS ok FROM rota_audit WHERE id = ?',[auditId]))return problem(changed,409);
    return teamReply(await view());
  }catch{return problem('Grup finansına şu anda erişilemiyor.',503);}
}
const finInsertEntry=(gid,e)=>['INSERT INTO rota_fin_entries(id,group_id,kind,category,stage,item,date,source,currency,minor,digits,draft,actor,added_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
  [e.id,gid,e.kind,e.category,e.stage,e.item,e.date,e.source||'',e.currency,e.minor,e.digits,e.draft||'',e.actor,e.addedAt]];
async function finLoad(db,gid){
  const [entries,settlements,counts,history]=await Promise.all([
    db.all('SELECT * FROM rota_fin_entries WHERE group_id = ? ORDER BY rowid',[gid]),
    db.all('SELECT * FROM rota_fin_settlements WHERE group_id = ? ORDER BY rowid',[gid]),
    db.get('SELECT * FROM rota_fin_counts WHERE group_id = ?',[gid]),
    db.all("SELECT id,event,actor,at FROM rota_audit WHERE area = 'finance' AND group_id = ? ORDER BY seq",[gid])
  ]);
  const base=r=>({id:r.id,currency:r.currency,minor:r.minor,digits:r.digits,date:r.date,source:r.source,actor:r.actor,addedAt:r.added_at,...(r.void_id?{voided:{note:r.void_note,at:r.void_at,actor:r.void_actor}}:{})});
  return {revision:counts?.rev||'',state:{
    entries:entries.map(r=>({...base(r),kind:r.kind,category:r.category,stage:r.stage,item:r.item,draft:r.draft})),
    settlements:settlements.map(r=>({...base(r),entryId:r.entry_id})),
    counts:counts?{pax:counts.pax,balloon:counts.balloon,source:counts.source,addedAt:counts.added_at,actor:counts.actor}:null,
    history:history.map(r=>({id:r.id,event:r.event,actor:r.actor,addedAt:r.at}))
  }};
}
// First opening of a group copies its old JSON record into the tables, once. The old record is left as it was.
async function finImportLegacy(env,gid){
  if(await env.DB.get('SELECT 1 AS ok FROM rota_fin_imports WHERE group_id = ?',[gid]))return;
  const file=await env.BUCKET.get('rota-finance-v1/'+gid+'.json'),old=file?JSON.parse(await file.text()):finEmpty(),now=new Date().toISOString();
  const v=(...names)=>names.map(n=>"json_extract(value,'$."+n+"')").join(','),opt=(...names)=>names.map(n=>"COALESCE(json_extract(value,'$."+n+"'),'')").join(',');
  const voids="CASE WHEN json_extract(value,'$.voided') IS NULL THEN NULL ELSE 'eski-'||json_extract(value,'$.id') END,"+v('voided.note','voided.at','voided.actor');
  // One statement per table however many rows: D1 limits the number of statements in a request.
  await env.DB.batch([
    ['INSERT OR IGNORE INTO rota_fin_entries(id,group_id,kind,category,stage,item,date,currency,minor,digits,source,draft,actor,added_at,void_id,void_note,void_at,void_actor) SELECT '+v('id')+',?,'+v('kind','category','stage','item','date','currency','minor','digits')+','+opt('source','draft','actor','addedAt')+','+voids+' FROM json_each(?)',[gid,JSON.stringify(old.entries)]],
    ['INSERT OR IGNORE INTO rota_fin_settlements(id,entry_id,group_id,currency,minor,digits,date,source,actor,added_at,void_id,void_note,void_at,void_actor) SELECT '+v('id','entryId')+',?,'+v('currency','minor','digits','date')+','+opt('source','actor','addedAt')+','+voids+' FROM json_each(?)',[gid,JSON.stringify(old.settlements)]],
    ...(old.counts?[['INSERT OR IGNORE INTO rota_fin_counts(group_id,rev,pax,balloon,source,actor,added_at) VALUES(?,?,?,?,?,?,?)',[gid,crypto.randomUUID(),old.counts.pax??null,old.counts.balloon??null,old.counts.source||'',old.counts.actor||'',old.counts.addedAt||now]]]:[]),
    ["INSERT OR IGNORE INTO rota_audit(id,area,group_id,event,actor,at) SELECT "+v('id')+",'finance',?,"+v('event')+','+opt('actor','addedAt')+' FROM json_each(?)',[gid,JSON.stringify(old.history)]],
    ['INSERT OR IGNORE INTO rota_fin_imports(group_id,imported_at) VALUES(?,?)',[gid,now]]
  ]);
}
