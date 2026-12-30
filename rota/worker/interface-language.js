(()=>{
  const d=document, w=window;
  const attrs=[['data-rota-copy-title','title'],['data-rota-copy-placeholder','placeholder'],['data-rota-copy-aria','aria-label']];
  const lc=['en','es','pt','ja','zh-Hans','fr','de'];
  function setLanguage(){
    const lang=w.rotaPrefs?.get('interfaceLanguage')||'tr';
    const index=lc.indexOf(lang);
    const translate=key=>ROTA_INTERFACE_MESSAGES[key]?.[index]??key;
    for(const e of d.querySelectorAll('[data-rota-copy]')){
      const key=e.dataset.rotaCopy;
      const text=[...e.childNodes].find(n=>n.nodeType===3&&n.nodeValue.trim());
      if(!text)continue;
      const next=translate(key);
      if(text.nodeValue.trim()!==next)text.nodeValue=text.nodeValue.replace(text.nodeValue.trim(),next);
      if(next!==key)e.lang=lang;else e.removeAttribute('lang');
    }
    for(const [marker,attr] of attrs)for(const e of d.querySelectorAll('['+marker+']'))e.setAttribute(attr,translate(e.getAttribute(marker)));

  }
  w.addEventListener('rota:preferences',setLanguage);
  w.addEventListener('rota:navigation',setLanguage);
  d.addEventListener('DOMContentLoaded',setLanguage);
})();
