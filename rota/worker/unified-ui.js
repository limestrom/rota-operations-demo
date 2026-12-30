// Used only for built-in authenticated HTML views, never user content.
const rotaPageTabs={
  '/grup-finans':'finance','/muhasebe':'accounting','/kontratlar':'contracts','/belgeler':'docs','/ekip':'team',
  '/saha-gelen':'fieldInbox','/islem-gecmisi':'audit','/kisisel':'personal',
  '/bolge-girisi':'regions','/opsiyonel-turlar':'regions','/transferler':'transfers','/arac':'fleet','/ayarlar':'settings','/is-takibi':'projects','/operasyon-asistani':'assistant','/geri-bildirim':'feedback','/grup-excel':'groups',
  '/grup-program-excel':'monthly','/bolge-excel':'regions','/rehber':'guide',
};
// Annotate static, allowlisted UI labels only. No record text, scripts, or option values.
function rotaMarkInterface(html){
  const decode=value=>value.replace(/&amp;/g,'&').replace(/&nbsp;/g,' ');
  const has=key=>Object.hasOwn(ROTA_INTERFACE_MESSAGES,key);
  const attr=value=>value.replace(/&/g,'&amp;').replace(/"/g,'&quot;');
  return html.split(/(<(?:script|style|textarea|svg|template)\b[^>]*>[\s\S]*?<\/(?:script|style|textarea|svg|template)>|<!--[\s\S]*?-->)/gi)
    .map((chunk,i)=>i%2?chunk:chunk
      .replace(/<(h[1-4]|title|a|button|label|summary|span|strong|small|th|p|div)(\b[^<>]*?)>([^<>]+)<\/\1>/gi,(whole,tag,attributes,value)=>{
        const key=decode(value.trim());
        return has(key)&&!attributes.includes('data-rota-copy=')?'<'+tag+attributes+' data-rota-copy="'+attr(key)+'">'+value+'</'+tag+'>':whole;
      })
      .replace(/<(input|nav|button|a)\b[^<>]*>/gi,tag=>tag.replace(/ (title|placeholder|aria-label)="([^"]+)"/g,(whole,name,value)=>{
        const key=decode(value);
        return has(key)?whole+' data-rota-copy-'+(name==='aria-label'?'aria':name)+'="'+attr(key)+'"':whole;
      }))
    ).join('');
}
function rotaUnifiedView(html,url,identity){
  const path=url.pathname;
  const base=rotaPageTabs[path]||(path.startsWith('/gruplar')
    ? url.searchParams.get('view')==='monthly'?'monthly':'groups':'home');
  const nav=identity.role==='guide'
    ?[{key:'guide',label:'Rehber Cep',url:'/rehber'}]
    :identity.role==='accounting'?[{key:'accounting',label:'Muhasebe',url:'/muhasebe'},{key:'finance',label:'Grup Finansı',url:'/grup-finans'}]
    :rotaNav.filter(item=>!item.owner||identity.role==='owner');
  const brand=identity.role==='guide'?'/rehber':identity.role==='accounting'?'/muhasebe':'/';
  const makeLink=(item,tool=false)=>'<a data-rota-tab="'+item.key+'" href="'+item.url.replaceAll('&','&amp;')+'" class="'+
    (tool?'rota-settings-link':'nav-pill'+(item.key===base?' active':''))+'"'+(item.key===base?' aria-current="page"':'')+'>'+item.label+'</a>';
  const settingsLinks=nav.filter(i=>i.more).map(i=>makeLink(i,true)).join('');
  const header='<header class="floating-header-wrap rota-shell-header" data-rota-base="'+base+'"><div class="floating-header">'+
    '<a class="brand-island" href="'+brand+'"><span class="brand-mark">R</span><span><span class="brand-title">Rota</span><span class="brand-sub">Operasyon Kokpiti</span></span></a>'+
    '<nav class="nav-island" aria-label="Ana menü"><span class="rota-nav-slider" aria-hidden="true"></span>'+nav.filter(i=>!i.more).map(i=>makeLink(i)).join('')+'</nav>'+
    '<div class="tools-island">'+(['guide','accounting'].includes(identity.role)?'':'<a class="tool-btn" href="/gruplar?ara=1">Ara</a>')+'<button type="button" class="tool-btn tool-icon-btn" data-rota-theme aria-label="Koyu tema">☾</button><div class="rota-profile" hidden><i aria-hidden="true"></i><span></span></div>'+
    (identity.session==='account'?'<a class="tool-btn" href="/sifre">Şifre</a>':'')+
    (identity.session?'<form method="post" action="/cikis" style="margin:0"><button class="tool-btn">Çıkış</button></form>':'')+'</div></div></header>';
  const skin='<link data-rota-unified-css rel="stylesheet" href="/rota-cockpit/assets/unified.css"><script src="/rota-cockpit/assets/unified.js"></script>';
  const style=(css)=>css.replace(/((?:background(?:-color)?|color|border(?:-color)?|outline-color)\s*:\s*)([^;{}]+)/gi,(all,prefix,value)=>{
    const property=prefix.split(':')[0].trim().toLowerCase();
    if(property.startsWith('background')){
      return prefix+value
        .replace(/\bCanvas(?!Text)\b/g,'var(--bg-card)')
        .replace(/rgba\(255,\s*255,\s*255,\s*(?:\.9\d*|1)\)/g,'var(--bg-island)')
        .replace(/#(?:f[2-9a-f][0-9a-f]{4}|e[def][0-9a-f]{4}|fff)(?![\da-f])/gi,(c)=>{
          if(c.length===4||c.toLowerCase()==='#ffffff')return 'var(--bg-card)';
          const [r,g,b]=[1,3,5].map(i=>parseInt(c.slice(i,i+2),16));
          return Math.min(r,g,b)>218?'var(--bg-card-soft)':c;
        });
    }
    if(property==='color')return prefix+value
      .replace(/\bCanvasText\b/g,'var(--text-1)')
      .replace(/\bLinkText\b/g,'var(--blue)')
      .replace(/#([\da-f]{6})(?![\da-f])/gi,(c,hex)=>{
        const [r,g,b]=[0,2,4].map(i=>parseInt(hex.slice(i,i+2),16));
        return Math.max(r,g,b)-Math.min(r,g,b)<42&&Math.max(r,g,b)<=144
          ? Math.max(r,g,b)<67?'var(--text-1)':'var(--text-2)':c;
      });
    return all;
  });
  const oldPaths={'bolge-girisi':'/bolge-girisi','chios':'/opsiyonel-turlar','balon':'/opsiyonel-turlar?tur=balon','operasyon-masasi':'/transferler','gece-transferleri':'/transferler?sekme=gece','vardiya-devir':'/transferler?sekme=devir','program-saha':'/transferler?sekme=saha','arac':'/arac','ayarlar':'/ayarlar','projeler':'/is-takibi','aylik-program':'/gruplar?view=operasyon'};
  const updateLinks=raw=>raw.replace(/href="(?:\/operasyon|\/)#([a-z-]+)"/g,(whole,key)=>oldPaths[key]?'href="'+oldPaths[key]+'"':whole);
  let page=updateLinks(html).replace('<!-- ROTA_SETTINGS_LINKS -->',()=>settingsLinks).replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi,(_m,start,css,end)=>start+style(css)+end);
  page=rotaMarkInterface(page);
  if(identity.role==='owner')page=page.replace('data-rs-team-admin hidden','data-rs-team-admin');
  const embedded=url.searchParams.get('ayar')==='1'&&(['/grup-program-excel','/bolge-excel','/grup-excel','/islem-gecmisi','/kontratlar'].includes(path)||/^\/gruplar\/\d+$/.test(path));
  if(embedded){
    const embeddedSkin=skin+'<style>html.rota-unified body{padding-top:0}body main{margin-top:0}body .rota-shell-header{display:none}</style>';
    return teamHTML(/<\/head>/i.test(page)?page.replace(/<\/head>/i,embeddedSkin+'</head>'):embeddedSkin+page);
  }
  const desk=['/','/operasyon','/bolge-girisi','/transferler','/arac','/ayarlar','/is-takibi'].includes(path.replace(/\/$/,'')||'/');
  const kind=html===HTML&&desk?'desk':html===GROUPS_HTML&&/^\/gruplar\/?$/.test(path)?'groups':html===CONTRACTS_HTML?'contracts':'';
  if(kind){
    page=page.replace(/<head>([\s\S]*?)<\/head>/i,(_m,head)=>'<head>'+head.replace(/<style(?=[\s>])/gi,'<style data-rota-route-style')+'</head>');
    page=page.replace(/<body>([\s\S]*)<\/body>/i,(_m,body)=>{
      const mounted=body.replace(/<script>([\s\S]*?)<\/script>\s*$/i,(_script,code)=>
        '<script data-rota-mount>window.rotaPageMount('+JSON.stringify(kind)+',function(routeScope){\n'+
        'const {window,document,history,fetch,setTimeout,setInterval,requestAnimationFrame,scrollTo}=routeScope;\n'+code+'\n});<\/script>');
      return '<body><div id="rotaRoute" data-rota-router="1" data-rota-page="'+kind+'">'+mounted+'</div></body>';
    });
  }
  const styled=/<\/head>/i.test(page)?page.replace(/<\/head>/i,skin+'</head>'):page.replace(/<main\b/i,skin+'<main');
  const demoBadge='<aside aria-label="Deneme ortamı" style="position:fixed;right:14px;bottom:12px;z-index:190;pointer-events:none;padding:6px 10px;border:1px solid #ad7754;border-radius:9px;background:#261d17;color:#ffdcc1;font:600 11px system-ui">DEMO · Kurgusal veri</aside>';
  return teamHTML(/<body\b[^>]*>/i.test(styled)
    ? styled.replace(/<body\b[^>]*>/i,m=>m+rotaMarkInterface(header)+demoBadge)
    : styled.replace(/<main\b/i,rotaMarkInterface(header)+demoBadge+'<main'));
}
