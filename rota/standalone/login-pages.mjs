const esc=text=>String(text??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const page=(title,body)=>'<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><title>Rota · '+title+'</title><style>'+
`:root{font:16px/1.5 system-ui,sans-serif;--bg:#f2f2ef;--card:#fff;--ink:#1d1f1c;--muted:#5c6159;--line:#d5d7d0;--go:#1f6b57;--bad:#a12722}
@media(prefers-color-scheme:dark){:root{--bg:#0b0c0f;--card:#16181d;--ink:#f1f2f4;--muted:#a3a8b0;--line:#33373f;--go:#2f8f75;--bad:#ff9a92}}
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:1rem;background:var(--bg);color:var(--ink)}
main{width:min(100%,23rem);background:var(--card);border:1px solid var(--line);border-radius:18px;padding:1.6rem}
h1{font-size:1.45rem;margin:.1rem 0 .3rem}p{margin:.2rem 0 1rem;color:var(--muted)}.bad{color:var(--bad)}
label{display:grid;gap:.3rem;font-weight:600;margin-bottom:.9rem}input,button{font:inherit;min-height:46px;border-radius:10px;border:1px solid var(--line);padding:.5rem .7rem;width:100%;background:transparent;color:inherit}
button{background:var(--go);border-color:var(--go);color:#fff;font-weight:650;cursor:pointer}:focus-visible{outline:3px solid #4b8fd8;outline-offset:2px}a{color:inherit}`+
'</style></head><body><main><strong>ROTA</strong>'+body+'</main></body></html>';
const alert=text=>text?'<p class="bad" role="alert">'+esc(text)+'</p>':'';
export const loginPage=({error='',next='/',user=''}={})=>page('Giriş','<h1>Giriş yap</h1><p>Hesabını Rota yöneticin açar.</p>'+alert(error)+
  '<form method="post" action="/giris"><input type="hidden" name="next" value="'+esc(next)+'"><label>E-posta<input name="user" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="254" required value="'+esc(user)+'"></label><label>Şifre<input name="password" type="password" autocomplete="current-password" maxlength="200" required></label><button>Giriş yap</button></form>');
export const passwordPage=({error='',first=false,email=''}={})=>page('Şifre değiştir','<h1>'+(first?'Yeni şifreni belirle':'Şifre değiştir')+'</h1><p>'+(first?'Geçici şifreyle girdin. Devam etmek için kendi şifreni seç.':'En az 10 karakter. Diğer cihazlardaki oturumların kapanır.')+'</p>'+alert(error)+
  '<form method="post" action="/sifre"><input type="hidden" autocomplete="username" value="'+esc(email)+'"><label>Şu anki şifre<input name="current" type="password" autocomplete="current-password" maxlength="200" required></label><label>Yeni şifre<input name="password" type="password" autocomplete="new-password" minlength="10" maxlength="200" required></label><label>Yeni şifre tekrar<input name="again" type="password" autocomplete="new-password" minlength="10" maxlength="200" required></label><button>Şifreyi kaydet</button></form>'+(first?'':'<p style="margin:1rem 0 0"><a href="/">Vazgeç</a></p>'));
