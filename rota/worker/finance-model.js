const finKinds={income:'Gelir',expense:'Gider',staff:'Personel hakedişi'};
const finCats={general:'Genel',citytax:'City tax',tips:'Tips',balloon:'Balon'};
const finStages={planned:'Plan',actual:'Gerçekleşen kayıt'};
const finEmpty=()=>({entries:[],settlements:[],counts:null,history:[]});
function finValidMoney(row){
  const v=gxCost({...row,item:'Tutar',ref:'',date:''});
  return v?{currency:v.currency,minor:v.minor,digits:v.digits}:null;
}
function finCount(v){return v===null||v===''?null:/^\d{1,5}$/.test(String(v))?Number(v):undefined;}
function finRow(row){
  if(!row)return null;
  const kind=row.kind,category=row.category,stage=row.stage,source=gxText(row.source??'',160),item=gxText(row.item,160),date=docDate(row.date),money=finValidMoney(row);
  if(!Object.hasOwn(finKinds,kind)||!Object.hasOwn(finCats,category)||!Object.hasOwn(finStages,stage)||!item||!date||!money||source===null||kind==='staff'&&category!=='general')return null;
  return {kind,category,stage,item,date,source,...money};
}
function finSettled(entry,s){return s.settlements.filter(x=>x.entryId===entry.id&&!x.voided).reduce((n,x)=>n+x.minor,0);}
function finStats(s){
  const result=new Map(),names=Object.keys(finCats);
  for(const e of s.entries){
    if(e.voided)continue;
    if(!result.has(e.currency))result.set(e.currency,{currency:e.currency,digits:e.digits,
      plannedIncome:0,plannedExpense:0,plannedStaff:0,actualIncome:0,actualExpense:0,actualStaff:0,collected:0,paid:0,staffPaid:0,
      planCount:0,actualCount:0,cats:Object.fromEntries(names.map(k=>[k,{plannedIncome:0,plannedOut:0,actualIncome:0,actualOut:0,planCount:0,actualCount:0}]))});
    const row=result.get(e.currency),c=row.cats[e.category],plan=e.stage==='planned',scope=plan?'planned':'actual',kind=e.kind[0].toUpperCase()+e.kind.slice(1);
    row[plan?'planCount':'actualCount']++;c[plan?'planCount':'actualCount']++;
    row[scope+kind]+=e.minor;
    c[scope+(e.kind==='income'?'Income':'Out')]+=e.minor;
    if(!plan)row[e.kind==='income'?'collected':e.kind==='staff'?'staffPaid':'paid']+=finSettled(e,s);
  }
  return [...result.values()].sort((a,b)=>a.currency.localeCompare(b.currency)).map(r=>({...r,receivable:r.actualIncome-r.collected,payable:r.actualExpense-r.paid,staffDue:r.actualStaff-r.staffPaid,net:r.actualIncome-r.actualExpense-r.actualStaff}));
}
function finDraftTag(r){return JSON.stringify([r.batch,r.item,r.ref,r.date,r.currency,r.minor]);}
function finGroup(g){
  const pax=finCount(g.pax??null);
  return {id:g.id,name:docText(g.name),arrival:docDate(g.arrival),departure:docDate(g.departure),pax:pax>0?pax:null,
    code:docText(g.code),groupCode:docText(g.groupCode),pnr:docText(g.pnr),reservationCode:docText(g.reservationCode)};
}
function finMatchesBalloon(rows,g){
  const seen=new Set();
  return rows.filter(x=>Array.isArray(x)&&gxMatch(x[1],g)&&g.arrival&&docDate(x[0])&&((x[0]>=g.arrival&&x[0]<=(g.departure||g.arrival))||(docDate(x[7])&&x[7]>=g.arrival&&x[7]<=(g.departure||g.arrival))))
    .filter(x=>{const key=JSON.stringify(x);if(seen.has(key))return false;seen.add(key);return true;});
}
