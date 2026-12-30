const rotaManifest={
  id:'/',name:'Rota · Tur Operasyon',short_name:'Rota',description:'Özel tur operasyon çalışma alanı',lang:'tr',
  start_url:'/',scope:'/',display:'standalone',theme_color:'#F6F4EF',background_color:'#F6F4EF',
  icons:[{src:'/rota-icon-192.png',sizes:'192x192',type:'image/png',purpose:'any maskable'},
    {src:'/rota-icon-512.png',sizes:'512x512',type:'image/png',purpose:'any maskable'}]
};
function rotaInstallRequest(request,url){
  if(!['GET','HEAD'].includes(request.method))return teamReply({error:'İşlem desteklenmiyor.'},405);
  const empty=request.method==='HEAD';
  if(url.pathname==='/telefon-kurulum')return teamHTML(empty?null:INSTALL_HTML);
  const headers={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'};
  if(url.pathname==='/rota.webmanifest'){
    return new Response(empty?null:JSON.stringify(rotaManifest),{headers:{...headers,'Content-Type':'application/manifest+json'}});
  }
  const data=INSTALL_ICONS[url.pathname];
  if(!data)return teamReply({error:'Dosya bulunamadı.'},404);
  const bytes=empty?null:Uint8Array.from(atob(data),c=>c.charCodeAt(0));
  return new Response(bytes,{headers:{...headers,'Content-Type':'image/png'}});
}
