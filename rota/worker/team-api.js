const TEAM_KEY='rota-team-v1.json';
const teamEmail=value=>typeof value==='string'&&value.length<=254&&/^[A-Z0-9.!#$%&'*+/=?^_{}|~-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(value.trim())?value.trim().toLowerCase():'';
const teamText=(value,limit)=>typeof value==='string'&&value.length<=limit?value.trim():'';
const teamReply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
// same-origin, not no-referrer: the latter sends the sign-out form with Origin "null", which is refused.
const teamHTML=(html,status=200)=>new Response(html,{status,headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'private, no-store','Referrer-Policy':'same-origin'}});
const teamNoAccess='Bu Rota çalışma alanı için yetkin yok.';
const teamRoleLabels={operator:'Operasyon',accounting:'Muhasebe',guide:'Rehber'};
const teamStateLabels={onroute:'Turda',done:'Hizmet tamamlandı',delay:'Gecikme',issue:'Sorun',request:'Açık talep'};
async function readTeam(env){
  const file=await env.BUCKET.get(TEAM_KEY),state=file?JSON.parse(await file.text()):{members:[],papers:[],reports:[]};
  if(!Array.isArray(state.members)||!Array.isArray(state.papers)||!Array.isArray(state.reports))throw Error('Invalid team store');
  return {state,revision:file?.etag||''};
}
async function teamContext(env,user){
  const ownerEmail=teamEmail(env.ROTA_TEAM_OWNER_EMAIL),email=teamEmail(user?.email);
  if(!ownerEmail)return {role:'unconfigured'};
  if(email===ownerEmail)return {role:'owner',email};
  if(!email)return {role:'denied'};
  const {state,revision}=await readTeam(env);
  const member=state.members.find(x=>x.email===email);
  return {role:member?.role||'denied',email,member,state,revision};
}
function teamGroups(shared){
  return shared.groups.filter(g=>!g.sheetInactive&&Number.isSafeInteger(g.id)&&g.id>0).map(g=>({
    id:g.id,name:String(g.name||'Grup').slice(0,140),arrival:rotaDate(g.arrival)||'',departure:rotaDate(g.departure)||''
  })).sort((a,b)=>a.arrival.localeCompare(b.arrival)||a.name.localeCompare(b.name,'tr'));
}
function teamPocket(state,identity,groups){
  const assigned=new Set(identity.member.groups);
  return groups.filter(g=>assigned.has(g.id)).map(g=>{
    const paper=state.papers.find(p=>p.groupId===g.id&&p.email===identity.email&&p.released);
    return {...g,paper:paper?{text:paper.text,updatedAt:paper.updatedAt}:null};
  });
}
async function writeTeam(env,state,revision){
  return env.BUCKET.put(TEAM_KEY,JSON.stringify(state),{onlyIf:revision?{etagMatches:revision}:{etagDoesNotMatch:'*'}});
}
async function handleTeam(request,env,url,user,identity){
  const admin=identity.role==='owner',ops=admin||identity.role==='operator',guide=identity.role==='guide';
  const which=url.pathname;
  if(which==='/api/team'&&!admin||which==='/api/team-inbox'&&!ops||which==='/api/guide'&&!guide)return teamReply({error:teamNoAccess},403);
  if(!['GET','POST','PUT'].includes(request.method)||request.method==='POST'&&which!=='/api/guide'||request.method==='PUT'&&which==='/api/guide')return teamReply({error:'İşlem desteklenmiyor.'},405);
  if(request.method!=='GET'&&request.headers.get('Origin')!==url.origin)return teamReply({error:'İstek doğrulanamadı.'},403);
  try{
    const {state,revision}=identity.state?{state:identity.state,revision:identity.revision}:await readTeam(env);
    const groups=which==='/api/team-inbox'?[]:teamGroups(await loadSharedState(env));
    if(request.method==='GET'){
      if(which==='/api/team')return teamReply({members:state.members,papers:state.papers,groups,revision});
      if(which==='/api/team-inbox')return teamReply({reports:state.reports.slice().reverse(),revision});
      const pocket=teamPocket(state,identity,groups),ids=new Set(pocket.map(g=>g.id));
      return teamReply({groups:pocket,reports:state.reports.filter(r=>r.email===identity.email&&ids.has(r.groupId)).slice(-30).reverse()});
    }
    const raw=await request.text();
    if(raw.length>24000)return teamReply({error:'Kayıt çok uzun.'},413);
    let data;try{data=JSON.parse(raw);}catch{return teamReply({error:'Geçersiz kayıt.'},400);}
    if(!data||typeof data!=='object'||Array.isArray(data))return teamReply({error:'Geçersiz kayıt.'},400);
    const now=new Date().toISOString();
    if(which==='/api/guide'){
      const group=groups.find(g=>g.id===data.groupId&&identity.member.groups.includes(g.id));
      if(!group)return teamReply({error:'Bu grup atanmadı veya artık erişilebilir değil.'},404);
      const message=teamText(data.message,700),kind=data.kind;
      if(!message||!Object.hasOwn(teamStateLabels,kind))return teamReply({error:'Durumu ve açıklamayı gir.'},400);
      if(state.reports.length>=3000)return teamReply({error:'Saha kayıt sınırına ulaşıldı.'},413);
      const recent=state.reports.findLast(r=>r.email===identity.email);
      if(recent&&Date.now()-Date.parse(recent.at)<4000)return teamReply({error:'Yeni bildirimden önce birkaç saniye bekle.'},429);
      const report={id:crypto.randomUUID(),groupId:group.id,groupName:group.name,kind,message,email:identity.email,actor:teamText(user.displayName,150)||identity.email,at:now,closed:false};
      const saved=await writeTeam(env,{...state,reports:[...state.reports,report]},revision);
      return saved?teamReply({report},201):teamReply({error:'Liste değişti. Kaydı yeniden gönderebilirsin.'},409);
    }
    if(typeof data.revision!=='string'||data.revision!==revision)return teamReply({error:'Liste başka bir sekmede değişti. Yenile ve yeniden dene.'},409);
    let next;
    if(which==='/api/team-inbox'){
      if(typeof data.closed!=='boolean'||!state.reports.some(x=>x.id===data.id))return teamReply({error:'Saha kaydı bulunamadı.'},404);
      next={...state,reports:state.reports.map(x=>x.id===data.id?{...x,closed:data.closed,reviewedAt:now,reviewedBy:teamText(user.displayName,150)||identity.email}:x)};
    }else{
      const email=teamEmail(data.email);
      if(!email||email===identity.email)return teamReply({error:'Geçerli ekip e-postası gir. Site sahibi bu listeden değiştirilmez.'},400);
      if(data.action==='remove'){
        if(!state.members.some(x=>x.email===email))return teamReply({error:'Ekip kaydı bulunamadı.'},404);
        next={...state,members:state.members.filter(x=>x.email!==email),papers:state.papers.filter(x=>x.email!==email)};
      }else if(data.action==='member'){
        const role=data.role;
        if(!Object.hasOwn(teamRoleLabels,role)||!Array.isArray(data.groups)||data.groups.length>250||
           data.groups.some(id=>!Number.isSafeInteger(id)||!groups.some(x=>x.id===id)))return teamReply({error:'Rolü ve grup atamasını kontrol et.'},400);
        if(state.members.length>=100&&!state.members.some(x=>x.email===email))return teamReply({error:'Ekip kayıt sınırı dolu.'},413);
        const assignments=role==='guide'?[...new Set(data.groups)]:[];
        const member={email,role,groups:assignments,updatedAt:now};
        next={...state,members:[...state.members.filter(x=>x.email!==email),member],papers:state.papers.filter(p=>p.email!==email||assignments.includes(p.groupId))};
      }else if(data.action==='paper'){
        const member=state.members.find(m=>m.email===email&&m.role==='guide'),group=groups.find(g=>g.id===data.groupId);
        const text=teamText(data.text,3600);
        if(!member||!group||!member.groups.includes(group.id)||typeof data.released!=='boolean'||(data.released&&!text))return teamReply({error:'Atanmış grup ve yayımlanacak metni kontrol et.'},400);
        const papers=state.papers.filter(p=>p.email!==email||p.groupId!==group.id);
        if(papers.length>=1000&&text)return teamReply({error:'Cep dosyası sınırı dolu.'},413);
        if(text)papers.push({email,groupId:group.id,text,released:data.released,updatedAt:now});
        next={...state,papers};
      }else return teamReply({error:'Geçersiz işlem.'},400);
    }
    const saved=await writeTeam(env,next,revision);
    if(saved&&which==='/api/team'&&data.action!=='paper')await auditWrite(env,'team',(data.action==='remove'?'Rol kaldırıldı · ':'Rol: '+teamRoleLabels[data.role]+(data.role==='guide'?' ('+data.groups.length+' grup)':'')+' · ')+teamEmail(data.email),teamText(user.displayName,150)||identity.email);
    return saved?teamReply({revision:saved.etag}):teamReply({error:'Liste değişti. Yenile ve yeniden dene.'},409);
  }catch{return teamReply({error:'Ekip kayıtlarına şu anda erişilemiyor.'},503);}
}

// Best effort: the change itself is already saved, so a failed history line must not report it as failed.
async function auditWrite(env,area,event,actor){
  try{await env.DB?.batch([['INSERT INTO rota_audit(id,area,event,actor,at) VALUES(?,?,?,?,?)',[crypto.randomUUID(),area,event,actor,new Date().toISOString()]]]);}catch{console.error('İşlem geçmişi yazılamadı.');}
}
