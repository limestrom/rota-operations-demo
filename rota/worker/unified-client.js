(()=>{
 const root=document.documentElement,reduce=matchMedia('(prefers-reduced-motion: reduce)');
 const noMotion=()=>reduce.matches||globalThis.rotaPrefs?.get('motion')==='off';
 let themeMotion,navMotion,navDestination,navActive;
 // A single indicator preserves its position while the selected page changes.
 function indicatorBox(element,nav){
   const rect=element.getBoundingClientRect(),parent=nav.getBoundingClientRect();
   return {x:rect.left-parent.left-nav.clientLeft+nav.scrollLeft,
     y:rect.top-parent.top-nav.clientTop+nav.scrollTop,w:rect.width,h:rect.height};
 }
 function indicatorFrame(box){
   return {left:box.x+'px',top:box.y+'px',width:box.w+'px',height:box.h+'px'};
 }
 function sameBox(a,b){
   return a&&['x','y','w','h'].every(key=>Math.abs(a[key]-b[key])<.5);
 }
 function syncIndicator(animate=false){
   const nav=navActive?.closest('.nav-island'),slider=nav?.querySelector('.rota-nav-slider');
   if(!slider)return;
   const to=indicatorBox(navActive,nav);
   if(!to.w||!to.h)return;
   if(sameBox(navDestination,to)&&nav.classList.contains('rota-slider-ready'))return;
   const ready=nav.classList.contains('rota-slider-ready');
   const from=ready?indicatorBox(slider,nav):to;
   navMotion?.cancel();navMotion=null;
   navDestination=to;
   Object.assign(slider.style,indicatorFrame(to));
   nav.classList.add('rota-slider-ready');
   if(!ready||!animate||noMotion()||typeof slider.animate!=='function'||sameBox(from,to))return;
   let frames;
   if(Math.abs(from.y-to.y)<Math.max(from.h,to.h)*.55){
     // The leading edge reaches the new tab first; the trailing edge catches up.
     // This creates the elastic, expanding capsule rather than a crossfade.
     const x=Math.min(from.x,to.x),end=Math.max(from.x+from.w,to.x+to.w);
     const bridge={x,y:to.y,w:end-x,h:to.h};
     frames=[
       {...indicatorFrame(from),offset:0,easing:'cubic-bezier(.22,.72,.25,1)'},
       {...indicatorFrame(bridge),offset:.43,easing:'cubic-bezier(.34,.9,.2,1)'},
       {...indicatorFrame(to),offset:1}
     ];
   }else{
     // The compact phone menu has two rows. Move across rows without
     // painting over the entire grid or covering the neighbouring buttons.
     frames=[indicatorFrame(from),indicatorFrame(to)];
   }
   const current=slider.animate(frames,{duration:340,easing:frames.length===2?'cubic-bezier(.22,.8,.2,1)':'linear'});
   navMotion=current;
   current.finished.catch(()=>{}).finally(()=>{if(navMotion===current)navMotion=null});
 }
 root.classList.add('rota-unified');
 const scheme=matchMedia('(prefers-color-scheme: dark)');
 const get=()=>{const pref=globalThis.rotaPrefs?.get('theme');return pref==='system'?(scheme.matches?'dark':'light'):pref||'dark';};
 const applyTheme=theme=>{root.dataset.theme=theme;const meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.content=theme==='dark'?'#0b0c0f':'#f2f2ef';};
 applyTheme(get());
 function refreshAppearance(){
   applyTheme(get());
   const b=document.querySelector('[data-rota-theme]');
   if(b){const dark=root.dataset.theme==='dark';b.textContent=dark?'☀':'☾';b.setAttribute('aria-label',dark?'Açık tema':'Koyu tema');}
   if(noMotion()){navMotion?.cancel();navMotion=null;}
 }
 scheme.addEventListener?.('change',refreshAppearance);
 window.addEventListener('rota:preferences',refreshAppearance);
 function reflect(target){
   const header=document.querySelector('.rota-shell-header');if(!header)return;
   const announced=document.querySelector('main[data-rota-active]')?.dataset.rotaActive;
   const active=announced||(location.pathname==='/operasyon'||location.pathname==='/' ? (rotaDashboardTabs[location.hash]||'home') : location.pathname==='/gruplar' ? new URLSearchParams(location.search).get('view')==='monthly'?'monthly':'groups' : header.dataset.rotaBase);
   const links=[...header.querySelectorAll('[data-rota-tab]')];
   const mainActive=typeof target==='string'?target:['confirmations','handover'].includes(active)?'transfers':active==='monthly'?'groups':links.some(link=>link.dataset.rotaTab===active)?active:active==='guide'?'guide':'settings';
   for(const link of links){
     const current=link.dataset.rotaTab===mainActive;
     if(current)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
     if(link.classList.contains('nav-pill'))link.classList.toggle('active',current);
   }
   navActive=links.find(link=>link.dataset.rotaTab===mainActive&&link.classList.contains('nav-pill'));
   syncIndicator(true);
 }
 document.addEventListener('DOMContentLoaded',()=>{
   reflect();
   const header=document.querySelector('.rota-shell-header');if(!header)return;
   const button=header.querySelector('[data-rota-theme]');
   const paint=()=>{const dark=root.dataset.theme==='dark';button.textContent=dark?'☀':'☾';button.setAttribute('aria-label',dark?'Açık tema':'Koyu tema');};
   paint();
   fetch('/api/account',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(account=>{
     const profile=header.querySelector('.rota-profile');
     const first=String(account?.displayName||'').trim().split(/\s+/)[0];
     if(!profile||!first||first.includes('@'))return;
     profile.querySelector('i').textContent=first[0].toLocaleUpperCase('tr-TR');
     profile.querySelector('span').textContent=first;
     profile.hidden=false;
   }).catch(()=>{});
   const nav=header.querySelector('.nav-island');
   if(nav&&typeof ResizeObserver==='function'){
     const observer=new ResizeObserver(()=>syncIndicator());
     observer.observe(nav);
     nav.querySelectorAll('.nav-pill').forEach(link=>observer.observe(link));
   }
   document.fonts?.ready.then(()=>syncIndicator());
   reduce.addEventListener?.('change',()=>{if(noMotion()){navMotion?.cancel();navMotion=null;}});
   button.addEventListener('click',()=>{
     if(themeMotion)return;
     const theme=root.dataset.theme==='dark'?'light':'dark';
     const update=()=>{
       applyTheme(theme);
       try{globalThis.rotaPrefs?.set({theme});localStorage.setItem('rota-reference-theme',theme)}catch{}
       paint();
     };
     if(noMotion()||typeof document.startViewTransition!=='function'){update();return}
     const rect=button.getBoundingClientRect(),x=rect.left+rect.width/2,y=rect.top+rect.height/2;
     root.style.setProperty('--rota-reveal-x',x+'px');root.style.setProperty('--rota-reveal-y',y+'px');
     root.style.setProperty('--rota-reveal-r',Math.ceil(Math.hypot(Math.max(x,innerWidth-x),Math.max(y,innerHeight-y)))+'px');
     root.classList.add('rota-theme-reveal');
     const current=document.startViewTransition(update);themeMotion=current;
     current.finished.catch(()=>{}).finally(()=>{if(themeMotion===current){root.classList.remove('rota-theme-reveal');themeMotion=null}});
   });
 });
 window.addEventListener('hashchange',reflect);
 window.addEventListener('rota:navigation',reflect);
 window.addEventListener('rota:navigation-target',event=>reflect(event.detail));
})();
