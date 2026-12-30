const personalSectionDefaults={summary:true,attention:true,groups:true,tasks:true,mail:true,tomorrow:true};

function requestUser(request){
  const id=request.headers.get('x-rota-internal-user-id');
  const email=request.headers.get('x-rota-internal-user-email');
  let name=request.headers.get('x-rota-internal-user-full-name');
  if(request.headers.get('x-rota-internal-user-full-name-encoding')==='percent-encoded-utf-8'){
    try{name=decodeURIComponent(name||'')}catch{name=''}
  }
  return id?{id,email:email||'',displayName:name||email||'Kullanıcı'}:null;
}

function personalKey(user){return 'rota-users/'+user.id+'/today-v1.json'}

function cleanPreferences(value){
  const sections={};
  for(const key of Object.keys(personalSectionDefaults))sections[key]=value?.sections?.[key]!==false;
  return {sections};
}

function validDays(days){
  return days&&typeof days==='object'&&!Array.isArray(days)&&Object.keys(days).length<=800&&
    Object.keys(days).every(key=>/^20\d\d-\d\d-\d\d$/.test(key));
}

async function readPersonal(env,user){
  const object=await env.BUCKET.get(personalKey(user));
  if(!object)return {days:{},preferences:cleanPreferences(null)};
  const value=JSON.parse(await object.text());
  return {days:validDays(value.days)?value.days:{},preferences:cleanPreferences(value.preferences)};
}

async function writePersonal(env,user,value){
  const personal={days:validDays(value.days)?value.days:{},preferences:cleanPreferences(value.preferences)};
  await env.BUCKET.put(personalKey(user),JSON.stringify(personal));
  return personal;
}

async function preferencesRequest(request,env,url,user){
  if(request.method==='GET')return Response.json((await readPersonal(env,user)).preferences,{headers:{'Cache-Control':'no-store'}});
  if(request.method!=='PUT')return new Response('Method not allowed',{status:405});
  if(request.headers.get('Origin')!==url.origin)return new Response('Forbidden',{status:403});
  const text=await request.text();
  if(text.length>4000)return new Response('Too large',{status:413});
  const input=JSON.parse(text),current=await readPersonal(env,user);
  const preferences=cleanPreferences(input);
  await writePersonal(env,user,{...current,preferences});
  return Response.json(preferences);
}

// Writes to /api/state and /api/projects are checked here; only fields the screens edit are accepted.
const guardInvalid=()=>groupReply({error:'Kayıtta geçersiz bir alan var. Değişiklik kaydedilmedi.'},400);
const guardPlain=value=>!!value&&typeof value==='object'&&!Array.isArray(value);
const guardString=(value,max)=>typeof value==='string'&&value.length<=max;
function guardBounded(value,depth=0){
  if(value===null||typeof value==='boolean')return true;
  if(typeof value==='number')return Number.isFinite(value);
  if(typeof value==='string')return value.length<=20000;
  if(depth>=6||typeof value!=='object')return false;
  const items=Array.isArray(value)?value:Object.values(value);
  return items.length<=2000&&items.every(item=>guardBounded(item,depth+1));
}
function guardRoute(rows,stored){
  if(!Array.isArray(rows)||rows.length>100)return false;
  const unchanged=new Set((Array.isArray(stored)?stored:[]).map(row=>JSON.stringify(row)));
  return rows.every(row=>unchanged.has(JSON.stringify(row))||guardPlain(row)&&Object.keys(row).length<=30&&
    Object.values(row).every(v=>v===null||typeof v==='boolean'||Number.isFinite(v)||guardString(v,500))&&
    ['city','hotel','hotelNote'].every(key=>row[key]==null||typeof row[key]==='string')&&
    ['from','to'].every(key=>row[key]==null||row[key]===''||!!groupDate(row[key])));
}
const guardGroupFields={
  guide:v=>guardString(v,500),vehicle:v=>guardString(v,200),notes:v=>guardString(v,5000),itinerary:v=>guardString(v,20000),
  checks:v=>Array.isArray(v)&&v.length<=8&&v.every(flag=>typeof flag==='boolean'||flag===null),
  route:(v,current)=>guardRoute(v,current?.route)
};
function guardGroupEdit(current,record){
  const next={...current};
  for(const [key,valid] of Object.entries(guardGroupFields)){
    if(!Object.hasOwn(record,key)||JSON.stringify(record[key])===JSON.stringify(current[key]))continue;
    if(!valid(record[key],current))return null;
    next[key]=record[key];
  }
  return next;
}
function guardNewGroup(record){
  const name=typeof record.name==='string'?record.name.trim():'';
  const arrival=groupDate(record.arrival),departure=groupDate(record.departure);
  if(!name||name.length>140||!arrival||!departure||departure<arrival||!Number.isSafeInteger(record.pax)||record.pax<1||record.pax>9999)return null;
  const next={id:record.id,name,arrival,departure,pax:record.pax,manual:true};
  for(const [key,max] of [['agency',180],['programBundle',500]])if(record[key]!=null){if(!guardString(record[key],max))return null;next[key]=record[key];}
  if(record.sheetCancelled!=null){if(typeof record.sheetCancelled!=='boolean')return null;next.sheetCancelled=record.sheetCancelled;}
  for(const [key,valid] of Object.entries(guardGroupFields))if(record[key]!=null){if(!valid(record[key]))return null;next[key]=record[key];}
  return next;
}
function guardWorkItems(items){
  return items.length<=500&&items.every(item=>guardPlain(item)&&guardBounded(item)&&guardString(item.id,100)&&guardString(item.title,300)&&
    Array.isArray(item.steps)&&item.steps.length<=200&&item.steps.every(step=>guardPlain(step)&&guardString(step.id,100)&&guardString(step.text,500)&&typeof step.done==='boolean'));
}
// Same rules the İş Takibi screen applies when it reads a record back (worker/work.html, validState).
const guardDay=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const guardOptionalDay=v=>v===''||guardDay(v);
const guardRows=(rows,keys,extra)=>Array.isArray(rows)&&rows.every(row=>guardPlain(row)&&keys.split(' ').every(key=>typeof row[key]==='string')&&(!extra||extra(row)))&&new Set(rows.map(row=>row.id)).size===rows.length;
function guardProjects(projects){
  return guardRows(projects,'id name type code start end pax regions guide phone group organization notes',p=>
    ['Özel tur','Kotasyon'].includes(p.type)&&typeof p.archived==='boolean'&&guardOptionalDay(p.start)&&guardOptionalDay(p.end)&&
    (!p.start||!p.end||p.start<=p.end&&Date.parse(p.end)-Date.parse(p.start)<=365*86400000)&&
    Array.isArray(p.rules)&&p.rules.every(rule=>typeof rule==='string')&&
    (p.dayNotes===undefined||guardPlain(p.dayNotes)&&Object.entries(p.dayNotes).every(([key,note])=>guardDay(key)&&typeof note==='string'))&&
    guardRows(p.tasks,'id title owner due priority status note',t=>guardOptionalDay(t.due)&&['Kritik','Normal','Düşük'].includes(t.priority)&&['Yapılacak','Beklemede','Tamam'].includes(t.status))&&
    guardRows(p.vendors,'id name date meal status menu price drinks payment note',v=>guardOptionalDay(v.date)&&typeof v.fresh==='boolean'&&['Yazılı teyitli','Yanıt bekleniyor','Teyit yok'].includes(v.status))&&
    guardRows(p.team,'id name role scope phone')&&
    guardRows(p.emails,'id date sender subject body',m=>guardDay(m.date)));
}

async function loadSharedState(env){
  return (await groupReadObject(env)).state;
}

function prepareSharedState(){return false;}

const stateConflict=()=>groupReply({error:'Kayıtlar başka bir sekmede değişti. Bu ekrandaki değişiklikler kaydedilmedi.',conflict:true},409);
const sharedWithPersonal=(state,personal,revision)=>({...state,days:personal.days,preferences:personal.preferences,revision});
async function stateRequest(request,env,url,user){
  try{
    if(request.method==='GET'){
      const personal=await readPersonal(env,user);
      for(let attempt=0;attempt<3;attempt++){
        const {object,state,revision}=await groupReadObject(env);
        const committed=prepareSharedState(state)?await groupWriteObject(env,object,state):revision;
        if(committed)return groupReply(sharedWithPersonal(state,personal,committed));
      }
      return stateConflict();
    }
    if(request.method==='PUT'){
      if(request.headers.get('Origin')!==url.origin)return new Response('Forbidden',{status:403});
      const text=await request.text();
      if(text.length>1000000)return new Response('Too large',{status:413});
      const input=JSON.parse(text);
      if(!Array.isArray(input.groups)||input.groups.length<1||input.groups.length>10000||!validDays(input.days))return new Response('Invalid',{status:400});
      const {object,state,revision}=await groupReadObject(env);
      if(input.revision!==revision)return stateConflict();
      const byId=new Map(state.groups.map(group=>[group.id,group]));
      const incoming=new Map(input.groups.filter(group=>group&&Number.isSafeInteger(group.id)&&group.id>0).map(group=>[group.id,group]));
      if(incoming.size!==input.groups.length||[...byId.keys()].some(id=>!incoming.has(id)))return stateConflict();
      const groups=[];
      for(const record of incoming.values()){
        const current=byId.get(record.id),next=current?guardGroupEdit(current,record):guardNewGroup(record);
        if(!next)return guardInvalid();
        if(current)groupTrackSheetEdit(current,next);
        groups.push(next);
      }
      const storedItems=state.workItems??initialWorkItems();
      if(Array.isArray(input.workItems)&&JSON.stringify(input.workItems)!==JSON.stringify(storedItems)&&!guardWorkItems(input.workItems))return guardInvalid();
      if(!Object.values(input.days).every(day=>guardBounded(day)))return guardInvalid();
      const shared={...state,groups,workItems:Array.isArray(input.workItems)?input.workItems:(state.workItems??initialWorkItems())};
      const changed=JSON.stringify(state)!==JSON.stringify(shared);
      const committed=changed?await groupWriteObject(env,object,shared):revision;
      if(!committed)return stateConflict();
      await writePersonal(env,user,{days:input.days,preferences:input.preferences});
      return groupReply({ok:true,revision:committed});
    }
    return new Response('Method not allowed',{status:405});
  }catch{return new Response('Storage unavailable',{status:503})}
}

async function commitSheetSync(env,user,apply,live=true){
  const personal=await readPersonal(env,user);
  for(let attempt=0;attempt<3;attempt++){
    const {object,state,revision}=await groupReadObject(env);
    const before=JSON.stringify(state),result=apply(state);
    const committed=before===JSON.stringify(state)?revision:await groupWriteObject(env,object,state);
    if(committed)return groupReply({...result,live,conflicts:groupCurrentSheetConflicts(state.groups),state:sharedWithPersonal(state,personal,committed)});
  }
  return stateConflict();
}

async function syncSheetRequest(request,env,url){
  if(request.headers.get('Origin')!==url.origin)return groupReply({error:'İstek doğrulanamadı.'},403);
  return groupReply({error:'Demo gerçek Google Sheets kaynaklarına bağlanmaz. Örnek dosyaları Ayarlar’dan içe aktarabilirsin.'},403);
}

export default {async fetch(request,env){
  const url=new URL(request.url),user=requestUser(request);
  if(!user){
    if(url.pathname.startsWith('/api/'))return teamReply({error:'Devam etmek için oturum aç.'},401);
    return teamHTML('<!doctype html><html lang="tr"><meta charset="utf-8"><title>Rota giriş</title><p>Bu demo bağlantısı için erişim gerekiyor.</p></html>',401);
  }
  let identity;
  try{identity=await teamContext(env,user);}catch{return teamReply({error:'Ekip yetkileri şu anda doğrulanamıyor.'},503);}
  identity.session=request.headers.get('x-rota-internal-session')||'';
  if(identity.role==='unconfigured')return teamReply({error:'Ekip yetkileri yapılandırılmadı.'},503);
  if(!['owner','operator','accounting','guide'].includes(identity.role))return teamReply({error:teamNoAccess},403);
  if(['/api/team','/api/team-inbox','/api/guide'].includes(url.pathname))return handleTeam(request,env,url,user,identity);
  if(url.pathname==='/api/account')return teamReply({signedIn:true,displayName:user.displayName,email:user.email,role:identity.role});
  if(request.method==='GET'&&url.pathname==='/rota-cockpit/assets/unified.css')return cockpitStatic(UNIFIED_CSS,'text/css; charset=utf-8');
  if(request.method==='GET'&&url.pathname==='/rota-cockpit/assets/unified.js')return cockpitStatic(UNIFIED_JS,'text/javascript; charset=utf-8');
  if(identity.role==='guide'){
    if(url.pathname==='/rehber'&&request.method==='GET')return rotaUnifiedView(TEAM_HTML,url,identity);
    if(url.pathname==='/'&&request.method==='GET')return Response.redirect(new URL('/rehber',url),302);
    return teamReply({error:teamNoAccess},403);
  }
  if(url.pathname==='/muhasebe'&&request.method==='GET')return rotaUnifiedView(ACCOUNTING_HTML,url,identity);
  if(url.pathname==='/api/muhasebe')return accountingRequest(request,env,url,user,identity);
  // Accounting sees Muhasebe and group finance only. Every other screen and API stays closed.
  if(identity.role==='accounting'){
    if(url.pathname==='/grup-finans'&&request.method==='GET')return rotaUnifiedView(FINANCE_HTML,url,identity);
    if(url.pathname==='/api/group-finance')return financeRequest(request,env,url,user,identity);
    if(url.pathname==='/api/operations-calendar'&&request.method==='GET'&&url.searchParams.get('type')==='balon')return calendarRequest(request,env,url);
    if(url.pathname==='/'&&request.method==='GET')return Response.redirect(new URL('/muhasebe',url),302);
    return teamReply({error:teamNoAccess},403);
  }
  if(url.pathname.startsWith('/api/rota-cockpit/'))return cockpitGroupRequest(request,env,url,user,identity);
  if(request.method==='GET'&&url.pathname==='/rota-cockpit/assets/rota.js')return cockpitStatic(COCKPIT_JS,'text/javascript; charset=utf-8');
  if(request.method==='GET'&&url.pathname==='/rota-cockpit/assets/rota.css')return cockpitStatic(COCKPIT_CSS,'text/css; charset=utf-8');
  if(request.method==='GET'&&url.pathname==='/rota-cockpit/assets/kapadokya.webp')return cockpitStatic(Uint8Array.from(atob(ROTA_LANDSCAPE),c=>c.charCodeAt(0)),'image/webp');
  if(url.pathname==='/ekip'&&identity.role==='owner'||url.pathname==='/saha-gelen')return rotaUnifiedView(TEAM_HTML,url,identity);
  if(url.pathname==='/ekip'||url.pathname==='/rehber')return teamReply({error:teamNoAccess},403);
  if(['/telefon-kurulum','/rota.webmanifest','/rota-icon-180.png','/rota-icon-192.png','/rota-icon-512.png'].includes(url.pathname))return rotaInstallRequest(request,url);
  if(url.pathname==='/api/operation-history')return operationHistoryRequest(request,env,identity);
  if(url.pathname==='/islem-gecmisi')return request.method==='GET'?rotaUnifiedView(OPERATION_HISTORY_HTML,url,identity):teamReply({error:'Bu ekran salt okunur.'},405);
  if(url.pathname==='/kisisel'&&request.method==='GET')return rotaUnifiedView(PERSONAL_TOOLS_HTML,url,identity);
  if(url.pathname==='/api/groups'||url.pathname==='/api/groups/bulk'||url.pathname==='/api/groups/import'||url.pathname==='/api/groups/regions'||/^\/api\/groups\/\d+(?:\/(?:preparation|operations))?$/.test(url.pathname))return groupsRequest(request,env,url,user,identity);
  if(request.method==='GET'&&['/gruplar','/gruplar/'].includes(url.pathname)&&url.searchParams.has('view')){
    url.pathname='/gruplar';url.searchParams.delete('view');url.searchParams.delete('klasik');return Response.redirect(url,302);
  }
  if((url.pathname==='/gruplar'||url.pathname==='/gruplar/'||url.pathname==='/gruplar/yeni'||/^\/gruplar\/\d+$/.test(url.pathname))&&request.method==='GET')return rotaUnifiedView(GROUPS_HTML,url,identity);
  if(url.pathname==='/api/group-services')return servicesRequest(request,env,url,user,identity);
  if(url.pathname==='/api/rota-personal-tools')return rotaPersonalTools(request,env,url,user,identity);
  if(url.pathname==='/operasyon-asistani'&&request.method==='GET')return rotaUnifiedView(ASSISTANT_HTML,url,identity);
  if(url.pathname==='/api/rota-assistant')return rotaAssistantRequest(request,env,url,user,identity);
  if(url.pathname==='/geri-bildirim'&&request.method==='GET')return rotaUnifiedView(FEEDBACK_HTML,url,identity);
  if(['/api/group-feedback','/api/rota-notices'].includes(url.pathname))return feedbackRequest(request,env,url,user,identity);
  if(url.pathname==='/grup-finans'&&request.method==='GET')return rotaUnifiedView(FINANCE_HTML,url,identity);
  if(url.pathname==='/api/group-finance')return financeRequest(request,env,url,user,identity);
  if(url.pathname==='/grup-excel'&&request.method==='GET')return rotaUnifiedView(GROUP_IMPORT_HTML,url,identity);
  if(url.pathname==='/grup-program-excel'&&request.method==='GET')return rotaUnifiedView(GROUP_EXCEL_HTML,url,identity);
  if(url.pathname==='/kontratlar'&&request.method==='GET')return rotaUnifiedView(CONTRACTS_HTML,url,identity);
  if(url.pathname==='/bolge-excel'&&request.method==='GET')return rotaUnifiedView(REGION_EXCEL_HTML,url,identity);
  if(url.pathname==='/api/contracts')return contractsRequest(request,env,url,user,identity);
  if(url.pathname==='/api/group-import')return groupImportRequest(request,env,url,user,identity);
  if(url.pathname==='/belgeler'&&request.method==='GET')return rotaUnifiedView(DOCS_HTML,url,identity);
  if(url.pathname==='/api/documents')return documentsRequest(request,env,url,user,identity);
  if(request.method==='GET'&&['/opsiyonel-turlar','/opsiyonel-turlar/'].includes(url.pathname)){
    url.pathname='/bolge-girisi';url.searchParams.set('tur',url.searchParams.get('tur')==='balon'?'balon':'chios');
    return Response.redirect(url,302);
  }
  if(url.pathname==='/api/operations-calendar/restaurant')return calendarRestaurantRequest(request,env,url,user,identity);
  if(url.pathname==='/api/operations-calendar')return calendarRequest(request,env,url);
  if(url.pathname==='/api/confirmations')return confirmationsRequest(request,env,url);
  if(url.pathname==='/api/monthly-program')return monthlyProgramRequest(request,env);
  if(url.pathname==='/api/field')return fieldRequest(request,env,url,user);
  if(url.pathname==='/api/handover')return handoverRequest(request,env,url);
  if(url.pathname==='/api/fleet')return fleetRequest(request,env,url,user,identity);
  if(url.pathname==='/api/transfers')return transferState(request,env,url);
  if(url.pathname==='/api/projects')return projectState(request,env,url);
  if(url.pathname==='/api/preferences')return preferencesRequest(request,env,url,user);
  if(url.pathname==='/api/state')return stateRequest(request,env,url,user);
  if(url.pathname==='/api/sync-sheet'&&request.method==='POST')return syncSheetRequest(request,env,url,user);
  return rotaUnifiedView(HTML,url,identity);
}};
