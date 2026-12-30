// End to end against the built app and a temporary database. Run "npm run build" first.
import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
const OWNER='test-owner-password-0123456789',FIXED='fixed-user-password-0123456789';
const port=20000+process.pid%20000,base='http://127.0.0.1:'+port,dir=mkdtempSync(join(tmpdir(),'rota-'));
let server;
async function start(env){
  server=spawn(process.execPath,['standalone/local.mjs'],{cwd:new URL('..',import.meta.url),env:{...process.env,PORT:String(port),ROTA_DATA_DIR:dir,...env},stdio:['ignore','pipe','inherit']});
  await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',()=>no(Error('server stopped')));});
}
const stop=()=>new Promise(ok=>{server.once('exit',ok);server.kill();});
const raw=()=>{const db=new DatabaseSync(join(dir,'rota.sqlite'));db.exec('PRAGMA busy_timeout=3000');return db;};
function client(){
  let cookie='';
  const go=async(path,{method='GET',body,form,origin=base,headers={}}={})=>{
    const r=await fetch(base+path,{method,redirect:'manual',headers:{...(cookie?{Cookie:cookie}:{}),...(method==='GET'?{}:{Origin:origin}),...(form?{'Content-Type':'application/x-www-form-urlencoded'}:{}),...headers},body:form?new URLSearchParams(form):body?JSON.stringify(body):undefined});
    const set=r.headers.get('set-cookie');if(set)cookie=set.split(';')[0];
    const text=await r.text();let data;try{data=JSON.parse(text)}catch{}
    return {status:r.status,location:r.headers.get('location'),text,data,set};
  };
  go.login=(user,password,next)=>go('/giris',{method:'POST',form:{user,password,...(next?{next}:{})}});
  go.token=()=>cookie;
  return go;
}
const owner=client(),accounting=client(),guide=client();
let group,temp;
const money=(minor,extra={})=>({kind:'income',category:'general',stage:'actual',item:'Test kalemi',date:'2027-05-10',source:'',currency:'USD',minor,...extra});
const fin=(who,body,id=group)=>who('/api/group-finance?group='+id,body?{method:'POST',body}:{});

before(()=>start({ROTA_LOGIN:'1',ROTA_DEMO_PASSWORD:OWNER,ROTA_DEMO_USERS:JSON.stringify([{email:'fixed@demo.invalid',name:'Sabit',password:FIXED}])}));
after(async()=>{await stop();rmSync(dir,{recursive:true,force:true});});

test('without a session everything is closed',async()=>{
  const c=client();
  assert.equal((await c('/gruplar?x=1')).location,'/giris?next=%2Fgruplar%3Fx%3D1');
  for(const p of ['/api/groups','/api/group-finance','/api/team','/api/hesaplar'])assert.equal((await c(p)).status,401,p);
  assert.equal((await c('/api/groups',{headers:{'x-rota-internal-user-id':'demo-owner','x-rota-internal-user-email':'owner@demo.invalid'}})).status,401);
});
test('owner signs in; next cannot leave the site; other origins are refused',async()=>{
  assert.equal((await client().login('demo',OWNER,'//evil.example')).location,'/');
  assert.equal((await client().login('demo',OWNER,'/\\evil.example')).location,'/');
  assert.equal((await client()('/giris',{method:'POST',form:{user:'demo',password:OWNER},origin:'https://evil.example'})).status,403);
  const r=await owner.login('demo',OWNER,'/gruplar');
  assert.equal(r.location,'/gruplar');assert.match(r.set,/HttpOnly; SameSite=Lax/);
  assert.equal((await owner('/api/account')).data.role,'owner');
  assert.match((await owner('/')).text,/action="\/cikis"/);
  for(const p of ['/','/gruplar','/kontratlar','/ekip','/grup-finans','/belgeler','/islem-gecmisi']){
    const r=await fetch(base+p,{headers:{Cookie:owner.token()}});
    assert.equal(r.headers.get('referrer-policy'),'same-origin',p);await r.text();
  }
  group=(await owner('/api/group-finance')).data.groups[0].id;
});
test('accounting account: temporary password, forced change, finance only',async()=>{
  const rev=(await owner('/api/team')).data.revision;
  assert.equal((await owner('/api/team',{method:'PUT',body:{action:'member',email:'muhasebe@demo.invalid',role:'accounting',groups:[],revision:rev}})).status,200);
  temp=(await owner('/api/hesaplar',{method:'POST',body:{action:'open',email:'muhasebe@demo.invalid',name:'Demo Muhasebe'}})).data.password;
  assert.equal(temp.length,16);
  assert.equal((await accounting.login('muhasebe@demo.invalid',temp)).location,'/sifre');
  assert.equal((await accounting('/grup-finans')).location,'/sifre');
  assert.equal((await fin(accounting)).status,403);
  const change=(current,password,again=password)=>accounting('/sifre',{method:'POST',form:{current,password,again}});
  assert.equal((await change('yanlis-sifre','muhasebe-yeni-1')).status,401);
  assert.equal((await change(temp,'kisa')).status,400);
  assert.equal((await change(temp,'muhasebe-yeni-1','baska-bir-sey')).status,400);
  assert.equal((await change(temp,'muhasebe-yeni-1')).location,'/');
  assert.equal((await accounting('/')).location,base+'/muhasebe');
  assert.equal((await accounting('/grup-finans')).status,200);
  for(const p of ['/gruplar','/ekip','/ayarlar','/api/groups','/api/state','/api/team','/api/team-inbox','/api/contracts','/api/transfers','/api/documents?group='+group,'/api/operation-history','/api/rota-cockpit/groups','/api/hesaplar'])assert.equal((await accounting(p)).status,403,p);
  assert.equal((await client().login('muhasebe@demo.invalid',temp)).status,401);
});
test('guide still sees only the guide screen',async()=>{
  const rev=(await owner('/api/team')).data.revision;
  await owner('/api/team',{method:'PUT',body:{action:'member',email:'fixed@demo.invalid',role:'guide',groups:[group],revision:rev}});
  assert.equal((await guide.login('fixed@demo.invalid',FIXED)).status,303);
  assert.equal((await guide('/api/guide')).data.groups.length,1);
  assert.equal((await fin(guide)).status,403);
  assert.equal((await guide('/api/hesaplar')).status,403);
  const basic='Basic '+Buffer.from('fixed@demo.invalid:'+FIXED).toString('base64');
  assert.equal((await client()('/api/guide',{headers:{Authorization:basic}})).status,200);
});
test('finance: entries, over-payment, parallel writes, void rules, history',async()=>{
  let v=(await fin(accounting,{action:'entry',row:money(10000)})).data;
  const entry=v.state.entries.at(-1);assert.equal(entry.actor,'Demo Muhasebe');
  const pay=minor=>fin(owner,{action:'settlement',entryId:entry.id,minor,date:'2027-05-11',source:'Test'});
  assert.equal((await pay(10001)).status,422);
  const race=await Promise.all(Array.from({length:8},()=>pay(4000)));
  assert.equal(race.filter(r=>r.status===200).length,2);
  v=(await fin(owner)).data;
  assert.equal(v.totals.find(t=>t.currency==='USD').collected,8000);
  assert.equal((await fin(owner,{action:'void',target:'entry',id:entry.id,note:'x'})).status,422);
  for(const s of v.state.settlements)assert.equal((await fin(owner,{action:'void',target:'settlement',id:s.id,note:'Yanlış'})).status,200);
  assert.equal((await fin(owner,{action:'void',target:'entry',id:entry.id,note:'Yanlış'})).status,200);
  assert.equal((await fin(owner,{action:'entry',row:money(-5)})).status,422);
  const many=await Promise.all(Array.from({length:20},(_,i)=>fin(i%2?owner:accounting,{action:'entry',row:money(100+i)})));
  assert.ok(many.every(r=>r.status===200));
  v=(await fin(owner)).data;
  assert.equal(v.state.entries.length,21);
  // 1 entry + 2 payments + 2 payment voids + 1 entry void + 20 entries: refused writes leave no history line.
  assert.equal(v.state.history.length,26);
  assert.ok((await owner('/api/operation-history')).data.events.some(e=>e.source==='audit'&&e.actor==='Demo Muhasebe'));
});
test('closing counts: a stale screen cannot overwrite',async()=>{
  const revision=(await fin(owner)).data.revision,body={action:'counts',pax:'20',balloon:'',source:'Rehber',revision};
  assert.equal((await fin(owner,body)).status,200);
  assert.equal((await fin(accounting,{...body,pax:'19'})).status,409);
  assert.equal((await fin(owner)).data.state.counts.pax,20);
});
test('old JSON finance records move once and stay in place',async()=>{
  const id=(await owner('/api/group-finance')).data.groups[1].id,key='rota-finance-v1/'+id+'.json';
  const row=(n,extra={})=>({...money(5000,{item:"Eski '"+n}),digits:2,id:'old-'+n,addedAt:'2026-12-01T10:00:00.000Z',actor:'Eski',draft:'',...extra});
  const old={entries:[row(1),row(2,{voided:{note:'Hatalı',at:'2026-12-02T10:00:00.000Z',actor:'Eski'}}),...Array.from({length:120},(_,i)=>row(i+3))],
    settlements:[{id:'old-s1',entryId:'old-1',currency:'USD',minor:2000,digits:2,date:'2026-12-03',source:'Banka',actor:'Eski',addedAt:'2026-12-03T10:00:00.000Z'}],
    counts:{pax:12,balloon:null,source:'Rehber',addedAt:'2026-12-04T10:00:00.000Z',actor:'Eski'},history:[{id:'old-h1',addedAt:'2026-12-01T10:00:00.000Z',actor:'Eski',event:'Eski işlem'}]};
  const db=raw();db.prepare('INSERT INTO rota_objects(k,value,etag) VALUES(?,?,?)').run(key,JSON.stringify(old),'e1');
  const [a,b]=await Promise.all([fin(owner,null,id),fin(accounting,null,id)]);
  for(const {data} of [a,b,await fin(owner,null,id)]){
    assert.equal(data.state.entries.length,122);assert.equal(data.state.entries[0].item,"Eski '1");
    assert.deepEqual(data.state.entries[1].voided,old.entries[1].voided);
    assert.equal(data.state.counts.pax,12);assert.equal(data.state.history.length,1);assert.equal(data.totals[0].collected,2000);
  }
  assert.equal(db.prepare('SELECT value FROM rota_objects WHERE k=?').get(key).value,JSON.stringify(old));db.close();
});
test('reset, close and sign-out end sessions; secrets are never stored in clear',async()=>{
  const c=client();await c.login('demo',OWNER);const kept=c.token();
  assert.equal((await c('/cikis',{method:'POST'})).location,'/giris');
  assert.equal((await client()('/api/account',{headers:{Cookie:kept}})).status,401);
  const again=(await owner('/api/hesaplar',{method:'POST',body:{action:'open',email:'muhasebe@demo.invalid'}})).data.password;
  assert.equal((await accounting('/api/account')).status,401);
  const db=raw(),dump=JSON.stringify([db.prepare('SELECT * FROM rota_accounts').all(),db.prepare('SELECT * FROM rota_sessions').all(),db.prepare('SELECT * FROM rota_audit').all()]);db.close();
  for(const secret of [again,temp,OWNER,FIXED,owner.token().split('=')[1]])assert.ok(!dump.includes(secret));
  await owner('/api/hesaplar',{method:'POST',body:{action:'close',email:'muhasebe@demo.invalid'}});
  assert.equal((await client().login('muhasebe@demo.invalid',again)).status,401);
});
test('data survives a restart; default local mode opens without a sign-in; login locks after 10 failures',async()=>{
  await stop();await start({ROTA_LOGIN:''});
  const c=client();
  assert.equal((await c('/api/account')).data.role,'owner');
  assert.equal((await fin(c)).data.state.entries.length,21);
  for(const p of ['/','/gruplar','/kontratlar','/ekip','/belgeler','/muhasebe','/grup-finans','/islem-gecmisi','/ayarlar','/api/groups','/api/state','/api/transfers','/api/fleet','/api/contracts'])assert.equal((await c(p)).status,200,p);
  await stop();await start({ROTA_LOGIN:'1',ROTA_DEMO_PASSWORD:OWNER});
  const x=client();let last;for(let i=0;i<11;i++)last=await x.login('demo','yanlis');
  assert.equal(last.status,429);assert.equal((await x.login('demo',OWNER)).status,429);
});
