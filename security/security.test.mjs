import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyAccess,pseudonym,allowedOrigin,privileged} from './access.mjs';
import {record,WINDOW,RETENTION} from './ledger.mjs';
import {handle,propose} from './worker.mjs';
const origin='https://office-preview.example.invalid',team='https://test-team.cloudflareaccess.com',aud='test-audience';
const pair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
const jwk={...await crypto.subtle.exportKey('jwk',pair.publicKey),kid:'test',alg:'RS256'};
const b64=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
const now=Math.floor(Date.now()/1000);
async function token(overrides={},header={alg:'RS256',kid:'test'}){
 const msg=b64(header)+'.'+b64({iss:team,aud:[aud],iat:now-1,exp:now+600,sub:'alice-id',email:'test@example.invalid',...overrides});
 return msg+'.'+Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',pair.privateKey,new TextEncoder().encode(msg))).toString('base64url');
}
const env={ACCESS_TEAM_DOMAIN:team,ACCESS_AUD:aud,OFFICE_ROLES:JSON.stringify({'test@example.invalid':'admin'}),AUDIT_HMAC_KEY:'mock-audit-key-for-tests-only-0000000',APP_ORIGIN:origin,GITHUB_TOKEN:'mock-not-a-real-token'};
let state;
const ledger={idFromName:x=>x,get:()=>({fetch:async(_url,o)=>{const v=JSON.parse(o.body);const result=record(state,v);state=result.next;return Response.json(result)}})};
const certs=async url=>{assert.equal(url,team+'/cdn-cgi/access/certs');return Response.json({keys:[jwk]})};
test('valid signed identity and configured role',async()=>assert.equal((await verifyAccess(await token(),env,certs)).role,'admin'));
test('unknown email, wrong audience, issuer and expired tokens denied',async()=>{
 for(const claims of [{email:'not@example.invalid'},{aud:['bad']},{iss:'https://evil.invalid'},{exp:now-1},{nbf:now+1000}]){
   await assert.rejects(verifyAccess(await token(claims),env,certs));
 }
});
test('forged signatures and none algorithm denied',async()=>{
 const t=await token();await assert.rejects(verifyAccess(t.slice(0,t.lastIndexOf('.')+1)+'AAAA',env,certs));
 await assert.rejects(verifyAccess(await token({}, {alg:'none',kid:'test'}),env,certs));
});
test('no wildcard roles, cross-origin and role escalation denied',()=>{
 assert.equal(privileged('editor','audit'),false);assert.equal(privileged('reviewer','propose'),false);
 assert.equal(allowedOrigin(new Request(origin+'/api/proposals',{headers:{Origin:'https://evil.invalid'}}),origin),false);
 assert.equal(allowedOrigin(new Request(origin+'/api/proposals',{headers:{Origin:origin}}),origin),true);
});
test('pseudonyms are stable but use different secret keys',async()=>{
 const a=await pseudonym('source:example',env.AUDIT_HMAC_KEY);
 assert.equal(a,await pseudonym('source:example',env.AUDIT_HMAC_KEY));assert.notEqual(a,await pseudonym('source:example','another-test-key-at-least-32-chars'));
 assert.match(a,/^[a-f0-9]{32}$/);assert.ok(!a.includes('example'));
});
test('fifth denied attempt is throttled, window resets, old events expire',()=>{
 let st;const at=1_000_000_000_000;
 for(let i=1;i<=5;i++){const x=record(st,{subject:'abc',kind:'denied',now:at});st=x.next;assert.equal(x.allowed,i<5)}
 const reset=record(st,{subject:'abc',kind:'denied',now:at+WINDOW+1});assert.equal(reset.allowed,true);
 const old=record(reset.next,{subject:'abc',kind:'audit',now:at+WINDOW+RETENTION+2});assert.equal(old.events.length,0);
});
test('anonymous page and API requests fail closed; five attempts return 429',async()=>{
 state=undefined;for(let i=1;i<=5;i++){const res=await handle(new Request(origin+'/admin/',{headers:{'CF-Connecting-IP':'192.0.2.10'}}),{...env,SECURITY_LEDGER:ledger},certs);assert.equal(res.status,i<5?401:429);assert.match(res.headers.get('Cache-Control'),/no-store/)}
});
test('authenticated session requires signed identity and exposes role only',async()=>{
 state=undefined;const res=await handle(new Request(origin+'/api/session',{headers:{'Cf-Access-Jwt-Assertion':await token()}}),{...env,SECURITY_LEDGER:ledger},certs);assert.equal(res.status,200);assert.deepEqual(await res.json(),{role:'admin'});
});
test('forged origin cannot make a GitHub write',async()=>{
 state=undefined;const res=await handle(new Request(origin+'/api/proposals',{method:'POST',headers:{'Cf-Access-Jwt-Assertion':await token(),Origin:'https://evil.invalid','Content-Type':'application/json'},body:'{}'}),{...env,SECURITY_LEDGER:ledger},certs);assert.equal(res.status,403);
});
const data={site:{title:'Office'},person:{commonName:'Name'},services:[],news:[],timeline:[],interventions:[],gallery:[],videos:[],sources:[],updates:[],texts:[]};
test('server validates patch and only creates review ref and PR, never main write',async()=>{
 const called=[];const fetcher=async(url,{method,body})=>{
  const p=url.split('/repos/mohamed-kulaib/mohamed-kulaib.github.io')[1];called.push([method,p]);
  if(method==='GET'&&p==='/git/ref/heads/main')return Response.json({object:{sha:'head'}});
  if(method==='GET'&&p==='/git/commits/head')return Response.json({tree:{sha:'tree'}});
  if(method==='GET'&&p.startsWith('/contents/src/data/')){const k=p.match(/\/([^/]+)\.json\?/)[1];return Response.json({content:Buffer.from(JSON.stringify(data[k])).toString('base64')})}
  const b=JSON.parse(body);
  if(p==='/git/trees'){assert.deepEqual(b.tree.map(x=>x.path),['src/data/person.json']);return Response.json({sha:'newtree'})}
  if(p==='/git/commits')return Response.json({sha:'newcommit'});
  if(p==='/git/refs'){assert.match(b.ref,/^refs\/heads\/cms\/review-/);return Response.json({ref:b.ref})}
  if(p==='/pulls'){assert.equal(b.base,'main');assert.match(b.head,/^cms\/review-/);return Response.json({number:123,html_url:'https://github.com/example/pull/123'})}
  throw Error('unexpected path');
 };
 const result=await propose(env,{version:1,changes:{person:{before:data.person,after:{commonName:'Reviewed'}}}},fetcher);
 assert.equal(result.number,123);assert.equal(called.some(([m,p])=>m!=='GET'&&p.includes('/heads/main')),false);
 const before=called.length;await assert.rejects(propose(env,{version:1,changes:{evil:{before:{},after:{}}}},fetcher));assert.ok(called.slice(before).every(([m])=>m==='GET'));
});
test('private preview source uses relative authenticated API, not browser GitHub token',async()=>{
 const fs=await import('node:fs/promises');
 const browser=await fs.readFile(new URL('./secure-publish.mjs',import.meta.url),'utf8');
 assert.match(browser,/fetch\('\/api\/'\+path/);assert.doesNotMatch(browser,/api\.github\.com|Authorization|github_pat_/);
});
test('authenticated private assets use no-store and deny framing',async()=>{
 state=undefined;const r=await handle(new Request(origin+'/admin/',{headers:{'Cf-Access-Jwt-Assertion':await token()}}),{...env,SECURITY_LEDGER:ledger,ASSETS:{fetch:async()=>new Response('admin')}},certs);assert.equal(r.status,200);assert.equal(await r.text(),'admin');assert.match(r.headers.get('Cache-Control'),/no-store/);assert.equal(r.headers.get('X-Frame-Options'),'DENY');assert.equal(r.headers.get('Strict-Transport-Security'),'max-age=31536000');
});
test('reviewer cannot submit a proposal',async()=>{
 const reviewerEnv={...env,OFFICE_ROLES:JSON.stringify({'test@example.invalid':'reviewer'}),SECURITY_LEDGER:ledger};
 const res=await handle(new Request(origin+'/api/proposals',{method:'POST',headers:{'Cf-Access-Jwt-Assertion':await token(),Origin:origin,'Content-Type':'application/json'},body:'{}'}),reviewerEnv,certs);assert.equal(res.status,403);
});
test('no unconfigured analytics request to external provider',async()=>{
 const res=await handle(new Request(origin+'/api/stats',{headers:{'Cf-Access-Jwt-Assertion':await token()}}),{...env,SECURITY_LEDGER:ledger},certs);assert.equal(res.status,503);
});
const googleEnv={...env,AUTH_MODE:'google',GOOGLE_CLIENT_ID:'mock.apps.googleusercontent.com',GOOGLE_CLIENT_SECRET:'mock-not-real',SESSION_SIGNING_KEY:'mock-session-key-not-real-000000000000000000000000',SECURITY_LEDGER:ledger};
const cookiePart=(res,name)=>res.headers.getSetCookie().find(x=>x.startsWith(name+'=')).split(';')[0];
async function googleStart(){
 const res=await handle(new Request(origin+'/login'),googleEnv);
 assert.equal(res.status,303);const url=new URL(res.headers.get('Location'));
 assert.equal(url.origin,'https://accounts.google.com');assert.equal(url.searchParams.get('code_challenge_method'),'S256');
 assert.match(res.headers.getSetCookie()[0],/Secure; HttpOnly; SameSite=Lax/);
 return {url,cookie:cookiePart(res,'__Host-office-oauth')};
}
function callback(start,state=start.url.searchParams.get('state')){return new Request(origin+'/oauth/callback?'+new URLSearchParams({state,code:'test-only-code'}),{headers:{Cookie:start.cookie}})}
function googleMock(start,overrides={}){
 return async(url,o)=>{
  if(url==='https://oauth2.googleapis.com/token'){
   assert.equal(typeof o.body,'string');
   assert.equal(o.headers['Content-Type'],'application/x-www-form-urlencoded');
   const fields=new URLSearchParams(o.body);
   assert.equal(fields.get('client_secret'),googleEnv.GOOGLE_CLIENT_SECRET);
   assert.equal(fields.get('redirect_uri'),origin+'/oauth/callback');
   assert.equal(fields.get('grant_type'),'authorization_code');
   const verifier=fields.get('code_verifier');
   assert.equal(Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))).toString('base64url'),start.url.searchParams.get('code_challenge'));
   return Response.json({id_token:await token({iss:'https://accounts.google.com',aud:googleEnv.GOOGLE_CLIENT_ID,nonce:start.url.searchParams.get('nonce'),email_verified:true,...overrides})})
  }
  assert.equal(url,'https://www.googleapis.com/oauth2/v3/certs');return Response.json({keys:[jwk]});
 };
}
test('Google login verifies PKCE, nonce and signed ID token, then only issues HttpOnly session',async()=>{
 state=undefined;const start=await googleStart();
 const res=await handle(callback(start),googleEnv,googleMock(start));assert.equal(res.status,303);assert.equal(res.headers.get('Location'),'/admin/');
 const cookie=cookiePart(res,'__Host-office-session');
 const session=await handle(new Request(origin+'/api/session',{headers:{Cookie:cookie}}),googleEnv);
 assert.equal(session.status,200);assert.deepEqual(await session.json(),{role:'admin'});
 const denied=await handle(new Request(origin+'/api/session',{headers:{Cookie:cookie+'A'}}),googleEnv);assert.equal(denied.status,401);
 const removed=await handle(new Request(origin+'/api/session',{headers:{Cookie:cookie}}),{...googleEnv,OFFICE_ROLES:'{}'});assert.equal(removed.status,401);
 const logout=await handle(new Request(origin+'/logout',{method:'POST',headers:{Cookie:cookie,Origin:origin}}),googleEnv);
 assert.equal(logout.status,200);assert.match(logout.headers.getSetCookie().find(x=>x.startsWith('__Host-office-session=')),/Max-Age=0/);
});
test('Google callback rejects state before any token exchange',async()=>{
 state=undefined;const start=await googleStart();let called=false;
 const res=await handle(callback(start,'wrong'),googleEnv,async()=>{called=true;throw Error('unexpected')});
 assert.equal(res.status,403);assert.equal(called,false);assert.match(await res.text(),/G01/);
});
test('Google verifies allowlist, verified email, nonce and audience',async()=>{
 for(const claim of [{email:'outsider@example.invalid'},{email_verified:false},{nonce:'wrong'},{aud:'wrong'}]){
  state=undefined;const start=await googleStart();const res=await handle(callback(start),googleEnv,googleMock(start,claim));
  assert.equal(res.status,403);assert.ok(res.headers.getSetCookie().every(x=>x.includes('Max-Age=0')));assert.match(await res.text(),/G03/);
 }
});
test('Google cannot be bypassed with Access header and repeated denials block OAuth start',async()=>{
 state=undefined;
 for(let i=1;i<=5;i++){const r=await handle(new Request(origin+'/api/session',{headers:{'Cf-Access-Jwt-Assertion':await token()}}),googleEnv,certs);assert.equal(r.status,i<5?401:429)}
 const r=await handle(new Request(origin+'/login'),googleEnv);assert.equal(r.status,429);
});
test('Google auth fails closed without configured client secret',async()=>{
 state=undefined;const r=await handle(new Request(origin+'/login'),{...googleEnv,GOOGLE_CLIENT_SECRET:undefined});assert.equal(r.status,503);
});

test('all HTML tags and active attributes are rejected before publication',async()=>{
 const {validate}=await import('../public/admin/core.mjs');
 for(const name of ['<img src=x onerror=evil()>','<a href="javascript:bad()">link</a>','<x-widget>','<!-- hidden -->','<!doctype html>','<script>alert(1)</script>']){
   assert.ok(validate({...data,person:{commonName:name}},data).length,name);
 }
 assert.deepEqual(validate({...data,person:{commonName:'مكتب النائب – خدمات المواطنين'}},data),[]);
});
test('anonymous asset and API routes are blocked with Worker security marker',async()=>{
 for(const path of ['/admin/editor.mjs','/admin/content.json','/api/content','/api/snapshot?ref='+'a'.repeat(40),'/api/audit','/api/stats']){
   state=undefined;
   const r=await handle(new Request(origin+path),{...env,SECURITY_LEDGER:ledger},certs);
   assert.equal(r.status,401);assert.equal(r.headers.get('X-Office-Security'),'v2');
 }
});
test('unlisted commit snapshot is denied without reading its data',async()=>{
 state=undefined;
 const jwt=await token(); const ref='a'.repeat(40);
 const r=await handle(new Request(origin+'/api/snapshot?ref='+ref,{headers:{'Cf-Access-Jwt-Assertion':jwt}}),
 {...env,SECURITY_LEDGER:ledger},async(url,o)=>{
 if(url===team+'/cdn-cgi/access/certs')return certs(url);
 assert.ok(url.endsWith('/commits?sha=main&path=src/data&per_page=12'));return Response.json([{sha:'b'.repeat(40)}]);
 });
 assert.equal(r.status,404);
});

test('OAuth token exchange failure exposes only a fixed diagnostic reference',async()=>{
 state=undefined;const start=await googleStart();
 const r=await handle(callback(start),googleEnv,async()=>Response.json({error:'invalid_client',error_description:'private test marker'},{status:401}));
 assert.equal(r.status,403);const body=await r.text();assert.match(body,/G022/);assert.doesNotMatch(body,/private test marker|invalid_client|mock-not-real/);
 assert.ok(r.headers.getSetCookie().every(x=>x.includes('Max-Age=0')));
});

test('OAuth reports network and rejected grant separately without leaking upstream data',async()=>{
 for(const [fetcher,reference] of [
  [async()=>{throw Error('private upstream details')},'G028'],
  [async()=>Response.json({error:'invalid_grant',error_description:'private upstream details'},{status:400}),'G023'],
  [async()=>new Response('private upstream details',{status:502}),'G024'],
 ]){
   state=undefined;const start=await googleStart();
   const res=await handle(callback(start),googleEnv,fetcher);
   assert.equal(res.status,403);const body=await res.text();assert.ok(body.includes(reference));assert.ok(!body.includes('private upstream details'));
   assert.ok(res.headers.getSetCookie().every(x=>x.includes('Max-Age=0')));
 }
});

test('OAuth transport probe never repeats a code, sends no credentials, and refuses redirects',async()=>{
 state=undefined;let start=await googleStart();const calls=[];
 let res=await handle(callback(start),googleEnv,async(url,o)=>{
   calls.push({url,method:o.method});
   if(o.method==='POST')throw Error('network failure');
   assert.equal(o.body,undefined);assert.equal(o.headers,undefined);assert.equal(o.redirect,'manual');
   return new Response(null,{status:405});
 });
 assert.equal(res.status,403);assert.match(await res.text(),/G026/);
 assert.equal(calls.filter(x=>x.method==='POST').length,1);assert.equal(calls.filter(x=>x.method==='GET').length,2);
 state=undefined;start=await googleStart();calls.length=0;
 res=await handle(callback(start),googleEnv,async(url,o)=>{calls.push({url,method:o.method});return new Response(null,{status:307,headers:{Location:'https://example.invalid'}})});
 assert.equal(res.status,403);assert.match(await res.text(),/G025/);assert.equal(calls.length,1);
});

test('private complaints report projects only approved fields, and no raw citizen data',async()=>{
 const {sanitizeReport}=await import('./office-reports.mjs');
 const visits={today:1,month:2,total:5,people:4,secret:'do not expose'};
 const data={ok:true,visits,total:2,month:1,late:0,status:{'جديدة':1,'قيد المتابعة':0,'أُرسلت للجهة المختصة':0,'تم الحل':1},sector:{'طرق':2},area:{'الحوامدية':2},attention:[{ref:'R-1',sector:'طرق',area:'الحوامدية',days:0,late:false,national_id:'secret',phone:'secret'}],citizens:['private']};
 const out=sanitizeReport(data,true);
 assert.equal(out.total,2);assert.deepEqual(out.attention,[{ref:'R-1',sector:'طرق',area:'الحوامدية',days:0,late:false}]);assert.doesNotMatch(JSON.stringify(out),/secret|private|national_id|phone/);
 assert.deepEqual(sanitizeReport(data),{ok:true,visits:{today:1,month:2,total:5,people:4}});
 assert.throws(()=>sanitizeReport({...data,total:-1},true));
 assert.throws(()=>sanitizeReport({...data,sector:{'<img>':2}},true));
});
test('complaints API requires admin or reviewer and uses only server code',async()=>{
 const data={ok:true,visits:{today:1,month:2,total:3,people:3},total:1,month:1,late:0,status:{'جديدة':1,'قيد المتابعة':0,'أُرسلت للجهة المختصة':0,'تم الحل':0},sector:{},area:{},attention:[]};
 const endpoint='https://script.google.com/macros/s/test/exec';
 const fetcher=async(url,opts)=>{if(url===team+'/cdn-cgi/access/certs')return certs(url);assert.equal(url,endpoint);assert.equal(opts.method,'POST');assert.deepEqual(JSON.parse(opts.body),{action:'stats',code:'mock-board-only'});return Response.json(data)};
 for(const role of ['admin','reviewer','editor']){
  state=undefined;const r=await handle(new Request(origin+'/api/complaints-stats',{headers:{'Cf-Access-Jwt-Assertion':await token()}}),{...env,OFFICE_ROLES:JSON.stringify({'test@example.invalid':role}),SECURITY_LEDGER:ledger,OFFICE_STATS_ENDPOINT:endpoint,OFFICE_STATS_CODE:'mock-board-only'},fetcher);
  assert.equal(r.status,role==='editor'?403:200);
 }
 state=undefined;const r=await handle(new Request(origin+'/api/complaints-stats'),{...env,SECURITY_LEDGER:ledger},()=>{throw Error('no upstream')});assert.equal(r.status,401);
});
test('one alert on fifth denied attempt and no repeated alert during same window',()=>{
 let st;const alerts=[];
 for(let i=0;i<8;i++){const r=record(st,{subject:'abc',kind:'denied',now:1000000000000});st=r.next;alerts.push(r.alert===true)}
 assert.deepEqual(alerts,[false,false,false,false,true,false,false,false]);
});
test('direct protected analytics login retains approved destination, rejects open redirects',async()=>{
 for(const [path,expected] of [['/admin/complaints.html','/admin/complaints.html'],['/admin/security.html','/admin/security.html'],['https://evil.invalid','/admin/']]){
  state=undefined;const r=await handle(new Request(origin+'/login?next='+encodeURIComponent(path)),googleEnv);const start={url:new URL(r.headers.get('Location')),cookie:cookiePart(r,'__Host-office-oauth')};
  const res=await handle(callback(start),googleEnv,googleMock(start));
  assert.equal(res.status,303);assert.equal(res.headers.get('Location'),expected);
 }
});
test('OAuth verification errors distinguish claims, signing keys and allowlist without leaking identity',async()=>{
 state=undefined;const start=await googleStart();
 const wrong=await handle(callback(start),googleEnv,googleMock(start,{email:'outside@example.invalid'}));assert.match(await wrong.text(),/G037/);
 state=undefined;const again=await googleStart();
 const certError=async(url,o)=>{if(url.includes('/certs'))throw Error('private detail');return googleMock(again)(url,o)};
 const r=await handle(callback(again),googleEnv,certError);assert.match(await r.text(),/G033/);
});

test('publishing health is admin-only, fail-closed and never exposes credentials',async()=>{
 const path=origin+'/api/publishing-health';state=undefined;
 const adminHeader={'Cf-Access-Jwt-Assertion':await token()};
 const unauth=await handle(new Request(path),{...env,SECURITY_LEDGER:ledger},certs);
 assert.equal(unauth.status,401);assert.deepEqual(await unauth.json(),{error:'access denied'});
 const reviewer=await handle(new Request(path,{headers:adminHeader}),{...env,OFFICE_ROLES:JSON.stringify({'test@example.invalid':'reviewer'}),SECURITY_LEDGER:ledger},certs);
 assert.equal(reviewer.status,403);
 const bad=await handle(new Request(path,{headers:adminHeader}),{...env,GITHUB_AUTH_MODE:'app',GITHUB_APP_ID:'1',GITHUB_INSTALLATION_ID:'2',GITHUB_APP_PRIVATE_KEY:'bad',SECURITY_LEDGER:ledger},certs);
 assert.equal(bad.status,503);assert.deepEqual(await bad.json(),{ok:false,stage:'GA02'});assert.match(bad.headers.get('Cache-Control'),/no-store/);
});

test('repository API refuses redirects without contacting a redirected destination',async()=>{
 const calls=[];
 await assert.rejects(propose(env,{version:1,changes:{person:{before:data.person,after:{commonName:'Reviewed'}}}},async(url,o)=>{calls.push([url,o.method,o.redirect]);return new Response(null,{status:307,headers:{Location:'https://untrusted.example.invalid/'}})}));
 assert.equal(calls.length,1);assert.equal(calls[0][1],'GET');assert.equal(calls[0][2],'manual');
});
