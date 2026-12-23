import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {KEYS,clone} from '../public/admin/core.mjs';
import {publish} from '../public/admin/publish.mjs';
const base=Object.fromEntries(KEYS.map(k=>[k,JSON.parse(readFileSync(new URL(`../src/data/${k}.json`,import.meta.url)))]));
const fake=(remote,calls,status=200)=>async(url,o)=>{
 calls.push([o.method,url,o.body&&JSON.parse(o.body)]);
 const body=url.includes('/git/ref/')?{object:{sha:'h'}}:url.includes('/git/commits/')?{tree:{sha:'t'}}:url.includes('/contents/')?{content:Buffer.from(JSON.stringify(remote.news)).toString('base64')}:{sha:'new'};
 return {ok:status<300,status,json:async()=>body};
};
const edited=()=>{const d=clone(base);d.news[0].title='عنوان تجريبي';return d};
test('publishes only the changed section, without force',async()=>{
 const calls=[];assert.equal(await publish(base,edited(),'k',fake(base,calls)),'new');
 const tree=calls.find(c=>c[1].endsWith('/git/trees'))[2].tree;
 assert.deepEqual(tree.map(t=>t.path),['src/data/news.json']);
 assert.ok(tree[0].content.includes('عنوان تجريبي'));
 assert.deepEqual(calls.at(-1)[2],{sha:'new',force:false});
});
test('refuses to overwrite newer published content',async()=>{
 const calls=[];await assert.rejects(publish(base,edited(),'k',fake(edited(),calls)),/تغيّر/);
 assert.ok(calls.every(c=>c[0]==='GET'));
});
test('reports a bad key',async()=>{await assert.rejects(publish(base,edited(),'k',fake(base,[],401)),/المفتاح/)});
