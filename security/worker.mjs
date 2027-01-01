import {verifyAccess,pseudonym,allowedOrigin,privileged} from './access.mjs';
import {beginGoogle,finishGoogle,googleSession,clearCookies,GoogleFlowError} from './google-auth.mjs';
import {OfficeLedger} from './ledger.mjs';
import {officeAppToken,GitHubAppError} from './github-app-auth.mjs';
import {sanitizeReport} from './office-reports.mjs';
import {KEYS,applyPatch,changed} from '../public/admin/core.mjs';
export {OfficeLedger};
const REPO='https://api.github.com/repos/mohamed-kulaib/mohamed-kulaib.github.io';
const safeHeaders={'Strict-Transport-Security':'max-age=31536000','X-Office-Security':'v2','Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','Permissions-Policy':'camera=(), microphone=(), geolocation=()','X-Robots-Tag':'noindex, nofollow','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://drive.google.com https://*.googleusercontent.com https://i.ytimg.com; font-src 'self'; frame-src https://drive.google.com https://www.youtube-nocookie.com; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; connect-src 'self'"};
const reply=(body,status=200,extra={})=>Response.json(body,{status,headers:{...safeHeaders,...extra}});
function redirect(location,cookies=[]){const headers=new Headers({...safeHeaders,Location:location});for(const c of cookies)headers.append('Set-Cookie',c);return new Response(null,{status:303,headers})}
const decode=b64=>new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g,'')),c=>c.charCodeAt(0)));
async function ledger(env,subject,kind){
 if(!env.SECURITY_LEDGER)throw Error('ledger unavailable');
 const r=await env.SECURITY_LEDGER.get(env.SECURITY_LEDGER.idFromName('office-v2')).fetch('https://internal.invalid/ledger',{method:'POST',body:JSON.stringify({subject,kind})});
 if(!r.ok)throw Error('ledger unavailable');return r.json();
}
async function github(env,path,{method='GET',body}={},fetcher=fetch){
 const token=env.GITHUB_AUTH_MODE==='app'?await officeAppToken(env,fetcher):env.GITHUB_TOKEN;
 if(!token)throw Error('publishing unavailable');
 const r=await fetcher(REPO+path,{method,headers:{'Authorization':'Bearer '+token,'Accept':'application/vnd.github+json','Content-Type':'application/json','User-Agent':'office-security-v2','X-GitHub-Api-Version':'2022-11-28'},body:body===undefined?undefined:JSON.stringify(body),redirect:'manual'});
 if(r.status>=300&&r.status<400)throw Error('unexpected GitHub redirect');
 if(!r.ok){const e=Error('GitHub operation failed');e.status=r.status;throw e}return r.json();
}
async function snapshot(env,head,fetcher){
 return Object.fromEntries(await Promise.all(KEYS.map(async k=>[k,JSON.parse(decode((await github(env,'/contents/src/data/'+k+'.json?ref='+head,{},fetcher)).content))])));
}
async function current(env,fetcher){
 const head=(await github(env,'/git/ref/heads/main',{},fetcher)).object.sha;
 const commit=await github(env,'/git/commits/'+head,{},fetcher);
 const base=await snapshot(env,head,fetcher);
 return {head,tree:commit.tree.sha,base};
}
const MAX_BODY=2_000_000;
async function boundedJson(request){
 if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('Content-Type')||''))throw Error('json required');
 const reader=request.body?.getReader();if(!reader)throw Error('body required');let total=0;const parts=[];
 try{for(;;){const {value,done}=await reader.read();if(done)break;total+=value.byteLength;if(total>MAX_BODY){await reader.cancel();throw Error('request too large')}parts.push(value)}}finally{reader.releaseLock()}
 const joined=new Uint8Array(total);let offset=0;for(const p of parts){joined.set(p,offset);offset+=p.byteLength}return JSON.parse(new TextDecoder().decode(joined));
}
function imageFiles(images,next){
 if(images===undefined)return [];
 if(!Array.isArray(images)||images.length>3)throw Error('too many images');
 const seen=new Set(),serialized=JSON.stringify(next);
 return images.map(({name,base64})=>{
  if(typeof name!=='string'||!/^up-[a-f0-9-]{36}\.(jpg|png|webp)$/.test(name)||seen.has(name)||!serialized.includes(JSON.stringify('/images/'+name)))throw Error('invalid image reference');
  seen.add(name);
  if(typeof base64!=='string'||base64.length>1_400_000||!/^[-A-Za-z0-9+/=]+$/.test(base64))throw Error('invalid image');
  const b=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
  const valid=name.endsWith('.jpg')?b[0]===255&&b[1]===216&&b[2]===255:name.endsWith('.png')?b.slice(0,8).join(',')==='137,80,78,71,13,10,26,10':String.fromCharCode(...b.slice(0,4))==='RIFF'&&String.fromCharCode(...b.slice(8,12))==='WEBP';
  if(!valid||b.length>1_000_000)throw Error('invalid image format');
  return {name,base64};
 });
}
export async function propose(env,bundle,fetcher=fetch){
 const {head,tree,base}=await current(env,fetcher);
 const next=applyPatch(base,bundle);const keys=changed(base,next);if(!keys.length)throw Error('no changes');
 const entries=keys.map(k=>({path:'src/data/'+k+'.json',mode:'100644',type:'blob',content:JSON.stringify(next[k],null,2)+'\n'}));
 const stagedImages=imageFiles(bundle.images,next);
 const draftRefs=new Set(JSON.stringify(next).match(/\/images\/up-[a-f0-9-]{36}\.(?:jpg|png|webp)/g)||[]);
 const baseRefs=new Set(JSON.stringify(base).match(/\/images\/up-[a-f0-9-]{36}\.(?:jpg|png|webp)/g)||[]);
 for(const ref of draftRefs){if(!baseRefs.has(ref)&&!stagedImages.some(x=>'/images/'+x.name===ref))await github(env,'/contents/public'+ref+'?ref='+head,{},fetcher)}
 for(const image of stagedImages){
   const path='public/images/'+image.name;
   try{await github(env,'/contents/'+path+'?ref='+head,{},fetcher);throw Error('image already exists')}catch(e){if(e.status!==404)throw e}
   const blob=await github(env,'/git/blobs',{method:'POST',body:{content:image.base64,encoding:'base64'}},fetcher);entries.push({path,mode:'100644',type:'blob',sha:blob.sha});
 }
 const newTree=await github(env,'/git/trees',{method:'POST',body:{base_tree:tree,tree:entries}},fetcher);
 const commit=await github(env,'/git/commits',{method:'POST',body:{message:'Office CMS: pending approval ('+keys.join(', ')+')',tree:newTree.sha,parents:[head]}},fetcher);
 const branch='cms/review-'+crypto.randomUUID();
 await github(env,'/git/refs',{method:'POST',body:{ref:'refs/heads/'+branch,sha:commit.sha}},fetcher);
 const pr=await github(env,'/pulls',{method:'POST',body:{title:'Office CMS content review',head:branch,base:'main',body:'Server-validated content update. Requires independent review; never merges automatically.'}},fetcher);
 return {number:pr.number,url:pr.html_url};
}
export async function handle(request,env,fetcher=(url,options)=>fetch(url,options)){
 let subject;
 try{
  const u=new URL(request.url);const source=request.headers.get('CF-Connecting-IP')||'unknown';
  subject=await pseudonym('source:'+source,env.AUDIT_HMAC_KEY);
  const google=env.AUTH_MODE==='google';
  if(env.AUTH_MODE!==undefined&&!['google','access'].includes(env.AUTH_MODE))return reply({error:'auth not configured'},503);
  if(google&&u.origin!==env.APP_ORIGIN)return reply({error:'invalid origin'},403);
  if(google&&request.method==='GET'&&['/login','/oauth/callback'].includes(u.pathname)){
   const gate=await ledger(env,subject,'check');if(!gate.allowed)return reply({error:'slow down'},429,{'Retry-After':String(gate.retryAfter)});
   if(u.pathname==='/login'){
    const start=await ledger(env,subject,'oauth_start');if(!start.allowed)return reply({error:'slow down'},429,{'Retry-After':String(start.retryAfter)});
    const result=await beginGoogle(env,u.searchParams.get('next'));return redirect(result.location,result.cookies);
   }
   try{const result=await finishGoogle(request,env,fetcher);await ledger(env,await pseudonym('actor:'+result.identity.sub,env.AUDIT_HMAC_KEY),'login');return redirect(result.location,result.cookies)}catch(e){
    const stage=e instanceof GoogleFlowError&&['G01','G021','G022','G023','G024','G025','G026','G027','G028','G03','G031','G032','G033','G034','G035','G036','G037','G04'].includes(e.stage)?e.stage:'G05';
    const denial=await ledger(env,subject,'denied');const headers=new Headers({...safeHeaders,'Content-Type':'text/plain; charset=utf-8'});for(const c of clearCookies())headers.append('Set-Cookie',c);if(!denial.allowed)headers.set('Retry-After',String(denial.retryAfter));return new Response('تعذر تسجيل الدخول. ('+stage+')',{status:denial.allowed?403:429,headers});
   }
  }
  let identity;
  try{identity=google?await googleSession(request,env):await verifyAccess(request.headers.get('Cf-Access-Jwt-Assertion'),env,fetcher)}catch{
   if(google&&request.method==='GET'&&['/','/admin/','/admin/index.html','/admin/analytics.html','/admin/complaints.html','/admin/security.html'].includes(u.pathname)){const gate=await ledger(env,subject,'check');if(gate.allowed)return redirect('/login'+(u.pathname.startsWith('/admin/')?'?next='+encodeURIComponent(u.pathname):''));return reply({error:'slow down'},429,{'Retry-After':String(gate.retryAfter)})}
   const outcome=await ledger(env,subject,'denied');return reply({error:'access denied'},outcome.allowed?401:429,outcome.allowed?{}:{'Retry-After':String(outcome.retryAfter)});
  }
  if(u.pathname==='/logout'&&request.method==='POST'){if(!allowedOrigin(request,env.APP_ORIGIN))return reply({error:'forbidden'},403);const headers=new Headers(safeHeaders);if(google)for(const c of clearCookies())headers.append('Set-Cookie',c);return Response.json({location:google?'/login':'/cdn-cgi/access/logout'},{headers})}
  const actor=await pseudonym('actor:'+identity.sub,env.AUDIT_HMAC_KEY);
  if(u.pathname==='/api/session'&&request.method==='GET'){await ledger(env,actor,'login');return reply({role:identity.role})}
  // Admin-only connection probe. Never returns a credential, upstream response or citizen data.
  if(request.method==='GET'&&u.pathname==='/api/publishing-health'){
   if(identity.role!=='admin')return reply({error:'forbidden'},403);
   if(env.GITHUB_AUTH_MODE!=='app')return reply({ok:false,stage:'GA01'},503);
   try{await officeAppToken(env,fetcher)}catch(e){
    const stage=e instanceof GitHubAppError&&/^GA0[1-9]$/.test(e.code)?e.code:'GA08';
    return reply({ok:false,stage,...(e instanceof GitHubAppError&&Number.isInteger(e.status)?{upstreamStatus:e.status}:{})},503);
   }
   try{const result=await current(env,fetcher);if(!result.head||!result.tree||!result.base)throw Error('incomplete content')}
   catch(e){return reply({ok:false,stage:'GR01',...(Number.isInteger(e?.status)&&e.status>=400&&e.status<=599?{upstreamStatus:e.status}:{})},503)}
   return reply({ok:true,stage:'READY'});
  }
  if(request.method==='GET'&&u.pathname==='/api/content'){const {head,base}=await current(env,fetcher);return reply({head,base})}
  if(request.method==='GET'&&u.pathname==='/api/versions'){const list=await github(env,'/commits?sha=main&path=src/data&per_page=12',{},fetcher);return reply(list.map(c=>({sha:c.sha,date:c.commit.committer.date,message:c.commit.message.split('\n')[0]})))}
  if(request.method==='GET'&&u.pathname==='/api/snapshot'){
   const ref=u.searchParams.get('ref');if(!ref||!/^[a-f0-9]{40}$/.test(ref))return reply({error:'invalid ref'},400);
   // Restrict historical snapshots to the same recent main history shown in the editor.
   const versions=await github(env,'/commits?sha=main&path=src/data&per_page=12',{},fetcher);
   if(!Array.isArray(versions)||!versions.some(c=>c?.sha===ref))return reply({error:'version not found'},404);
   return reply(await snapshot(env,ref,fetcher));
  }
  if(['/api/stats','/api/complaints-stats'].includes(u.pathname)&&request.method==='GET'){
   if(!['admin','reviewer'].includes(identity.role))return reply({error:'forbidden'},403);
   if(!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(env.OFFICE_STATS_ENDPOINT||'')||!env.OFFICE_STATS_CODE)return reply({error:'statistics not configured'},503);
   const stats=await fetcher(env.OFFICE_STATS_ENDPOINT,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({action:'stats',code:env.OFFICE_STATS_CODE}),redirect:'follow'});
   const data=await stats.json();if(!stats.ok||data?.ok!==true)return reply({error:'statistics unavailable'},502);
   try{return reply(sanitizeReport(data,u.pathname==='/api/complaints-stats'))}catch{return reply({error:'statistics unavailable'},502)}
  }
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
  if(u.pathname==='/')return new Response(null,{status:302,headers:{...safeHeaders,Location:'/admin/'}});
  // The asset binding is private behind the same validated Worker entry point.
  if(!env.ASSETS)return reply({error:'assets not configured'},503);
  const response=await env.ASSETS.fetch(request);
  const headers=new Headers(response.headers);for(const [k,v] of Object.entries(safeHeaders))headers.set(k,v);
  return new Response(response.body,{status:response.status,headers});
 }catch{return reply({error:'security service unavailable'},503)}
}
export default {fetch(request,env){return handle(request,env)}};
