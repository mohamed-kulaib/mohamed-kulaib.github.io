// نشر مباشر: كل الأقسام المعدلة في commit واحد على main، ثم تبني GitHub الموقع وتنشره.
import {changed,canonical,validate} from './core.mjs';
const REPO='https://api.github.com/repos/mohamed-kulaib/mohamed-kulaib.github.io';
const MESSAGES={401:'المفتاح غير صحيح أو انتهت صلاحيته.',403:'المفتاح ليس له صلاحية التعديل.',404:'المفتاح لا يصل إلى مستودع الموقع.',409:'حدث تعديل آخر أثناء النشر. أعد تحميل الصفحة.',422:'تعذر تحديث الموقع: حدث تعديل آخر، أو الفرع محمي.'};
const decode=b64=>new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g,'')),c=>c.charCodeAt(0)));
export async function publish(base,draft,token,fetcher=fetch){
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
 await api('/git/refs/heads/main',{sha:commit.sha,force:false},'PATCH');
 return commit.sha;
}
// حالة البناء متاحة للجميع لأن المستودع عام.
export async function deployState(sha,fetcher=fetch){
 const r=await fetcher(REPO+'/actions/runs?head_sha='+sha,{cache:'no-store'});
 if(!r.ok)return 'unknown';
 const run=(await r.json()).workflow_runs.find(x=>x.name==='Deploy GitHub Pages');
 if(!run||run.status!=='completed')return 'running';
 return run.conclusion==='success'?'done':'failed';
}
