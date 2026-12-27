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
test('protected beta cannot be changed',()=>{const d=clone(base);d.site.beta.enabled=false;assert.ok(validate(d,base).length)});
test('new row has unique ID',()=>{const x=blank(base.news[0]);assert.notEqual(x.id,base.news[0].id);assert.notEqual(x.id,blank(base.news[0]).id)});
test('no form creation allowed',()=>{const d=clone(base);d.services[0].form=true;assert.ok(validate(d,base).length)});
test('reordered list round trip',()=>{const d=clone(base);d.services.reverse();assert.deepEqual(applyPatch(base,patch(base,d)),d)});

test('home sections can be reordered or hidden',()=>{const d=clone(base);d.site.homeSections.reverse();d.site.homeSections[0].enabled=false;assert.deepEqual(applyPatch(base,patch(base,d)),d)});
test('home navigation cannot be hidden',()=>{const d=clone(base);d.site.navigation[0].enabled=false;assert.ok(validate(d,base).length)});
test('identity image paths restricted to public raster assets',()=>{const d=clone(base);d.site.appearance.portrait='https://external.example/photo.jpg';assert.ok(validate(d,base).length)});
test('unknown service status blocked',()=>{const d=clone(base);d.services[0].status='متاح';assert.ok(validate(d,base).length)});

test('contact links validate',()=>{const d=clone(base);d.site.contact.mapsUrl='javascript:alert(1)';assert.ok(validate(d,base).length);d.site.contact.mapsUrl='https://maps.app.goo.gl/NvN9ZiuoYNSXhcuw7?g_st';assert.deepEqual(validate(d,base),[])});

import {endpoint,normalizeInventory,addFile,removeFile,selected,fetchInventory} from '../public/admin/drive-sync.mjs';
test('Drive manifest explicitly selects individual files only',async()=>{
 const file={id:'photo_123456789',name:'Photo',mimeType:'image/jpeg',date:'2026-12-27',resourceKey:'key_123456789'};
 const manifest={version:1,ok:true,files:[file,file,{id:'folder_123456789',name:'Folder',mimeType:'application/vnd.google-apps.folder'},{id:'video_123456789',name:'Video',mimeType:'video/mp4'},{id:'bad/id',name:'Bad',mimeType:'image/png'}]};
 const result=await fetchInventory('https://script.google.com/macros/s/abc123/exec',async()=>({ok:true,json:async()=>manifest}));
 assert.equal(result.files.length,2);assert.equal(result.files[0].type,'gallery');assert.equal(result.files[1].type,'videos');
 const d=clone(base);addFile(d.gallery,result.files[0]);addFile(d.gallery,result.files[0]);assert.equal(d.gallery.length,base.gallery.length+1);assert.ok(selected(d.gallery,result.files[0]));assert.ok(d.gallery[0].url.includes('resourcekey='));
 assert.deepEqual(validate(d,base),[]);removeFile(d.gallery,result.files[0]);assert.deepEqual(d.gallery,base.gallery);
 assert.throws(()=>endpoint('https://evil.example/macros/s/xxx/exec'));assert.throws(()=>normalizeInventory({version:1,ok:false,files:[]}));
});
test('Drive folder embeds and duplicate media are blocked',()=>{
 const d=clone(base);d.videos.push({id:'folder-test',title:'Folder',url:'https://drive.google.com/drive/folders/123456789012'});
 assert.ok(validate(d,base).some(x=>x.includes('المجلد')));
 d.videos=[{id:'a',title:'A',url:'https://drive.google.com/file/d/video_123456789/view'},{id:'b',title:'B',url:'https://drive.google.com/open?id=video_123456789'}];
 assert.ok(validate(d,base).some(x=>x.includes('مكرر')));
});
