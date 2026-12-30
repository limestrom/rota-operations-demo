// Muhasebe, end to end against the built app and a temporary database.
import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {createContext,runInContext} from 'node:vm';
const OWNER='test-owner-password-0123456789',pass=n=>'user-'+n+'-password-0123456789',port=41000+process.pid%8000,base='http://127.0.0.1:'+port,dir=mkdtempSync(join(tmpdir(),'rota-acc-'));
let server,group,customer;
const model=createContext({Intl,BigInt});
runInContext(['docs-model','accounting-model','services-model'].map(f=>readFileSync(new URL('../worker/'+f+'.js',import.meta.url),'utf8')).join('\n')+'\nthis.m={accParse,accTotals,accTcmb,accConvert,accJournal,accProfit,accAging,accDiv,svcFromPlan,svcTotals,svcSummary,svcAdvance}',model);
const m=model.m;
const users={};
async function login(user,password){const r=await fetch(base+'/giris',{method:'POST',redirect:'manual',headers:{Origin:base,'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({user,password})});assert.equal(r.status,303);return r.headers.get('set-cookie').split(';')[0];}
const as=who=>async(body,url='/api/muhasebe',method)=>{const r=await fetch(base+url,{method:method||(body?'POST':'GET'),headers:{Cookie:users[who],Origin:base},body:body?JSON.stringify(body):undefined});return {status:r.status,...await r.json()};};
const owner=as('owner'),acc=as('acc'),ops=as('ops'),guide=as('guide');
const line=(price,extra={})=>({item:'Hizmet',category:'package',account:'601',qty:1000,price,discount:0,...extra});
const invoice=(extra={})=>({side:'customer',partyName:'Demo Acente',groupId:group,externalNo:'',date:'2026-12-01',due:'2026-12-20',currency:'USD',taxMode:'included',taxBp:0,taxNote:'',note:'',lines:[line(100000)],...extra});
const get=(d,id)=>d.invoices.find(i=>i.id===id);
async function confirmed(extra,who=acc){const d=await who({action:'invoice',invoice:invoice(extra)});assert.equal(d.status,200,d.error);const i=get(d,d.saved),r=await acc({action:'status',id:i.id,rev:i.rev,status:'confirmed'});assert.equal(r.status,200,r.error);return get(r,i.id);}
const pay=(partyId,minor,allocations=[],extra={})=>acc({action:'payment',kind:'payment',partyId,date:'2026-12-05',method:'bank',currency:'USD',minor,note:'',allocations,...extra});

before(async()=>{
  const list=['acc','ops','guide'].map(n=>({email:n+'@demo.invalid',name:'Demo '+n,password:pass(n)}));
  server=spawn(process.execPath,['standalone/local.mjs'],{cwd:new URL('..',import.meta.url),env:{...process.env,PORT:String(port),ROTA_DATA_DIR:dir,ROTA_LOGIN:'1',ROTA_DEMO_PASSWORD:OWNER,ROTA_DEMO_USERS:JSON.stringify(list)},stdio:['ignore','pipe','inherit']});
  await new Promise(ok=>server.stdout.once('data',ok));
  users.owner=await login('demo',OWNER);
  for(const [n,role] of [['acc','accounting'],['ops','operator'],['guide','guide']]){const {revision}=await owner(null,'/api/team');assert.equal((await owner({action:'member',email:n+'@demo.invalid',role,groups:[],revision},'/api/team','PUT')).status,200);users[n]=await login(n+'@demo.invalid',pass(n));}
  group=(await owner()).groups[0].id;
});
after(()=>{server.kill();rmSync(dir,{recursive:true,force:true});});

test('money: parsing, rounding, tax',()=>{
  const eq=(a,b)=>assert.equal(a,b);
  eq(m.accParse('1.250,50',2),125050);eq(m.accParse('1250.5',2),125050);eq(m.accParse('1250',2),125000);eq(m.accParse('1.250.000',2),125000000);
  for(const bad of ['1.250','1,250.50','-5','abc','','0','1,234'])eq(m.accParse(bad,2),null);
  const t=(...a)=>JSON.stringify(m.accTotals(...a));
  eq(t([{qty:3000,price:3333,discount:0}],'excluded',2000),'{"lines":[9999],"subtotal":9999,"tax":2000,"total":11999}');
  eq(t([{qty:1000,price:12000,discount:1000}],'included',2000),'{"lines":[10800],"subtotal":9000,"tax":1800,"total":10800}');
  eq(m.accDiv(5,10),1);eq(m.accDiv(-5,10),-1);
});
test('TCMB: units and conversion through the closest earlier day',()=>{
  const r=m.accTcmb('<Tarih_Date><Currency Kod="USD" CurrencyCode="USD"><Unit>1</Unit><ForexBuying>40.0000</ForexBuying></Currency><Currency CurrencyCode="JPY"><Unit>100</Unit><ForexBuying>30</ForexBuying></Currency><Currency CurrencyCode="XDR"><Unit>1</Unit><ForexBuying></ForexBuying></Currency></Tarih_Date>');
  assert.equal(r.USD,40);assert.equal(r.JPY,0.3);assert.equal(r.XDR,undefined);
  const rates=[{date:'2026-12-04',currency:'USD',rate:40},{date:'2026-12-04',currency:'EUR',rate:44}];
  assert.equal(m.accConvert(rates,10000,'EUR','2026-12-06').minor,11000);
  assert.equal(m.accConvert(rates,400000,'TRY','2026-12-06').minor,10000);
  assert.equal(m.accConvert(rates,10000,'EUR','2026-12-03').minor,null);
  assert.equal(m.accConvert(rates,10000,'EUR','2026-12-20').minor,null);
});
test('roles: guide closed, operations drafts only',async()=>{
  assert.equal((await guide()).status,403);
  const d=await ops({action:'invoice',invoice:invoice({partyName:'Ops Acente'})});assert.equal(d.status,200);assert.equal(d.me.post,false);
  const i=get(d,d.saved);assert.match(i.no,/^INV26-\d{5}$/);
  assert.equal((await ops({action:'status',id:i.id,rev:i.rev,status:'confirmed'})).status,403);
  assert.equal((await ops({action:'party',side:'vendor',name:'X',termDays:30})).status,403);
  assert.equal((await acc({action:'status',id:i.id,rev:'eski',status:'confirmed'})).status,409);
});
test('payments: partial, wallet, over-allocation, parallel writes, refund',async()=>{
  const i=await confirmed();customer=i.partyId;assert.equal(i.open,100000);
  assert.equal((await pay(customer,5000,[{invoiceId:i.id,minor:6000}])).status,409);
  assert.equal((await acc()).payments.length,0);
  let d=await pay(customer,40000,[{invoiceId:i.id,minor:30000}]);assert.equal(get(d,i.id).open,70000);
  const p=d.payments[0];assert.equal(p.allocated,30000);
  const refund=minor=>pay(customer,minor,[],{kind:'refund'});
  assert.equal((await refund(10001)).status,422);assert.equal((await refund(4000)).status,200);
  assert.equal((await acc({action:'allocate',paymentId:p.id,invoiceId:i.id,minor:7000})).status,409);
  assert.equal((await acc({action:'allocate',paymentId:p.id,invoiceId:i.id,minor:6000})).status,200);
  assert.equal((await acc({action:'voidPayment',id:p.id,note:'x'})).status,409);
  const race=await Promise.all(Array.from({length:6},()=>pay(customer,30000,[{invoiceId:i.id,minor:30000}])));
  assert.equal(race.filter(r=>r.status===200).length,2);
  d=await acc();assert.equal(get(d,i.id).open,4000);assert.equal(new Set(d.payments.map(x=>x.no)).size,d.payments.length);
  const other=await confirmed({partyName:'Başka Acente'}),eur=await confirmed({currency:'EUR'});
  for(const wrong of [other,eur])assert.equal((await pay(customer,100,[{invoiceId:wrong.id,minor:100}])).status,409);
  assert.equal((await acc({action:'status',id:i.id,rev:get(d,i.id).rev,status:'cancelled',note:'x'})).status,409);
  assert.equal(get(await acc(),i.id).status,'confirmed');
});
test('credit notes and write-offs: limit, splitting, approval',async()=>{
  await acc({action:'rates',date:'2026-12-01',rates:{USD:40,EUR:44}});
  const i=await confirmed({partyName:'Dekont Acente'}),credit=(kind,minor,who=acc)=>who({action:'credit',kind,invoiceId:i.id,date:'2026-12-02',minor,reason:'Test',externalNo:''});
  assert.equal((await credit('credit',100001)).status,422);
  assert.equal(get(await credit('credit',10000),i.id).open,90000);
  assert.equal(get(await credit('writeoff',3000),i.id).open,87000);
  let d=await credit('writeoff',3000);assert.equal(get(d,i.id).open,87000);
  const w=d.credits.find(c=>c.status==='pending');assert.ok(w);
  assert.equal((await acc({action:'decide',id:w.id,status:'confirmed'})).status,403);
  assert.equal(get(await owner({action:'decide',id:w.id,status:'confirmed'}),i.id).open,84000);
  assert.equal((await owner({action:'decide',id:w.id,status:'confirmed'})).status,409);
  d=await acc({action:'decide',id:w.id,status:'cancelled',note:'Yanlış'});assert.equal(get(d,i.id).open,87000);
});
test('edit only drafts; a stale copy cannot overwrite; vendor number is unique',async()=>{
  const bill=n=>acc({action:'invoice',invoice:invoice({side:'vendor',partyName:'Demo Otel',externalNo:n,taxMode:'excluded',taxBp:2000,lines:[line(50000,{category:'hotel',account:'740'})]})});
  const d=await bill('A-1'),i=get(d,d.saved);assert.equal(i.total,60000);assert.match(i.no,/^BIL26-/);
  assert.equal((await bill('A-1')).status,409);
  const edit=rev=>acc({action:'invoice',id:i.id,rev,invoice:invoice({side:'vendor',partyName:'demo otel',externalNo:'A-1',lines:[line(70000,{category:'hotel',account:'740'})]})});
  const e=await edit(i.rev);assert.equal(get(e,i.id).total,70000);assert.equal(get(e,i.id).partyId,i.partyId);assert.equal(get(e,i.id).lines.length,1);
  assert.equal((await edit(i.rev)).status,409);
  const c=await acc({action:'status',id:i.id,rev:get(e,i.id).rev,status:'confirmed'});assert.equal(c.status,200);
  assert.equal((await edit(get(c,i.id).rev)).status,409);
  for(const bad of [{due:'2026-11-01'},{lines:[]},{lines:[line(1.5)]},{currency:'XXX'},{groupId:999999},{lines:[line(100,{account:'740'})]}])assert.ok([404,422].includes((await acc({action:'invoice',invoice:invoice(bad)})).status),JSON.stringify(bad));
});
test('a finance entry becomes one invoice and is not counted twice',async()=>{
  const f=await acc({action:'entry',row:{kind:'expense',category:'general',stage:'actual',item:'Otobüs',date:'2026-12-03',source:'',currency:'USD',minor:20000}},'/api/group-finance?group='+group),entry=f.state.entries.at(-1).id;
  const cost=d=>m.accProfit(d,{groupId:group}).rows.filter(r=>r.item==='Otobüs').length;
  assert.equal(cost(await acc()),1);
  const body={side:'vendor',partyName:'Demo Transfer',entryId:entry,lines:[line(20000,{item:'Otobüs',category:'transfer',account:'740'})]};
  const i=await confirmed(body);assert.equal(i.entryId,entry);assert.equal(cost(await acc()),1);
  assert.equal((await acc({action:'invoice',invoice:invoice(body)})).status,409);
  assert.equal((await acc({action:'settlement',entryId:entry,minor:100,date:'2026-12-03',source:'x'},'/api/group-finance?group='+group)).status,409);
});
test('reports: every slip balances, party balances agree with open invoices',async()=>{
  const vat=await confirmed({partyName:'KDV Acente',taxMode:'excluded',taxBp:2000,lines:[line(3333,{qty:3000}),line(1001,{discount:333}),line(9999,{category:'commission',account:'602'})]});
  await acc({action:'credit',kind:'credit',invoiceId:vat.id,date:'2026-12-04',minor:777,reason:'Fark',externalNo:''});
  const d=await acc(),slips=m.accJournal(d),sum=(account,side)=>slips.flatMap(s=>s.currency==='USD'?s.rows:[]).filter(r=>r.account===account).reduce((a,r)=>a+r.debit-r.credit,0)*side;
  for(const s of slips)assert.equal(s.rows.reduce((a,r)=>a+r.debit-r.credit,0),0,s.no);
  const wallet=side=>d.payments.filter(p=>p.side===side&&p.currency==='USD'&&!p.voided).reduce((a,p)=>a+(p.kind==='payment'?p.minor-p.allocated:-p.minor),0),open=side=>d.invoices.filter(i=>i.side===side&&i.currency==='USD').reduce((a,i)=>a+i.open,0);
  assert.equal(sum('120',1),open('customer')-wallet('customer'));assert.equal(sum('320',-1),open('vendor')-wallet('vendor'));
  const p=m.accProfit(d,{});assert.equal(p.profit,p.sale+p.commission-p.cost);assert.equal(p.commission,9999);assert.equal(p.missing,0);
  assert.equal(m.accAging(d.invoices,'customer','2026-12-30').filter(r=>r.currency==='USD').reduce((a,r)=>a+r.total,0),open('customer'));
  assert.ok((await acc(null,'/api/muhasebe?history='+vat.id)).history.some(h=>h.event.startsWith(vat.no)));
});
test('group finance from the old JSON is included without opening the group',async()=>{
  const db=new DatabaseSync(join(dir,'rota.sqlite'));db.exec('PRAGMA busy_timeout=3000');const ids=(await acc()).groups.slice(1).map(g=>g.id);assert.ok(ids.length);
  const old=n=>({entries:[{id:'legacy-'+n,kind:'income',category:'general',stage:'actual',item:'Eski',date:'2026-12-01',source:'',currency:'USD',minor:100,digits:2,actor:'x',addedAt:'2026-12-01T00:00:00.000Z',draft:''}],settlements:[],counts:null,history:[]});
  for(const n of [...ids,...[901,902,903,904,905,906]])db.prepare("INSERT OR REPLACE INTO rota_objects(k,value,etag) VALUES(?,?,'e')").run('rota-finance-v1/'+n+'.json',JSON.stringify(old(n)));db.close();
  let d,turns=0;do{d=await acc();turns++;}while(d.pending&&turns<9);
  assert.ok(turns>1&&!d.pending);assert.equal(d.entries.filter(e=>e.id.startsWith('legacy-')).length,ids.length+6);
});

const service=(extra={})=>({kind:'hotel',name:'Otel · DBL',supplier:'Satır Otel',date:'2026-12-03',basis:'unit',qty:20000,cost:5000,costCurrency:'USD',sale:0,saleCurrency:'USD',turnover:0,guidePaid:false,guide:'',status:'planned',note:'',sourceKey:'',...extra});
const svcUrl=id=>'/api/group-services?group='+id;
test('plan to rows: rooms by nights, contract price, no guessing, no duplicates',()=>{
  const g={arrival:'2026-12-01',departure:'2026-12-04',pax:20,rooms:{double:9,single:2},guides:'Ayla, Can',plan:{
    hotels:[{hotel:'Kıyı Oteli',checkIn:'2026-12-01',checkOut:'2026-12-03',status:'Onaylı'},{hotel:'İptal Otel',checkIn:'2026-12-01',checkOut:'2026-12-02',status:'İptal'}],flights:[{kind:'Geliş',flight:'A1',date:'2026-12-01'},{kind:'İç hat',flight:'B2',date:'2026-12-02'}],
    days:[{type:'Restoran',title:'Vadi',date:'2026-12-02',meal:'Öğle yemeği'},{type:'Restoran',title:'Vadi',date:'2026-12-02',meal:'Akşam yemeği'},{type:'Müze',title:'Göreme',date:'2026-12-02'},{type:'Tur',title:'',date:'2026-12-02'}],optionalTours:[{linkId:'t1',name:'Balon',date:'2026-12-02',price:150,currency:'EUR',purchasers:['A','B']},{name:'Boş',purchasers:[]}]}};
  const contracts=[{kind:'hotel',name:'KIYI OTELİ',currency:'EUR',singleRate:50,doubleRate:74,validFrom:'2026-01-01',validTo:'2026-12-31'},{kind:'restaurant',name:'Vadi',meal:'Öğle',currency:'EUR',price:24},{kind:'restaurant',name:'Vadi',meal:'Akşam',currency:'EUR',price:30},{kind:'restaurant',name:'Vadi',meal:'Akşam',currency:'EUR',price:35}];
  const rows=m.svcFromPlan(g,contracts),by=n=>rows.find(r=>r.name===n);
  assert.equal(rows.length,9);
  assert.equal(by('Kıyı Oteli · DBL').qty,18000);assert.equal(by('Kıyı Oteli · DBL').cost,7400);assert.equal(by('Kıyı Oteli · SGL').cost,5000);assert.equal(by('Kıyı Oteli · DBL').status,'confirmed');
  assert.equal(by('Vadi · Öğle yemeği').cost,2400);assert.equal(by('Vadi · Akşam yemeği').cost,0);
  assert.equal(by('Balon').sale,15000);assert.equal(by('Balon').qty,2000);assert.equal(by('Ayla').qty,4000);
  assert.equal(new Set(rows.map(r=>r.sourceKey)).size,rows.length);
  assert.equal(m.svcFromPlan({...g,rooms:{}},[]).filter(r=>r.kind==='hotel').length,1);
});
test('rows: totals follow pax, stale and invalid saves are refused as a whole',async()=>{
  assert.equal((await acc(null,svcUrl(group))).status,403);assert.equal((await guide(null,svcUrl(group))).status,403);
  let d=await ops({save:[service(),service({kind:'package',name:'Paket',supplier:'',basis:'person',sale:30000,cost:999}),service({kind:'restaurant',name:'Yemek',supplier:'Satır Lokanta',basis:'person',cost:1000,guidePaid:true,guide:'Ayla'})],remove:[]},svcUrl(group));
  assert.equal(d.status,200,d.error);assert.equal(d.rows.length,3);
  const pax=d.group.pax,find=(x,n)=>x.rows.find(r=>r.name===n),hotel=find(d,'Otel · DBL'),meal=find(d,'Yemek');
  assert.equal(m.svcTotals(hotel,pax).cost,100000);assert.equal(m.svcTotals(meal,pax).cost,pax*1000);assert.equal(find(d,'Paket').cost,0);
  assert.equal(m.svcSummary(d.rows,pax,[],d.group.arrival).profit,pax*30000-pax*1000-100000);
  assert.equal(m.svcAdvance(d.rows,pax)[0].minor,pax*1000);
  d=await ops({save:[{...hotel,cost:6000}],remove:[]},svcUrl(group));assert.equal(find(d,'Otel · DBL').cost,6000);assert.equal(d.rows.length,3);
  assert.equal((await owner({save:[{...hotel,cost:1},service({name:'Yeni'})],remove:[]},svcUrl(group))).status,409);
  for(const bad of [{qty:0},{cost:-1},{cost:1.5},{name:''},{kind:'x'},{costCurrency:'XXX'},{date:'2026-13-01'}])assert.equal((await ops({save:[service({name:'İyi'}),service(bad)],remove:[]},svcUrl(group))).status,422,JSON.stringify(bad));
  assert.equal((await ops(null,svcUrl(group))).rows.length,3);
  const race=await Promise.all([7000,8000].map(cost=>ops({save:[{...find(d,'Otel · DBL'),cost}],remove:[]},svcUrl(group))));
  assert.deepEqual(race.map(r=>r.status).sort(),[200,409]);
  const now=find(await ops(null,svcUrl(group)),'Otel · DBL');await ops({save:[{...now,cost:5000}],remove:[]},svcUrl(group));
});
test('rows reach profit, the real invoice replaces the estimate, linked rows are locked',async()=>{
  const cost=d=>m.accProfit(d,{groupId:group}).rows.filter(r=>r.part==='cost'&&(r.name==='Satır Otel')).reduce((a,r)=>a+r.minor,0),hotel=async()=>(await ops(null,svcUrl(group))).rows.find(r=>r.supplier==='Satır Otel');
  let d=await acc();assert.equal(cost(d),100000);assert.ok(m.accProfit(d,{groupId:group}).pending>0);
  const s=await hotel(),body={side:'vendor',partyName:'Satır Otel',serviceIds:[s.id],lines:[line(4800,{item:s.name,qty:20000,category:'hotel',account:'740'})]};
  assert.equal((await acc({action:'invoice',invoice:invoice({...body,serviceIds:[s.id,'yok']})})).status,409);
  d=await acc({action:'invoice',invoice:invoice(body)});assert.equal(d.status,200,d.error);const draft=get(d,d.saved);assert.equal(cost(d),100000);
  assert.equal((await acc({action:'invoice',invoice:invoice(body)})).status,409);
  const locked=await hotel();assert.equal(locked.costInvoice.no,draft.no);
  assert.equal((await ops({save:[{...locked,cost:1}],remove:[]},svcUrl(group))).status,409);assert.equal((await ops({save:[],remove:[{id:locked.id,rev:locked.rev}]},svcUrl(group))).status,409);
  assert.equal((await ops({save:[{...locked,note:'Not serbest'}],remove:[]},svcUrl(group))).status,200);
  d=await acc({action:'status',id:draft.id,rev:draft.rev,status:'confirmed'});assert.equal(cost(d),96000);
  d=await acc({action:'status',id:draft.id,rev:get(d,draft.id).rev,status:'cancelled',note:'x'});assert.equal(cost(d),100000);
  const free=await hotel();assert.equal(free.costInvoice,null);
  await ops({save:[{...free,status:'cancelled'}],remove:[]},svcUrl(group));assert.equal(cost(await acc()),0);
  const off=await hotel();await ops({save:[{...off,status:'payable'}],remove:[]},svcUrl(group));assert.equal(cost(await acc()),100000);
  const last=await hotel();assert.equal((await ops({save:[],remove:[{id:last.id,rev:last.rev}]},svcUrl(group))).status,200);
});
test('a group with money rows cannot be deleted for good',async()=>{
  const {revision}=await owner(null,'/api/groups');
  assert.equal((await owner({action:'delete',ids:[group],revision},'/api/groups/bulk')).status,409);
});
