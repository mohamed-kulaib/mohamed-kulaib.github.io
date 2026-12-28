import fs from 'node:fs';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
const paths=['src/data/gallery.json','src/data/videos.json'];
const originals=paths.map(p=>fs.readFileSync(p));
const tmp=fs.mkdtempSync('.media-build-test-');
const preserved=fs.existsSync('dist');
try {
 if(preserved)fs.renameSync('dist',tmp+'/dist');
 const photo={id:'fixture-photo',caption:'FIXTURE_VISIBLE_PHOTO',url:'https://drive.google.com/file/d/photo_123456789/view',status:'published'};
 const video={id:'fixture-video',title:'FIXTURE_VISIBLE_YOUTUBE',url:'https://youtu.be/abcdefghijk',category:'test',status:'published'};
 fs.writeFileSync(paths[0],JSON.stringify([photo,{...photo,id:'hidden-photo',caption:'FIXTURE_HIDDEN_PHOTO',status:'hidden'}]));
 fs.writeFileSync(paths[1],JSON.stringify([video,{...video,id:'fixture-drive',title:'FIXTURE_VISIBLE_DRIVE',url:'https://drive.google.com/file/d/video_123456789/view'},{...video,id:'hidden-video',title:'FIXTURE_HIDDEN_VIDEO',status:'hidden'}]));
 const build=spawnSync('npm',['run','build'],{stdio:'inherit'});
 assert.equal(build.status,0,'fixture build failed');
 const html=fs.readFileSync('dist/media/index.html','utf8');
 for(const v of ['FIXTURE_VISIBLE_PHOTO','FIXTURE_VISIBLE_YOUTUBE','FIXTURE_VISIBLE_DRIVE','youtube-nocookie.com/embed/abcdefghijk','drive.google.com/file/d/video_123456789/preview'])assert.ok(html.includes(v),v);
 for(const v of ['FIXTURE_HIDDEN_PHOTO','FIXTURE_HIDDEN_VIDEO'])assert.ok(!html.includes(v),v);
 console.log('MEDIA_BUILD_FIXTURES_PASS');
}finally{
 paths.forEach((p,i)=>fs.writeFileSync(p,originals[i]));
 if(preserved&&fs.existsSync(tmp+'/dist')){fs.rmSync('dist',{recursive:true,force:true});fs.renameSync(tmp+'/dist','dist')}
 else if(!preserved)fs.rmSync('dist',{recursive:true,force:true});
 fs.rmSync(tmp,{recursive:true,force:true});
}
