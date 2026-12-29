import {KEYS,canonical,clone,changed} from './core.mjs';
export const JOURNAL='kulaib-cms-publication-v2';
export const LEGACY_KEY='kulaib-cms-publish-key';
export const equal=(a,b)=>canonical(a??null)===canonical(b??null);
export function makeJob(sha,parent,before,sent){
 return {sha,parent,before:clone(before),sent:clone(sent),keys:changed(before,sent),created:Date.now(),state:'prepared'};
}
export function readJob(storage){
 const raw=storage.getItem(JOURNAL);if(!raw)return null;
 const j=JSON.parse(raw);
 if(!j.sha||!j.parent||!j.before||!j.sent||!Array.isArray(j.keys)||!j.keys.length||j.keys.some(k=>!KEYS.includes(k)))throw Error('سجل النشر غير صالح. احتفظ بنسخة واتصل بالدعم.');
 return j;
}
export function writeJob(storage,job){storage.setItem(JOURNAL,JSON.stringify(job))}
export function matches(job,live){return job.keys.every(k=>equal(live[k],job.sent[k]))}
export function rebase(job,draft,live){
 const next=clone(live),conflicts=[];
 for(const k of KEYS)if(!equal(draft[k],job.sent[k])){
  if(equal(live[k],job.sent[k]))next[k]=clone(draft[k]);else conflicts.push(k);
 }
 return {draft:next,conflicts};
}
export function keyVault(clock=Date.now){
 let secret='',expires=0;
 return {
  set(v){if(!/^github_pat_[A-Za-z0-9_]+$/.test(v))throw Error('استخدم مفتاح GitHub محدود الصلاحيات (Fine-grained).');secret=v;expires=clock()+15*60*1000},
  get(){if(clock()>=expires)secret='';if(secret)expires=clock()+15*60*1000;return secret},
  clear(){secret='';expires=0}
 };
}
