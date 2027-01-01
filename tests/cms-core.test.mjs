import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {KEYS,clone,validate,changed,patch,applyPatch,blank} from '../public/admin/core.mjs';
const base=Object.fromEntries(KEYS.map(k=>[k,JSON.parse(fs.readFileSync('src/data/'+k+'.json','utf8'))]));
test('existing data is valid',()=>assert.deepEqual(validate(base,base),[]));
test('round trip approved text edit',()=>{const d=clone(base);d.site.subtitle='معلومات عامة';assert.deepEqual(changed(base,d),['site']);assert.deepEqual(applyPatch(base,patch(base,d)),d)});
test('stale patch blocked',()=>{const d=clone(base);d.site.subtitle='أ';const newer=clone(base);newer.site.subtitle='ب';assert.throws(()=>applyPatch(newer,patch(base,d)),/تعارض/)});
test('unknown file blocked',()=>assert.throws(()=>applyPatch(base,{version:1,changes:{'../x':{before:{},after:{}}}})));
test('malicious URL blocked',()=>{const d=clone(base);d.services[0].url='javascript:alert(1)';assert.ok(validate(d,base).length)});
test('active HTML blocked',()=>{const d=clone(base);d.news[0].summary='<script>alert(1)</script>';assert.ok(validate(d,base).length)});
test('unresolved source blocked',()=>{const d=clone(base);d.news[0].sourceId='unknown';assert.ok(validate(d,base).length)});
test('duplicate ID blocked',()=>{const d=clone(base);d.news.push(clone(d.news[0]));assert.ok(validate(d,base).length)});
test('protected beta cannot be changed',()=>{const d=clone(base);d.site.beta.enabled=!base.site.beta.enabled;assert.ok(validate(d,base).length)});
test('new row has unique ID',()=>{const x=blank(base.news[0]);assert.notEqual(x.id,base.news[0].id);assert.notEqual(x.id,blank(base.news[0]).id)});
test('no form creation allowed',()=>{const d=clone(base);d.services[0].form=true;assert.ok(validate(d,base).length)});
test('reordered list round trip',()=>{const d=clone(base);d.services.reverse();assert.deepEqual(applyPatch(base,patch(base,d)),d)});

test('home sections can be reordered or hidden',()=>{const d=clone(base);d.site.homeSections.reverse();d.site.homeSections[0].enabled=false;assert.deepEqual(applyPatch(base,patch(base,d)),d)});
test('home navigation cannot be hidden',()=>{const d=clone(base);d.site.navigation[0].enabled=false;assert.ok(validate(d,base).length)});
test('identity image paths restricted to public raster assets',()=>{const d=clone(base);d.site.appearance.portrait='https://external.example/photo.jpg';assert.ok(validate(d,base).length)});
test('unknown service status blocked',()=>{const d=clone(base);d.services[0].status='متاح';assert.ok(validate(d,base).length)});

test('contact links validate',()=>{const d=clone(base);d.site.contact.mapsUrl='javascript:alert(1)';assert.ok(validate(d,base).length);d.site.contact.mapsUrl='https://maps.app.goo.gl/NvN9ZiuoYNSXhcuw7?g_st';assert.deepEqual(validate(d,base),[])});

import {mediaLink,isFolder} from '../public/admin/media-links.mjs';
test('Drive links preserve resource keys and normalize',()=>{
 const a=mediaLink('https://drive.google.com/file/d/photo_123456789/view?resourcekey=key_123456789','gallery');
 assert.equal(a.key,'drive:photo_123456789');assert.match(a.preview,/resourcekey=key_123456789/);
 assert.equal(mediaLink('https://drive.google.com/open?id=photo_123456789','gallery').key,a.key);
});
test('YouTube watches, shorts, live and short links normalize',()=>{
 for(const url of ['https://youtu.be/abcdefghijk','https://www.youtube.com/watch?v=abcdefghijk','https://m.youtube.com/shorts/abcdefghijk','https://www.youtube.com/live/abcdefghijk','https://www.youtube-nocookie.com/embed/abcdefghijk']){
  const a=mediaLink(url,'videos');assert.equal(a.key,'youtube:abcdefghijk');assert.match(a.preview,/youtube-nocookie/);
 }
});
test('invalid domains, folders and YouTube photos rejected',()=>{
 for(const url of ['https://drive.google.com.evil.test/file/d/photo_123456789/view','https://drive.google.com/drive/folders/photo_123456789','https://www.youtube.com.evil.test/watch?v=abcdefghijk','javascript:alert(1)','https://x@youtu.be/abcdefghijk','http://youtu.be/abcdefghijk'])assert.equal(mediaLink(url,'videos'),null);
 assert.equal(mediaLink('https://youtu.be/abcdefghijk','gallery'),null);assert.ok(isFolder('https://drive.google.com/drive/folders/photo_123456789'));
});
test('valid manual entries, hidden status and duplicate rejection',()=>{
 const d=clone(base);d.gallery=[{id:'photo-1',caption:'Photo',url:'https://drive.google.com/file/d/photo_123456789/view',status:'hidden'}];
 d.videos=[{id:'video-1',title:'Video',url:'https://youtu.be/abcdefghijk',status:'published'}];assert.deepEqual(validate(d,base),[]);
 d.videos.push({id:'video-2',title:'Duplicate',url:'https://www.youtube.com/watch?v=abcdefghijk'});assert.ok(validate(d,base).some(x=>x.includes('مكرر')));
 d.videos.pop();d.videos[0].status='bogus';assert.ok(validate(d,base).length);
});
test('manual media rejects arbitrary URL and folder',()=>{
 const d=clone(base);d.videos=[{id:'a',title:'A',url:'https://example.com/video'}];assert.ok(validate(d,base).length);d.videos[0].url='https://drive.google.com/drive/folders/123456789012';assert.ok(validate(d,base).some(x=>x.includes('المجلد')));
});

import {fetchVisits,visitCounts,parseSearchCsv} from './fixtures/analytics-core.mjs';
test('aggregate visit count requires authorized valid response',async()=>{
 assert.throws(()=>visitCounts({ok:false,visits:{today:7}}));assert.throws(()=>visitCounts({ok:true,visits:{today:-1,month:2,total:3,people:1}}));
 const v=await fetchVisits('test-only',async(url,init)=>{assert.equal(JSON.parse(init.body).code,'test-only');assert.equal(JSON.parse(init.body).action,'stats');return {ok:true,json:async()=>({ok:true,visits:{today:2,month:12,total:30,people:9},attention:[{private:'not returned'}]})}});
 assert.deepEqual(v,{today:2,month:12,total:30,people:9});
});
test('Search Console CSV aggregates clicks impressions and weighted position',()=>{
 const r=parseSearchCsv('Date,Clicks,Impressions,CTR,Position\n2026-12-26,2,10,20%,4\n2026-12-27,1,30,3.33%,2');
 assert.equal(r.clicks,3);assert.equal(r.impressions,40);assert.equal(r.ctr,7.5);assert.equal(r.position,2.5);assert.equal(r.rows[0].date,'2026-12-27');
 assert.throws(()=>parseSearchCsv('Query,Clicks,Impressions,CTR,Position\nexample,1,2,50%,2'));
 assert.throws(()=>parseSearchCsv('Date,Clicks,Impressions,CTR,Position\n2026-02-31,1,2,50%,2'));
});

test('retired statistics scripts are not published as public admin assets',()=>{
 assert.equal(fs.existsSync(new URL('../public/admin/analytics.mjs',import.meta.url)),false);
 assert.equal(fs.existsSync(new URL('../public/admin/analytics-core.mjs',import.meta.url)),false);
});
