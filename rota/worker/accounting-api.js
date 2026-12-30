// Every write is one batch: the change, its guards, the history line. A failed guard rolls all of it back.
const accGuard=(condition,args)=>['INSERT INTO rota_acc_guard(ok) SELECT CASE WHEN ('+condition+') THEN 1 ELSE 0 END',args];
const accSum=(table,where)=>'COALESCE((SELECT SUM(x.minor) FROM '+table+' x WHERE '+where+'),0)';
const accOpenSql="i.total - "+accSum('rota_acc_credits',"x.invoice_id = i.id AND x.status = 'confirmed'")+" - "+accSum('rota_acc_allocations','x.invoice_id = i.id AND x.void_at IS NULL');
const accOpenOk=id=>accGuard("(SELECT "+accOpenSql+" FROM rota_acc_invoices i WHERE i.id = ? AND i.status = 'confirmed') >= 0",[id]);
const accPaymentOk=id=>accGuard("(SELECT p.minor - "+accSum('rota_acc_allocations','x.payment_id = p.id AND x.void_at IS NULL')+" FROM rota_acc_payments p WHERE p.id = ? AND p.kind = 'payment' AND p.void_at IS NULL) >= 0",[id]);
// Wallet: what a party has paid beyond its invoices, less refunds. Never below zero.
const accWalletOk=(party,currency)=>accGuard("(SELECT COALESCE(SUM(CASE p.kind WHEN 'payment' THEN p.minor - "+accSum('rota_acc_allocations','x.payment_id = p.id AND x.void_at IS NULL')+" ELSE -p.minor END),0) FROM rota_acc_payments p WHERE p.party_id = ? AND p.currency = ? AND p.void_at IS NULL) >= 0",[party,currency]);
const accUntouched=id=>accGuard("NOT EXISTS (SELECT 1 FROM rota_acc_allocations WHERE invoice_id = ? AND void_at IS NULL) AND NOT EXISTS (SELECT 1 FROM rota_acc_credits WHERE invoice_id = ? AND status IN ('confirmed','pending'))",[id,id]);
const accNumber=prefix=>[['INSERT INTO rota_acc_counters(k,n) VALUES(?,1) ON CONFLICT(k) DO UPDATE SET n = n + 1',[prefix]],"(? || printf('%05d',(SELECT n FROM rota_acc_counters WHERE k = ?)))"];
const accKey=name=>name.trim().replace(/\s+/g,' ').toLocaleUpperCase('tr-TR');

async function accLoad(env){
  const db=env.DB,[parties,invoices,lines,payments,allocations,credits,rates,settings,entries,services,shared]=await Promise.all([
    db.all('SELECT * FROM rota_acc_parties ORDER BY name_key'),
    db.all('SELECT i.*, p.name AS party_name, '+accOpenSql+' AS open_minor, '+accSum('rota_acc_credits',"x.invoice_id = i.id AND x.status = 'confirmed' AND x.kind = 'credit'")+' AS credited, '+accSum('rota_acc_credits',"x.invoice_id = i.id AND x.status = 'confirmed' AND x.kind = 'writeoff'")+' AS written_off, '+accSum('rota_acc_allocations','x.invoice_id = i.id AND x.void_at IS NULL')+' AS allocated FROM rota_acc_invoices i JOIN rota_acc_parties p ON p.id = i.party_id ORDER BY i.date DESC, i.no DESC'),
    db.all('SELECT * FROM rota_acc_lines ORDER BY invoice_id, pos'),
    db.all('SELECT p.*, q.name AS party_name, '+accSum('rota_acc_allocations','x.payment_id = p.id AND x.void_at IS NULL')+' AS allocated FROM rota_acc_payments p JOIN rota_acc_parties q ON q.id = p.party_id ORDER BY p.date DESC, p.no DESC'),
    db.all('SELECT id,payment_id,invoice_id,minor FROM rota_acc_allocations WHERE void_at IS NULL'),
    db.all('SELECT * FROM rota_acc_credits ORDER BY date DESC, no DESC'),
    db.all('SELECT date,currency,try_rate,source FROM rota_acc_rates ORDER BY date DESC, currency'),
    db.all('SELECT k,v FROM rota_acc_settings'),
    db.all('SELECT id,group_id,kind,category,stage,item,date,currency,minor,digits FROM rota_fin_entries WHERE void_id IS NULL'),
    svcLoad(db),
    loadSharedState(env)
  ]);
  const groupOf=new Map(shared.groups.map(g=>[Number(g.id),g]));
  const byInvoice=Map.groupBy?Map.groupBy(lines,l=>l.invoice_id):lines.reduce((m,l)=>(m.has(l.invoice_id)?m.get(l.invoice_id).push(l):m.set(l.invoice_id,[l]),m),new Map());
  return {
    parties:parties.map(p=>({id:p.id,side:p.side,name:p.name,category:p.category,taxNo:p.tax_no,contact:p.contact,termDays:p.term_days,note:p.note})),
    invoices:invoices.map(i=>({id:i.id,no:i.no,rev:i.rev,side:i.side,partyId:i.party_id,partyName:i.party_name,groupId:i.group_id,entryId:i.entry_id,externalNo:i.external_no,date:i.date,due:i.due,currency:i.currency,digits:i.digits,taxMode:i.tax_mode,taxBp:i.tax_bp,taxNote:i.tax_note,subtotal:i.subtotal,tax:i.tax,total:i.total,note:i.note,status:i.status,statusNote:i.status_note,open:i.status==='confirmed'?i.open_minor:0,credited:i.credited,writtenOff:i.written_off,allocated:i.allocated,
      lines:(byInvoice.get(i.id)||[]).map(l=>({item:l.item,category:l.category,account:l.account,qty:l.qty,price:l.price,discount:l.discount_bp,total:l.total}))})),
    payments:payments.map(p=>({id:p.id,no:p.no,side:p.side,kind:p.kind,partyId:p.party_id,partyName:p.party_name,date:p.date,method:p.method,currency:p.currency,digits:p.digits,minor:p.minor,note:p.note,allocated:p.allocated,voided:p.void_at?p.void_note:''})),
    allocations:allocations.map(a=>({id:a.id,paymentId:a.payment_id,invoiceId:a.invoice_id,minor:a.minor})),
    credits:credits.map(c=>({id:c.id,no:c.no,kind:c.kind,invoiceId:c.invoice_id,date:c.date,minor:c.minor,reason:c.reason,externalNo:c.external_no,status:c.status,statusNote:c.status_note,actor:c.actor})),
    rates:rates.map(r=>({date:r.date,currency:r.currency,rate:r.try_rate,source:r.source})),
    settings:{writeoffLimit:Number(settings.find(s=>s.k==='writeoffLimit')?.v??5000)},
    entries:entries.map(e=>({id:e.id,groupId:e.group_id,kind:e.kind,category:e.category,stage:e.stage,item:e.item,date:e.date,currency:e.currency,minor:e.minor,digits:e.digits})),
    services:services.map(s=>{const g=groupOf.get(s.groupId),t=svcTotals(s,g?.pax);return {id:s.id,groupId:s.groupId,kind:s.kind,name:s.name,supplier:s.supplier,date:s.date,arrival:docDate(g?.arrival),qty:t.qty,cost:s.cost,costCurrency:s.costCurrency,costTotal:t.cost,sale:s.sale,saleCurrency:s.saleCurrency,saleTotal:t.sale,status:s.status,costInvoice:s.costInvoice,saleInvoice:s.saleInvoice};}),
    groups:shared.groups.filter(g=>!g.sheetInactive&&Number.isSafeInteger(Number(g.id))).map(g=>({...finGroup(g),id:Number(g.id),agency:docText(g.agency),
      optional:(g.operationalPlan?.optionalTours||[]).filter(t=>t?.name&&Number(t.price)>0&&t.purchasers?.length).map(t=>({name:docText(t.name),date:docDate(t.date),price:Number(t.price),currency:String(t.currency||'').toUpperCase(),count:t.purchasers.length}))}))
  };
}
// Old finance records move to tables when their group opens; reports need them all, a few per request.
async function accLegacy(env){
  const rows=await env.DB.all("SELECT k FROM rota_objects WHERE k >= 'rota-finance-v1/' AND k < 'rota-finance-v10' AND CAST(substr(k,17) AS INTEGER) NOT IN (SELECT group_id FROM rota_fin_imports) LIMIT 6");
  for(const {k} of rows.slice(0,5))await finImportLegacy(env,Number(/\/(\d+)\.json$/.exec(k)?.[1]));
  return rows.length>5;
}
async function accTcmbDay(date){
  // Not published on weekends and holidays: step back to the last published day.
  for(let back=0;back<8;back++){
    const day=new Date(Date.parse(date+'T00:00:00Z')-back*86400000).toISOString().slice(0,10),[y,m,d]=day.split('-');
    const res=await fetch('https://www.tcmb.gov.tr/kurlar/'+y+m+'/'+d+m+y+'.xml',{signal:AbortSignal.timeout(8000)});
    if(res.status===404)continue;
    if(!res.ok)throw Error('TCMB '+res.status);
    const rates=accTcmb(await res.text());
    if(rates.USD)return {day,rates};
  }
  return null;
}
async function accountingRequest(request,env,url,user,identity){
  const problem=(error,status=422)=>teamReply({error},status),role=identity.role,post=['owner','accounting'].includes(role);
  if(!post&&role!=='operator')return problem(teamNoAccess,403);
  if(!['GET','POST'].includes(request.method))return problem('İşlem desteklenmiyor.',405);
  if(request.method==='POST'&&request.headers.get('Origin')!==url.origin)return problem('İstek doğrulanamadı.',403);
  if(!env.DB)return problem('Muhasebe veritabanı hazır değil.',503);
  const db=env.DB,view=async(extra={})=>teamReply({...await accLoad(env),me:{post,approve:role==='owner'},...extra});
  try{
    if(request.method==='GET'){
      const id=url.searchParams.get('history');
      if(id)return teamReply({history:await db.all("SELECT event,actor,at FROM rota_audit WHERE area = 'accounting' AND record_id = ? ORDER BY seq DESC",[id.slice(0,64)])});
      return await view({pending:await accLegacy(env)});
    }
    const raw=await request.text();if(raw.length>200000)return problem('Kayıt çok büyük.',413);
    let a;try{a=JSON.parse(raw);}catch{return problem('Geçersiz kayıt.',400);}
    const action=a?.action,now=new Date().toISOString(),today=now.slice(0,10),actor=docText(user.displayName,150)||identity.email,id=crypto.randomUUID();
    if(!post&&!['invoice'].includes(action))return problem('Bu işlem yalnız muhasebeye açık. Sen taslak hazırlayabilirsin.',403);
    // no: SQL that returns the document number, so the history line can name it.
    const log=(event,record,group=null,table='')=>['INSERT INTO rota_audit(id,area,group_id,record_id,event,actor,at) SELECT ?,?,?,?,'+(table?"COALESCE((SELECT no FROM "+table+" WHERE id = ?),'')||' · '||?":'?')+',?,?',[crypto.randomUUID(),'accounting',group,record,...(table?[record]:[]),event,actor,now]];
    const commit=async list=>{
      try{await db.batch([...list,['DELETE FROM rota_acc_guard',[]]]);return null;}
      catch(error){
        const m=String(error.message);
        if(/rota_acc_invoices\.external_no|rota_acc_invoices_external/.test(m))return problem('Bu tedarikçinin aynı numaralı faturası zaten kayıtlı.',409);
        if(/rota_acc_invoices\.entry_id|rota_acc_invoices_entry/.test(m))return problem('Bu finans kalemi zaten bir faturaya bağlı.',409);
        if(/rota_acc_parties/.test(m))return problem('Bu adla bir cari zaten var.',409);
        if(/CHECK constraint|FOREIGN KEY|UNIQUE/i.test(m))return problem('Kayıt bu sırada değişti ya da tutar açık bakiyeyi aşıyor. Yenile ve tekrar dene.',409);
        throw error;
      }
    };
    const text=(v,max)=>gxText(v??'',max),inv=async key=>db.get('SELECT i.*, '+accOpenSql+' AS open_minor FROM rota_acc_invoices i WHERE i.id = ?',[String(key??'')]);
    const amount=v=>accInt(v,1,9999999999999)?v:0;
    let list,failed;
    if(action==='party'){
      const name=text(a.name,180)?.replace(/\s+/g,' '),fields=[text(a.category,20),text(a.taxNo,40),text(a.contact,240),accInt(a.termDays,0,365)?a.termDays:null,text(a.note,500)];
      if(!name||!Object.hasOwn(accSides,a.side)||fields.includes(null))return problem('Cari adını ve alanları kontrol et.');
      const old=a.id?await db.get('SELECT side FROM rota_acc_parties WHERE id = ?',[a.id]):null;
      if(a.id&&(!old||old.side!==a.side))return problem('Cari bulunamadı.',404);
      list=[old?['UPDATE rota_acc_parties SET name=?,name_key=?,category=?,tax_no=?,contact=?,term_days=?,note=? WHERE id=?',[name,accKey(name),...fields,a.id]]
        :['INSERT INTO rota_acc_parties(name,name_key,category,tax_no,contact,term_days,note,id,side) VALUES(?,?,?,?,?,?,?,?,?)',[name,accKey(name),...fields,id,a.side]],log((old?'Cari güncellendi · ':'Cari açıldı · ')+name,a.id||id)];
    }else if(action==='invoice'){
      const checked=accInvoice(a.invoice);if(checked.error)return problem(checked.error);
      const v=checked.value,name=text(a.invoice.partyName,180)?.replace(/\s+/g,' '),old=a.id?await inv(a.id):null;
      if(!name)return problem(accSides[v.side]+' adını gir.');
      if(a.id&&(!old||old.status!=='draft'||old.side!==v.side))return problem('Yalnız taslak fatura düzenlenebilir.',409);
      const groupId=a.invoice.groupId==null?null:Number(a.invoice.groupId);
      if(groupId!==null&&!(await loadSharedState(env)).groups.some(g=>Number(g.id)===groupId&&!g.sheetInactive))return problem('Grup bulunamadı.',404);
      const entryId=old?old.entry_id:a.invoice.entryId||null;
      if(entryId&&!old){
        const e=await db.get("SELECT group_id,kind FROM rota_fin_entries WHERE id = ? AND void_id IS NULL AND stage = 'actual'",[String(entryId)]);
        if(!e||e.group_id!==groupId||(e.kind==='income')!==(v.side==='customer'))return problem('Finans kalemi bu faturaya bağlanamaz.');
        if(await db.get('SELECT 1 AS ok FROM rota_fin_settlements WHERE entry_id = ? AND void_id IS NULL',[entryId]))return problem('Bu kalemde tahsilat/ödeme kaydı var. Önce Grup Finansı ekranından geri al.');
      }
      const serviceIds=old?[]:[...new Set(Array.isArray(a.invoice.serviceIds)?a.invoice.serviceIds.map(String):[])],link=v.side==='vendor'?'cost_invoice_id':'sale_invoice_id';
      if(serviceIds.length>200||serviceIds.length&&groupId===null)return problem('Grup satırları bu faturaya bağlanamaz.');
      if(old&&old.group_id!==groupId&&await db.get('SELECT 1 AS ok FROM rota_grp_services WHERE cost_invoice_id = ?1 OR sale_invoice_id = ?1',[old.id]))return problem('Grup satırlarından açılan faturanın grubu değiştirilemez.');
      const key=old?.id||id,rev=crypto.randomUUID(),prefix=(v.side==='customer'?'INV':'BIL')+v.date.slice(2,4)+'-',[count,no]=accNumber(prefix),party='(SELECT id FROM rota_acc_parties WHERE side = ? AND name_key = ?)';
      const common=[v.side,accKey(name),groupId,v.externalNo,v.date,v.due,v.currency,v.digits,v.taxMode,v.taxBp,v.taxNote,v.subtotal,v.tax,v.total,v.note];
      list=[['INSERT OR IGNORE INTO rota_acc_parties(id,side,name,name_key) VALUES(?,?,?,?)',[crypto.randomUUID(),v.side,name,accKey(name)]],
        ...(old?[["UPDATE rota_acc_invoices SET party_id="+party+",group_id=?,external_no=?,date=?,due=?,currency=?,digits=?,tax_mode=?,tax_bp=?,tax_note=?,subtotal=?,tax=?,total=?,note=?,rev=? WHERE id=? AND rev=? AND status='draft'",[...common,rev,key,String(a.rev||'')]],
          accGuard('EXISTS (SELECT 1 FROM rota_acc_invoices WHERE id = ? AND rev = ?)',[key,rev]),['DELETE FROM rota_acc_lines WHERE invoice_id = ?',[key]]]
        :[count,["INSERT INTO rota_acc_invoices(id,no,rev,side,entry_id,status,actor,created_at,party_id,group_id,external_no,date,due,currency,digits,tax_mode,tax_bp,tax_note,subtotal,tax,total,note) SELECT ?,"+no+",?,?,?,'draft',?,?,"+party+",?,?,?,?,?,?,?,?,?,?,?,?,?",[key,prefix,prefix,rev,v.side,entryId,actor,now,...common]]]),
        ["INSERT INTO rota_acc_lines(invoice_id,pos,item,category,account,qty,price,discount_bp,total) SELECT ?,json_extract(value,'$.pos'),json_extract(value,'$.item'),json_extract(value,'$.category'),json_extract(value,'$.account'),json_extract(value,'$.qty'),json_extract(value,'$.price'),json_extract(value,'$.discount'),json_extract(value,'$.total') FROM json_each(?)",[key,JSON.stringify(v.lines)]],
        ...(serviceIds.length?[['UPDATE rota_grp_services SET '+link+'=?1,rev=?1 WHERE group_id = ?2 AND id IN (SELECT value FROM json_each(?3)) AND ('+link+" IS NULL OR "+link+" IN (SELECT id FROM rota_acc_invoices WHERE status = 'cancelled'))",[key,groupId,JSON.stringify(serviceIds)]],
          accGuard('(SELECT COUNT(*) FROM rota_grp_services WHERE '+link+' = ?) = ?',[key,serviceIds.length])]:[]),
        log((old?'Taslak güncellendi · ':'Taslak açıldı · ')+name+' · '+gxShowMoney({currency:v.currency,digits:v.digits,minor:v.total}),key,groupId,'rota_acc_invoices')];
      failed=await commit(list);return failed||await view({saved:key});
    }else if(action==='status'){
      const i=await inv(a.id),note=text(a.note,200);
      if(!i)return problem('Fatura bulunamadı.',404);
      const from={confirmed:['draft'],draft:['confirmed'],cancelled:['draft','confirmed']}[a.status];
      if(!from?.includes(i.status))return problem('Fatura bu duruma geçemez.',409);
      if(a.status!=='confirmed'&&!note)return problem('Gerekçe yaz.');
      const rev=crypto.randomUUID();
      list=[['UPDATE rota_acc_invoices SET status=?,status_note=?,rev=? WHERE id=? AND rev=?',[a.status,note||'',rev,i.id,String(a.rev||'')]],accGuard('EXISTS (SELECT 1 FROM rota_acc_invoices WHERE id = ? AND rev = ?)',[i.id,rev]),
        ...(a.status==='confirmed'?[]:[accUntouched(i.id)]),log({confirmed:'Onaylandı',draft:'Taslağa alındı',cancelled:'İptal edildi'}[a.status]+(note?' · '+note:''),i.id,i.group_id,'rota_acc_invoices')];
      failed=await commit(list);
      return failed?(a.status==='confirmed'?failed:problem('Faturaya bağlı ödeme, dekont veya onay bekleyen kayıt var, ya da fatura değişti. Önce bağlı kayıtları geri al.',409)):await view();
    }else if(action==='payment'){
      const party=await db.get('SELECT * FROM rota_acc_parties WHERE id = ?',[String(a.partyId||'')]),date=docDate(a.date),minor=amount(a.minor),note=text(a.note,300),kind=a.kind,share=Array.isArray(a.allocations)?a.allocations:[];
      if(!party||!date||!minor||note===null||!['payment','refund'].includes(kind)||!Object.hasOwn(accMethods,a.method)||!accCurrencies.includes(a.currency))return problem('Cari, tarih, yöntem ve tutarı kontrol et.');
      if(date>new Date(Date.now()+86400000).toISOString().slice(0,10))return problem('Ödeme tarihi gelecekte olamaz.');
      if(kind==='refund'&&share.length||share.length>100||share.some(s=>!amount(s?.minor))||new Set(share.map(s=>s.invoiceId)).size!==share.length)return problem('Tahsis tutarlarını kontrol et.');
      const digits=accDigits(a.currency),prefix=(kind==='refund'?'REF':'PAY')+date.slice(2,4)+'-',[count,no]=accNumber(prefix);
      list=[count,['INSERT INTO rota_acc_payments(id,no,side,kind,party_id,date,method,currency,digits,minor,note,actor,created_at) SELECT ?,'+no+',?,?,?,?,?,?,?,?,?,?,?',[id,prefix,prefix,party.side,kind,party.id,date,a.method,a.currency,digits,minor,note,actor,now]],
        ...share.flatMap(s=>accAllocate(id,s.invoiceId,s.minor,now)),...(share.length?[accPaymentOk(id)]:[]),accWalletOk(party.id,a.currency),
        log((kind==='refund'?'İade':party.side==='customer'?'Tahsilat':'Ödeme')+' · '+party.name+' · '+gxShowMoney({currency:a.currency,digits,minor}),id,null,'rota_acc_payments')];
      failed=await commit(list);
      if(failed&&kind==='refund')return problem('İade, carinin cüzdan bakiyesini aşamaz.');
    }else if(action==='allocate'){
      const p=await db.get('SELECT * FROM rota_acc_payments WHERE id = ?',[String(a.paymentId||'')]),minor=amount(a.minor);
      if(!p||!minor)return problem('Ödeme ve tutarı kontrol et.');
      list=[...accAllocate(p.id,a.invoiceId,minor,now),accPaymentOk(p.id),accWalletOk(p.party_id,p.currency),log('Faturaya tahsis edildi · '+gxShowMoney({currency:p.currency,digits:p.digits,minor}),p.id,null,'rota_acc_payments')];
    }else if(action==='unallocate'){
      const x=await db.get('SELECT * FROM rota_acc_allocations WHERE id = ? AND void_at IS NULL',[String(a.id||'')]);
      if(!x)return problem('Tahsis bulunamadı.',404);
      list=[['UPDATE rota_acc_allocations SET void_at = ? WHERE id = ? AND void_at IS NULL',[now,x.id]],log('Fatura tahsisi kaldırıldı',x.payment_id,null,'rota_acc_payments')];
    }else if(action==='voidPayment'){
      const p=await db.get('SELECT * FROM rota_acc_payments WHERE id = ? AND void_at IS NULL',[String(a.id||'')]),note=text(a.note,200);
      if(!p||!note)return problem('Ödeme ve gerekçe gerekli.');
      list=[['UPDATE rota_acc_allocations SET void_at = ? WHERE payment_id = ? AND void_at IS NULL',[now,p.id]],['UPDATE rota_acc_payments SET void_at=?,void_note=?,void_actor=? WHERE id=? AND void_at IS NULL',[now,note,actor,p.id]],
        accWalletOk(p.party_id,p.currency),log('Geri alındı · '+note,p.id,null,'rota_acc_payments')];
      failed=await commit(list);
      return failed?problem('Bu ödemenin bir kısmı iade edilmiş. Önce iadeyi geri al.',409):await view();
    }else if(action==='credit'){
      const i=await inv(a.invoiceId),date=docDate(a.date),minor=amount(a.minor),reason=text(a.reason,200),external=text(a.externalNo,60),kind=a.kind;
      if(!i||i.status!=='confirmed')return problem('Yalnız onaylı faturaya dekont kesilir.');
      if(!date||!minor||!reason||external===null||!['credit','writeoff'].includes(kind))return problem('Tarih, tutar ve gerekçeyi kontrol et.');
      if(minor>i.open_minor)return problem('Tutar açık bakiyeyi aşamaz. Fatura ödendiyse önce ödeme tahsisini kaldır; tutar cüzdana döner.');
      let status='confirmed';
      if(kind==='writeoff'&&role!=='owner'){
        const rates=await db.all('SELECT date,currency,try_rate AS rate FROM rota_acc_rates'),limit=Number((await db.get("SELECT v FROM rota_acc_settings WHERE k = 'writeoffLimit'"))?.v??5000),usd=accConvert(rates,minor,i.currency,date).minor;
        // All write-offs on one invoice count together, so splitting does not avoid approval.
        const before=(await db.get("SELECT COALESCE(SUM(minor),0) AS n FROM rota_acc_credits WHERE invoice_id = ? AND kind = 'writeoff' AND status IN ('confirmed','pending')",[i.id])).n,all=accConvert(rates,minor+before,i.currency,date).minor;
        if(usd===null||all>limit)status='pending';
      }
      const prefix=(kind==='credit'?'CN':'WO')+date.slice(2,4)+'-',[count,no]=accNumber(prefix);
      list=[count,['INSERT INTO rota_acc_credits(id,no,kind,invoice_id,date,minor,reason,external_no,status,actor,created_at) SELECT ?,'+no+',?,?,?,?,?,?,?,?,?',[id,prefix,prefix,kind,i.id,date,minor,reason,external,status,actor,now]],accOpenOk(i.id),
        log((kind==='credit'?'Dekont':'Kayıttan düşme')+(status==='pending'?' onaya gönderildi':'')+' · '+gxShowMoney({currency:i.currency,digits:i.digits,minor})+' · '+reason,i.id,i.group_id,'rota_acc_invoices')];
    }else if(action==='decide'){
      const c=await db.get('SELECT c.*, i.group_id FROM rota_acc_credits c JOIN rota_acc_invoices i ON i.id = c.invoice_id WHERE c.id = ?',[String(a.id||'')]),note=text(a.note,200);
      if(!c)return problem('Kayıt bulunamadı.',404);
      const from={confirmed:'pending',rejected:'pending',cancelled:'confirmed'}[a.status];
      if(from!==c.status)return problem('Kayıt bu duruma geçemez.',409);
      if(from==='pending'&&role!=='owner')return problem('Kayıttan düşmeyi yalnız site sahibi onaylar.',403);
      if(a.status!=='confirmed'&&!note)return problem('Gerekçe yaz.');
      list=[['UPDATE rota_acc_credits SET status=?,status_note=?,decided_by=? WHERE id=? AND status=?',[a.status,note||'',actor,c.id,from]],accGuard('(SELECT status FROM rota_acc_credits WHERE id = ?) = ?',[c.id,a.status]),
        ...(a.status==='confirmed'?[accOpenOk(c.invoice_id)]:[]),log(c.no+' '+accCreditStates[a.status].toLocaleLowerCase('tr')+(note?' · '+note:''),c.invoice_id,c.group_id,'rota_acc_invoices')];
    }else if(action==='rates'){
      const date=docDate(a.date);if(!date||date>new Date(Date.now()+86400000).toISOString().slice(0,10))return problem('Geçerli bir tarih seç.');
      let day=date,rates,source;
      if(a.tcmb){
        let found;try{found=await accTcmbDay(date);}catch{return problem('TCMB’ye şu anda ulaşılamıyor. Kuru elle girebilirsin.',502);}
        if(!found)return problem('Bu tarih için yayımlanmış TCMB kuru bulunamadı.',404);
        day=found.day;rates=found.rates;source='TCMB döviz alış';
      }else{rates=a.rates;source='Elle · '+actor;}
      const rows=accCurrencies.filter(c=>c!=='TRY'&&typeof rates?.[c]==='number'&&rates[c]>0&&rates[c]<100000);
      if(!rows.length)return problem('En az bir kur gir.');
      list=[...rows.map(c=>['INSERT INTO rota_acc_rates(date,currency,try_rate,source) VALUES(?,?,?,?) ON CONFLICT(date,currency) DO UPDATE SET try_rate=excluded.try_rate,source=excluded.source',[day,c,rates[c],source]]),log('Kur · '+day+' · '+rows.map(c=>c+' '+rates[c]).join(', '),'rates')];
    }else if(action==='limit'){
      if(role!=='owner')return problem('Sınırı yalnız site sahibi değiştirir.',403);
      if(!accInt(a.minor,0,100000000))return problem('Geçerli bir sınır gir.');
      list=[["INSERT INTO rota_acc_settings(k,v) VALUES('writeoffLimit',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v",[String(a.minor)]],log('Kayıttan düşme onay sınırı · USD '+(a.minor/100).toFixed(2),'limit')];
    }else return problem('İşlem desteklenmiyor.',400);
    if(failed===undefined)failed=await commit(list);
    return failed||await view();
  }catch(error){console.error('Muhasebe:',error.message);return problem('Muhasebe kayıtlarına şu anda erişilemiyor.',503);}
}
// The join keeps an allocation inside one party, side and currency; the guards then prove it exists and fits.
function accAllocate(payment,invoice,minor,now){
  const id=crypto.randomUUID();
  return [["INSERT INTO rota_acc_allocations(id,payment_id,invoice_id,minor,created_at) SELECT ?,p.id,i.id,?,? FROM rota_acc_payments p JOIN rota_acc_invoices i ON i.party_id = p.party_id AND i.currency = p.currency AND i.side = p.side WHERE p.id = ? AND i.id = ? AND i.status = 'confirmed' AND p.kind = 'payment' AND p.void_at IS NULL",[id,minor,now,payment,String(invoice||'')]],
    accGuard('EXISTS (SELECT 1 FROM rota_acc_allocations WHERE id = ?)',[id]),accOpenOk(String(invoice||''))];
}
