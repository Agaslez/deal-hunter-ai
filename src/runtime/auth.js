export const AUTH_WINDOW_MS=60000, AUTH_MAX_FAILURES=10;
export async function credentialMatches(value,secret){
 if(typeof secret!=='string'||secret.length<12||secret.length>512||typeof value!=='string'||!value.startsWith('Bearer ')||value.length>519)return false;
 const digest=async s=>new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)));
 const [a,b]=await Promise.all([digest(value.slice(7)),digest(secret)]);
 let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];return diff===0;
}
// Global owner gate; fixed window, persisted and atomic. Deliberately bounded
// state (one row); an attacker can temporarily block owner login.
export class AuthGate{
 constructor(port){this.db=port;port.exec('CREATE TABLE IF NOT EXISTS auth_gate (id INTEGER PRIMARY KEY CHECK(id=1), started INTEGER NOT NULL, failures INTEGER NOT NULL)');}
 async check(value,secret,now=Date.now()){
  const matched=await credentialMatches(value,secret);
  return this.db.transaction(()=>{
   let row=Array.from(this.db.exec('SELECT started,failures FROM auth_gate WHERE id=1'))[0];
   if(!row||now<row.started||now-row.started>=AUTH_WINDOW_MS)row={started:now,failures:0};
   if(row.failures>=AUTH_MAX_FAILURES)return 429;
   if(matched)return 204;
   this.db.exec('INSERT INTO auth_gate(id,started,failures) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET started=excluded.started,failures=excluded.failures',row.started,row.failures+1);
   return 401;
  });
 }
}
