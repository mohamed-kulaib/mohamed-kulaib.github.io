import test from 'node:test';import assert from 'node:assert/strict';
import {generateKeyPairSync,verify} from 'node:crypto';
import {officeAppToken} from './github-app-auth.mjs';
const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});
for(const kind of ['pkcs1','pkcs8']){
 test('short-lived GitHub App JWT and narrowed token scope: '+kind,async()=>{
  const now=Date.now();const env={GITHUB_APP_ID:'123',GITHUB_INSTALLATION_ID:'456',GITHUB_APP_PRIVATE_KEY:privateKey.export({type:kind,format:'pem'}).toString()};let calls=0;
  const fetcher=async(url,o)=>{calls++;assert.equal(url,'https://api.github.com/app/installations/456/access_tokens');assert.equal(o.redirect,'error');assert.equal(o.method,'POST');
   const token=o.headers.Authorization.slice(7);const [head,payload,sig]=token.split('.');assert.ok(verify('RSA-SHA256',Buffer.from(head+'.'+payload),publicKey,Buffer.from(sig,'base64url')));
   const d=JSON.parse(Buffer.from(payload,'base64url'));assert.equal(d.iss,'123');assert.ok(d.exp-d.iat<=600);
   assert.deepEqual(JSON.parse(o.body),{repositories:['mohamed-kulaib.github.io'],permissions:{contents:'write',pull_requests:'write'}});
   return Response.json({token:'MOCK_INSTALLATION_TOKEN',expires_at:new Date(now+3600000).toISOString()});};
  assert.equal(await officeAppToken(env,fetcher,now),'MOCK_INSTALLATION_TOKEN');assert.equal(await officeAppToken(env,fetcher,now+1000),'MOCK_INSTALLATION_TOKEN');assert.equal(calls,1);
 });
}
test('malformed credentials fail without network calls',async()=>{let called=false;const f=()=>{called=true;throw Error('network')};await assert.rejects(officeAppToken({GITHUB_APP_ID:'bad'},f));await assert.rejects(officeAppToken({GITHUB_APP_ID:'1',GITHUB_INSTALLATION_ID:'2',GITHUB_APP_PRIVATE_KEY:'bad'},f));assert.equal(called,false)});
