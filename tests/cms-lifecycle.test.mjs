import test from 'node:test';
import assert from 'node:assert/strict';
import {KEYS,clone} from '../public/admin/core.mjs';
import {readFileSync} from 'node:fs';
import {makeJob,readJob,writeJob,matches,rebase,keyVault,JOURNAL} from '../public/admin/lifecycle.mjs';
import {publish,readSnapshot,listVersions} from '../public/admin/publish.mjs';
const base=Object.fromEntries(KEYS.map(k=>[k,JSON.parse(readFileSync(new URL('../src/data/'+k+'.json',import.meta.url)))]));
const sent=clone(base);sent.person.commonName='اسم اختباري';
const sha='a'.repeat(40),parent='b'.repeat(40);
const storage=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)}};
test('pending publication survives reload and only matches requested content',()=>{
 const s=storage(),job=makeJob(sha,parent,base,sent);writeJob(s,job);
 assert.deepEqual(readJob(s),job);assert.equal(matches(readJob(s),base),false);assert.equal(matches(readJob(s),sent),true);assert.ok(!s.getItem(JOURNAL).includes('github_pat_'));
});
test('post-submit edits survive; conflicts explicitly identified',()=>{
 const j=makeJob(sha,parent,base,sent),draft=clone(sent);draft.person.commonName='لاحق';draft.site.title='عنوان لاحق';
 assert.deepEqual(rebase(j,draft,sent),{draft,conflicts:[]});
 const live=clone(sent);live.site.title='تعديل آخر';const out=rebase(j,draft,live);assert.deepEqual(out.conflicts,['site']);assert.equal(out.draft.site.title,'تعديل آخر');assert.equal(out.draft.person.commonName,'لاحق');
});
test('key is memory-only, limited to fine-grained tokens and expires',()=>{
 let t=0;const v=keyVault(()=>t);assert.throws(()=>v.set('ghp_classic'));v.set('github_pat_test');assert.equal(v.get(),'github_pat_test');t=900001;assert.equal(v.get(),'');v.set('github_pat_test');v.clear();assert.equal(v.get(),'');
});
test('persist job before advancing main; storage failure stops ref mutation',async()=>{
 const calls=[];const fetcher=async(url,o)=>{calls.push(o.method);return {ok:true,json:async()=>url.includes('/git/ref/')?{object:{sha:parent}}:url.includes('/git/commits/')?{tree:{sha:'t'}}:url.includes('/contents/')?{content:Buffer.from(JSON.stringify(base.person)).toString('base64')}:{sha}}};
 await assert.rejects(publish(base,sent,'test',fetcher,()=>{throw Error('storage full')}),/storage full/);assert.ok(!calls.includes('PATCH'));
 await publish(base,sent,'test',fetcher,(s,p)=>{assert.equal(s,sha);assert.equal(p,parent);assert.ok(!calls.includes('PATCH'))});assert.equal(calls.at(-1),'PATCH');
});
test('historical snapshot is read only, bound to exact SHA and all sections',async()=>{
 const urls=[];const fetcher=async(url,o)=>{urls.push(url);assert.equal(o.method,undefined);const k=url.match(/data\/(\w+)\.json/)[1];return {ok:true,json:async()=>({content:Buffer.from(JSON.stringify(base[k])).toString('base64')})}};
 assert.deepEqual(await readSnapshot(sha,'',fetcher),base);assert.equal(urls.length,KEYS.length);assert.ok(urls.every(u=>u.endsWith('?ref='+sha)));await assert.rejects(readSnapshot('main','',fetcher));
});
test('version list only exposes content history metadata',async()=>{
 const out=await listVersions('',async(url)=>{assert.match(url,/path=src\/data/);return {ok:true,json:async()=>[{sha,commit:{committer:{date:'2026-12-29'},message:'CMS publish\nDetails'}}]}});
 assert.deepEqual(out,[{sha,date:'2026-12-29',message:'CMS publish'}]);
});
test('missing deployment is unknown, not running; completed failure never confirms',async()=>{
 const {deployState}=await import('../public/admin/publish.mjs');
 const fake=workflow_runs=>async()=>({ok:true,json:async()=>({workflow_runs})});
 assert.equal(await deployState(sha,fake([])),'unknown');
 assert.equal(await deployState(sha,fake([{name:'Deploy GitHub Pages',status:'in_progress'}])),'running');
 assert.equal(await deployState(sha,fake([{name:'Deploy GitHub Pages',status:'completed',conclusion:'failure'}])),'failed');
});
