import {isFolder,mediaLink} from './media-links.mjs';
export const KEYS=Object.freeze(['site','person','services','news','timeline','interventions','gallery','videos','sources','updates','texts']);
export const META={site:'إعدادات الموقع والتواصل',person:'السيرة الذاتية',services:'دليل الخدمات',news:'الأخبار',timeline:'المحطات الزمنية',interventions:'العمل النيابي',gallery:'الفعاليات والصور',videos:'الفيديوهات',sources:'المصادر',updates:'سجل التحديثات',texts:'نصوص الصفحات'};
export const clone=x=>JSON.parse(JSON.stringify(x));
export function canonical(x){if(Array.isArray(x))return '['+x.map(canonical).join(',')+']';if(x&&typeof x==='object')return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';return JSON.stringify(x)}
export function validate(data,base){
 const errors=[];const err=(p,m)=>errors.push(p+': '+m);
 if(!data||typeof data!=='object'||Array.isArray(data))return ['بيانات غير صالحة'];
 const plain=x=>x&&typeof x==='object'&&!Array.isArray(x);
 const urlField=/^(url|image|src|thumbnail|videoUrl|embedUrl|facebook|mapsUrl|ogImage|portrait|parliamentLogo|partyLogo|href)$/i;
 function walk(x,path,key='',depth=0){
  if(depth>12){err(path,'تداخل زائد');return}
  if(typeof x==='string'){
   if(x.length>12000)err(path,'نص طويل جدًا');
   if(/<\s*(?:[!?]|\/?\s*[a-z][a-z0-9:_-]*(?=[\s/>]))/i.test(x))err(path,'وسوم HTML غير مسموحة؛ استخدم نصًا عاديًا');
   if(urlField.test(key)&&x.trim()){
    const v=x.trim();if(!(/^\/(?![\/\\])[^\\\s]*$/.test(v)&&!v.split('/').includes('..'))&&!/^https:\/\/[^\s\\]+$/i.test(v))err(path,'الرابط يجب أن يكون HTTPS أو مسارًا محليًا آمنًا');
   }
  }else if(Array.isArray(x)){if(x.length>500)err(path,'عدد العناصر يتجاوز الحد');x.forEach((v,i)=>walk(v,path+'.'+i,key,depth+1))}
  else if(x!==null&&typeof x==='object'){for(const [k,v] of Object.entries(x)){if(['__proto__','constructor','prototype'].includes(k))err(path,'حقل محظور');else walk(v,path+'.'+k,k,depth+1)}}
  else if(x!==null&&!['boolean','number'].includes(typeof x))err(path,'نوع غير صالح');
 }
 for(const k of Object.keys(data))if(!KEYS.includes(k))err(k,'قسم غير مسموح');
 for(const k of KEYS){let v=data[k];if(k==='site'||k==='person'){if(!plain(v))err(k,'يجب أن يكون كائنًا')}else if(!Array.isArray(v)||v.some(i=>!plain(i)))err(k,'يجب أن يكون قائمة عناصر');walk(v,k)}
 if(errors.length)return errors;
 for(const k of ['site','person']){for(const field of Object.keys(base?.[k]??{}))if(!(field in data[k]))err(k+'.'+field,'حقل مطلوب')}
 for(const k of KEYS.filter(k=>Array.isArray(data[k]))){
  const ids=new Set(),driveIds=new Set();const template=base?.[k]?.[0];for(const [i,row] of data[k].entries()){
   if(template&&!['gallery','videos'].includes(k))for(const field of Object.keys(template))if(!(field in row))err(k+'.'+i+'.'+field,'حقل مطلوب');
   if(k!=='updates'){if(typeof row.id!=='string'||!/^[-a-zA-Z0-9_]{1,100}$/.test(row.id))err(k+'.'+i,'معرّف غير صالح');if(ids.has(row.id))err(k+'.'+i,'معرّف مكرر');ids.add(row.id)}
   if(['gallery','videos'].includes(k)){
    const link=mediaLink(row.url,k),local=k==='gallery'&&typeof row.image==='string'&&/^\/images\/[a-zA-Z0-9._-]+\.(png|jpe?g|webp|avif)$/i.test(row.image)&&!row.image.includes('..');
    if(isFolder(row.url))err(k+'.'+i,'اختر ملفًا منفردًا بدل المجلد');
    if(row.url&&!link)err(k+'.'+i,'رابط وسائط غير صالح');
    if(row.image&&!local)err(k+'.'+i,'مسار صورة غير صالح');
    if(!link&&!local)err(k+'.'+i,'رابط ملف أو صورة مطلوب');
    if(row.status!==undefined&&!['published','hidden'].includes(row.status))err(k+'.'+i,'حالة غير صالحة');
    const key=link?.key??(local?'local:'+row.image:null);
    if(key&&driveIds.has(key))err(k+'.'+i,'وسيط مكرر');if(key)driveIds.add(key);
   }
   const title=row.title??row.caption;if(typeof title!=='string'||!title.trim())err(k+'.'+i,'العنوان مطلوب');
  }
 }
 const sourceIds=new Set(data.sources.map(x=>x.id));
 for(const k of ['news','timeline','interventions'])for(const x of data[k])if(!sourceIds.has(x.sourceId))err(k+'.'+x.id,'المصدر غير موجود');
 for(const c of data.person.committees??[])if(!sourceIds.has(c.sourceId))err('person.committees','مصدر اللجنة غير موجود');
 for(const x of data.services){if(!['external','internal','none'].includes(x.action))err('services.'+x.id,'نوع الرابط غير صالح');if(x.action==='external'&&!/^https:\/\//i.test(x.url??''))err('services.'+x.id,'رابط خارجي غير صالح');if(x.action==='internal'&&!/^\/(?!\/)/.test(x.url??''))err('services.'+x.id,'مسار داخلي غير صالح');if(!['available','partial','review','pending'].includes(x.status))err('services.'+x.id,'حالة الخدمة غير صالحة');if(x.form!==false)err('services.'+x.id,'إنشاء نماذج ليس ضمن النطاق')}
 if(base?.site?.navigation){for(const k of ['navigation','homeSections']){const expected=base.site[k], actual=data.site[k];if(!Array.isArray(actual)||actual.length!==expected.length||actual.some(a=>!a||typeof a.enabled!=='boolean'||typeof a.label!=='string'||!a.label.trim())||new Set(actual.map(a=>a.id)).size!==expected.length||expected.some(x=>!actual.some(a=>a.id===x.id&&a.href===x.href)))err('site.'+k,'القائمة غير صالحة');}if(!Array.isArray(data.site.navigation)||data.site.navigation.find(x=>x?.id==='home')?.enabled!==true)err('site.navigation','الرئيسية إلزامية');for(const k of ['portrait','parliamentLogo','partyLogo','ogImage'])if(typeof data.site.appearance?.[k]!=='string'||!/^\/images\/[a-zA-Z0-9._-]+\.(png|jpe?g|webp|avif)$/i.test(data.site.appearance[k])||data.site.appearance[k].includes('..'))err('site.appearance.'+k,'مسار صورة محلية صالح مطلوب');}
 if(base){for(const k of ['url','beta','org'])if(canonical(data.site[k])!==canonical(base.site[k]))err('site.'+k,'إعداد محمي يتطلب مراجعة مستقلة')}
 if(data.site.contact?.mapsUrl && !/^https:\/\/(maps\.app\.goo\.gl|maps\.google\.com|www\.google\.com)\//i.test(data.site.contact.mapsUrl))err('site.contact.mapsUrl','رابط خرائط Google صالح مطلوب');
 if(data.site.contact?.phone && !/^\+?[0-9\s()-]{7,24}$/.test(data.site.contact.phone))err('site.contact.phone','رقم هاتف صالح مطلوب');
 if(data.site.contact?.email && !/^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/.test(data.site.contact.email))err('site.contact.email','بريد إلكتروني صالح مطلوب');
 if(typeof data.person.commonName!=='string'||!data.person.commonName.trim())err('person.commonName','الاسم مطلوب');
 if(typeof data.site.title!=='string'||!data.site.title.trim())err('site.title','العنوان مطلوب');
 return errors;
}
export function changed(base,draft){return KEYS.filter(k=>canonical(base[k])!==canonical(draft[k]));}
export function patch(base,draft){return {version:1,changes:Object.fromEntries(changed(base,draft).map(k=>[k,{before:base[k],after:draft[k]}]))}}
export function applyPatch(base,bundle){
 if(!bundle||bundle.version!==1||!bundle.changes||typeof bundle.changes!=='object'||Array.isArray(bundle.changes))throw Error('صيغة التعديل غير معروفة');
 const next=clone(base);for(const [k,row] of Object.entries(bundle.changes)){if(!KEYS.includes(k)||!row||!Object.hasOwn(row,'before')||!Object.hasOwn(row,'after'))throw Error('قسم أو تعديل غير صالح');if(canonical(base[k])!==canonical(row.before))throw Error('تعارض نسخة: '+k);next[k]=clone(row.after)}
 const errors=validate(next,base);if(errors.length)throw Error(errors.join('\n'));return next;
}
export function blank(x,key=''){if(Array.isArray(x))return [];if(x===null)return null;if(typeof x==='object')return Object.fromEntries(Object.entries(x).map(([k,v])=>[k,blank(v,k)]));if(typeof x==='boolean')return false;if(typeof x==='number')return 0;if(key==='id')return 'item-'+crypto.randomUUID().slice(0,12);return ''}
