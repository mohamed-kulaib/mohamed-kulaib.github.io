// Google OpenID Connect fallback: no bearer tokens or publishing credentials in browser storage.
const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
const b64=b=>btoa(String.fromCharCode(...b)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const un64=s=>{if(!/^[A-Za-z0-9_-]+$/.test(s)||s.length>16384)throw Error('invalid encoding');return Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(s.length/4)*4,'=')),c=>c.charCodeAt(0))};
const json=s=>JSON.parse(dec.decode(un64(s)));
const random=()=>b64(crypto.getRandomValues(new Uint8Array(32)));
const oauthCookie='__Host-office-oauth',sessionCookie='__Host-office-session';
function config(env){
 const u=new URL(env.APP_ORIGIN);
 if(u.protocol!=='https:'||u.origin!==env.APP_ORIGIN||!env.GOOGLE_CLIENT_ID?.endsWith('.apps.googleusercontent.com')||typeof env.GOOGLE_CLIENT_SECRET!=='string'||!env.GOOGLE_CLIENT_SECRET.trim()||typeof env.SESSION_SIGNING_KEY!=='string'||env.SESSION_SIGNING_KEY.length<43)throw Error('auth unavailable');
 return u.origin;
}
async function key(env){config(env);return crypto.subtle.importKey('raw',enc.encode(env.SESSION_SIGNING_KEY),{name:'HMAC',hash:'SHA-256'},false,['sign','verify'])}
async function seal(data,env){const p=b64(enc.encode(JSON.stringify(data)));return p+'.'+b64(new Uint8Array(await crypto.subtle.sign('HMAC',await key(env),enc.encode(p))))}
async function open(value,env,type){
 if(typeof value!=='string'||value.length>4096)throw Error('invalid cookie');
 const [p,s,...r]=value.split('.');if(r.length||!s||!await crypto.subtle.verify('HMAC',await key(env),un64(s),enc.encode(p)))throw Error('invalid cookie');
 const d=json(p);if(d.type!==type||!Number.isSafeInteger(d.exp)||d.exp<=Math.floor(Date.now()/1000))throw Error('expired cookie');return d;
}
function read(request,name){const matches=(request.headers.get('Cookie')||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith(name+'='));if(matches.length!==1)throw Error('missing cookie');return matches[0].slice(name.length+1)}
const cookie=(name,val,age)=>name+'='+val+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+age;
function roleFor(email,env){
 const roles=JSON.parse(env.OFFICE_ROLES||'{}');const role=Object.hasOwn(roles,email)?roles[email]:null;
 if(!['admin','editor','reviewer'].includes(role))throw Error('access denied');return role;
}
function now(){return Math.floor(Date.now()/1000)}
export function clearCookies(){return [cookie(oauthCookie,'',0),cookie(sessionCookie,'',0)]}
const destinations=new Set(['/admin/','/admin/analytics.html','/admin/complaints.html','/admin/security.html']);
const nextPath=x=>destinations.has(x)?x:'/admin/';
export async function beginGoogle(env,returnTo='/admin/'){
 const origin=config(env),state=random(),nonce=random(),verifier=random();
 const challenge=b64(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(verifier))));
 const url=new URL('https://accounts.google.com/o/oauth2/v2/auth');
 url.search=new URLSearchParams({client_id:env.GOOGLE_CLIENT_ID,redirect_uri:origin+'/oauth/callback',response_type:'code',scope:'openid email',state,nonce,code_challenge:challenge,code_challenge_method:'S256',prompt:'select_account'}).toString();
 const value=await seal({type:'oauth',state,nonce,verifier,returnTo:nextPath(returnTo),exp:now()+300},env);
 return {location:url.toString(),cookies:[cookie(oauthCookie,value,300)]};
}
export async function verifyGoogle(token,nonce,env,fetcher=fetch){
 let stage='G031';
 try{
  if(typeof token!=='string'||token.length>16384)throw Error('invalid token');
  const [h,p,s,...r]=token.split('.');if(r.length||!s)throw Error('invalid token');
  const header=json(h),d=json(p),t=now();
  stage='G032';
  if(header.alg!=='RS256'||typeof header.kid!=='string'||!header.kid||!['https://accounts.google.com','accounts.google.com'].includes(d.iss)||d.aud!==env.GOOGLE_CLIENT_ID||(d.azp!==undefined&&d.azp!==env.GOOGLE_CLIENT_ID)||d.nonce!==nonce||d.email_verified!==true||typeof d.email!=='string'||typeof d.sub!=='string'||!d.sub||!Number.isSafeInteger(d.exp)||d.exp<=t||!Number.isSafeInteger(d.iat)||d.iat>t+30||d.iat<t-600)throw Error('invalid claims');
  stage='G033';
  const res=await fetcher('https://www.googleapis.com/oauth2/v3/certs',{redirect:'manual',headers:{Accept:'application/json'}});
  stage='G034';
  if(!res.ok)throw Error('keys unavailable');
  const jwk=(await res.json()).keys?.find(k=>k.kid===header.kid&&k.kty==='RSA'&&(!k.alg||k.alg==='RS256'));if(!jwk)throw Error('invalid signing key');
  stage='G035';
  const pub=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
  stage='G036';
  if(!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',pub,un64(s),enc.encode(h+'.'+p)))throw Error('invalid signature');
  stage='G037';
  const email=d.email.trim().toLowerCase();return {email,sub:d.sub,role:roleFor(email,env)};
 }catch{throw new GoogleFlowError(stage)}
}
// Fixed diagnostic stages only; never expose an upstream response, token or identity.
export class GoogleFlowError extends Error {
 constructor(stage){super('OAuth failed');this.stage=stage}
}
export async function finishGoogle(request,env,fetcher=(url,options)=>fetch(url,options)){
 let stage='G01';
 try{
 const origin=config(env),u=new URL(request.url),txn=await open(read(request,oauthCookie),env,'oauth');
 if(u.origin!==origin||u.searchParams.getAll('state').length!==1||u.searchParams.get('state')!==txn.state||u.searchParams.getAll('code').length!==1||u.searchParams.has('error'))throw Error('invalid callback');
 const code=u.searchParams.get('code');if(!code||code.length>4096)throw Error('invalid code');
 stage='G021';
 // Explicit form serialization keeps the request identical across Worker and Node runtimes.
 const body=new URLSearchParams({code,client_id:env.GOOGLE_CLIENT_ID,client_secret:env.GOOGLE_CLIENT_SECRET.trim(),redirect_uri:origin+'/oauth/callback',grant_type:'authorization_code',code_verifier:txn.verifier}).toString();
 let resp;
 try{
   // Do not follow redirects with credentials or replay a one-time authorization code.
   resp=await fetcher('https://oauth2.googleapis.com/token',{method:'POST',redirect:'manual',headers:{'Content-Type':'application/x-www-form-urlencoded','Accept':'application/json'},body});
 }catch{
   // Read-only reachability probes to the documented Google endpoints. No user data,
   // code, cookies or secrets are sent and no response bodies are retained.
   const probe=async url=>{try{const r=await fetcher(url,{method:'GET',redirect:'manual',signal:AbortSignal.timeout(4000)});return Number.isInteger(r.status)}catch{return false}};
   const [tokenReachable,keysReachable]=await Promise.all([probe('https://oauth2.googleapis.com/token'),probe('https://www.googleapis.com/oauth2/v3/certs')]);
   stage=tokenReachable?'G026':keysReachable?'G027':'G028';
   throw Error('token transport failed');
 }
 if(resp.status>=300&&resp.status<400){stage='G025';throw Error('unexpected token redirect')}
 if(!resp.ok){
   stage='G024';
   // Accept only a fixed enum, never forward the provider body or error description.
   if(resp.status===400||resp.status===401){
     try{const err=(await resp.json()).error;if(err==='invalid_client'||err==='unauthorized_client')stage='G022';else if(err==='invalid_grant')stage='G023'}catch{}
   }
   throw Error('token exchange failed');
 }
 stage='G03';
 const identity=await verifyGoogle((await resp.json()).id_token,txn.nonce,env,fetcher);
 stage='G04';
 const value=await seal({type:'session',email:identity.email,sub:identity.sub,exp:now()+900},env);
 return {identity,location:nextPath(txn.returnTo),cookies:[cookie(oauthCookie,'',0),cookie(sessionCookie,value,900)]};
 }catch(e){throw e instanceof GoogleFlowError?e:new GoogleFlowError(stage)}
}
export async function googleSession(request,env){
 if(new URL(request.url).origin!==config(env))throw Error('invalid origin');
 const x=await open(read(request,sessionCookie),env,'session');
 if(typeof x.email!=='string'||typeof x.sub!=='string'||!x.sub)throw Error('invalid session');
 return {email:x.email,sub:x.sub,role:roleFor(x.email,env)};
}
