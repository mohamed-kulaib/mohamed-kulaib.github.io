import {KEYS,META,clone,canonical,changed,patch,applyPatch,validate,blank} from './core.mjs';
import {publish,deployState,uploadImage,readHead,listVersions,readSnapshot} from './publish.mjs';
import {mediaLink} from './media-links.mjs';
import {JOURNAL,LEGACY_KEY,makeJob,readJob,writeJob,matches,rebase,keyVault} from './lifecycle.mjs';
const vault=keyVault();try{localStorage.removeItem(LEGACY_KEY)}catch{}
window.addEventListener('pagehide',()=>vault.clear());
let job=null,staged=false,checking=false,sending=false,timer,lastPublished=0;
const $=id=>document.getElementById(id), storeKey='kulaib-cms-local-v1';
const labels={appearance:'الهوية والصورة ومشاركة الرابط',portrait:'الصورة الشخصية',parliamentLogo:'شعار مجلس النواب',partyLogo:'شعار الحزب',ogImage:'صورة مشاركة الرابط',ogTitle:'عنوان مشاركة الرابط',ogDescription:'وصف مشاركة الرابط',navigation:'قائمة التنقل',homeSections:'ترتيب أقسام الرئيسية',enabled:'ظاهر',href:'المسار',title:'العنوان',commonName:'الاسم المتداول',fullName:'الاسم الكامل',description:'الوصف',summary:'ملخص',caption:'وصف الصورة',role:'الصفة',party:'الحزب',district:'الدائرة',governorate:'المحافظة',date:'التاريخ',type:'النوع',category:'التصنيف',sourceId:'معرّف المصدر',url:'الرابط',urlLabel:'نص الرابط',image:'مسار الصورة',status:'الحالة',statusLabel:'وصف الحالة',featured:'عنصر مميز',note:'ملاحظات',text:'النص',id:'المعرّف',extracted:'المعلومات المستخرجة',verifiedDate:'تاريخ التحقق',verifiedAt:'تاريخ التحقق',publishedDate:'تاريخ النشر',publisher:'الناشر',reliability:'الموثوقية',altNames:'الأسماء البديلة',committees:'اللجان',gaps:'بيانات غير مكتملة',partyRoles:'المسؤوليات',action:'نوع الرابط',form:'نموذج',contact:'التواصل',address:'عنوان المقر',mapsUrl:'رابط خرائط Google',hours:'مواعيد العمل',phone:'رقم الهاتف المنشور',email:'البريد الإلكتروني المنشور',facebook:'فيسبوك',subtitle:'عنوان فرعي',lastUpdated:'آخر تحديث',statusNote:'تنبيه حالة الموقع',label:'التسمية',dateLabel:'التاريخ المعروض',publishedLabel:'تاريخ النشر المعروض'};
const STATUS={news:[['verified','مُتحقَّق'],['partial','مُتحقَّق جزئيًا']],services:[['available','متاح'],['partial','متاح جزئيًا'],['review','قيد المراجعة'],['pending','غير متاح: لا يظهر في الموقع']]};
Object.assign(labels,{sourceId:'المصدر',electionNote:'بيان الانتخاب',election:'الانتخابات',membershipType:'نوع العضوية',gender:'النوع',name:'الاسم',notes:'ملاحظات',org:'الجهة',developer:'المطوّر',developerLine:'سطر التطوير',beta:'وضع النسخة التجريبية'});
let base,draft,section='person',history=[],storageError=false,textIndex=[],textPage,pendingPublish=false;
const previews=new Map();
const ORDER=['news','gallery','videos','texts','person','services','interventions','timeline','site','sources','updates'];
const ICONS={news:'📰',gallery:'🖼️',videos:'🎬',texts:'✏️',person:'👤',services:'🧭',interventions:'🏛️',timeline:'🗓️',site:'⚙️',sources:'🔗',updates:'🕘'};
const PAGE_OF={news:'/media/',gallery:'/media/',videos:'/media/',texts:'/',person:'/sira/',services:'/services/',interventions:'/work/',timeline:'/sira/',site:'/',sources:'/sources/',updates:'/sources/'};
let openItem=null;
function newsState(item){const live=base.news.find(x=>x.id===item.id);if(job&&job.sent.news.some(x=>x.id===item.id&&canonical(x)===canonical(item))&&canonical(live)!==canonical(item))return ['⏳ بانتظار تأكيد النشر','wait'];if(!live||canonical(live)!==canonical(item))return ['● لسه ما اتنشرش','todo'];return ['✓ على الموقع','ok']}
const PAGE_NAMES={'/':'الرئيسية','/sira/':'السيرة','/work/':'العمل النيابي','/media/':'المركز الإعلامي','/services/':'دليل الخدمات','/guide/':'الدليل','/party/':'الحزب','/contact/':'التواصل','/sources/':'المصادر','/privacy/':'الخصوصية','/terms/':'الشروط','/ip/':'الملكية الفكرية','/licensing/':'التراخيص','/accessibility/':'إمكانية الوصول','/404.html':'صفحة الخطأ'};
const el=(tag,text='',cls='')=>{const a=document.createElement(tag);if(text)a.textContent=text;if(cls)a.className=cls;return a};
const btn=(text,fn,cls='')=>{let a=el('button',text,cls);a.type='button';a.addEventListener('click',fn);return a};
function save(){try{localStorage.setItem(storeKey,JSON.stringify({base,draft,staged}));storageError=false}catch{storageError=true}status()}
function status(){if(!base)return;const count=changed(base,draft).length;
 $('status').textContent=storageError?'تعذر الحفظ المحلي — حمّل نسخة الآن':job?'طلب نشر محفوظ — تابع حالته':count?'● '+count+' أقسام متعدلة — لسه ما اتنشرش':staged?'نسخة مستعادة للمراجعة':lastPublished?'آخر نشر مؤكد: '+new Date(lastPublished).toLocaleString('ar-EG'):'لا توجد تعديلات محلية';
 document.body.classList.toggle('dirty',Boolean(count));$('undo').disabled=!history.length;$('review').disabled=!count||Boolean(job)||sending;$('reset').disabled=canonical(base[section])===canonical(draft[section]);
 $('publication').hidden=!job;$('versions').disabled=sending||Boolean(job&&job.state!=='failed');$('refreshPublication').disabled=checking||sending;
 if(job){$('publicationText').textContent=({prepared:'جاري التحقق من إرسال التعديلات',submitted:'تم إرسال التعديلات — جاري البناء',running:'جاري بناء الموقع أو انتظار ظهوره',unknown:'لم يتم تأكيد النشر بعد — تحقق مرة أخرى',failed:'لم يكتمل النشر. راجع سجل الإصدارات أو تحقق مرة أخرى'})[job.state]||'جاري التحقق';$('publicationLink').href='https://github.com/mohamed-kulaib/mohamed-kulaib.github.io/commit/'+job.sha;}
}
function modify(fn,redraw=true){history.push(clone(draft));if(history.length>40)history.shift();fn();save();if(redraw)render();else if(!['texts','videos','gallery'].includes(section))preview()}
function download(name,value){const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)+'\n'],{type:'application/json'}));const a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function setPath(path,value){let p=draft;for(const k of path.slice(0,-1))p=p[k];p[path.at(-1)]=value}
function getPath(obj,path){return path.reduce((x,k)=>x?.[k],obj)}
function protectedField(path){return path[0]==='site'&&['url','beta','org'].includes(path[1])||path[0]==='services'&&path.at(-1)==='form'||path[0]==='site'&&['navigation','homeSections'].includes(path[1])&&['id','href'].includes(path.at(-1))}
const IMAGE_KEYS=['image','portrait','ogImage','parliamentLogo','partyLogo'];
function uploader(path){
 const box=el('div','','upload'),current=getPath(draft,path),file=el('input');file.type='file';file.accept='image/jpeg,image/png,image/webp';file.hidden=true;
 if(current){const img=el('img');img.src=previews.get(current)??current;img.alt='';box.append(img)}
 const pick=btn('📷 رفع صورة من الموبايل',()=>file.click());box.append(pick,file);
 file.addEventListener('change',async()=>{
  const picked=file.files[0];if(!picked)return;
  if(job||sending){alert('انتظر تأكيد النشر الحالي أولًا.');return}const token=vault.get();if(!token){pendingPublish=false;$('keyDialog').showModal();return}
  if(!confirm('رفع الصورة إلى الموقع؟ تأكد أن من حقك نشرها.'))return;
  pick.disabled=true;$('status').textContent='جارٍ رفع الصورة…';
  try{
   const type=path.at(-1)==='ogImage'?'image/jpeg':'image/webp';const {blob,url}=await shrink(picked,type);
   const ext=blob.type==='image/webp'?'webp':blob.type==='image/png'?'png':'jpg';
   const saved=await uploadImage('up-'+Date.now()+'.'+ext,url.split(',')[1],token);
   previews.set(saved,url);modify(()=>setPath(path,saved));$('status').textContent='اترفعت الصورة. راجع التعديلات ثم انشر.';
  }catch(e){if(e.status===401)vault.clear();pick.disabled=false;$('status').textContent=e.message;alert(e.message)}
 });
 return box;
}
async function shrink(file,type){
 const bitmap=await createImageBitmap(file,{imageOrientation:'from-image'}),scale=Math.min(1,1600/Math.max(bitmap.width,bitmap.height));
 const c=el('canvas');c.width=Math.round(bitmap.width*scale);c.height=Math.round(bitmap.height*scale);
 const ctx=c.getContext('2d');if(type==='image/jpeg'){ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height)}ctx.drawImage(bitmap,0,0,c.width,c.height);
 const blob=await new Promise(ok=>c.toBlob(ok,type,.85));
 const url=await new Promise(ok=>{const r=new FileReader();r.onload=()=>ok(r.result);r.readAsDataURL(blob)});
 return {blob,url};
}
function renderTexts(f){
 const intro=el('p','كل النصوص الثابتة في الصفحات. اكتب النص الجديد تحت الأصلي، واتركه فارغًا للرجوع للأصلي. التعديل يطبق على كل مكان يظهر فيه النص نفسه.','muted');
 const page=el('select');page.setAttribute('aria-label','الصفحة');for(const p of textIndex)page.append(new Option(PAGE_NAMES[p.page]??p.page,p.page));page.value=textPage??textIndex[0]?.page??'';
 const search=el('input');search.type='search';search.placeholder='ابحث في نصوص الصفحة';search.setAttribute('aria-label','بحث');
 const list=el('div');
 const fill=()=>{textPage=page.value;list.replaceChildren();const q=search.value.trim();
  for(const original of textIndex.find(p=>p.page===page.value)?.texts??[]){
   const row=draft.texts.find(r=>r.title===original);if(q&&!original.includes(q)&&!row?.text.includes(q))continue;
   const wrap=el('div','','field'),label=el('label',original),input=el('textarea');input.value=row?.text??'';input.placeholder='النص الجديد';input.setAttribute('aria-label',original);
   input.addEventListener('change',()=>modify(()=>{const v=input.value.trim(),i=draft.texts.findIndex(r=>r.title===original);if(!v){if(i>=0)draft.texts.splice(i,1)}else if(i>=0)draft.texts[i].text=v;else draft.texts.push({id:'t-'+crypto.randomUUID().slice(0,12),title:original,text:v})},false));
   wrap.append(label,input);list.append(wrap)}
  if(!list.children.length)list.append(el('p',textIndex.length?'لا توجد نتائج':'قائمة النصوص تظهر بعد بناء الموقع. أعد تحميل الصفحة وأنت متصل.','muted'));
 };
 page.addEventListener('change',fill);search.addEventListener('input',fill);f.append(intro,page,search,list);fill();
}
function changes(before,after,label,out){
 if(canonical(before??null)===canonical(after??null))return;
 if(before&&after&&typeof before==='object'&&typeof after==='object'){
  if(Array.isArray(after)){const key=x=>x?.id??canonical(x);const old=new Map(before.map(x=>[key(x),x]));
   for(const x of after){const o=old.get(key(x)),name=x?.title??x?.caption??x?.label??x?.name??'عنصر';if(!o)out.push(['إضافة',name+(x?.text?' ← '+x.text:'')]);else{changes(o,x,name,out);old.delete(key(x))}}
   for(const o of old.values())out.push(['حذف',o?.title??o?.caption??o?.label??o?.name??'عنصر']);
   if(!out.length)out.push(['ترتيب','تغير ترتيب العناصر']);return}
  for(const k of new Set([...Object.keys(before),...Object.keys(after)]))changes(before[k],after[k],label+' › '+(labels[k]??k),out);return}
 out.push([label,(before===''||before==null?'(فارغ)':before)+' ← '+(after===''||after==null?'(فارغ)':after)]);
}
function mediaPreview(link,title){
 const box=el('div','','media-preview'),img=el('img','','thumb'),note=el('p','','muted');
 img.alt=title;img.loading='lazy';img.referrerPolicy='no-referrer';img.src=link.thumbnail;
 img.addEventListener('error',()=>{img.hidden=true;note.textContent='المعاينة المصغرة غير متاحة. افتح المصدر للتحقق من المشاركة.'});
 const open=el('a','فتح المصدر ↗');open.href=link.url;open.target='_blank';open.rel='noopener noreferrer';
 const play=btn(section==='videos'?'اختبار تشغيل الفيديو':'تكبير الصورة',()=>{const iframe=el('iframe');iframe.src=link.preview;iframe.title=title;iframe.allow='autoplay; encrypted-media; fullscreen; picture-in-picture';iframe.allowFullscreen=true;iframe.referrerPolicy='strict-origin-when-cross-origin';img.replaceWith(iframe);play.disabled=true});
 box.append(img,note,play,open);return box;
}
function renderMedia(f){
 const type=section,isVideo=type==='videos',titleKey=isVideo?'title':'caption',rows=draft[type];
 const panel=el('section','','group media-panel'),msg=el('p','','muted');msg.setAttribute('role','status');
 panel.append(el('h2',isVideo?'إضافة فيديو بالرابط':'إضافة صورة بالرابط'),el('p',isVideo?'الصق رابط فيديو Google Drive أو YouTube.':'الصق رابط صورة منفردة من Google Drive.','muted'));
 const create=(id,label,kind='text',value='')=>{const wrap=el('div','','field'),l=el('label',label),a=el('input');a.id=id;l.htmlFor=id;a.type=kind;a.value=value;wrap.append(l,a);panel.append(wrap);return a};
 const url=create('media-url','رابط الوسيط','url');url.dir='ltr';url.placeholder=isVideo?'https://youtu.be/… أو https://drive.google.com/file/d/…':'https://drive.google.com/file/d/…';
 const title=create('media-title','العنوان (مطلوب)'),desc=create('media-description','الوصف'),category=create('media-category','التصنيف','text',isVideo?'فيديو':'فعاليات'),date=create('media-date','التاريخ','date',new Date().toLocaleDateString('en-CA'));
 const previewBox=el('div');const actions=el('div','','row-actions');
 const get=()=>{const link=mediaLink(url.value,type);if(!link){msg.textContent='رابط غير صالح. اختر ملفًا منفردًا، وليس مجلدًا.';return null}msg.textContent='الرابط صالح من حيث الصيغة. تحقق من فتحه دون تسجيل الدخول.';return link};
 actions.append(btn('معاينة الرابط',()=>{const link=get();previewBox.replaceChildren();if(link)previewBox.append(mediaPreview(link,title.value||'معاينة'))}),btn('إضافة للمسودة',()=>{const link=get();if(!link)return;if(!title.value.trim()){msg.textContent='اكتب العنوان أولًا.';return}if(rows.some(r=>mediaLink(r.url,type)?.key===link.key)){msg.textContent='هذا الرابط مكرر في المسودة.';return}modify(()=>draft[type].unshift({id:'item-'+crypto.randomUUID().slice(0,12),[titleKey]:title.value.trim(),description:desc.value.trim(),category:category.value.trim(),date:date.value||null,status:'published',url:link.url,...(!isVideo?{image:''}:{})}))},'primary'));
 panel.append(actions,msg,previewBox,el('p','لا توجد مزامنة تلقائية. شارك الملف المسموح بنشره فقط مع أي شخص لديه الرابط. الإخفاء من العرض ليس حماية للملف.','muted'));f.append(panel);
 if(!rows.length)f.append(el('p','لا توجد وسائط مضافة بعد.','muted'));
 rows.forEach((row,i)=>{
  const card=el('div','','group media');card.append(el('h3',row[titleKey]||'عنصر جديد'));
  const input=(key,label,kind='text')=>{const wrap=el('div','','field'),id='f-'+type+'-'+i+'-'+key,l=el('label',label),a=el('input');l.htmlFor=id;a.id=id;a.type=kind;a.value=row[key]??'';if(key==='url')a.dir='ltr';a.addEventListener('change',()=>modify(()=>draft[type][i][key]=key==='date'?a.value||null:a.value.trim(),key==='url'));wrap.append(l,a);card.append(wrap)};
  input('url','رابط الوسيط','url');const link=mediaLink(row.url,type);if(link)card.append(mediaPreview(link,row[titleKey]||'معاينة'));else if(row.url)card.append(el('p','راجع الرابط قبل النشر.','error'));
  input(titleKey,'العنوان');input('description','الوصف');input('category','التصنيف');input('date','التاريخ','date');
  if(!isVideo){input('image','مسار صورة محلية');card.append(uploader([type,i,'image']))}
  const state=el('p',row.status==='hidden'?'مخفي من الموقع':'ظاهر عند النشر','muted');card.append(state);
  const a=el('div','','row-actions');const move=(d,label,name)=>{const b=btn(label,()=>modify(()=>{const v=draft[type];[v[i],v[i+d]]=[v[i+d],v[i]]}));b.disabled=i+d<0||i+d>=rows.length;b.setAttribute('aria-label',name);a.append(b)};
  move(-1,'↑','تحريك لأعلى');move(1,'↓','تحريك لأسفل');
  a.append(btn(row.status==='hidden'?'إظهار':'إخفاء',()=>modify(()=>draft[type][i].status=row.status==='hidden'?'published':'hidden')),btn('حذف',()=>{if(confirm('حذف العنصر من الموقع؟ لن يتم حذف الملف الأصلي.'))modify(()=>draft[type].splice(i,1))},'danger'));card.append(a);f.append(card);
 });
}
function field(value,path,label,parent){
 const key=path.at(-1),disabled=protectedField(path);
 if(Array.isArray(value)||value&&typeof value==='object'){
  const group=el('details','','group');group.open=path.length<2||path.join('.')===openItem;group.addEventListener('toggle',()=>{if(path.length>=2){if(group.open)openItem=path.join('.');else if(openItem===path.join('.'))openItem=null}});group.append(el('summary',label+(Array.isArray(value)?' ('+value.length+')':'')));
  if(path.length===2&&path[0]==='news'){const [text,cls]=newsState(value);group.querySelector('summary').append(el('span',text,'state '+cls))}
  const body=el('div');group.append(body);
  if(Array.isArray(value)){
   value.forEach((item,i)=>{let block=el('div','','group');let title=typeof item==='object'&&item?item.title||item.caption||item.name||item.label||'عنصر جديد':'عنصر '+(i+1);field(item,[...path,i],title,block);if(!disabled){const a=el('div','','row-actions');let up=btn('↑',()=>modify(()=>{const v=getPath(draft,path);[v[i-1],v[i]]=[v[i],v[i-1]]}));up.disabled=i===0;up.setAttribute('aria-label','تحريك العنصر لأعلى');let down=btn('↓',()=>modify(()=>{const v=getPath(draft,path);[v[i],v[i+1]]=[v[i+1],v[i]]}));down.disabled=i===value.length-1;down.setAttribute('aria-label','تحريك العنصر لأسفل');a.append(up,down);if(!(path[0]==='site'&&['navigation','homeSections'].includes(path[1])))a.append(btn('حذف من المسودة',()=>{if(confirm('حذف هذا العنصر من المسودة؟ يمكن التراجع.'))modify(()=>getPath(draft,path).splice(i,1))},'danger'));block.append(a)}body.append(block)});
   if(!disabled&&!(path[0]==='site'&&['navigation','homeSections'].includes(path[1]))){const original=getPath(base,path);const template=value[0]??original?.[0]??(path[0]==='gallery'?{id:'',caption:'',image:''}:path[0]==='videos'?{id:'',title:'',url:''}:'');body[path[0]==='news'&&path.length===1?'prepend':'append'](btn(path[0]==='news'&&path.length===1?'+ إضافة خبر':'+ إضافة عنصر',()=>modify(()=>{let item=blank(template);if(path[0]==='services'&&path.length===1){item.action='none';item.status='pending';item.form=false;item.url=null}if(path[0]==='gallery'&&path.length===1)item.image='';if(path[0]==='news'&&path.length===1){const now=new Date();item.date=now.toLocaleDateString('en-CA');item.dateLabel=now.toLocaleDateString('ar-EG-u-nu-latn',{day:'numeric',month:'long',year:'numeric'});item.category='أخبار';item.status='partial'}if(item&&typeof item==='object'&&Object.hasOwn(item,'id')&&!item.id)item.id='item-'+crypto.randomUUID().slice(0,12);const list=getPath(draft,path),top=path[0]==='news'&&path.length===1;openItem=[...path,top?0:list.length].join('.');top?list.unshift(item):list.push(item)}),'add'))}
  }else for(const [k,v] of Object.entries(value))field(v,[...path,k],labels[k]??k,body);
  parent.append(group);return;
 }
 if(key==='id')return;
 const wrap=el('div','','field'),id='f-'+path.join('-'),l=el('label',key==='url'&&['videos','gallery'].includes(path[0])?'رابط الوسيط':label);l.htmlFor=id;let input;
 if(key==='sourceId'){input=el('select');input.append(new Option('اختر مصدرًا',''));for(const s of draft.sources){input.append(new Option(s.title,s.id))}if(value&&!draft.sources.some(s=>s.id===value))input.append(new Option(value,value));input.value=value??''}
 else if(key==='action'){input=el('select');for(const [k,n] of [['none','غير متاح'],['internal','داخل الموقع'],['external','رابط خارجي']])input.append(new Option(n,k));input.value=value}
 else if(key==='status'&&STATUS[path[0]]){input=el('select');const options=STATUS[path[0]];for(const [k,n] of options)input.append(new Option(n,k));if(value&&!options.some(o=>o[0]===value))input.append(new Option(value,value));input.value=value??''}
 else if(typeof value==='boolean'){input=el('input');input.type='checkbox';input.checked=value}
 else if(typeof value==='number'){input=el('input');input.type='number';input.value=value}
 else {input=el(typeof value==='string'&&value.length>85||['text','summary','description','note','notes','caption'].includes(key)?'textarea':'input');input.value=value??''}
 input.id=id;input.disabled=disabled;input.addEventListener('change',()=>modify(()=>setPath(path,typeof value==='boolean'?input.checked:typeof value==='number'?Number(input.value):value===null&&!input.value.trim()?null:input.value),false));wrap.append(l,input);if(!disabled&&IMAGE_KEYS.includes(key))wrap.append(uploader(path));parent.append(wrap)
}
function render(){
 $('sectionTitle').textContent=META[section];$('viewPage').href=PAGE_OF[section];for(const b of $('nav').children)b.classList.toggle('active',b.dataset.section===section);
 const f=$('fields');f.replaceChildren();if(section==='texts'){renderTexts(f);status();$('preview').hidden=true;return}if(section==='videos'||section==='gallery'){renderMedia(f);status();$('preview').hidden=true;return}field(draft[section],[section],META[section],f);
 status();preview();
}
function preview(){$('preview').hidden=true}
function review(){
 const p=$('reviewBody');p.replaceChildren();const errors=validate(draft,base);const keys=changed(base,draft);
 if(errors.length)p.append(el('p',errors.join('\n'),'error'));else p.append(el('p','تم فحص البنية والروابط والمصادر. تأكد من صحة المعلومات والحقوق قبل رفع المحتوى.'));
 for(const k of keys){const d=el('details','','group');d.open=true;d.append(el('summary',META[k]));const out=[];changes(base[k],draft[k],META[k],out);for(const [name,text] of out.slice(0,60)){const item=el('div','','preview-card');item.append(el('h3',name),el('p',text));d.append(item)}p.append(d)}
 $('publish').disabled=$('downloadPatch').disabled=Boolean(errors.length)||!keys.length||Boolean(job)||sending;$('forget').hidden=!vault.get();$('reviewDialog').showModal()
}
async function send(){
 if(job||sending)return;
 try{if(readJob(localStorage)){alert('يوجد طلب نشر محفوظ. أعد فتح اللوحة لمتابعته.');return}}catch(e){alert(e.message);return}
 const token=vault.get();
 if(!token){pendingPublish=true;$('reviewDialog').close();$('keyDialog').showModal();return}
 if(!confirm('نشر التعديلات على الموقع الآن؟ ستظهر للجميع.'))return;
 sending=true;$('publish').disabled=true;
 const sent=clone(draft);
 try{
  await publish(base,sent,token,fetch,(sha,parent)=>{
   const next=makeJob(sha,parent,base,sent);writeJob(localStorage,next);job=next;status();
  });
  job.state='submitted';writeJob(localStorage,job);history=[];save();
 }catch(e){
  if(e.status===401||e.status===403)vault.clear();
  if(job){job.state='unknown';try{writeJob(localStorage,job)}catch{}}
  alert(e.message);
 }finally{sending=false;$('reviewDialog').close();status();if(job)watch()}
}
async function liveContent(){const r=await fetch('./content.json?check='+Date.now(),{cache:'no-store'});if(!r.ok)throw Error('تعذر قراءة الموقع');return r.json()}
async function watch(manual=false){
 clearTimeout(timer);if(!job||checking||sending)return;checking=true;status();
 try{
  const state=await deployState(job.sha).catch(()=> 'unknown');
  if(state==='done'||state==='failed'){
   const live=await liveContent().catch(()=>null);
   if(live&&matches(job,live)){
    const next=rebase(job,draft,live);
    if(next.conflicts.length){localStorage.setItem(storeKey+'-old',JSON.stringify({base,draft,staged}));download('cms-conflicting-draft.json',{version:1,base,draft});alert('تم حفظ تعديلاتك المتعارضة في نسخة احتياطية.')}
    localStorage.setItem(storeKey,JSON.stringify({base:live,draft:next.draft,staged:false}));
    lastPublished=Date.now();localStorage.setItem(storeKey+'-published',String(lastPublished));localStorage.removeItem(JOURNAL);base=live;draft=next.draft;job=null;staged=false;history=[];render();$('status').textContent='تم التأكد من نشر التعديلات ✓';
   }else job.state=state==='failed'?'failed':'unknown';
  }
  else if(job.state==='prepared'||job.state==='unknown'){
   const head=await readHead(vault.get()).catch(()=>null);
   if(head===job.parent&&Date.now()-job.created>120000&&manual===true){
    if(confirm('لم يصل طلب النشر إلى الفرع الرئيسي. الاحتفاظ بالمسودة وإعادة إتاحة النشر؟')){localStorage.removeItem(JOURNAL);job=null;save();}
    else job.state='unknown';
   }else job.state=state;
  }else job.state=state;
  if(job)writeJob(localStorage,job);
 }catch{if(job)job.state='unknown'}
 finally{checking=false;status();if(job&&job.state!=='failed')timer=setTimeout(watch,Date.now()-job.created>120000?60000:20000)}
}
async function versions(){
 const box=$('versionList');box.replaceChildren(el('p','جاري تحميل سجل المحتوى…'));$('versionsDialog').showModal();
 try{
  const items=await listVersions(vault.get());box.replaceChildren();
  for(const v of items){
   const card=el('div','','preview-card');card.append(el('h3',new Date(v.date).toLocaleString('ar-EG')),el('p',v.message));
   card.append(btn('استعادة للمسودة',async()=>{
    if(sending||checking||job&&job.state!=='failed')return;
    if(!confirm('استعادة محتوى هذا الإصدار إلى مسودة جديدة؟ لن يتغير الموقع إلا بعد المراجعة والنشر. سيُحفظ العمل الحالي في نسخة احتياطية.'))return;
    try{
     const token=vault.get(),head=await readHead(token);
     const [current,old]=await Promise.all([readSnapshot(head,token),readSnapshot(v.sha,token)]);
     const errors=validate(old,current);if(errors.length)throw Error(errors.join('\n'));
     localStorage.setItem(storeKey+'-old',JSON.stringify({version:1,base,draft}));
     download('cms-before-restore.json',{version:1,base,draft});
     localStorage.setItem(storeKey,JSON.stringify({base:current,draft:old,staged:true}));
     localStorage.removeItem(JOURNAL);job=null;staged=true;base=current;draft=old;history=[];clearTimeout(timer);$('versionsDialog').close();render();
    }catch(e){alert(e.message)}
   }));box.append(card)
  }
 }catch(e){box.replaceChildren(el('p',e.message,'error'))}
}
$('versions').addEventListener('click',versions);$('closeVersions').addEventListener('click',()=>$('versionsDialog').close());
$('refreshPublication').addEventListener('click',()=>watch(true));
$('lockKey').addEventListener('click',()=>{vault.clear();alert('تم قفل مفتاح النشر.')});
$('sectionTitle').textContent='جاري تحميل البيانات';
async function start(){try{try{const r=await fetch('./content.json',{cache:'no-store'});if(!r.ok)throw Error('فشل تحميل المحتوى');base=await r.json()}catch{const local=JSON.parse(localStorage.getItem(storeKey)||'null');if(!local?.base)throw Error('لا توجد نسخة محلية؛ اتصل بالإنترنت أولًا');base=local.base}draft=clone(base);let dropped=false;job=readJob(localStorage);lastPublished=Number(localStorage.getItem(storeKey+'-published'))||0;
 try{const stored=JSON.parse(localStorage.getItem(storeKey)||'null');if(stored?.draft&&stored.base){
  if(job||stored.staged){base=stored.base;draft=stored.draft;staged=Boolean(stored.staged)}else{
  // المسودة القديمة لا تمنع فتح اللوحة: نحتفظ بالأقسام التي لم تتغير في الموقع.
  for(const k of KEYS){if(canonical(stored.draft[k]??null)===canonical(stored.base[k]??null))continue;if(canonical(stored.base[k]??null)===canonical(base[k]??null))draft[k]=stored.draft[k];else dropped=true}
  if(dropped)localStorage.setItem(storeKey+'-old',JSON.stringify(stored));
  }
 }}catch{}
 try{const r=await fetch('./texts-index.json',{cache:'no-store'});if(r.ok){const order=Object.keys(PAGE_NAMES);textIndex=(await r.json()).sort((a,b)=>order.indexOf(a.page)-order.indexOf(b.page))}}catch{}
 if(job){base=job.before;if(!changed(base,draft).length)draft=clone(job.sent)}
 base.texts??=[];draft.texts??=[];
 for(const k of ORDER){const b=btn('',()=>{section=k;openItem=null;render();$('sectionTitle').scrollIntoView({block:'nearest'})});const icon=el('span',ICONS[k],'ico');icon.setAttribute('aria-hidden','true');b.append(icon,el('span',META[k]));b.dataset.section=k;$('nav').append(b)}if(ORDER.includes(location.hash.slice(1))){section=location.hash.slice(1)}
 save();render();if(job)watch();
 if(dropped){const note=el('p','الموقع اتغير من آخر مرة، فبعض التعديلات القديمة اللي ما اتنشرتش اتشالت من الشاشة.','muted'),old=btn('تحميل المسودة القديمة',()=>download('old-draft.json',JSON.parse(localStorage.getItem(storeKey+'-old'))));$('fields').prepend(note,old)}
 }catch(e){$('status').textContent=e.message;$('fields').append(btn('إعادة المحاولة',()=>location.reload()))}}
$('undo').addEventListener('click',()=>{if(history.length){draft=history.pop();save();render()}});
$('reset').addEventListener('click',()=>{if(confirm('استعادة القسم من النسخة المحملة؟'))modify(()=>draft[section]=clone(base[section]))});
$('review').addEventListener('click',review);$('closeReview').addEventListener('click',()=>$('reviewDialog').close());
$('backup').addEventListener('click',()=>{if(base)download('cms-backup.json',{version:1,base,draft})});
$('restore').addEventListener('click',()=>$('import').click());
$('import').addEventListener('change',async e=>{try{if(!base)return;const f=e.target.files[0];if(!f)return;if(f.size>2_000_000)throw Error('الملف أكبر من الحد');const v=JSON.parse(await f.text());let next=v.changes?applyPatch(base,v):v.draft;if(!v.changes&&(v.version!==1||canonical(v.base)!==canonical(base)))throw Error('نسخة مختلفة؛ لا تستبدل المحتوى الأحدث');const errors=validate(next,base);if(errors.length)throw Error(errors.join('\n'));if(confirm('استعادة البيانات إلى المسودة فقط؟'))modify(()=>draft=clone(next));}catch(e){alert(e.message)}finally{e.target.value=''}});
$('downloadPatch').addEventListener('click',()=>{if(!validate(draft,base).length)download('cms-patch.json',patch(base,draft))});
$('publish').addEventListener('click',send);
$('keyClose').addEventListener('click',()=>$('keyDialog').close());
$('keySave').addEventListener('click',()=>{const v=$('key').value.trim();if(!v)return;try{vault.set(v)}catch(e){alert(e.message);return}$('key').value='';$('keyDialog').close();if(pendingPublish){pendingPublish=false;review();send()}else $('status').textContent='المفتاح مفتوح مؤقتًا. اختر الصورة مرة تانية.'});
$('forget').addEventListener('click',()=>{vault.clear();$('forget').hidden=true;alert('تم مسح المفتاح من هذا الجهاز.')});
$('qrOpen').addEventListener('click',()=>$('qrDialog').showModal());
$('qrClose').addEventListener('click',()=>$('qrDialog').close());
$('qrMake').addEventListener('click',async()=>{try{
 const value=new URL($('qrUrl').value.trim());if(value.protocol!=='https:'||value.username||value.password||value.href.length>1000)throw Error('استخدم رابط HTTPS عامًا بلا بيانات دخول');
 const {QRCode,QRErrorCorrectLevel}=await import('./qr.mjs');const qr=new QRCode(-1,QRErrorCorrectLevel.M);qr.addData(value.href);qr.make();
 const n=qr.getModuleCount(),scale=Math.max(4,Math.floor(512/(n+8))),c=$('qrCanvas');c.width=c.height=(n+8)*scale;const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle='#000';for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(qr.isDark(y,x))ctx.fillRect((x+4)*scale,(y+4)*scale,scale,scale);c.hidden=false;$('qrSave').disabled=false;$('qrStatus').textContent='تم إنشاء الكود محليًا. افحصه بالكاميرا قبل الطباعة.';
 }catch(e){$('qrSave').disabled=true;$('qrCanvas').hidden=true;$('qrStatus').textContent=e.message}});
$('qrSave').addEventListener('click',()=>{const a=el('a');a.download='public-link-qr.png';a.href=$('qrCanvas').toDataURL('image/png');a.click()});
start();

if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js',{scope:'./'}).catch(()=>{});
