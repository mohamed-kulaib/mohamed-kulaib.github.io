import test from 'node:test';
import assert from 'node:assert/strict';
import {publish,uploadImage,readHead,listVersions,readSnapshot} from '../public/admin/publish.mjs';
import {KEYS} from '../public/admin/core.mjs';
const never=()=>{assert.fail('Retired publisher must not make a request')};
test('direct content publishing is retired even with a provided token',async()=>{
 for(const token of ['', 'unused-token'])await assert.rejects(()=>publish({}, {}, token,never),/النشر المباشر متوقف/);
});
test('direct image upload is retired before any network request',async()=>{
 await assert.rejects(()=>uploadImage('sample.png','', 'unused-token',never),/رفع الصور المباشر متوقف/);
});
test('public revision requests never send an authorization header or write',async()=>{
 const sha='a'.repeat(40);let requests=0;
 const fake=async(url,opts)=>{requests++;assert.equal(opts.method??'GET','GET');assert.ok(!Object.keys(opts.headers??{}).some(k=>k.toLowerCase()==='authorization'));return {ok:true,json:async()=>url.includes('/git/ref/')?{object:{sha}}:url.includes('/contents/')?{content:Buffer.from('{}').toString('base64')}:[]}};
 assert.equal(await readHead('unused-token',fake),sha);
 assert.deepEqual(await listVersions('unused-token',fake),[]);
 await readSnapshot(sha,'unused-token',fake);
 assert.equal(requests,2+KEYS.length);
});
