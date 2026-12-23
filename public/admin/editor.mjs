import {KEYS,META,clone,canonical,changed,patch,applyPatch,validate,blank} from './core.mjs';
import {publish,deployState} from './publish.mjs';
const keyStore='kulaib-cms-publish-key';
const $=id=>document.getElementById(id), storeKey='kulaib-cms-local-v1';
const labels={appearance:'الهوية والصورة ومشاركة الرابط',portrait:'الصورة الشخصية',parliamentLogo:'شعار مجلس النواب',partyLogo:'شعار الحزب',ogImage:'صورة مشاركة الرابط',ogTitle:'عنوان مشاركة الرابط',ogDescription:'وصف مشاركة الرابط',navigation:'قائمة التنقل',homeSections:'ترتيب أقسام الرئيسية',enabled:'ظاهر',href:'المسار',title:'العنوان',commonName:'الاسم المتداول',fullName:'الاسم الكامل',description:'الوصف',summary:'ملخص',caption:'وصف الصورة',role:'الصفة',party:'الحزب',district:'الدائرة',governorate:'المحافظة',date:'التاريخ',type:'النوع',category:'التصنيف',sourceId:'معرّف المصدر',url:'الرابط',urlLabel:'نص الرابط',image:'مسار الصورة',status:'الحالة',statusLabel:'وصف الحالة',featured:'عنصر مميز',note:'ملاحظات',text:'النص',id:'المعرّف',extracted:'المعلومات المستخرجة',verifiedDate:'تاريخ التحقق',verifiedAt:'تاريخ التحقق',publishedDate:'تاريخ النشر',publisher:'الناشر',reliability:'الموثوقية',altNames:'الأسماء البديلة',committees:'اللجان',gaps:'بيانات غير مكتملة',partyRoles:'المسؤوليات',action:'نوع الرابط',form:'نموذج',contact:'التواصل',facebook:'فيسبوك',subtitle:'عنوان فرعي',lastUpdated:'آخر تحديث',statusNote:'تنبيه حالة الموقع',label:'التسمية',dateLabel:'التاريخ المعروض',publishedLabel:'تاريخ النشر المعروض'};
const STATUS={news:[['verified','مُتحقَّق'],['partial','مُتحقَّق جزئيًا']],services:[['available','متاح'],['partial','متاح جزئيًا'],['review','قيد المراجعة'],['pending','غير متاح: لا يظهر في الموقع']]};
Object.assign(labels,{electionNote:'بيان الانتخاب',election:'الانتخابات',membershipType:'نوع العضوية',gender:'النوع',name:'الاسم',notes:'ملاحظات',org:'الجهة',developer:'المطوّر',developerLine:'سطر التطوير',beta:'وضع النسخة التجريبية'});
let base,draft,section='person',history=[],storageError=false;
const el=(tag,text='',cls='')=>{const a=document.createElement(tag);if(text)a.textContent=text;if(cls)a.className=cls;return a};
const btn=(text,fn,cls='')=>{let a=el('button',text,cls);a.type='button';a.addEventListener('click',fn);return a};
function save(){try{localStorage.setItem(storeKey,JSON.stringify({base,draft}));storageError=false}catch{storageError=true}status()}
function status(){if(!base)return;const count=changed(base,draft).length;$('status').textContent=storageError?'تعذر الحفظ المحلي — حمّل نسخة الآن':count?count+' أقسام معدلة — مسودة محلية':'لا توجد تعديلات غير محفوظة';$('undo').disabled=!history.length;$('review').disabled=!count;$('reset').disabled=canonical(base[section])===canonical(draft[section]);}
function modify(fn,redraw=true){history.push(clone(draft));if(history.length>40)history.shift();fn();save();if(redraw)render();else preview()}
function download(name,value){const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)+'\n'],{type:'application/json'}));const a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
async function copy(value){const text=JSON.stringify(value,null,2);try{await navigator.clipboard.writeText(text);$('status').textContent='تم نسخ البيانات'}catch{const a=el('textarea');a.value=text;$('reviewBody').append(a);a.select();$('status').textContent='انسخ النص المحدد يدويًا'}}
function setPath(path,value){let p=draft;for(const k of path.slice(0,-1))p=p[k];p[path.at(-1)]=value}
function getPath(obj,path){return path.reduce((x,k)=>x?.[k],obj)}
function protectedField(path){return path[0]==='site'&&['url','beta','org'].includes(path[1])||path[0]==='services'&&path.at(-1)==='form'||path[0]==='site'&&['navigation','homeSections'].includes(path[1])&&['id','href'].includes(path.at(-1))}
function field(value,path,label,parent){
 const key=path.at(-1),disabled=protectedField(path);
 if(Array.isArray(value)||value&&typeof value==='object'){
  const group=el('details','','group');group.open=path.length<3;group.append(el('summary',label+(Array.isArray(value)?' ('+value.length+')':'')));
  const body=el('div');group.append(body);
  if(Array.isArray(value)){
   value.forEach((item,i)=>{let block=el('div','','group');let title=typeof item==='object'&&item?item.title??item.caption??item.name??item.label??item.id??('عنصر '+(i+1)):'عنصر '+(i+1);field(item,[...path,i],title,block);if(!disabled){const a=el('div','','row-actions');let up=btn('↑',()=>modify(()=>{const v=getPath(draft,path);[v[i-1],v[i]]=[v[i],v[i-1]]}));up.disabled=i===0;up.setAttribute('aria-label','تحريك العنصر لأعلى');let down=btn('↓',()=>modify(()=>{const v=getPath(draft,path);[v[i],v[i+1]]=[v[i+1],v[i]]}));down.disabled=i===value.length-1;down.setAttribute('aria-label','تحريك العنصر لأسفل');a.append(up,down);if(!(path[0]==='site'&&['navigation','homeSections'].includes(path[1])))a.append(btn('حذف من المسودة',()=>{if(confirm('حذف هذا العنصر من المسودة؟ يمكن التراجع.'))modify(()=>getPath(draft,path).splice(i,1))},'danger'));block.append(a)}body.append(block)});
   if(!disabled&&!(path[0]==='site'&&['navigation','homeSections'].includes(path[1]))){const original=getPath(base,path);const template=value[0]??original?.[0]??'';body.append(btn('+ إضافة عنصر',()=>modify(()=>{let item=blank(template);if(path[0]==='services'&&path.length===1){item.action='none';item.status='pending';item.form=false;item.url=null}if(path[0]==='gallery'&&path.length===1)item.image='';getPath(draft,path).push(item)})))}
  }else for(const [k,v] of Object.entries(value))field(v,[...path,k],labels[k]??k,body);
  parent.append(group);return;
 }
 const wrap=el('div','','field'),id='f-'+path.join('-'),l=el('label',label);l.htmlFor=id;let input;
 if(key==='sourceId'){input=el('select');input.append(new Option('اختر مصدرًا',''));for(const s of draft.sources){input.append(new Option(s.title,s.id))}if(value&&!draft.sources.some(s=>s.id===value))input.append(new Option(value,value));input.value=value??''}
 else if(key==='action'){input=el('select');for(const [k,n] of [['none','غير متاح'],['internal','داخل الموقع'],['external','رابط خارجي']])input.append(new Option(n,k));input.value=value}
 else if(key==='status'&&STATUS[path[0]]){input=el('select');const options=STATUS[path[0]];for(const [k,n] of options)input.append(new Option(n,k));if(value&&!options.some(o=>o[0]===value))input.append(new Option(value,value));input.value=value??''}
 else if(typeof value==='boolean'){input=el('input');input.type='checkbox';input.checked=value}
 else if(typeof value==='number'){input=el('input');input.type='number';input.value=value}
 else {input=el(typeof value==='string'&&value.length>85||['text','summary','description','note','notes','caption'].includes(key)?'textarea':'input');input.value=value??''}
 input.id=id;input.disabled=disabled;input.addEventListener('change',()=>modify(()=>setPath(path,typeof value==='boolean'?input.checked:typeof value==='number'?Number(input.value):value===null&&!input.value.trim()?null:input.value),false));wrap.append(l,input);parent.append(wrap)
}
function render(){
 $('sectionTitle').textContent=META[section];for(const b of $('nav').children)b.classList.toggle('active',b.dataset.section===section);
 const f=$('fields');f.replaceChildren();field(draft[section],[section],META[section],f);
 if(section==='gallery'){for(const row of draft.gallery)if(!Object.hasOwn(row,'image')){f.append(btn('إضافة مسار صورة إلى: '+row.caption,()=>modify(()=>row.image='')))}}
 if(section==='videos'){for(const row of draft.videos)if(!Object.hasOwn(row,'url'))f.append(btn('إضافة رابط إلى: '+row.title,()=>modify(()=>row.url='')))}
 status();preview();
}
function preview(){
 const rows=Array.isArray(draft[section])?draft[section]:[draft[section]],p=$('previewBody');p.replaceChildren();
 for(const row of rows.slice(0,20)){const card=el('article','','preview-card');card.append(el('h3',row.title??row.commonName??row.caption??row.name??META[section]));for(const key of ['role','subtitle','summary','description','caption','text','statusLabel','url','image'])if(typeof row[key]==='string'&&row[key])card.append(el('p',row[key]));p.append(card)}
 $('preview').hidden=false;
}
function review(){
 const p=$('reviewBody');p.replaceChildren();const errors=validate(draft,base);const keys=changed(base,draft);
 if(errors.length)p.append(el('p',errors.join('\n'),'error'));else p.append(el('p','تم فحص البنية والروابط والمصادر. تأكد من صحة المعلومات والحقوق قبل رفع المحتوى.'));
 for(const k of keys){const d=el('details','','group');d.append(el('summary',META[k]));const pre=el('pre',JSON.stringify({قبل:base[k],بعد:draft[k]},null,2));d.append(pre);const a=el('div','','row-actions');a.append(btn('نسخ القسم',()=>copy(draft[k])),btn('تحميل القسم',()=>download(k+'.json',draft[k])));const link=el('a','فتح الملف في GitHub (فرع مراجعة)');link.href='https://github.com/mohamed-kulaib/mohamed-kulaib.github.io/edit/main/src/data/'+k+'.json';link.target='_blank';link.rel='noopener noreferrer';a.append(link);d.append(a);p.append(d)}
 $('copyPatch').disabled=$('downloadPatch').disabled=Boolean(errors.length)||!keys.length;$('publish').disabled=$('copyPatch').disabled;$('forget').hidden=!localStorage.getItem(keyStore);$('reviewDialog').showModal()
}
async function send(){
 const token=localStorage.getItem(keyStore);
 if(!token){$('reviewDialog').close();$('keyDialog').showModal();return}
 if(!confirm('نشر التعديلات على الموقع الآن؟ ستظهر للجميع.'))return;
 $('publish').disabled=true;$('status').textContent='جارٍ النشر…';
 const sent=clone(draft);
 try{
  const sha=await publish(base,sent,token);
  base=sent;history=[];save();render();$('reviewDialog').close();
  $('status').textContent='تم الإرسال. الموقع يُبنى الآن…';watch(sha,0);
 }catch(e){
  if(e.status===401)localStorage.removeItem(keyStore);
  $('reviewDialog').close();$('status').textContent=e.message;alert(e.message);
 }
}
function watch(sha,tries){setTimeout(async()=>{
 const state=await deployState(sha).catch(()=>'unknown');
 if(state==='done')$('status').textContent='اتنشر على الموقع ✓';
 else if(state==='failed')$('status').textContent='فشل بناء الموقع، والنسخة القديمة ما زالت منشورة. أبلغ المطوّر.';
 else if(tries<30)watch(sha,tries+1);
 else $('status').textContent='تم الإرسال. راجع الموقع بعد قليل.';
},20000)}
$('sectionTitle').textContent='جاري تحميل البيانات';
async function start(){try{try{const r=await fetch('./content.json',{cache:'no-store'});if(!r.ok)throw Error('فشل تحميل المحتوى');base=await r.json()}catch{const local=JSON.parse(localStorage.getItem(storeKey)||'null');if(!local?.base)throw Error('لا توجد نسخة محلية؛ اتصل بالإنترنت أولًا');base=local.base}draft=clone(base);try{const stored=JSON.parse(localStorage.getItem(storeKey)||'null');if(stored?.draft&&canonical(stored.draft)!==canonical(stored.base)){if(canonical(stored.base)===canonical(base)){draft=stored.draft}else{$('status').textContent='توجد مسودة من إصدار قديم؛ حمّل النسخة السابقة قبل التعديل.';const old=btn('تحميل المسودة القديمة',()=>download('old-draft.json',stored));$('fields').append(old);$('fields').append(btn('البدء من الإصدار الحالي',()=>{download('old-draft.json',stored);localStorage.removeItem(storeKey);location.reload()}));if(!confirm('تغير المحتوى المنشور. البدء من الإصدار الحالي؟ سيتم تنزيل نسخة المسودة القديمة أولًا.'))return;$('fields').replaceChildren();download('old-draft.json',stored)}}}catch{}
 for(const k of KEYS){const b=btn(META[k],()=>{section=k;render()});b.dataset.section=k;$('nav').append(b)}save();render();
 }catch(e){$('status').textContent=e.message;$('fields').append(btn('إعادة المحاولة',()=>location.reload()))}}
$('undo').addEventListener('click',()=>{if(history.length){draft=history.pop();save();render()}});
$('reset').addEventListener('click',()=>{if(confirm('استعادة القسم من النسخة المحملة؟'))modify(()=>draft[section]=clone(base[section]))});
$('review').addEventListener('click',review);$('closeReview').addEventListener('click',()=>$('reviewDialog').close());
$('backup').addEventListener('click',()=>{if(base)download('cms-backup.json',{version:1,base,draft})});
$('restore').addEventListener('click',()=>$('import').click());
$('import').addEventListener('change',async e=>{try{if(!base)return;const f=e.target.files[0];if(!f)return;if(f.size>2_000_000)throw Error('الملف أكبر من الحد');const v=JSON.parse(await f.text());let next=v.changes?applyPatch(base,v):v.draft;if(!v.changes&&(v.version!==1||canonical(v.base)!==canonical(base)))throw Error('نسخة مختلفة؛ لا تستبدل المحتوى الأحدث');const errors=validate(next,base);if(errors.length)throw Error(errors.join('\n'));if(confirm('استعادة البيانات إلى المسودة فقط؟'))modify(()=>draft=clone(next));}catch(e){alert(e.message)}finally{e.target.value=''}});
$('downloadPatch').addEventListener('click',()=>{if(!validate(draft,base).length)download('cms-patch.json',patch(base,draft))});
$('copyPatch').addEventListener('click',()=>{if(!validate(draft,base).length)copy(patch(base,draft))});
$('publish').addEventListener('click',send);
$('keyClose').addEventListener('click',()=>$('keyDialog').close());
$('keySave').addEventListener('click',()=>{const v=$('key').value.trim();if(!v)return;localStorage.setItem(keyStore,v);$('key').value='';$('keyDialog').close();review();send()});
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
