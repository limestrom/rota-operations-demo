const calendarDayNames=['Pzt','Sal','Çar','Per','Cum','Cmt','Paz'];
function calendarDays(month){
  if(!/^20\d\d-(0[1-9]|1[0-2])$/.test(month))return [];
  const [y,m]=month.split('-').map(Number);
  const days=new Date(Date.UTC(y,m,0)).getUTCDate();
  const first=(new Date(Date.UTC(y,m-1,1)).getUTCDay()+6)%7;
  return Array.from({length:Math.ceil((first+days)/7)*7},(_,i)=>i<first||i>=first+days?'':month+'-'+String(i-first+1).padStart(2,'0'));
}
const calendarSources={
  c26:['chios','2026','Chios'],c27:['chios','2027 ','Chios'],
  b26:['balon','BALON 2026','Ana balon listesi'],b27:['balon','BALON 2027','Ana balon listesi'],p26:['balon','PAMUKKALE BALON 2026','Pamukkale'],
  JOYAS:['bolge','JOYAS','İstanbul · Joyas'],BOSFORO:['bolge','BOSFORO','İstanbul · Boğaz'],CAP:['bolge','CAP','Kapadokya'],
  PAM:['bolge','PAM','Pamukkale'],KUS:['bolge','KUS','Kuşadası'],BUR:['bolge','BUR','Bursa']
};
function calendarText(value,max=165){return String(value??'').replace(/\s+/g,' ').trim().slice(0,max);}
function calendarPax(value){
  const v=calendarText(value);
  return /^\d{1,5}$/.test(v)?Number(v):null;
}
function calendarRestaurant(value){
  const text=calendarText(value,100);
  return text.length<=45&&!/(KAPALI|DEĞİŞ|GRUBUN|KONTROL|SONRA|\d{1,2}\s+OCAK|\d{1,2}\s+ARALIK)/iu.test(text)?text:'';
}
function calendarEntries(source,rows){
  const [type,,label]=calendarSources[source];
  let date='',chiosColumns=null;
  const output=[];
  for(const row of rows){
    if(!row)continue;
    if(type==='chios'){
      const headers=row.map(value=>rotaNorm(value));
      const groupColumn=headers.indexOf('GRUP KODU');
      if(groupColumn>=0){
        chiosColumns={group:groupColumn,total:headers.indexOf('TOPLAM PAX'),sales:headers.indexOf('SATIS PAX'),
          status:headers.findIndex(value=>value.replace(/\s+/g,' ')==='REHBER KATILIM')};
        continue;
      }
    }
    const day=rotaDate(row[0]);
    if(day)date=day;
    if(!date)continue;
    let group,pax,total,status,company,actual,planned,guide;
    if(type==='chios'){
      const modern=source==='c27';
      const columns=chiosColumns||{group:1,total:modern?3:4,sales:modern?4:5,status:modern?5:7};
      group=row[columns.group];
      total=calendarPax(row[columns.total]);pax=calendarPax(row[columns.sales]);status=row[columns.status];
    }else if(type==='balon'){
      const calendarTemplate=source==='b27'&&!calendarText(row[3])&&!!calendarText(row[1]);
      group=calendarTemplate?row[1]:row[3];
      total=calendarPax(row[5]);pax=calendarPax(row[6]);company=row[7];actual=rotaDate(row[8]);status=row[14];
    }else{
      group=row[1];total=calendarPax(row[2]);
      guide=calendarText(row[3],100);
      if(source==='JOYAS'||source==='BOSFORO')company=calendarRestaurant(row[4]);
    }
    group=calendarText(group);
    if(group.length<2||/^(?:TOPLAM.*|GRUP KODU|GRUP|GUIDE|PAX|#REF!|#N\/A|0|FALSE|TRUE|[-—]+)$/iu.test(group))continue;
    // Registration date is not an official flight decision. Preserve both source dates.
    planned=date;
    const display=actual||date;
    output.push([display,group,pax??null,total??null,calendarText(company,100),calendarText(status,72),source,actual&&actual!==planned?planned:'',calendarText(guide,100)]);
  }
  return output;
}
function calendarFilter(entries,month,query,subtype){
  const q=rotaNorm(query);
  return entries.filter(r=>!(calendarSources[r[6]]?.[0]==='bolge'&&groupCancelled(r[3]))&&r[0].startsWith(month+'-')&&(!subtype||r[6]===subtype)&&
    (!q||rotaNorm([r[1],r[4],r[5],r[8],calendarSources[r[6]]?.[2]].join(' ')).includes(q)))
    .sort((a,b)=>a[0].localeCompare(b[0])||a[1].localeCompare(b[1],'tr'));
}
