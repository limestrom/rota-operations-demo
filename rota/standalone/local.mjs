import {createServer} from 'node:http';
import {mkdirSync,readdirSync,readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {pathToFileURL} from 'node:url';
import {pipeline} from 'node:stream/promises';
import {Readable} from 'node:stream';
import {bucket} from './storage.mjs';
import {sqliteDatabase} from './database.mjs';
import {personalAccounts} from './auth.mjs';
import {gate} from './gate.mjs';
import {run} from './runtime.mjs';
const port=Number(process.env.PORT||4173);
if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Choose a valid PORT (1024–65535).');
// ROTA_LOGIN=1 asks for a sign-in on this computer too; without it the local user is the owner.
const login=process.env.ROTA_LOGIN==='1',ownerSecret=process.env.ROTA_DEMO_PASSWORD||'';
if(login&&ownerSecret.length<24)throw Error('ROTA_LOGIN=1 için en az 24 karakterli ROTA_DEMO_PASSWORD gerekli.');
const directory=process.env.ROTA_DATA_DIR?pathToFileURL(process.env.ROTA_DATA_DIR.replace(/\/?$/,'/')):new URL('../.rota-data/',import.meta.url);
mkdirSync(directory,{recursive:true,mode:0o700});
const db=new DatabaseSync(new URL('rota.sqlite',directory));
db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON;');
const migrations=new URL('../migrations/',import.meta.url);
for(const file of readdirSync(migrations).filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync(new URL(file,migrations),'utf8'));
const tables=sqliteDatabase(db),fixed=login?personalAccounts(process.env.ROTA_DEMO_USERS):[];
const store=bucket((query,args)=>db.prepare(query).get(...args));
const base='http://127.0.0.1:'+port;
createServer(async(req,res)=>{
  const reply=(status,body)=>{if(!res.headersSent)res.writeHead(status,{'Content-Type':'text/plain; charset=utf-8'});res.end(body)};
  try{
    if(req.headers.host!=='127.0.0.1:'+port || (req.headers.origin&&req.headers.origin!==base)){reply(403,'Yalnızca yerel Rota erişimi.');return;}
    if(!req.url?.startsWith('/')||req.url.startsWith('//')){reply(400,'Geçersiz istek.');return;}
    const method=req.method||'GET';
    let body;
    if(!['GET','HEAD'].includes(method)){
      let length=0;const chunks=[];
      for await(const part of req){length+=part.length;if(length>6500000){reply(413,'Dosya çok büyük.');return;}chunks.push(part)}
      body=Buffer.concat(chunks);
    }
    const request=new Request(base+req.url,{method,headers:req.headers,...(body?{body}:{})});
    const result=login?await gate(request,{db:tables,store,ownerSecret,fixed,address:'local',secureCookie:false}):await run(request,store,null,{db:tables});
    res.writeHead(result.status,Object.fromEntries(result.headers));
    if(!result.body||method==='HEAD')res.end();else await pipeline(Readable.fromWeb(result.body),res);
  }catch(err){console.error(err.message);if(!res.headersSent)reply(503,'Yerel Rota isteği tamamlanamadı.');else res.end();}
}).listen(port,'127.0.0.1',()=>console.log('Rota hazır: '+base));
