const fbLimit=800;
const fbProblem=(error,status=422)=>teamReply({error},status);
async function fbRead(env,key,empty){
  const file=await env.BUCKET.get(key);
  return {value:file?JSON.parse(await file.text()):empty,revision:file?.etag||''};
}
async function fbSave(env,key,value,rev){
  const saved=await env.BUCKET.put(key,JSON.stringify(value),{onlyIf:rev?{etagMatches:rev}:{etagDoesNotMatch:'*'}});
  return saved?.etag||'';
}
function fbSummary(rows){
  const distribution=[0,0,0,0,0];
  for(const r of rows)distribution[r.rating-1]++;
  return {count:rows.length,average:rows.length?distribution.reduce((a,n,i)=>a+n*(i+1),0)/rows.length:null,
    distribution,open:rows.filter(r=>r.followup==='open').length,closed:rows.filter(r=>r.followup==='closed').length};
}
async function feedbackRequest(request,env,url,user,identity){
  if(!['owner','operator'].includes(identity.role))return fbProblem(teamNoAccess,403);
  if(!['GET','POST'].includes(request.method))return fbProblem('İşlem desteklenmiyor.',405);
  if(request.method==='POST'&&request.headers.get('Origin')!==url.origin)return fbProblem('İstek doğrulanamadı.',403);
  const stale=()=>fbProblem('Kayıt değişti. Sayfayı yenileyip tekrar dene.',409);
  const readBody=async()=>{
    if(request.method==='GET')return null;
    const bytes=await request.text();
    if(bytes.length>4096)return false;
    try{const input=JSON.parse(bytes);return input&&typeof input==='object'&&!Array.isArray(input)?input:false;}catch{return false;}
  };
  try{
    const input=await readBody();
    if(input===false)return fbProblem('Geçersiz kayıt.',400);
    const now=new Date().toISOString();
    if(url.pathname==='/api/rota-notices'){
      const key='rota-notices-v1.json',personal='rota-users/'+encodeURIComponent(user.id)+'/notice-read-v1.json';
      const [records,read]=await Promise.all([fbRead(env,key,[]),fbRead(env,personal,[])]);
      const view=()=>({revision:records.revision,canPublish:identity.role==='owner',
        rows:records.value.map(r=>({...r,read:read.value.includes(r.id)}))});
      if(!input)return teamReply(view());
      if(input.action==='publish'){
        if(identity.role!=='owner')return fbProblem('Duyuru yayımlamak için sahip yetkisi gerekir.',403);
        if(input.revision!==records.revision)return stale();
        const title=teamText(input.title,100),text=teamText(input.text,500);
        if(!title||!text)return fbProblem('Başlık ve duyuru metni gerekli.');
        if(records.value.length>=200)return fbProblem('Duyuru sınırına ulaşıldı.',413);
        records.value.unshift({id:crypto.randomUUID(),title,text,at:now});
        records.revision=await fbSave(env,key,records.value,records.revision);
        if(!records.revision)return stale();
      }else if(input.action==='read'){
        if(!records.value.some(r=>r.id===input.id))return fbProblem('Duyuru bulunamadı.',404);
        if(!read.value.includes(input.id)){
          read.value.push(input.id);if(!await fbSave(env,personal,read.value,read.revision))return stale();
        }
      }else return fbProblem('İşlem desteklenmiyor.',400);
      return teamReply(view());
    }
    const shared=await loadSharedState(env),groupId=url.searchParams.get('group');
    if(!groupId&&!input)return teamReply({groups:teamGroups(shared)});
    if(!/^[1-9]\d{0,14}$/.test(groupId??''))return fbProblem('Geçerli grup seç.',400);
    const g=teamGroups(shared).find(r=>r.id===Number(groupId));
    if(!g)return fbProblem('Grup bulunamadı.',404);
    const key='rota-feedback-v1/'+g.id+'.json',records=await fbRead(env,key,[]);
    const view=()=>({group:g,revision:records.revision,rows:records.value,summary:fbSummary(records.value)});
    if(!input)return teamReply(view());
    if(input.revision!==records.revision)return stale();
    if(input.action==='add'){
      const rating=input.rating,category=input.category,note=teamText(input.note,360);
      if(!Number.isInteger(rating)||rating<1||rating>5||!['general','guide','hotel','meal','transport','program'].includes(category)||
        typeof input.note!=='string'||input.note.length>360||typeof input.followup!=='boolean')return fbProblem('Puanı, kategoriyi ve notu kontrol et.');
      if(records.value.length>=fbLimit)return fbProblem('Grup yanıt sınırına ulaşıldı.',413);
      records.value.unshift({id:crypto.randomUUID(),rating,category,note,at:now,followup:input.followup||rating<=2?'open':'none',resolution:null});
    }else if(input.action==='followup'){
      const row=records.value.find(r=>r.id===input.id);
      if(!row)return fbProblem('Yanıt bulunamadı.',404);
      const note=teamText(input.note,240);
      if(input.state==='closed'&&row.followup==='open'&&note){
        row.followup='closed';row.resolution={note,at:now,by:teamText(user.displayName,140)||identity.email};
      }else if(input.state==='open'&&row.followup!=='open'){row.followup='open';}
      else return fbProblem('İşlem veya kapanış notu geçersiz.');
    }else return fbProblem('İşlem desteklenmiyor.',400);
    records.revision=await fbSave(env,key,records.value,records.revision);
    return records.revision?teamReply(view()):stale();
  }catch{return fbProblem('Bu alana şu anda erişilemiyor.',503);}
}
