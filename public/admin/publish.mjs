// نشر مباشر: كل الأقسام المعدلة في commit واحد على main، ثم تبني GitHub الموقع وتنشره.
import {KEYS,changed,canonical,validate} from './core.mjs';
const REPO='https://api.github.com/repos/mohamed-kulaib/mohamed-kulaib.github.io';
const MESSAGES={401:'المفتاح غير صحيح أو انتهت صلاحيته.',403:'المفتاح ليس له صلاحية التعديل.',404:'المفتاح لا يصل إلى مستودع الموقع.',409:'حدث تعديل آخر أثناء النشر. أعد تحميل الصفحة.',422:'تعذر تحديث الموقع: حدث تعديل آخر، أو الفرع محمي.'};
const decode=b64=>new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g,'')),c=>c.charCodeAt(0)));
export async function publish(base,draft,token,fetcher=fetch,onPrepared=()=>{}){
 const keys=changed(base,draft);
 if(!keys.length)throw Error('لا توجد تعديلات');
 const errors=validate(draft,base);if(errors.length)throw Error(errors.join('\n'));
 const api=async(path,body,method)=>{
  const r=await fetcher(REPO+path,{method:method||(body?'POST':'GET'),cache:'no-store',headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+token},body:body&&JSON.stringify(body)});
  if(!r.ok){const e=Error(MESSAGES[r.status]||'تعذر الاتصال بـ GitHub ('+r.status+')');e.status=r.status;throw e}
  return r.json();
 };
 const head=(await api('/git/ref/heads/main')).object.sha;
 const tree=(await api('/git/commits/'+head)).tree.sha;
 for(const k of keys){
  const file=await api('/contents/src/data/'+k+'.json?ref='+head);
  if(canonical(JSON.parse(decode(file.content)))!==canonical(base[k]))throw Error('المحتوى المنشور تغيّر بعد فتحك للصفحة. حمّل نسخة احتياطية، وانتظر دقائق، ثم أعد التحميل.');
 }
 const next=await api('/git/trees',{base_tree:tree,tree:keys.map(k=>({path:'src/data/'+k+'.json',mode:'100644',type:'blob',content:JSON.stringify(draft[k],null,2)+'\n'}))});
 const commit=await api('/git/commits',{message:'CMS publish: '+keys.join(', '),tree:next.sha,parents:[head]});
 await onPrepared(commit.sha,head);
 await api('/git/refs/heads/main',{sha:commit.sha,force:false},'PATCH');
 return commit.sha;
}
// رفع صورة جديدة إلى public/images ويعيد مسارها داخل الموقع.
export async function uploadImage(name,base64,token,fetcher=fetch){
 if(!/^[a-zA-Z0-9._-]+\.(jpg|webp|png)$/.test(name))throw Error('اسم ملف غير صالح');
 const r=await fetcher(REPO+'/contents/public/images/'+name,{method:'PUT',headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+token},body:JSON.stringify({message:'CMS image: '+name,content:base64,branch:'main'})});
 if(!r.ok){const e=Error(MESSAGES[r.status]||'تعذر رفع الصورة ('+r.status+')');e.status=r.status;throw e}
 return '/images/'+name;
}
// حالة البناء متاحة للجميع لأن المستودع عام.
export async function deployState(sha,fetcher=fetch){
 const r=await fetcher(REPO+'/actions/runs?head_sha='+sha,{cache:'no-store'});
 if(!r.ok)return 'unknown';
 const run=(await r.json()).workflow_runs.find(x=>x.name==='Deploy GitHub Pages');
 if(!run)return 'unknown';
 if(run.status!=='completed')return 'running';
 return run.conclusion==='success'?'done':'failed';
}

async function readAPI(path,token='',fetcher=fetch){
 const r=await fetcher(REPO+path,{cache:'no-store',headers:{Accept:'application/vnd.github+json',...(token?{Authorization:'Bearer '+token}:{})}});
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
