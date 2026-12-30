const rpDestinations={
  today:['Bugün','/'],monthly:['Aylık tur programı','/#aylik-program'],plan:['Plan','/#operasyon-masasi'],
  chios:['Chios','/#chios'],balloon:['Balon','/#balon'],region:['Bölge girişi','/#bolge-girisi'],
  groupDocs:['Grup belgeleri','/belgeler',true],groupFinance:['Grup finansı','/grup-finans',true],
  assistant:['Grup kayıt asistanı','/operasyon-asistani',true],feedback:['Geri bildirim','/geri-bildirim',true],
};
function rpTime(date,time){
  if(docDate(date)!==date||typeof time!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))return null;
  const n=Date.parse(date+'T'+time+':00+03:00');
  return Number.isFinite(n)?n:null;
}
async function rotaPersonalTools(request,env,url,user,identity){
  const reply=(error,status=422)=>teamReply({error},status);
  const stale=()=>reply('Kayıt başka bir sekmede değişti. Yenile ve yeniden dene.',409);
  if(!['owner','operator'].includes(identity.role))return reply(teamNoAccess,403);
  if(!['GET','POST'].includes(request.method))return reply('İşlem desteklenmiyor.',405);
  if(request.method==='POST'&&request.headers.get('Origin')!==url.origin)return reply('İstek doğrulanamadı.',403);
  try{
    const key='rota-users/'+encodeURIComponent(user.id)+'/personal-tools-v1.json',object=await env.BUCKET.get(key);
    const base=()=>({favorites:[],reminders:[],history:[]});
    const state=object?JSON.parse(await object.text()):base(),now=new Date(),at=now.toISOString();
    if(!Array.isArray(state.favorites)||!Array.isArray(state.reminders)||!Array.isArray(state.history))throw Error('Invalid personal store');
    const groups=teamGroups(await loadSharedState(env)),byId=new Map(groups.map(g=>[g.id,g]));
    const favView=r=>{
      const d=rpDestinations[r.destination],g=byId.get(r.group);
      return {...r,title:d[0]+(r.group?' · '+(g?.name||'Artık aktif olmayan grup'):''),url:r.group&&!g?null:d[1]+(r.group?'?grup='+r.group:'')};
    };
    const view=revision=>({revision,groups,destinations:Object.entries(rpDestinations).map(([id,[label,,scope]])=>({id,label,scope:!!scope})),
      favorites:state.favorites.map(favView),history:state.history,
      reminders:state.reminders.map(r=>({...r,groupName:r.group?(byId.get(r.group)?.name||'Artık aktif olmayan grup'):'',
        due:!r.done&&r.dueAt<=now.getTime()})).sort((a,b)=>Number(a.done)-Number(b.done)||a.dueAt-b.dueAt)});
    const rev=object?.etag||'';
    if(request.method==='GET')return teamReply(view(rev));
    const raw=await request.text();
    if(raw.length>2500)return reply('Kayıt çok uzun.',413);
    let b;try{b=JSON.parse(raw);}catch{return reply('Geçersiz kayıt.',400);}
    if(!b||typeof b!=='object'||Array.isArray(b))return reply('Geçersiz kayıt.',400);
    if(b.revision!==rev)return stale();
    const group=b.group??null;
    let event='',detail='';
    if(['favorite-add','reminder-add'].includes(b.action)&&group!==null&&(!Number.isSafeInteger(group)||!byId.has(group)))return reply('Bu grup kaydı seçilemiyor.',404);
    if(b.action==='favorite-add'){
      const destination=b.destination;
      if(typeof destination!=='string'||!Object.hasOwn(rpDestinations,destination)||group!==null&&!rpDestinations[destination][2])return reply('Bu Rota alanı favori olarak eklenemez.');
      if(state.favorites.some(x=>x.destination===destination&&x.group===group))return reply('Bu favori zaten var.',409);
      if(state.favorites.length>=40)return reply('En fazla 40 favori kaydedilebilir.',413);
      const r={id:crypto.randomUUID(),destination,group,at};state.favorites.unshift(r);
      event='Favori eklendi';detail=favView(r).title;
    }else if(b.action==='favorite-remove'){
      const i=state.favorites.findIndex(r=>r.id===b.id);if(i<0)return reply('Favori bulunamadı.',404);
      const [r]=state.favorites.splice(i,1);event='Favori kaldırıldı';detail=favView(r).title;
    }else if(b.action==='reminder-add'){
      const title=teamText(b.title,130),dueAt=rpTime(b.date,b.time);
      if(!title||dueAt===null||dueAt<now.getTime()-60000)return reply('Bir başlık ve geçerli, ileri bir İstanbul tarihi/saati gir.');
      if(state.reminders.length>=150)return reply('Hatırlatıcı sınırına ulaşıldı.',413);
      state.reminders.push({id:crypto.randomUUID(),title,group,date:b.date,time:b.time,dueAt,done:false,at});
      event='Hatırlatıcı eklendi';detail=title;
    }else if(b.action==='reminder-status'){
      const r=state.reminders.find(r=>r.id===b.id);if(!r)return reply('Hatırlatıcı bulunamadı.',404);
      if(typeof b.done!=='boolean'||b.done===r.done)return reply('Geçersiz durum.');
      r.done=b.done;r.changedAt=at;event=r.done?'Hatırlatıcı tamamlandı':'Hatırlatıcı yeniden açıldı';detail=r.title;
    }else if(b.action==='reminder-remove'){
      const i=state.reminders.findIndex(r=>r.id===b.id);if(i<0)return reply('Hatırlatıcı bulunamadı.',404);
      const [r]=state.reminders.splice(i,1);event='Hatırlatıcı kaldırıldı';detail=r.title;
    }else return reply('İşlem desteklenmiyor.',400);
    state.history=[{id:crypto.randomUUID(),at,event,detail},...state.history].slice(0,150);
    const saved=await env.BUCKET.put(key,JSON.stringify(state),{onlyIf:rev?{etagMatches:rev}:{etagDoesNotMatch:'*'}});
    return saved?teamReply(view(saved.etag)):stale();
  }catch{return reply('Kişisel araçlara şu anda erişilemiyor.',503);}
}
