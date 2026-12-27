import {KEYS,META,clone,canonical,changed,patch,applyPatch,validate,blank} from './core.mjs';
import {publish,deployState,uploadImage} from './publish.mjs';
import {DRIVE_SETTINGS,endpoint,fetchInventory,driveFileId,selected,addFile,removeFile,thumbnail,normalizeInventory,folderKey,inFolder,folders} from './drive-sync.mjs';
const keyStore='kulaib-cms-publish-key';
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
const publishing=new Set();
function newsState(item){const live=base.news.find(x=>x.id===item.id);if(!live||canonical(live)!==canonical(item))return ['● لسه ما اتنشرش','todo'];return publishing.has(item.id)?['⏳ جاري النشر','wait']:['✓ على الموقع','ok']}
const PAGE_NAMES={'/':'الرئيسية','/sira/':'السيرة','/work/':'العمل النيابي','/media/':'المركز الإعلامي','/services/':'دليل الخدمات','/guide/':'الدليل','/party/':'الحزب','/contact/':'التواصل','/sources/':'المصادر','/privacy/':'الخصوصية','/terms/':'الشروط','/ip/':'الملكية الفكرية','/licensing/':'التراخيص','/accessibility/':'إمكانية الوصول','/404.html':'صفحة الخطأ'};
const el=(tag,text='',cls='')=>{const a=document.createElement(tag);if(text)a.textContent=text;if(cls)a.className=cls;return a};
const btn=(text,fn,cls='')=>{let a=el('button',text,cls);a.type='button';a.addEventListener('click',fn);return a};
function save(){try{localStorage.setItem(storeKey,JSON.stringify({base,draft}));storageError=false}catch{storageError=true}status()}
function status(){if(!base)return;const count=changed(base,draft).length;$('status').textContent=storageError?'تعذر الحفظ المحلي — حمّل نسخة الآن':count?'● '+(count===1?'قسم واحد متعدل':count+' أقسام متعدلة')+' — لسه ما اتنشرش':'كل حاجة منشورة';document.body.classList.toggle('dirty',Boolean(count));$('undo').disabled=!history.length;$('review').disabled=!count;$('reset').disabled=canonical(base[section])===canonical(draft[section]);}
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
  const token=localStorage.getItem(keyStore);if(!token){pendingPublish=false;$('keyDialog').showModal();return}
  if(!confirm('رفع الصورة إلى الموقع؟ تأكد أن من حقك نشرها.'))return;
  pick.disabled=true;$('status').textContent='جارٍ رفع الصورة…';
  try{
   const type=path.at(-1)==='ogImage'?'image/jpeg':'image/webp';const {blob,url}=await shrink(picked,type);
   const ext=blob.type==='image/webp'?'webp':blob.type==='image/png'?'png':'jpg';
   const saved=await uploadImage('up-'+Date.now()+'.'+ext,url.split(',')[1],token);
   previews.set(saved,url);modify(()=>setPath(path,saved));$('status').textContent='اترفعت الصورة. راجع التعديلات ثم انشر.';
  }catch(e){if(e.status===401)localStorage.removeItem(keyStore);pick.disabled=false;$('status').textContent=e.message;alert(e.message)}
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
const driveId=driveFileId;
const getDriveEndpoint=()=>{try{return localStorage.getItem(DRIVE_SETTINGS)||''}catch{return ''}};
const DRIVE_CACHE=DRIVE_SETTINGS+'-snapshot';
function savedDriveInventory(){
 const empty={files:[],last:0,error:'',skipped:0,truncated:false};
 try{const saved=JSON.parse(localStorage.getItem(DRIVE_CACHE)||'null');if(!saved||!getDriveEndpoint()||saved.url!==getDriveEndpoint())return empty;
  return {...normalizeInventory({version:1,ok:true,files:saved.files.map(x=>({...x,mimeType:x.type==='gallery'?'image/jpeg':'video/mp4'})),skipped:saved.skipped,truncated:saved.truncated}),last:0,cached:true,error:''}
 }catch{return empty}
}
let driveInventory=savedDriveInventory(), driveRequest=null, drivePaint=null;
async function refreshDrive(force=false){
 const url=getDriveEndpoint();if(!url||driveRequest||(!force&&Date.now()-driveInventory.last<60000))return;
 const request=new AbortController();driveRequest=request;driveInventory.error='';drivePaint?.();
 const timer=setTimeout(()=>request.abort(),20000);
 try{const result=await fetchInventory(url,fetch,request.signal);if(driveRequest===request){driveInventory={...result,last:Date.now(),error:''};try{localStorage.setItem(DRIVE_CACHE,JSON.stringify({url,...result}))}catch{}}}
 catch{if(driveRequest===request){driveInventory.error='تعذر جلب الملفات. راجع المشاركة ورابط التطبيق والاتصال. المسودة لم تتغير.';driveInventory.last=Date.now()}}
 finally{clearTimeout(timer);if(driveRequest===request){driveRequest=null;drivePaint?.()}}
}
const driveView={gallery:{folder:'',query:''},videos:{folder:'',query:''}};
function renderDrivePanel(f,type){
 const view=driveView[type];
 const box=el('section','','group drive-panel'),heading=el('h2','مكتبة Google Drive'),hint=el('p','الملفات الجديدة تظهر تلقائيًا هنا. اختر ما تريد إضافته للمسودة، ثم راجع وانشر. لا يُحذف أي ملف من Drive.','muted');
 const setup=el('details');setup.open=!getDriveEndpoint();setup.append(el('summary',getDriveEndpoint()?'إعدادات الربط':'ربط Google Drive لأول مرة'));
 const steps=el('ol','','steps');
 for(const t of ['أنشئ مجلدًا مخصصًا للنشر. يمكن تنظيمه في مجلدات فرعية. شارك فقط الصور والفيديوهات المسموح بنشرها مع أي شخص لديه الرابط كمشاهد.','افتح Google Apps Script، أنشئ مشروعًا جديدًا والصق كود الربط. ضع معرّف مجلدك في PUBLIC_FOLDER_ID.','انشر كتطبيق ويب (Execute as: Me / Who has access: Anyone)، ثم الصق رابط /exec هنا.'])steps.append(el('li',t));
 const code=el('a','تحميل كود الربط');code.href='./drive-connector.txt';code.download='drive-connector.txt';
 const script=el('a','فتح Google Apps Script ↗');script.href='https://script.google.com/home';script.target='_blank';script.rel='noopener noreferrer';
 const label=el('label','رابط تطبيق Drive');label.htmlFor='drive-endpoint';const input=el('input');input.id='drive-endpoint';input.type='url';input.dir='ltr';input.value=getDriveEndpoint();input.placeholder='https://script.google.com/macros/s/…/exec';
 const message=el('p','','muted');message.setAttribute('role','status');
 const saveLink=btn('حفظ الربط',()=>{try{const url=endpoint(input.value.trim());if(url!==getDriveEndpoint())localStorage.removeItem(DRIVE_CACHE);localStorage.setItem(DRIVE_SETTINGS,url);driveRequest?.abort();driveRequest=null;driveInventory={files:[],last:0,error:'',skipped:0,truncated:false};setup.open=false;refreshDrive(true)}catch(e){message.textContent=e.message}},'primary');
 const disconnect=btn('فصل الربط',()=>{localStorage.removeItem(DRIVE_SETTINGS);localStorage.removeItem(DRIVE_CACHE);driveRequest?.abort();driveRequest=null;driveInventory={files:[],last:0,error:'',skipped:0,truncated:false};input.value='';setup.open=true;paint()});
 const actions=el('div','','row-actions');actions.append(code,script,saveLink,disconnect);
 setup.append(steps,label,input,actions,el('p','تنبيه: اربط مجلد نشر مخصصًا فقط. أسماء ومسارات الملفات العامة يمكن الوصول إليها عبر رابط التطبيق. لا تربط الأرشيف الخاص.','muted'));
 const search=el('input');search.type='search';search.placeholder='ابحث عن ملف';search.setAttribute('aria-label','بحث ملفات Drive');search.value=view.query;
 const refresh=btn('تحديث ملفات Drive',()=>refreshDrive(true));const toolbar=el('div','','row-actions');const filter=el('select');filter.setAttribute('aria-label','مجلد Drive');const addGroup=btn('إضافة المجموعة للمسودة',()=>batch(true),'primary'),removeGroup=btn('إزالة المجموعة من المسودة',()=>batch(false));toolbar.append(refresh,search,filter,addGroup,removeGroup);
 function visibleItems(){const q=search.value.trim().toLocaleLowerCase();let path=view.folder?JSON.parse(view.folder):null;return driveInventory.files.filter(x=>x.type===type&&inFolder(x,path)&&(x.name+' '+(x.folderPath??[]).join(' / ')).toLocaleLowerCase().includes(q))}
 function batch(add){const items=visibleItems();if(!items.length)return;modify(()=>{for(const file of items){if(add)addFile(draft[type],file);else removeFile(draft[type],file)}})}
 filter.addEventListener('change',()=>{view.folder=filter.value;paint()});
 const list=el('div','','drive-list');list.setAttribute('aria-label','ملفات Drive');
 function paint(){
  if(!box.isConnected)return;const linked=Boolean(getDriveEndpoint());refresh.disabled=!linked||Boolean(driveRequest);search.disabled=!linked;filter.disabled=!linked;
  message.textContent=!linked?'الربط غير مُعد بعد.':driveRequest?'جارٍ تحديث الملفات…':driveInventory.error||(driveInventory.cached?'قائمة محفوظة مؤقتًا — اضغط تحديث.':'آخر تحديث: '+(driveInventory.last?new Date(driveInventory.last).toLocaleTimeString('ar-EG'):'—')+(driveInventory.truncated?' — وصلت القائمة إلى حد المسح؛ قد توجد ملفات أخرى.':'')+(driveInventory.skipped?' — '+driveInventory.skipped+' ملفات غير متاحة للعامة.':''));
  filter.replaceChildren();const all=el('option','كل المجلدات');all.value='';filter.append(all);for(const p of folders(driveInventory.files.filter(x=>x.type===type))){const opt=el('option',p.join(' / ')||'المجلد الرئيسي');opt.value=folderKey(p);filter.append(opt)}if(![...filter.options].some(o=>o.value===view.folder))view.folder='';filter.value=view.folder;
  list.replaceChildren();const items=visibleItems();addGroup.disabled=!linked||!items.some(f=>!selected(draft[type],f));removeGroup.disabled=!linked||!items.some(f=>selected(draft[type],f));
  if(items.length)list.append(el('p',items.length+' ملف — '+items.filter(f=>selected(draft[type],f)).length+' مختار','muted'));
  for(const file of items){const card=el('article','','drive-card'),img=el('img');img.loading='lazy';img.alt='';img.referrerPolicy='no-referrer';img.src=thumbnail(file);
   const body=el('div'),name=el('strong',file.name),live=selected(base[type],file),chosen=selected(draft[type],file);
   body.append(name,el('small',(file.folderPath??[]).join(' / ')||'المجلد الرئيسي','muted'),el('small',chosen?(live?'على الموقع / مختار':'مختار للمسودة'):(live?'إزالة بانتظار النشر':'غير مختار'),'muted'));
   const open=el('a','معاينة ↗');open.href=file.url;open.target='_blank';open.rel='noopener noreferrer';body.append(open);
   const toggle=btn(chosen?'إزالة من المسودة':'إضافة للمسودة',()=>modify(()=>chosen?removeFile(draft[type],file):addFile(draft[type],file)),chosen?'':'primary');toggle.setAttribute('aria-label',(chosen?'إزالة ':'إضافة ')+file.name);card.append(img,body,toggle);list.append(card)}
  if(!items.length&&linked&&!driveRequest&&!driveInventory.error)list.append(el('p','لا توجد ملفات مطابقة.','muted'));
 }
 search.addEventListener('input',()=>{view.query=search.value;paint()});box.append(heading,hint,setup,toolbar,message,list);f.append(box);drivePaint=paint;paint();refreshDrive();
}
setInterval(()=>{if(['gallery','videos'].includes(section)&&document.visibilityState==='visible')refreshDrive()},60000);
function renderMedia(f){
 const isVideo=section==='videos',titleKey=isVideo?'title':'caption',rows=draft[section];
 renderDrivePanel(f,section);f.append(el('p','أو أضف رابط ملف منفرد من Drive يدويًا (مشاركة: أي شخص لديه الرابط كمشاهد).','muted'));
 f.append(btn(isVideo?'+ إضافة فيديو':'+ إضافة فعالية',()=>modify(()=>draft[section].unshift({id:'item-'+crypto.randomUUID().slice(0,12),[titleKey]:'',category:isVideo?'فيديو':'فعاليات',date:new Date().toLocaleDateString('en-CA'),status:'published',url:'',...(!isVideo?{image:''}:{})})),'primary add'));
 if(!rows.length)f.append(el('p','لسه مفيش حاجة هنا.','muted'));
 rows.forEach((row,i)=>{
  const card=el('div','','group media');
  const input=(key,label,type='text')=>{const wrap=el('div','','field'),id='f-'+section+'-'+i+'-'+key,l=el('label',label),a=el('input');l.htmlFor=id;a.id=id;a.type=type;a.value=row[key]??'';if(key==='url'){a.dir='ltr';a.placeholder='https://drive.google.com/file/d/…'}a.addEventListener('change',()=>modify(()=>draft[section][i][key]=key==='date'?a.value||null:a.value.trim(),key==='url'));wrap.append(l,a);card.append(wrap)};
  input('url','لينك Drive','url');
  const id=driveId(row.url??'');
  if(id){const img=el('img','','thumb'),note=el('p','لو الصورة ظاهرة فاللينك اتقرا صح.','muted');img.alt='';img.referrerPolicy='no-referrer';img.addEventListener('error',()=>{img.remove();note.textContent='الصورة مش ظاهرة: راجع إن المشاركة «أي شخص لديه الرابط».';note.className='error'});img.src=thumbnail({id,resourceKey:new URL(row.url).searchParams.get('resourcekey')||''});card.append(img,note)}
  else if(/^https:\/\/drive\.google\.com\/.*\/folders\/[\w-]{10,}/.test(row.url??''))card.append(el('p','رابط المجلد غير قابل للنشر. استخدم مكتبة Drive لاختيار الملفات منفردة.','muted'));
  else if(row.url)card.append(el('p','ده مش لينك Drive، فهيظهر في الموقع كزرار.','muted'));
  input(titleKey,'العنوان (مطلوب)');input('category','التصنيف');input('date','التاريخ','date');
  if(!isVideo)card.append(uploader([section,i,'image']));
  const a=el('div','','row-actions');const move=(d,label,name)=>{const b=btn(label,()=>modify(()=>{const v=draft[section];[v[i],v[i+d]]=[v[i+d],v[i]]}));b.disabled=i+d<0||i+d>=rows.length;b.setAttribute('aria-label',name);a.append(b)};
  move(-1,'↑','تحريك لأعلى');move(1,'↓','تحريك لأسفل');a.append(btn('حذف',()=>{if(confirm('حذف العنصر؟ يمكن التراجع.'))modify(()=>draft[section].splice(i,1))},'danger'));
  card.append(a);f.append(card);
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
 const wrap=el('div','','field'),id='f-'+path.join('-'),l=el('label',key==='url'&&['videos','gallery'].includes(path[0])?'لينك Drive':label);l.htmlFor=id;let input;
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
 $('publish').disabled=$('downloadPatch').disabled=Boolean(errors.length)||!keys.length;$('forget').hidden=!localStorage.getItem(keyStore);$('reviewDialog').showModal()
}
async function send(){
 const token=localStorage.getItem(keyStore);
 if(!token){pendingPublish=true;$('reviewDialog').close();$('keyDialog').showModal();return}
 if(!confirm('نشر التعديلات على الموقع الآن؟ ستظهر للجميع.'))return;
 $('publish').disabled=true;$('status').textContent='جارٍ النشر…';
 const sent=clone(draft);
 try{
  const sha=await publish(base,sent,token);
  for(const n of sent.news)if(canonical(n)!==canonical(base.news.find(x=>x.id===n.id)??null))publishing.add(n.id);
  base=sent;history=[];save();render();$('reviewDialog').close();
  $('status').textContent='تم الإرسال. الموقع يُبنى الآن…';watch(sha,0);
 }catch(e){
  if(e.status===401)localStorage.removeItem(keyStore);
  $('reviewDialog').close();$('status').textContent=e.message;alert(e.message);
 }
}
function watch(sha,tries){setTimeout(async()=>{
 const state=await deployState(sha).catch(()=>'unknown');
 if(state==='done'){publishing.clear();if(section==='news')render();$('status').textContent='اتنشر على الموقع ✓'}
 else if(state==='failed')$('status').textContent='فشل بناء الموقع، والنسخة القديمة ما زالت منشورة. أبلغ المطوّر.';
 else if(tries<30)watch(sha,tries+1);
 else $('status').textContent='تم الإرسال. راجع الموقع بعد قليل.';
},20000)}
$('sectionTitle').textContent='جاري تحميل البيانات';
async function start(){try{try{const r=await fetch('./content.json',{cache:'no-store'});if(!r.ok)throw Error('فشل تحميل المحتوى');base=await r.json()}catch{const local=JSON.parse(localStorage.getItem(storeKey)||'null');if(!local?.base)throw Error('لا توجد نسخة محلية؛ اتصل بالإنترنت أولًا');base=local.base}draft=clone(base);let dropped=false;
 try{const stored=JSON.parse(localStorage.getItem(storeKey)||'null');if(stored?.draft&&stored.base){
  // المسودة القديمة لا تمنع فتح اللوحة: نحتفظ بالأقسام التي لم تتغير في الموقع.
  for(const k of KEYS){if(canonical(stored.draft[k]??null)===canonical(stored.base[k]??null))continue;if(canonical(stored.base[k]??null)===canonical(base[k]??null))draft[k]=stored.draft[k];else dropped=true}
  if(dropped)localStorage.setItem(storeKey+'-old',JSON.stringify(stored));
 }}catch{}
 try{const r=await fetch('./texts-index.json',{cache:'no-store'});if(r.ok){const order=Object.keys(PAGE_NAMES);textIndex=(await r.json()).sort((a,b)=>order.indexOf(a.page)-order.indexOf(b.page))}}catch{}
 base.texts??=[];draft.texts??=[];
 for(const k of ORDER){const b=btn('',()=>{section=k;openItem=null;render();$('sectionTitle').scrollIntoView({block:'nearest'})});const icon=el('span',ICONS[k],'ico');icon.setAttribute('aria-hidden','true');b.append(icon,el('span',META[k]));b.dataset.section=k;$('nav').append(b)}if(ORDER.includes(location.hash.slice(1))){section=location.hash.slice(1)}
 save();render();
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
$('keySave').addEventListener('click',()=>{const v=$('key').value.trim();if(!v)return;localStorage.setItem(keyStore,v);$('key').value='';$('keyDialog').close();if(pendingPublish){review();send()}else $('status').textContent='اتحفظ المفتاح. اختر الصورة مرة تانية.'});
$('forget').addEventListener('click',()=>{localStorage.removeItem(keyStore);$('forget').hidden=true;alert('تم مسح المفتاح من هذا الجهاز.')});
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
