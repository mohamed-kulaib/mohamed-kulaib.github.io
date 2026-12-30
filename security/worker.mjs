import {verifyAccess,pseudonym,allowedOrigin,privileged} from './access.mjs';
import {OfficeLedger} from './ledger.mjs';
import {KEYS,applyPatch,changed} from '../public/admin/core.mjs';
export {OfficeLedger};
const REPO='https://api.github.com/repos/mohamed-kulaib/mohamed-kulaib.github.io';
const safeHeaders={'Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','Permissions-Policy':'camera=(), microphone=(), geolocation=()','X-Robots-Tag':'noindex, nofollow','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://drive.google.com https://*.googleusercontent.com https://i.ytimg.com; font-src 'self'; frame-src https://drive.google.com https://www.youtube-nocookie.com; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; connect-src 'self'"};
const reply=(body,status=200,extra={})=>Response.json(body,{status,headers:{...safeHeaders,...extra}});
const decode=b64=>new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g,'')),c=>c.charCodeAt(0)));
async function ledger(env,subject,kind){
 if(!env.SECURITY_LEDGER)throw Error('ledger unavailable');
 const r=await env.SECURITY_LEDGER.get(env.SECURITY_LEDGER.idFromName('office-v2')).fetch('https://internal.invalid/ledger',{method:'POST',body:JSON.stringify({subject,kind})});
 if(!r.ok)throw Error('ledger unavailable');return r.json();
}
async function github(env,path,{method='GET',body}={},fetcher=fetch){
 if(!env.GITHUB_TOKEN)throw Error('publishing unavailable');
 const r=await fetcher(REPO+path,{method,headers:{'Authorization':'Bearer '+env.GITHUB_TOKEN,'Accept':'application/vnd.github+json','Content-Type':'application/json','User-Agent':'office-security-v2','X-GitHub-Api-Version':'2022-11-28'},body:body===undefined?undefined:JSON.stringify(body),redirect:'error'});
 if(!r.ok){const e=Error('GitHub operation failed');e.status=r.status;throw e}return r.json();
}
async function current(env,fetcher){
 const head=(await github(env,'/git/ref/heads/main',{},fetcher)).object.sha;
 const commit=await github(env,'/git/commits/'+head,{},fetcher);
 const base=Object.fromEntries(await Promise.all(KEYS.map(async k=>[k,JSON.parse(decode((await github(env,'/contents/src/data/'+k+'.json?ref='+head,{},fetcher)).content))])));
 return {head,tree:commit.tree.sha,base};
}
const MAX_BODY=2_000_000;
async function boundedJson(request){
 if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('Content-Type')||''))throw Error('json required');
 const reader=request.body?.getReader();if(!reader)throw Error('body required');let total=0;const parts=[];
 try{for(;;){const {value,done}=await reader.read();if(done)break;total+=value.byteLength;if(total>MAX_BODY){await reader.cancel();throw Error('request too large')}parts.push(value)}}finally{reader.releaseLock()}
 const joined=new Uint8Array(total);let offset=0;for(const p of parts){joined.set(p,offset);offset+=p.byteLength}return JSON.parse(new TextDecoder().decode(joined));
}
export async function propose(env,bundle,fetcher=fetch){
 const {head,tree,base}=await current(env,fetcher);
 const next=applyPatch(base,bundle);const keys=changed(base,next);if(!keys.length)throw Error('no changes');
 const newTree=await github(env,'/git/trees',{method:'POST',body:{base_tree:tree,tree:keys.map(k=>({path:'src/data/'+k+'.json',mode:'100644',type:'blob',content:JSON.stringify(next[k],null,2)+'\n'}))}},fetcher);
 const commit=await github(env,'/git/commits',{method:'POST',body:{message:'Office CMS: pending approval ('+keys.join(', ')+')',tree:newTree.sha,parents:[head]}},fetcher);
 const branch='cms/review-'+crypto.randomUUID();
 await github(env,'/git/refs',{method:'POST',body:{ref:'refs/heads/'+branch,sha:commit.sha}},fetcher);
 const pr=await github(env,'/pulls',{method:'POST',body:{title:'Office CMS content review',head:branch,base:'main',body:'Server-validated content update. Requires independent review; never merges automatically.'}},fetcher);
 return {number:pr.number,url:pr.html_url};
}
export async function handle(request,env,fetcher=fetch){
 let subject;
 try{
  const u=new URL(request.url);const source=request.headers.get('CF-Connecting-IP')||'unknown';
  subject=await pseudonym('source:'+source,env.AUDIT_HMAC_KEY);
  let identity;
  try{identity=await verifyAccess(request.headers.get('Cf-Access-Jwt-Assertion'),env,fetcher)}catch{
   const outcome=await ledger(env,subject,'denied');return reply({error:'access denied'},outcome.allowed?401:429,outcome.allowed?{}:{'Retry-After':String(outcome.retryAfter)});
  }
  const actor=await pseudonym('actor:'+identity.sub,env.AUDIT_HMAC_KEY);
  if(u.pathname==='/api/session'&&request.method==='GET'){await ledger(env,actor,'login');return reply({role:identity.role})}
  if(u.pathname==='/api/audit'&&request.method==='GET'){
   if(!privileged(identity.role,'audit'))return reply({error:'forbidden'},403);
   const result=await ledger(env,actor,'audit');return reply({events:result.events||[]});
  }
  if(u.pathname==='/api/proposals'&&request.method==='POST'){
   if(!privileged(identity.role,'propose')||!allowedOrigin(request,env.APP_ORIGIN)){await ledger(env,actor,'denied');return reply({error:'forbidden'},403)}
   const limit=await ledger(env,actor,'proposal');if(!limit.allowed)return reply({error:'slow down'},429,{'Retry-After':String(limit.retryAfter)});
   let bundle;try{bundle=await boundedJson(request)}catch{return reply({error:'invalid request'},400)}
   try{const pr=await propose(env,bundle,fetcher);await ledger(env,actor,'accepted');return reply(pr,201)}catch{return reply({error:'proposal not created or not confirmed; check GitHub before retrying'},409)}
  }
  if(u.pathname.startsWith('/api/'))return reply({error:'not found'},404);
  if(!['GET','HEAD'].includes(request.method))return reply({error:'method not allowed'},405);
  // The asset binding is private behind the same validated Worker entry point.
  if(!env.ASSETS)return reply({error:'assets not configured'},503);
  const response=await env.ASSETS.fetch(request);
  const headers=new Headers(response.headers);for(const [k,v] of Object.entries(safeHeaders))headers.set(k,v);
  return new Response(response.body,{status:response.status,headers});
 }catch{return reply({error:'security service unavailable'},503)}
}
export default {fetch(request,env){return handle(request,env)}};
