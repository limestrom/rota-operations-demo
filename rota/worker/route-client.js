// A persistent shell for the three operational page templates. No API records are cached here.
(()=>{
 const w=window,d=document,h=history,root=d.documentElement,reduce=w.matchMedia('(prefers-reduced-motion: reduce)');
 const supported=new Map([['/','desk'],['/operasyon','desk'],['/bolge-girisi','desk'],['/transferler','desk'],['/arac','desk'],['/ayarlar','desk'],['/is-takibi','desk'],['/gruplar','groups'],['/kontratlar','contracts']]);
 const samples={desk:'/',groups:'/gruplar',contracts:'/kontratlar'},templates=new Map(),fetching=new Map(),positions=new Map();
 let page=null,at=new URL(location.href),index=0,serial=0,motion=null,restoring=false,busyGuard=false;
 const family=url=>supported.get(url.pathname.replace(/\/$/,'')||'/');
 const eligible=url=>url.origin===location.origin&&!url.hash&&family(url);
 const snapshot=(doc,kind)=>{
   const pane=doc.getElementById('rotaRoute');
   if(pane?.dataset.rotaPage!==kind||pane.dataset.rotaRouter!=='1')throw Error('Rota sayfası tanınmadı.');
   const copy=pane.cloneNode(true),code=Array.from(copy.querySelectorAll(':scope > script[data-rota-mount]'),s=>s.textContent);
   if(code.length!==1||copy.querySelectorAll(':scope > script').length!==1)throw Error('Rota sayfası eksik.');
   copy.querySelector(':scope > script').remove();
   return {pane:copy,code:code[0],styles:[...doc.head.querySelectorAll('style[data-rota-route-style]')].map(x=>x.cloneNode(true)),title:doc.title};
 };
 function getTemplate(kind){
   if(templates.has(kind))return Promise.resolve(templates.get(kind));
   if(fetching.has(kind))return fetching.get(kind);
   const task=fetch(samples[kind],{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(12000)})
    .then(async r=>{
     if(!r.ok||new URL(r.url).origin!==location.origin||!(r.headers.get('content-type')||'').includes('text/html'))throw Error('Rota açılamadı.');
     const result=snapshot(new DOMParser().parseFromString(await r.text(),'text/html'),kind);
     templates.set(kind,result);return result;
    }).finally(()=>fetching.delete(kind));
   fetching.set(kind,task);return task;
 }
 function scope(pane){
   const lifetime=new AbortController(),{signal}=lifetime,clean=[],timers=new Set(),intervals=new Set(),frames=new Set();
   const add=(object)=>(type,listener,options)=>object.addEventListener(type,listener,{...(typeof options==='boolean'?{capture:options}:options),signal});
   const facade=(object,overrides,write)=>new Proxy({},{
     get(_t,key){if(Object.hasOwn(overrides,key))return overrides[key];const value=object[key];return typeof value==='function'?value.bind(object):value},
     set(_t,key,value){if(!signal.aborted)write?write(key,value):object[key]=value;return true}
   });
   const fallback=sel=>sel==='.rota-shell-header'?d.querySelector(sel):null;
   const doc=facade(d,{
     getElementById:id=>pane.querySelector('#'+CSS.escape(id)),
     querySelector:sel=>pane.querySelector(sel)||fallback(sel),
     querySelectorAll:sel=>pane.querySelectorAll(sel),addEventListener:add(d)
   });
   const win=facade(w,{addEventListener:add(w),
     dispatchEvent:event=>!signal.aborted&&w.dispatchEvent(event),
     scrollTo:(...args)=>{if(!signal.aborted)w.scrollTo(...args)}
   });
   const pageHistory=facade(h,{replaceState:(state,title,url)=>{
     if(signal.aborted)return;
     const next=url===undefined?new URL(location.href):new URL(url,location.href);
     h.replaceState({...h.state,...state},title,next);at=next;
   }});
   function after(fn,ms,...args){if(signal.aborted)return 0;const id=w.setTimeout(()=>{timers.delete(id);if(!signal.aborted)fn(...args)},ms);timers.add(id);return id}
   function every(fn,ms,...args){if(signal.aborted)return 0;const id=w.setInterval(()=>{if(!signal.aborted)fn(...args)},ms);intervals.add(id);return id}
   function frame(fn){if(signal.aborted)return 0;const id=w.requestAnimationFrame(t=>{frames.delete(id);if(!signal.aborted)fn(t)});frames.add(id);return id}
   async function read(input,init){
     const method=(init?.method||input?.method||'GET').toUpperCase();
     if(signal.aborted)throw new DOMException('Sayfa kapatıldı','AbortError');
     // Do not cancel an already submitted write when leaving a view.
     if(!['GET','HEAD'].includes(method))return w.fetch(input,init);
     const external=init?.signal||input?.signal,combined=external&&typeof AbortSignal.any==='function'?AbortSignal.any([signal,external]):external||signal;
     return w.fetch(input,{...init,signal:combined});
   }
   return {document:doc,window:win,history:pageHistory,signal,fetch:read,setTimeout:after,setInterval:every,requestAnimationFrame:frame,scrollTo:win.scrollTo,
     pane,clean:fn=>clean.push(fn),guard:null,route:null,
     dispose(){lifetime.abort();timers.forEach(id=>w.clearTimeout(id));intervals.forEach(id=>w.clearInterval(id));frames.forEach(id=>w.cancelAnimationFrame(id));clean.forEach(fn=>fn())}};
 }
 function scrollToPosition(y){const style=root.style.scrollBehavior;root.style.scrollBehavior='auto';w.scrollTo(0,y);root.style.scrollBehavior=style}
 function showError(){
   const notice=d.createElement('div');notice.className='rota-route-error';notice.setAttribute('role','status');
   notice.textContent='Sayfa açılamadı. Menüden tekrar deneyebilirsin.';
   d.querySelector('.rota-route-error')?.remove();d.body.append(notice);setTimeout(()=>notice.remove(),3800);
 }
 function focusPane(){
   // Keep keyboard navigation on the active menu item; links such as Ara set their own input focus.
   if(d.activeElement!==d.body)return;
   const main=page?.pane.querySelector('main');if(!main)return;
   main.tabIndex=-1;main.focus({preventScroll:true});
 }
 function activeTab(url){
   return ({'/gruplar':'groups','/bolge-girisi':'regions','/transferler':'transfers','/arac':'fleet','/kontratlar':'contracts','/ayarlar':'settings','/is-takibi':'settings'})[url.pathname.replace(/\/$/,'')]||'home';
 }
 async function animate(update,direction,url,turn){
   motion?.cancel();
   if(reduce.matches||globalThis.rotaPrefs?.get('motion')==='off'||root.classList.contains('rota-theme-reveal')){update();return}
   w.dispatchEvent(new CustomEvent('rota:navigation-target',{detail:activeTab(url)}));
   if(turn!==serial)return;
   const outgoing=page?.pane.querySelector('main');
   if(outgoing?.animate){
     const exit=outgoing.animate([
       {opacity:1,transform:'none'},
       {opacity:.35,transform:'translateX('+(-direction*8)+'px)'}
     ],{duration:105,easing:'ease-in',fill:'forwards'});
     motion=exit;
     await exit.finished.catch(()=>{});
     if(turn!==serial){
       if(motion===exit){exit.cancel();motion=null;}
       return;
     }
   }
   update();
   motion?.cancel();
   const incoming=page?.pane.querySelector('main');
   if(incoming?.animate){
     const next=incoming.animate([{opacity:.35,transform:'translateX('+(direction*16)+'px)'},{opacity:1,transform:'none'}],
       {duration:240,easing:'cubic-bezier(.16,1,.3,1)'});
     motion=next;
     next.finished.catch(()=>{}).finally(()=>{if(motion===next)motion=null});
   }
 }
 async function visit(url,{pop=false,targetIndex=index,direction=1}={}){
   url=new URL(url,location.href);
   if(!page?.initialized||!eligible(url))return false;
   if(busyGuard)return true;
   if(!pop&&url.href===at.href){serial++;motion?.cancel();w.dispatchEvent(new Event('rota:navigation'));if(url.searchParams.get('ara')==='1')page.pane.querySelector('#q')?.focus();return true;}
   const turn=++serial,kind=family(url),previous=at,previousIndex=index;
   const restore=()=>{
     if(!pop)return;
     const delta=previousIndex-targetIndex;
     if(delta){restoring=true;h.go(delta)}
     else h.replaceState({...h.state,rotaIndex:previousIndex},'',previous);
   };
   if(page.guard){
     busyGuard=true;
     let ok=false;try{ok=await page.guard(url)}finally{busyGuard=false}
     if(!ok){restore();return true;}
   }
   const reuse=kind===page.kind&&Boolean(page.route);
   let next;
   try{if(!reuse)next=await getTemplate(kind)}catch{if(turn===serial){restore();showError()}return true}
   if(turn!==serial)return true;
   if(!pop)positions.set(previousIndex,w.scrollY);
   try{await animate(()=>{
    if(turn!==serial)return;
    if(!pop){index=previousIndex+1;positions.delete(index);h.pushState({rotaIndex:index},'',url)}
    else index=targetIndex;
    at=url;
    d.querySelector('.rota-route-error')?.remove();
    const header=d.querySelector('.rota-shell-header');
    header.dataset.rotaBase=({desk:({'/bolge-girisi':'regions','/transferler':'transfers','/arac':'fleet','/ayarlar':'settings','/is-takibi':'projects'})[url.pathname]||'home',groups:'groups',contracts:'contracts'})[kind];
    if(reuse){page.route(url)}
    else{
     page.dispose();
     d.head.querySelectorAll('style[data-rota-route-style]').forEach(el=>el.remove());
     d.head.querySelector('link[data-rota-unified-css]').before(...next.styles.map(x=>x.cloneNode(true)));
     const pane=next.pane.cloneNode(true);page.pane.replaceWith(pane);d.title=next.title;
     const script=d.createElement('script');script.dataset.rotaMount='';script.textContent=next.code;pane.append(script);script.remove();
     if(page.pane!==pane||!page.initialized)throw Error('Rota ekranı başlatılamadı.');
    }
    scrollToPosition(pop?(positions.get(targetIndex)||0):0);
    focusPane();
    w.dispatchEvent(new Event('rota:navigation'));
   },direction,url,turn)}catch{if(turn===serial)location.replace(url.href)}
   return true;
 }
 w.rotaPageMount=(kind,start)=>{
   const pane=d.getElementById('rotaRoute');
   if(!page){index=Number(h.state?.rotaIndex)||0;h.replaceState({...h.state,rotaIndex:index},'',location.href);h.scrollRestoration='manual'}
   const next=scope(pane);next.kind=kind;page=next;
   try{start(next);next.initialized=true}catch(error){console.error(error);}
 };
 w.rotaNavigate=async input=>{if(!await visit(input))location.assign(input)};
 w.addEventListener('click',event=>{
   const link=event.target instanceof Element&&event.target.closest('a[href]');
   if(!page?.initialized||!link||link.target||link.hasAttribute('download')||event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
   const url=new URL(link.href);if(!eligible(url))return;
   event.preventDefault();
   visit(url).catch(()=>{w.dispatchEvent(new Event('rota:navigation'));showError()});
 });
 w.addEventListener('popstate',event=>{
   if(!page?.initialized)return;
   if(restoring){restoring=false;return;}
   const url=new URL(location.href);
   if(url.href===at.href)return;
   if(!eligible(url)||!Number.isInteger(event.state?.rotaIndex)){location.reload();return}
   positions.set(index,w.scrollY);
   const target=event.state.rotaIndex;
   if(busyGuard){const delta=index-target;if(delta){restoring=true;h.go(delta)}return}
   visit(url,{pop:true,targetIndex:target,direction:target<index?-1:1}).catch(showError);
 });
 function warm(event){
   if(!page||navigator.connection?.saveData)return;
   const link=event.target instanceof Element&&event.target.closest('.rota-shell-header a[href]');
   if(!link)return;
   const url=new URL(link.href),kind=family(url);if(eligible(url)&&kind!==page.kind)getTemplate(kind).catch(()=>{});
 }
 for(const type of ['pointerover','pointerdown','focusin'])d.addEventListener(type,warm,{passive:true});
 d.addEventListener('DOMContentLoaded',()=>{
   if(!page||navigator.connection?.saveData)return;
   const preload=()=>{for(const kind of ['desk','groups','contracts'])if(kind!==page.kind)getTemplate(kind).catch(()=>{})};
   if(w.requestIdleCallback)w.requestIdleCallback(preload,{timeout:2500});else setTimeout(preload,1250);
 });
})();
