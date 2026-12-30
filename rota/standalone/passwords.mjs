// PBKDF2-SHA256. 100000 is the most Cloudflare Workers accepts.
const encoder=new TextEncoder(),ROUNDS=100000;
export const hex=bytes=>Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');
const unhex=text=>Uint8Array.from(text.match(/../g)||[],x=>parseInt(x,16));
export const sha=async text=>new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(text)));
export function same(a,b){if(a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];return diff===0;}
export const randomHex=n=>hex(crypto.getRandomValues(new Uint8Array(n)));
async function derive(password,salt,iterations){
  const key=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt,iterations},key,256));
}
export async function hashPassword(password){
  const salt=crypto.getRandomValues(new Uint8Array(16));
  return ['pbkdf2',ROUNDS,hex(salt),hex(await derive(password,salt,ROUNDS))].join('$');
}
const DUMMY='pbkdf2$'+ROUNDS+'$'+'00'.repeat(16)+'$'+'00'.repeat(32);
// An unknown account does the same work, so the reply time does not reveal which e-mails exist.
export async function verifyPassword(password,stored){
  const [kind,rounds,salt,hash]=String(stored||DUMMY).split('$');
  if(kind!=='pbkdf2')return false;
  return same(await derive(password,unhex(salt),Number(rounds)),unhex(hash))&&!!stored;
}
// No look-alike characters (0/O, 1/l/I): people type this once from a message.
export function temporaryPassword(){
  const letters='abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';let out='';
  while(out.length<16)for(const b of crypto.getRandomValues(new Uint8Array(24)))if(b<letters.length*4&&out.length<16)out+=letters[b%letters.length];
  return out;
}
