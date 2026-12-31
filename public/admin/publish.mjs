// Compatibility module: public history only. No browser-based GitHub writes.
import {KEYS} from './core.mjs';
const REPO='https://api.github.com/repos/mohamed-kulaib/mohamed-kulaib.github.io';
const decode=b64=>new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g,'')),c=>c.charCodeAt(0)));
// Fail closed even if old cached callers still import these exports.
export async function publish(){throw Error('النشر المباشر متوقف؛ استخدم طلب مراجعة معتمد.')}
export async function uploadImage(){throw Error('رفع الصور المباشر متوقف؛ استخدم طلب مراجعة معتمد.')}
// حالة البناء متاحة للجميع لأن المستودع عام.
export async function deployState(sha,fetcher=fetch){
 const r=await fetcher(REPO+'/actions/runs?head_sha='+sha,{cache:'no-store'});
 if(!r.ok)return 'unknown';
 const run=(await r.json()).workflow_runs.find(x=>x.name==='Deploy GitHub Pages');
 if(!run)return 'unknown';
 if(run.status!=='completed')return 'running';
 return run.conclusion==='success'?'done':'failed';
}

async function readAPI(path,_unused='',fetcher=fetch){
 const r=await fetcher(REPO+path,{cache:'no-store',headers:{Accept:'application/vnd.github+json',}});
 if(!r.ok)throw Error('تعذر قراءة سجل الموقع ('+r.status+')');
 return r.json();
}
export async function readHead(token='',fetcher=fetch){return (await readAPI('/git/ref/heads/main',token,fetcher)).object.sha}
export async function listVersions(token='',fetcher=fetch){
 return (await readAPI('/commits?sha=main&path=src/data&per_page=12',token,fetcher)).map(c=>({sha:c.sha,date:c.commit.committer.date,message:c.commit.message.split('\n')[0]}));
}
export async function readSnapshot(ref,token='',fetcher=fetch){
 if(!/^[a-f0-9]{40}$/.test(ref))throw Error('إصدار غير صالح');
 return Object.fromEntries(await Promise.all(KEYS.map(async k=>[k,JSON.parse(decode((await readAPI('/contents/src/data/'+k+'.json?ref='+ref,token,fetcher)).content))])));
}
