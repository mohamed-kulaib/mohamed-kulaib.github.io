import fs from 'node:fs/promises';
import path from 'node:path';
const data=Object.fromEntries(await Promise.all(['site','services','gallery','videos','sources'].map(async k=>[k,JSON.parse(await fs.readFile('src/data/'+k+'.json','utf8'))])));
const checks=[];
for(const x of data.site.navigation)if(x.enabled)checks.push(['navigation',x.href]);
for(const [k,v] of Object.entries(data.site.appearance))if(['portrait','parliamentLogo','partyLogo','ogImage'].includes(k))checks.push([k,v]);
for(const x of data.services)if(x.url)checks.push(['services',x.url]);
for(const x of data.gallery){if(x.image)checks.push(['gallery',x.image]);if(x.url)checks.push(['gallery',x.url]);}
for(const x of data.videos)if(x.url)checks.push(['videos',x.url]);
for(const x of data.sources)if(x.url)checks.push(['sources',x.url]);
const root=path.resolve('dist');let checked=0;const external=[],broken=[];
for(const [label,value] of checks){
 if(/^https:\/\//i.test(value)){external.push({label,url:value});continue}
 if(typeof value!=='string'||!value.startsWith('/')||value.startsWith('//')){broken.push({label,url:value});continue}
 const rel=value.split(/[?#]/)[0],target=path.resolve(root,'.'+rel);
 if(target!==root&&!target.startsWith(root+path.sep)){broken.push({label,url:value});continue}
 const candidates=[target,path.join(target,'index.html'),target+'.html'];let found=false;
 for(const p of candidates){try{if((await fs.stat(p)).isFile()){found=true;break}}catch{}}
 checked++;if(!found)broken.push({label,url:value})
}
console.log(JSON.stringify({localChecked:checked,broken,externalNeedsReview:external},null,2));
if(broken.length)process.exitCode=1;
