const svcSelect="SELECT s.*, (SELECT i.no||'|'||i.status FROM rota_acc_invoices i WHERE i.id = s.cost_invoice_id AND i.status <> 'cancelled') AS cost_inv, (SELECT i.no||'|'||i.status FROM rota_acc_invoices i WHERE i.id = s.sale_invoice_id AND i.status <> 'cancelled') AS sale_inv FROM rota_grp_services s";
function svcRead(r){
  const link=(id,v)=>{if(!v)return null;const [no,status]=v.split('|');return {id,no,status};};
  return {id:r.id,groupId:r.group_id,rev:r.rev,kind:r.kind,name:r.name,supplier:r.supplier,date:r.date,basis:r.basis,qty:r.qty,cost:r.cost,costCurrency:r.cost_currency,sale:r.sale,saleCurrency:r.sale_currency,turnover:r.turnover,guidePaid:!!r.guide_paid,guide:r.guide,status:r.status,note:r.note,sourceKey:r.source_key,costInvoice:link(r.cost_invoice_id,r.cost_inv),saleInvoice:link(r.sale_invoice_id,r.sale_inv)};
}
const svcLoad=async(db,gid)=>(gid==null?await db.all(svcSelect+' ORDER BY s.group_id, s.date, s.rowid'):await db.all(svcSelect+' WHERE s.group_id = ? ORDER BY s.date, s.rowid',[gid])).map(svcRead);
async function servicesRequest(request,env,url,user,identity){
  const problem=(error,status=422)=>teamReply({error},status);
  if(!['owner','operator'].includes(identity.role))return problem(teamNoAccess,403);
  if(!['GET','POST'].includes(request.method))return problem('İşlem desteklenmiyor.',405);
  if(request.method==='POST'&&request.headers.get('Origin')!==url.origin)return problem('İstek doğrulanamadı.',403);
  if(!env.DB)return problem('Veritabanı hazır değil.',503);
  try{
    const gid=Number(url.searchParams.get('group')),db=env.DB;
    const g=(await loadSharedState(env)).groups.find(x=>Number(x.id)===gid&&!x.sheetInactive);
    if(!g)return problem('Grup bulunamadı.',404);
    const view=async()=>{
      const stored=await env.BUCKET.get('rota-contracts-v1.json'),contracts=stored?JSON.parse(await stored.text()):[];
      const [rows,rates]=await Promise.all([svcLoad(db,gid),db.all('SELECT date,currency,try_rate AS rate FROM rota_acc_rates')]);
      return teamReply({group:{id:gid,name:docText(g.name),arrival:docDate(g.arrival),departure:docDate(g.departure),pax:Number(g.pax)||0,rooms:g.rooms||{},guides:String(g.guides||g.guide||''),plan:g.operationalPlan||{}},rows,rates,contracts});
    };
    if(request.method==='GET')return await view();
    const raw=await request.text();if(raw.length>600000)return problem('Kayıt çok büyük.',413);
    let a;try{a=JSON.parse(raw);}catch{return problem('Geçersiz kayıt.',400);}
    const save=Array.isArray(a?.save)?a.save:[],remove=Array.isArray(a?.remove)?a.remove:[];
    if(!save.length&&!remove.length)return problem('Kaydedilecek değişiklik yok.');
    if(save.length+remove.length>400)return problem('Bir seferde en fazla 400 satır kaydedilir.',413);
    const old=new Map((await svcLoad(db,gid)).map(r=>[r.id,r])),now=new Date().toISOString(),actor=docText(user.displayName,150)||identity.email,rows=[],stale='Satırlardan biri başka bir ekranda değişti. Sayfayı yenile.';
    if(old.size+save.filter(r=>!r?.id).length>1000)return problem('Bu grubun satır sınırına ulaşıldı.',413);
    for(const [n,item] of save.entries()){
      const row=svcRow(item),before=item?.id?old.get(item.id):null;
      if(!row)return problem((n+1)+'. satırı kontrol et: ad, miktar ve tutarlar gerekli.');
      if(item.id&&(!before||before.rev!==item.rev))return problem(stale,409);
      // An invoice was made from these numbers; change the invoice, not the row behind it.
      const differs=keys=>keys.some(k=>before[k]!==row[k]),live=s=>svcLive({status:s});
      if(before?.costInvoice&&(differs(['kind','supplier','basis','qty','cost','costCurrency'])||live(before.status)&&!live(row.status)))return problem(before.name+': maliyeti '+before.costInvoice.no+' faturasına bağlı. Önce faturayı iptal et.',409);
      if(before?.saleInvoice&&(differs(['kind','basis','qty','sale','saleCurrency'])||before.status!==row.status&&['cancelled','payable'].includes(row.status)))return problem(before.name+': satışı '+before.saleInvoice.no+' faturasına bağlı. Önce faturayı iptal et.',409);
      rows.push({...row,id:before?.id||crypto.randomUUID(),rev:crypto.randomUUID(),old:before?.rev||''});
    }
    for(const r of remove){const before=old.get(r?.id);if(!before||before.rev!==r.rev)return problem(stale,409);if(before.costInvoice||before.saleInvoice)return problem(before.name+' faturaya bağlı, silinemez.',409);}
    const J=k=>"json_extract(value,'$."+k+"')",json=JSON.stringify(rows.map(r=>({...r,guidePaid:r.guidePaid?1:0}))),gone=JSON.stringify(remove.map(r=>({id:r.id,rev:r.rev})));
    const fresh=rows.filter(r=>!r.old).length,edited=rows.length-fresh;
    const set=[['kind','kind'],['name','name'],['supplier','supplier'],['date','date'],['basis','basis'],['qty','qty'],['cost','cost'],['cost_currency','costCurrency'],['sale','sale'],['sale_currency','saleCurrency'],['turnover','turnover'],['guide_paid','guidePaid'],['guide','guide'],['status','status'],['note','note'],['source_key','sourceKey'],['rev','rev']];
    const cols=set.map(x=>x[0]);
    try{await db.batch([
      // Removing first lets a row be deleted and fetched from the plan again in one save.
      ["DELETE FROM rota_grp_services WHERE group_id = ? AND EXISTS (SELECT 1 FROM json_each(?) WHERE "+J('id')+" = rota_grp_services.id AND "+J('rev')+" = rota_grp_services.rev)",[gid,gone]],
      accGuard("NOT EXISTS (SELECT 1 FROM rota_grp_services WHERE id IN (SELECT "+J('id')+" FROM json_each(?)))",[gone]),
      // The WHERE keeps a stale row unchanged; the guard then refuses the whole save.
      ['INSERT INTO rota_grp_services(id,group_id,actor,updated_at,'+cols.join(',')+') SELECT '+J('id')+',?,?,?,'+set.map(x=>J(x[1])).join(',')+" FROM json_each(?) WHERE "+J('old')+" = ''",[gid,actor,now,json]],
      ['UPDATE rota_grp_services SET actor=?,updated_at=?,'+set.map(([c,k])=>c+'=(SELECT '+J(k)+' FROM json_each(?3) WHERE '+J('id')+' = rota_grp_services.id)').join(',')+' WHERE group_id = ?4 AND EXISTS (SELECT 1 FROM json_each(?3) WHERE '+J('id')+' = rota_grp_services.id AND '+J('old')+' = rota_grp_services.rev)',[actor,now,json,gid]],
      accGuard("(SELECT COUNT(*) FROM rota_grp_services s JOIN json_each(?) ON "+J('id')+" = s.id AND "+J('rev')+" = s.rev) = ?",[json,rows.length]),
      ['INSERT INTO rota_audit(id,area,group_id,record_id,event,actor,at) VALUES(?,?,?,?,?,?,?)',[crypto.randomUUID(),'services',gid,'',"Maliyet satırları · "+[fresh&&fresh+' yeni',edited&&edited+' değişen',remove.length&&remove.length+' silinen'].filter(Boolean).join(', '),actor,now]],
      ['DELETE FROM rota_acc_guard',[]]
    ]);}catch(error){if(/CHECK constraint|UNIQUE|FOREIGN KEY/i.test(error.message))return problem(stale,409);throw error;}
    return await view();
  }catch(error){console.error('Maliyet:',error.message);return problem('Maliyet satırlarına şu anda erişilemiyor.',503);}
}
// A group with money records cannot be deleted for good.
async function svcBlocksDelete(env,ids){
  if(!env.DB)return false;const j=JSON.stringify(ids);
  return !!await env.DB.get("SELECT 1 AS ok WHERE EXISTS (SELECT 1 FROM rota_grp_services WHERE group_id IN (SELECT value FROM json_each(?1))) OR EXISTS (SELECT 1 FROM rota_acc_invoices WHERE status <> 'cancelled' AND group_id IN (SELECT value FROM json_each(?1))) OR EXISTS (SELECT 1 FROM rota_fin_entries WHERE void_id IS NULL AND group_id IN (SELECT value FROM json_each(?1)))",[j]);
}
