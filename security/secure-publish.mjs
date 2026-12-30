// Browser client for the authenticated Worker. No GitHub credentials here.
import {patch} from './core.mjs';
const pending=new Map();
async function api(path,options={}){
 const r=await fetch('/api/'+path,{cache:'no-store',credentials:'same-origin',...options});
 if(!r.ok){const e=Error(r.status===401?'انتهت جلسة الدخول. أعد فتح اللوحة.':r.status===429?'محاولات متكررة. حاول لاحقاً.':'تعذر تنفيذ الطلب. راجع اتصالك وسجل المراجعة.');e.status=r.status;throw e}
 return r.json();
}
export async function session(){return api('session')}
export async function content(){return (await api('content')).base}
export async function publish(base,draft){
 const body=patch(base,draft), refs=JSON.stringify(draft);
 body.images=[...pending.values()].filter(x=>refs.includes(JSON.stringify('/images/'+x.name)));
 const result=await api('proposals',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 pending.clear();return result;
}
export async function uploadImage(name,base64){
 const ext=name.split('.').at(-1);if(!['jpg','png','webp'].includes(ext)||typeof base64!=='string'||base64.length>1_400_000)throw Error('الصورة غير صالحة أو كبيرة جداً.');
 const next='up-'+crypto.randomUUID()+'.'+ext;
 if(pending.size>=3)throw Error('أضف حتى ثلاث صور في طلب المراجعة الواحد.');
 pending.set(next,{name:next,base64});return '/images/'+next;
}
export function readHead(){return api('content').then(x=>x.head)}
export function listVersions(){return api('versions')}
export function readSnapshot(ref){return api('snapshot?ref='+encodeURIComponent(ref))}
export function deployState(){return Promise.resolve('unknown')}
export async function audit(){return api('audit')}
