// Office-owned GitHub App: short-lived installation credentials, scoped to one repository.
// No user token or private key is returned to the browser.
const enc=new TextEncoder();
const b64u=b=>btoa(String.fromCharCode(...b)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const json64=v=>b64u(enc.encode(JSON.stringify(v)));
const join=(...a)=>{const out=new Uint8Array(a.reduce((n,x)=>n+x.length,0));let at=0;for(const x of a){out.set(x,at);at+=x.length}return out};
function tlv(tag,value){const n=value.length;const l=n<128?[n]:n<256?[0x81,n]:[0x82,n>>8,n&255];return join(Uint8Array.of(tag,...l),value)}
function privateKey(pem){
 if(typeof pem!=='string'||pem.length>16000)throw Error('app key not configured');
 const m=pem.trim().match(/^-----BEGIN (RSA PRIVATE KEY|PRIVATE KEY)-----\s*([A-Za-z0-9+/=\s]+?)\s*-----END \1-----$/);
 if(!m)throw Error('invalid app key format');
 const der=Uint8Array.from(atob(m[2].replace(/\s/g,'')),c=>c.charCodeAt(0));
 if(m[1]==='PRIVATE KEY')return der;
 // Wrap a PKCS#1 RSA key in a PKCS#8 PrivateKeyInfo envelope for Web Crypto.
 const version=Uint8Array.of(2,1,0),algorithm=Uint8Array.of(0x30,0x0d,0x06,0x09,0x2a,0x86,0x48,0x86,0xf7,0x0d,0x01,0x01,0x01,0x05,0x00);
 return tlv(0x30,join(version,algorithm,tlv(4,der)));
}
const tokens=new WeakMap();
export class GitHubAppError extends Error{
 constructor(code,status){super('GitHub App connection unavailable');this.name='GitHubAppError';this.code=code;if(Number.isInteger(status)&&status>=400&&status<=599)this.status=status}
}
const failure=(code,status)=>{console.warn({event:'office_github_app_health',code,status:status||0});return new GitHubAppError(code,status)};

export async function officeAppToken(env,fetcher=fetch,now=Date.now()){
 const app=String(env.GITHUB_APP_ID||''),installation=String(env.GITHUB_INSTALLATION_ID||'');
 if(!/^\d{1,18}$/.test(app)||!/^\d{1,18}$/.test(installation))throw failure('GA01');
 const prior=tokens.get(env);if(prior&&prior.expires>now+120000)return prior.token;
 let key;try{key=await crypto.subtle.importKey('pkcs8',privateKey(env.GITHUB_APP_PRIVATE_KEY),{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['sign']);}catch{throw failure('GA02');}
 const t=Math.floor(now/1000),unsigned=json64({alg:'RS256',typ:'JWT'})+'.'+json64({iat:t-60,exp:t+540,iss:app});
 let jwt;try{jwt=unsigned+'.'+b64u(new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',key,enc.encode(unsigned))));}catch{throw failure('GA03');}
 let r;try{r=await fetcher('https://api.github.com/app/installations/'+installation+'/access_tokens',{method:'POST',redirect:'manual',headers:{Authorization:'Bearer '+jwt,Accept:'application/vnd.github+json','Content-Type':'application/json','User-Agent':'office-security-v2','X-GitHub-Api-Version':'2022-11-28'},body:JSON.stringify({repositories:['mohamed-kulaib.github.io'],permissions:{contents:'write',pull_requests:'write'}})});}catch{throw failure('GA04');}
 // Manual redirect handling is supported for the pinned Worker compatibility date.
 // Do not forward credentials or replay the token request to a redirected URL.
 if(r.status>=300&&r.status<400)throw failure('GA09');
 if(!r.ok){throw failure('GA05',Number(r.status));}
 let d;try{d=await r.json();}catch{throw failure('GA06');}if(!d||typeof d!=='object')throw failure('GA06');const expires=Date.parse(d.expires_at);
 if(typeof d.token!=='string'||!d.token||!Number.isFinite(expires)||expires<=now||expires>now+3700000){throw failure('GA07');}
 console.info({event:'office_github_app_health',code:'GA00'});tokens.set(env,{token:d.token,expires});return d.token;
}
