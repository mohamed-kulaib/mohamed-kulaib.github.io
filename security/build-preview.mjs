import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const dist=path.join(root,'dist'),out=path.join(root,'security-dist'),admin=path.join(out,'admin');
const publicRoot='https://mohamed-kulaib.github.io';
await fs.rm(out,{recursive:true,force:true});await fs.mkdir(out,{recursive:true});
await fs.cp(path.join(dist,'admin'),admin,{recursive:true});await fs.cp(path.join(dist,'images'),path.join(out,'images'),{recursive:true});
// Don't cache protected assets on the device via the old service worker.
for(const file of ['sw.js','manifest.webmanifest','publish.mjs'])await fs.rm(path.join(admin,file),{force:true});
const exact=(s,old,next)=>{if(!s.includes(old))throw Error('Expected editor source changed; review before building: '+old.slice(0,70));return s.replace(old,next)};
let js=await fs.readFile(path.join(admin,'editor.mjs'),'utf8');
js=exact(js,"import {publish,deployState,uploadImage,readHead,listVersions,readSnapshot} from './publish.mjs';","import {publish,deployState,uploadImage,readHead,listVersions,readSnapshot,session,content} from './publish.mjs';");
js=exact(js,"const vault=keyVault();try{localStorage.removeItem(LEGACY_KEY)}catch{}","let role='';const vault={get:()=>['admin','editor'].includes(role),clear:()=>{role=''}};try{localStorage.removeItem(LEGACY_KEY)}catch{}");
js=exact(js,"window.addEventListener('pagehide',()=>vault.clear());","window.addEventListener('pagehide',()=>vault.clear());");
js=exact(js,"if(!token){pendingPublish=false;$('keyDialog').showModal();return}","if(!token){alert('ليس لك صلاحية التحرير.');return}");
js=exact(js,"if(!confirm('رفع الصورة إلى الموقع؟ تأكد أن من حقك نشرها.'))return;","if(!confirm('إضافة الصورة إلى المسودة؟ ستُرسل للمراجعة مع التعديلات.'))return;");
js=exact(js,"$('status').textContent='اترفعت الصورة. راجع التعديلات ثم انشر.';","$('status').textContent='أضيفت الصورة للمسودة. لا تغلق الصفحة قبل إرسال طلب المراجعة.';");
js=exact(js,"$('viewPage').href=PAGE_OF[section]","$('viewPage').href='"+publicRoot+"'+PAGE_OF[section]");
const a=js.indexOf('async function send(){'),b=js.indexOf('async function liveContent()',a);
if(a<0||b<0)throw Error('send handler not found');
js=js.slice(0,a)+`async function send(){
 if(sending||!vault.get())return;
 if(!confirm('إرسال التعديلات إلى طلب مراجعة؟ لن يتم النشر قبل اعتمادها.'))return;
 sending=true;$('publish').disabled=true;
 try{const pr=await publish(base,clone(draft));$('publication').hidden=false;$('publicationText').textContent='تم إنشاء طلب مراجعة رقم '+pr.number+' — لا يزال الموقع على نسخته السابقة.';const link=$('publicationLink');link.href=pr.url;link.textContent='فتح طلب المراجعة';$('refreshPublication').hidden=true;save();$('publication').hidden=false;alert('تم إرسال طلب المراجعة. لا يعتبر ذلك نشرًا.');}
 catch(e){alert(e.message)}finally{sending=false;$('publish').disabled=false;$('reviewDialog').close()}
}
`+js.slice(b);
js=exact(js,"const r=await fetch('./content.json',{cache:'no-store'});if(!r.ok)throw Error('فشل تحميل المحتوى');base=await r.json()","base=await content()");
js=exact(js,"$('lockKey').addEventListener('click',()=>{vault.clear();alert('تم قفل مفتاح النشر.')});","$('lockKey').addEventListener('click',()=>{vault.clear();fetch('/logout',{method:'POST'}).then(r=>{if(!r.ok)throw Error('logout failed');return r.json()}).then(r=>location.href=r.location).catch(()=>alert('تعذر تسجيل الخروج. حاول مرة أخرى.'))});");
const removeFrom=js.indexOf("$('keyClose').addEventListener"),removeTo=js.indexOf("$('qrOpen').addEventListener",removeFrom);
if(removeFrom<0||removeTo<0)throw Error('legacy key handlers not found');
js=js.slice(0,removeFrom)+js.slice(removeTo);
js=exact(js,"$('forget').hidden=!vault.get();","$('forget').hidden=true;");
js=exact(js,"start();","session().then(s=>{role=s.role;if(!vault.get()){document.body.replaceChildren(el('p','هذه الجلسة لا تملك صلاحية التحرير.'));return}return start()}).catch(()=>{document.body.replaceChildren(el('p','تعذر إثبات الجلسة. أعد تسجيل الدخول.'))});");
js=exact(js,"if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js',{scope:'./'}).catch(()=>{});","// private assets are never service-worker cached.");
await fs.writeFile(path.join(admin,'editor.mjs'),js);
await fs.copyFile(path.join(root,'security','secure-publish.mjs'),path.join(admin,'publish.mjs'));
let html=await fs.readFile(path.join(admin,'index.html'),'utf8');
html=html.replace(/<link rel="manifest"[^>]*>/g,'').replace(/<dialog id="keyDialog">[\s\S]*?<\/dialog>/,'').replace(/<button id="forget" hidden>[^<]*<\/button>/,'<span id="forget" hidden></span>').replace('قفل مفتاح النشر','تسجيل الخروج').replace('نشر على الموقع','إرسال للمراجعة').replace(/«نشر على الموقع»[^<]*/,'التعديلات لا تنشر قبل مراجعة طلب الدمج واعتماده.').replace('href="/" class="site-link"','href="'+publicRoot+'/" class="site-link"');
html=html.replace('id="analyticsLink">الإحصائيات</a>','id="analyticsLink">الإحصائيات</a><a href="./complaints.html" class="site-link">أرقام الشكاوى</a><a href="./security.html" class="site-link">الأمان</a>');
await fs.writeFile(path.join(admin,'index.html'),html);
let analytics=await fs.readFile(path.join(admin,'analytics-core.mjs'),'utf8');
analytics=analytics.replace(/export const endpoint=.*?;/,"export const endpoint='/api/stats';");
const start=analytics.indexOf('export async function fetchVisits('),end=analytics.indexOf('function csvRows(',start);
if(start<0||end<0)throw Error('analytics loader not found');
analytics=analytics.slice(0,start)+"export async function fetchVisits(_code,fetcher=fetch,signal){const r=await fetcher(endpoint,{cache:'no-store',credentials:'same-origin',signal});if(!r.ok)throw Error('غير مصرح أو لم يتم إعداد الإحصائيات');return visitCounts(await r.json())}\n"+analytics.slice(end);
await fs.writeFile(path.join(admin,'analytics-core.mjs'),analytics);
let statsHtml=await fs.readFile(path.join(admin,'analytics.html'),'utf8');
statsHtml=statsHtml.replace(/<label for="stats-code">[^<]*<\/label>/,'<p>يتم تحميل إحصائيات المكتب تلقائيًا بعد التحقق من صلاحية الجلسة.</p>').replace(/<input id="stats-code"[^>]*>/,'<input id="stats-code" type="hidden">');
statsHtml=statsHtml.replace('الكود لا يُحفظ؛','السجل متاح للمصرح لهم فقط؛').replace('لوحة التحكم</a>','لوحة التحكم</a><a href="./complaints.html" class="site-link">أرقام الشكاوى</a><a href="./security.html" class="site-link">الأمان</a>');
await fs.writeFile(path.join(admin,'analytics.html'),statsHtml);
const analyticsClient=await fs.readFile(path.join(admin,'analytics.mjs'),'utf8');
await fs.writeFile(path.join(admin,'analytics.mjs'),analyticsClient.replace('راجع الكود والاتصال.','راجع صلاحية الجلسة والاتصال.')+"\n$('stats-form').requestSubmit();\n");
await fs.cp(path.join(root,'security','ui'),admin,{recursive:true});
console.log('Protected preview generated; no public deployment performed.');
