// Server-side Cloudflare Access validation. Never trust a client email or role.
const enc=new TextEncoder();
const dec=new TextDecoder('utf-8',{fatal:true});
const decode=s=>{if(typeof s!=='string'||!s||!/^[A-Za-z0-9_-]+$/.test(s))throw Error('invalid token');return Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(s.length/4)*4,'=')),x=>x.charCodeAt(0))};
const json=s=>JSON.parse(dec.decode(decode(s)));
export async function verifyAccess(token,env,fetcher=fetch,now=Date.now()){
 if(typeof token!=='string'||token.length>16384)throw Error('access denied');
 const domain=env.ACCESS_TEAM_DOMAIN;
 if(typeof domain!=='string'||!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(domain)||!env.ACCESS_AUD)throw Error('access not configured');
 const [h,p,s,...rest]=token.split('.');if(rest.length||!s)throw Error('invalid token');
 const header=json(h),claims=json(p),time=Math.floor(now/1000);
 if(header.alg!=='RS256'||typeof header.kid!=='string'||!header.kid||claims.iss!==domain||!Array.isArray(claims.aud)||!claims.aud.includes(env.ACCESS_AUD)||!Number.isSafeInteger(claims.exp)||claims.exp<=time||!Number.isSafeInteger(claims.iat)||claims.iat>time+30||(claims.nbf!==undefined&&(!Number.isSafeInteger(claims.nbf)||claims.nbf>time+30))||typeof claims.email!=='string'||typeof claims.sub!=='string'||!claims.sub)throw Error('invalid claims');
 const result=await fetcher(domain+'/cdn-cgi/access/certs',{redirect:'error'});if(!result.ok)throw Error('certs unavailable');
 const keys=(await result.json()).keys;if(!Array.isArray(keys))throw Error('invalid keys');
 const jwk=keys.find(k=>k.kid===header.kid&&k.kty==='RSA'&&(!k.alg||k.alg==='RS256'));if(!jwk)throw Error('unknown signing key');
 const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
 if(!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,decode(s),enc.encode(h+'.'+p)))throw Error('invalid signature');
 const email=claims.email.trim().toLowerCase();const roles=JSON.parse(env.OFFICE_ROLES||'{}');const role=Object.hasOwn(roles,email)?roles[email]:null;
 if(!['admin','editor','reviewer'].includes(role))throw Error('access denied');
 return {email,role,sub:claims.sub};
}
export async function pseudonym(value,secret){
 if(typeof secret!=='string'||secret.length<32)throw Error('audit key not configured');
 const key=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const out=new Uint8Array(await crypto.subtle.sign('HMAC',key,enc.encode(value)));
 return [...out].map(x=>x.toString(16).padStart(2,'0')).join('').slice(0,32);
}
export function allowedOrigin(request,origin){
 return !!origin&&request.headers.get('Origin')===origin&&new URL(request.url).origin===origin&&request.headers.get('Sec-Fetch-Site')!=='cross-site';
}
export const privileged=(role,action)=>action==='propose'?['admin','editor'].includes(role):action==='audit'?role==='admin':false;
