function tiCsv(input){
  const text=input.replace(/^\uFEFF/,'');
  let quoted=false,field='',row=[],out=[],after=false;
  const counts={',':0,';':0,'\t':0};let inQuote=false;
  for(let i=0;i<text.length;i++){
    const c=text[i];if(c==='"'){if(inQuote&&text[i+1]==='"')i++;else inQuote=!inQuote;}
    else if(!inQuote){if(c==='\n'||c==='\r'){if(Object.values(counts).some(Boolean))break;continue;}if(Object.hasOwn(counts,c))counts[c]++;}
  }
  const delim=Object.keys(counts).sort((a,b)=>counts[b]-counts[a])[0];
  const push=()=>{if(row.length>=100||field.length>2000)throw Error('Sütun veya hücre sınırı aşıldı.');row.push(field);field='';after=false;};
  const end=()=>{push();out.push(row);row=[];if(out.length>2005)throw Error('Dosyada 2.000’den fazla satır var.');};
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(quoted){if(c==='"'){if(text[i+1]==='"'){field+='"';i++;}else {quoted=false;after=true;}}else field+=c;}
    else if(c===delim)push();
    else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;end();}
    else if(c==='"'&&!field&&!after)quoted=true;
    else if(after&&/[ \t]/.test(c))continue;
    else if(after||c==='"')throw Error('CSV tırnaklarını kontrol et.');
    else field+=c;
  }
  if(quoted)throw Error('CSV içinde kapanmamış tırnak var.');
  if(field||row.length||after)end();
  return out;
}
function tiZipDirectory(bytes){
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),u=(p)=>v.getUint16(p,true),l=(p)=>v.getUint32(p,true);
  let end=bytes.length-22;
  while(end>=Math.max(0,bytes.length-65557)&&!(l(end)===0x06054b50&&end+22+u(end+20)===bytes.length))end--;
  if(end<Math.max(0,bytes.length-65557)||u(end+4)||u(end+6)||u(end+8)!==u(end+10)||u(end+10)>250)throw Error('Desteklenmeyen veya bozuk XLSX dosyası.');
  const decoder=new TextDecoder(),map=new Map(),limit=l(end+16)+l(end+12);let i=l(end+16);
  if(limit>end)throw Error('XLSX arşiv dizini geçersiz.');
  for(let n=0;n<u(end+10);n++){
    if(i+46>limit||l(i)!==0x02014b50)throw Error('XLSX arşiv dizini okunamadı.');
    const nameLen=u(i+28),next=i+46+nameLen+u(i+30)+u(i+32),p=l(i+42),count=l(i+20),size=l(i+24);
    if(next>limit||p+30>bytes.length||l(p)!==0x04034b50)throw Error('XLSX arşivi bozuk.');
    const start=p+30+u(p+26)+u(p+28),name=decoder.decode(bytes.subarray(i+46,i+46+nameLen));
    if(map.has(name)||start+count>l(end+16))throw Error('XLSX arşivi geçersiz.');
    map.set(name,{start,count,size,flags:u(i+8),method:u(i+10)});i=next;
  }
  return map;
}
async function tiReadZip(bytes,map,path){
  const e=map.get(path);if(!e)return '';
  if(e.size>6e6||e.flags&1||![0,8].includes(e.method))throw Error('XLSX içeriği çok büyük, şifreli veya desteklenmiyor.');
  const slice=bytes.subarray(e.start,e.start+e.count);
  if(e.method===0){if(e.count!==e.size)throw Error('XLSX boyutu geçersiz.');return new TextDecoder().decode(slice);}
  const rd=new Blob([slice]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(),buf=new Uint8Array(e.size);let offset=0;
  for(;;){const {value,done}=await rd.read();if(done)break;if(offset+value.length>buf.length){await rd.cancel();throw Error('XLSX boyutu geçersiz.');}buf.set(value,offset);offset+=value.length;}
  if(offset!==buf.length)throw Error('XLSX içeriği eksik.');
  return new TextDecoder().decode(buf);
}
function tiXmlDoc(source){
  if(!source||/<!DOCTYPE|<!ENTITY/i.test(source))throw Error('XLSX XML içeriği geçersiz.');
  const doc=new DOMParser().parseFromString(source,'application/xml');
  if(doc.getElementsByTagName('parsererror').length)throw Error('XLSX tablosu okunamadı.');
  return doc;
}
const tiTags=(e,n)=>Array.from(e.getElementsByTagNameNS('*',n));
function tiExcelCol(n){let s='';for(n++;n>0;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s;}
function tiZipPath(target){
  const parts=(target.startsWith('/')?target.slice(1):'xl/'+target).split('/'),clean=[];
  for(const p of parts){if(p==='..'){if(!clean.length)throw Error('Geçersiz sayfa yolu.');clean.pop();}else if(p&&p!=='.')clean.push(p);}
  const path=clean.join('/');
  if(!/^xl\/[^:]+\.xml$/.test(path))throw Error('Geçersiz sayfa yolu.');
  return path;
}
async function tiOpenBook(bytes,filename){
  if(!/\.xlsx$/i.test(filename)){
    if(!/\.csv$/i.test(filename))throw Error('Yalnız .xlsx ve .csv desteklenir.');
    const d=new TextDecoder().decode(bytes),text=d.includes('\uFFFD')?new TextDecoder('windows-1254').decode(bytes):d;
    return {names:['CSV'],date1904:false,read:async()=>tiCsv(text)};
  }
  const map=tiZipDirectory(bytes),xml=async p=>tiXmlDoc(await tiReadZip(bytes,map,p));
  const [wb,rels]=await Promise.all([xml('xl/workbook.xml'),xml('xl/_rels/workbook.xml.rels')]);
  const links=new Map(tiTags(rels,'Relationship').filter(e=>e.getAttribute('TargetMode')!=='External').map(e=>[e.getAttribute('Id'),e.getAttribute('Target')]));
  const sheetEls=tiTags(wb,'sheet').filter(e=>!['hidden','veryHidden'].includes(e.getAttribute('state')));
  const sheets=sheetEls.map(e=>({name:e.getAttribute('name'),path:links.get(e.getAttribute('r:id')||e.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id'))})).filter(x=>x.name&&x.path);
  if(!sheets.length)throw Error('XLSX dosyasında görünür sayfa yok.');
  const pr=tiTags(wb,'workbookPr')[0], date1904=['1','true'].includes(pr?.getAttribute('date1904'));
  const strings=map.has('xl/sharedStrings.xml')?tiTags(await xml('xl/sharedStrings.xml'),'si').map(si=>tiTags(si,'t').map(n=>n.textContent).join('')):[];
  return {names:sheets.map(s=>s.name),date1904,read:async index=>{
    const doc=await xml(tiZipPath(sheets[index].path)),rows=[];
    for(const [i,row] of tiTags(doc,'row').entries()){
      const n=Number(row.getAttribute('r')||i+1);
      if(!Number.isInteger(n)||n<1||n>2005)throw Error('Sayfada 2.000’den fazla satır var.');
      const values=[];
      for(const [j,c] of tiTags(row,'c').entries()){
        const ref=c.getAttribute('r')?.match(/^[A-Z]+/)?.[0];
        const k=ref?[...ref].reduce((a,b)=>26*a+(b.charCodeAt(0)-64),0)-1:j;
        const type=c.getAttribute('t'),v=tiTags(c,'v')[0]?.textContent??'';
        const val=type==='inlineStr'?tiTags(c,'t').map(n=>n.textContent).join(''):type==='s'?(strings[Number(v)]??''):type==='e'?'':v;
        if(!val)continue;
        if(k>=100||val.length>2000)throw Error('Sütun veya hücre sınırı aşıldı.');
        values[k]=val;
      }
      rows[n-1]=values;
    }
    return Array.from(rows,row=>row??[]);
  }};
}
function tiXml(value){return String(value??'').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));}
const tiCrcTable=Uint32Array.from({length:256},(_,i)=>{let k=i;for(let b=0;b<8;b++)k=(k>>>1)^((k&1)?0xedb88320:0);return k>>>0;});
function tiCrc(bytes){let r=0xffffffff;for(const b of bytes)r=(r>>>8)^tiCrcTable[(r^b)&255];return (r^0xffffffff)>>>0;}
function tiZipWrite(files){
  const enc=new TextEncoder(),local=[],central=[];let offset=0,cs=0;
  for(const [name,value] of files){
    const path=enc.encode(name),data=enc.encode(value),crc=tiCrc(data),l=new Uint8Array(30+path.length),c=new Uint8Array(46+path.length),lv=new DataView(l.buffer),cv=new DataView(c.buffer);
    lv.setUint32(0,0x04034b50,true);lv.setUint16(4,20,true);lv.setUint16(12,33,true);lv.setUint32(14,crc,true);lv.setUint32(18,data.length,true);lv.setUint32(22,data.length,true);lv.setUint16(26,path.length,true);l.set(path,30);
    cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint16(14,33,true);cv.setUint32(16,crc,true);cv.setUint32(20,data.length,true);cv.setUint32(24,data.length,true);cv.setUint16(28,path.length,true);cv.setUint32(42,offset,true);c.set(path,46);
    local.push(l,data);central.push(c);offset+=l.length+data.length;cs+=c.length;
  }
  const end=new Uint8Array(22),v=new DataView(end.buffer);v.setUint32(0,0x06054b50,true);v.setUint16(8,files.length,true);v.setUint16(10,files.length,true);v.setUint32(12,cs,true);v.setUint32(16,offset,true);
  return new Blob([...local,...central,end],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
function tiExport(sheets){
  const header=[...Object.values(tiFields),'Alış tarihi (İstanbul)','Alış saati (İstanbul)'];
  const rows=items=>[header,...items.map(t=>{const w=transferWindow(t);return [t.groupName,t.kind==='arrival'?'ARR':'DEP',t.date,t.flightTime,t.flight,t.from,t.to,t.offset,t.duration,t.vehicle,t.driver,transferStates[t.status],w?.day,w?.time];})];
  return tiSimpleWorkbook(sheets.map(([name,items])=>[name,rows(items)]));
}
function tiSimpleWorkbook(sheets){
  const X='http://schemas.openxmlformats.org/spreadsheetml/2006/main',R='http://schemas.openxmlformats.org/officeDocument/2006/relationships',P='http://schemas.openxmlformats.org/package/2006/relationships',C='http://schemas.openxmlformats.org/package/2006/content-types';
  const xmlRows=rows=>rows.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((v,j)=>{const ref=tiExcelCol(j)+(i+1);return typeof v==='number'?'<c r="'+ref+'"><v>'+v+'</v></c>':'<c r="'+ref+'" t="inlineStr"><is><t xml:space="preserve">'+tiXml(v)+'</t></is></c>';}).join('')+'</row>').join('');
  return tiZipWrite([
    ['[Content_Types].xml','<Types xmlns="'+C+'"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'+sheets.map((_,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('')+'</Types>'],
    ['_rels/.rels','<Relationships xmlns="'+P+'"><Relationship Id="rId1" Type="'+R+'/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ['xl/workbook.xml','<workbook xmlns="'+X+'" xmlns:r="'+R+'"><sheets>'+sheets.map(([name],i)=>'<sheet name="'+tiXml(name)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>'],
    ['xl/_rels/workbook.xml.rels','<Relationships xmlns="'+P+'">'+sheets.map((_,i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+R+'/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join('')+'</Relationships>'],
    ...sheets.map(([,items],i)=>['xl/worksheets/sheet'+(i+1)+'.xml','<worksheet xmlns="'+X+'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="'+Math.max(1,items[0]?.length||1)+'" width="21" customWidth="1"/></cols><sheetData>'+xmlRows(items)+'</sheetData><autoFilter ref="A1:'+tiExcelCol(Math.max(0,(items[0]?.length||1)-1))+(items.length)+'"/></worksheet>'])
  ]);
}
