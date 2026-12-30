const $=id=>document.getElementById(id),rgFields=[['name','Grup kodu',true],['date','Bölge giriş tarihi',true],['region','Bölge',true],['pax','Satış PAX',false],['total','Toplam PAX',false],['restaurant','Restoran',false],['status','Durum / not',false]],rgRegions={JOYAS:'İstanbul · Joyas',BOSFORO:'İstanbul · Boğaz',CAP:'Kapadokya',PAM:'Pamukkale',KUS:'Kuşadası',BUR:'Bursa'};
let groups=[],entries=[],revision='',book=null,rows=[],draft=[],result=[],page=0,generation=0,bookGeneration=0,busy=false;
const choices=new Map(),pageSize=40;
const rgKey=s=>tiKey(String(s??'')),rgSay=(id,v='')=>$(id).textContent=v;
function rgAlias(k){return({name:['group code','group','grup kodu','grup'],date:['arrival','date','tarih','giriş tarihi','bölge giriş tarihi'],region:['region','bölge','bölge adı'],pax:['pax','sales pax','satış pax','satış'],total:['total pax','toplam pax','total'],restaurant:['restaurant','restoran'],status:['status','durum','not']})[k]||[]}
function rgDate(v){return tiDate(String(v??'').trim(),book?.date1904)||''}
async function rgApi(init){
  const r=await fetch('/api/groups/regions',{cache:'no-store',...init}),d=await r.json();
  if(!r.ok)throw Object.assign(Error(d.error||'Bölge kaydı işlenemedi.'),{status:r.status});
  return d;
}
async function rgLoad(){
  const d=await rgApi();groups=d.groups;entries=d.entries;revision=d.revision;
}
function rgInvalidate(clearChoices=false){
  generation++;draft=[];result=[];page=0;
  if(clearChoices)choices.clear();
  $('panel').hidden=true;$('apply').disabled=true;
}
function rgBusy(value){
  busy=value;
  for(const id of ['file','sheet','header','mode','preview','export'])$(id).disabled=value;
  for(const select of $('mapping').querySelectorAll('select'))select.disabled=value;
  $('apply').disabled=value||!result.some(r=>r.eligible);
}
function rgMapping(){const header=rows[Number($('header').value)-1];$('mapping').replaceChildren();if(!header)return;const width=Math.max(...rows.slice(Number($('header').value)-1).map(r=>r.length)),heads=Array.from({length:width},(_,i)=>header[i]??'');for(const [key,label,required]of rgFields){const l=document.createElement('label'),s=document.createElement('select');l.textContent=label+(required?' *':'');s.dataset.key=key;s.append(new Option('Eşleme yok','-1'),...heads.map((v,i)=>new Option(tiExcelCol(i)+' · '+(v||'Boş'),String(i))));s.value=String(heads.findIndex(v=>rgAlias(key).map(rgKey).includes(rgKey(v))));l.append(s);$('mapping').append(l)}}
$('file').onchange=async()=>{
  const next=++bookGeneration,file=$('file').files[0];
  rgInvalidate(true);book=null;rows=[];$('setup').hidden=true;rgSay('error');rgSay('status');
  if(!file)return;
  try{
    if(file.size>12e6)throw Error('Dosya 12 MB sınırını aşıyor.');
    const opened=await tiOpenBook(new Uint8Array(await file.arrayBuffer()),file.name);
    if(next!==bookGeneration)return;
    book=opened;$('sheet').replaceChildren(...book.names.map((n,i)=>new Option(n,String(i))));
    await rgSheet(0,next);
  }catch(err){if(next===bookGeneration)rgSay('error',err.message)}
};
async function rgSheet(i,version){
  rgInvalidate(true);rows=[];$('setup').hidden=true;rgSay('error');rgSay('status');
  try{
    const next=await book.read(i);
    if(version!==bookGeneration)return;
    const first=next.findIndex(r=>r.some(v=>String(v??'').trim()));
    if(first<0)throw Error('Sayfa boş.');
    rows=next;$('header').value=String(first+1);$('header').max=rows.length;rgMapping();$('setup').hidden=false;
  }catch(err){if(version===bookGeneration){$('setup').hidden=false;rgSay('error',err.message)}}
}
$('sheet').onchange=()=>rgSheet(Number($('sheet').value),++bookGeneration);
$('header').onchange=()=>{rgInvalidate(true);rgMapping()};
$('mapping').onchange=()=>rgInvalidate(true);
$('mode').onchange=()=>{rgInvalidate();if(rows.length)void rgPreview()};
function rgAliases(value){
  return [...new Set([value,...String(value??'').split(/[\/|]/)].map(rgKey).filter(Boolean))];
}
function rgDraft(){
  const map=Object.fromEntries([...$('mapping').querySelectorAll('select')].map(s=>[s.dataset.key,Number(s.value)]));
  const missing=rgFields.filter(f=>f[2]&&!(map[f[0]]>=0));
  if(missing.length)throw Error('Eşleme gerekli: '+missing.map(x=>x[1]).join(', '));
  const head=Number($('header').value);
  if(!Number.isInteger(head)||head<1||head>rows.length)throw Error('Geçerli başlık satırını seç.');
  const index=new Map();
  for(const g of groups)if(!g.archived)for(const key of rgAliases(g.name)){
    if(!index.has(key))index.set(key,[]);
    index.get(key).push(g);
  }
  return rows.slice(head).flatMap((row,i)=>{
    const pick=k=>map[k]>=0?String(row[map[k]]??'').trim():'';
    if(!rgFields.some(([field])=>pick(field)))return [];
    const line=i+head+1,name=pick('name'),hits=index.get(rgKey(name))||[],raw=pick('region');
    const group=hits.length===1?hits[0]:hits.find(g=>Number(g.id)===choices.get(line));
    const date=rgDate(pick('date')),region=Object.keys(rgRegions).find(k=>rgKey(k)===rgKey(raw)||rgKey(rgRegions[k])===rgKey(raw))||'';
    const value={name,date,region,groupId:group?Number(group.id):null,pax:pick('pax')||null,total:pick('total')||null,restaurant:pick('restaurant')||null,status:pick('status')||null};
    return [{line,hits,group,raw,value}];
  });
}
async function rgPreview({keepPage=false}={}){
  if(busy||!rows.length)return;
  const oldPage=page;rgInvalidate();if(keepPage)page=oldPage;
  rgSay('error');rgSay('status');rgBusy(true);
  const token=generation;
  try{
    await rgLoad();
    const next=rgDraft();
    if(!next.length||next.length>1000)throw Error('Dosyada 1–1.000 dolu satır olmalı. Daha büyük dosyayı böl.');
    const data=await rgApi({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'preview',mode:$('mode').value,rows:next.map(r=>r.value),revision})});
    if(token!==generation)return;
    draft=next;result=data.rows;rgRender();
  }catch(e){if(token===generation)rgSay('error',e.message)}
  finally{rgBusy(false)}
}
const rgLabels={restaurant:'Restoran',pax:'Satış PAX',total:'Toplam PAX',status:'Durum'};
const rgNames={new:'Yeni',update:'Değişecek',same:'Değişiklik yok',error:'Aktarılmaz'};
const rgText=v=>v===null||v===undefined||v===''?'—':String(v);
function rgGroupLabel(g){
  return [g.name,g.displayName&&g.displayName!==g.name?g.displayName:'',g.arrival||g.departure?[g.arrival,g.departure].filter(Boolean).join(' – '):'', '#'+g.id].filter(Boolean).join(' · ');
}
function rgRender(){
  const count=state=>result.filter(r=>r.state===state).length;
  const n=result.filter(r=>r.eligible).length,last=Math.max(0,Math.ceil(result.length/pageSize)-1);
  page=Math.min(page,last);
  rgSay('summary',count('new')+' yeni · '+count('update')+' değişen · '+count('same')+' aynı · '+count('error')+' sorunlu · '+n+' aktarılabilir');
  rgSay('pageLabel',(page+1)+' / '+(last+1));$('prev').disabled=page===0;$('next').disabled=page>=last;
  const table=document.createElement('table'),h=table.createTHead().insertRow(),b=table.createTBody();
  for(const title of ['Satır','Rota grubu','Hizmet','Eski → yeni','Sonuç']){
    const th=document.createElement('th');th.scope='col';th.textContent=title;h.append(th);
  }
  for(const item of result.slice(page*pageSize,(page+1)*pageSize)){
    const row=draft[item.index],tr=b.insertRow();
    tr.insertCell().textContent=row.line;
    const groupCell=tr.insertCell();
    if(row.hits.length>1){
      const select=document.createElement('select');
      select.setAttribute('aria-label',row.line+'. satır için Rota grubu');
      select.append(new Option('Grubu seç…',''),...row.hits.map(g=>new Option(rgGroupLabel(g),String(g.id))));
      select.value=row.group?String(row.group.id):'';
      select.onchange=()=>{if(select.value)choices.set(row.line,Number(select.value));else choices.delete(row.line);void rgPreview({keepPage:true})};
      groupCell.append(select);
    }else groupCell.textContent=row.group?rgGroupLabel(row.group):rgText(row.value.name);
    tr.insertCell().textContent=rgText(row.value.date)+' · '+rgText(rgRegions[row.value.region]||row.raw);
    const diff=tr.insertCell();
    for(const ch of item.changes||[]){
      const line=document.createElement('div');line.textContent=rgLabels[ch.field]+': '+rgText(ch.before)+' → '+rgText(ch.after);diff.append(line);
    }
    if(!diff.childNodes.length)diff.textContent='—';
    tr.insertCell().textContent=item.message||rgNames[item.state]+(item.state==='update'&&!item.eligible?' · yalnızca yeni modunda atlanır':'');
  }
  $('table').replaceChildren(table);$('panel').hidden=false;
  $('apply').textContent=n+' uygun satırı aktar';
  $('apply').disabled=!n||busy;
}
$('prev').onclick=()=>{if(page>0){page--;rgRender()}};
$('next').onclick=()=>{if((page+1)*pageSize<result.length){page++;rgRender()}};
$('preview').onclick=()=>void rgPreview();
$('apply').onclick=async()=>{
  if(busy)return;
  const list=result.filter(r=>r.eligible).map(r=>draft[r.index].value);
  if(!list.length)return;
  rgBusy(true);rgSay('error');rgSay('status');
  try{
    const data=await rgApi({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'apply',mode:$('mode').value,rows:list,revision})});
    revision=data.revision;entries=data.entries;rgInvalidate();
    rgSay('status',data.added+' yeni kayıt eklendi · '+data.updated+' kayıt güncellendi.');
  }catch(e){rgInvalidate();rgSay('error',e.message+' Yeniden önizle.')}
  finally{rgBusy(false)}
};
function rgDownload(data,name){const url=URL.createObjectURL(tiSimpleWorkbook(data)),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000)}
$('export').onclick=async()=>{try{const data=await rgApi();const entries=data.entries;rgDownload([['Bölge girişleri',[['Grup kodu','Tarih','Bölge','Satış PAX','Toplam PAX','Restoran','Durum'],...entries.map(x=>[x.name,x.date,rgRegions[x.region]||x.region,x.pax,x.total,x.restaurant,x.status])]]],'Rota-Bolge-Girisleri.xlsx');rgSay('exportStatus',entries.length+' bölge kaydı indirildi.')}catch(e){rgSay('exportStatus',e.message)}};
$('template').onclick=()=>rgDownload([['Bölge girişleri',[['Grup kodu','Bölge giriş tarihi','Bölge','Satış PAX','Toplam PAX','Restoran','Durum'],['GRUP-ÖRNEK','01.02.2027','Kapadokya',25,25,'Örnek Restoran','']]],['Bölgeler',[['Bölge alanında kabul edilen kodlar'],...Object.entries(rgRegions).map(([k,v])=>[k+' · '+v])]]],'Rota-Bolge-Sablonu.xlsx');
