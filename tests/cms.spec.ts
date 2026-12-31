import { test, expect } from '@playwright/test';
test('CMS local drafts, restore, reorder, QR and layout', async ({page})=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/admin/');
 await expect(page.getByRole('heading',{name:'السيرة الذاتية',exact:true})).toBeVisible();
 const input=page.locator('#f-person-commonName');
 await input.fill('اسم تجريبي للاختبار');await input.blur();
 await page.getByRole('button',{name:'مراجعة التعديلات'}).click();
 await expect(page.getByText('تم فحص البنية والروابط والمصادر.',{exact:false})).toBeVisible();
 await page.getByRole('button',{name:'إغلاق',exact:true}).click();
 await page.reload();await expect(input).toHaveValue('اسم تجريبي للاختبار');
 page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'استعادة القسم'}).click();
 await expect(input).not.toHaveValue('اسم تجريبي للاختبار');
 await page.getByRole('button',{name:'دليل الخدمات',exact:true}).click();
 await page.getByRole('button',{name:'تحريك العنصر لأسفل'}).first().click();
 await page.getByRole('button',{name:'تراجع',exact:true}).click();
 await page.getByRole('button',{name:'إنشاء QR Code'}).click();await page.getByRole('button',{name:'إنشاء',exact:true}).click();
 await expect(page.getByText('تم إنشاء الكود محليًا.',{exact:false})).toBeVisible();
 await expect(page.locator('#qrCanvas')).toBeVisible();await page.locator('#qrClose').click();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 expect(errors).toEqual([]);
});

test('Manual media links, preview, visibility and local draft',async({page})=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 let sync=0;await page.route('https://script.google.com/**',route=>{sync++;return route.abort()});
 await page.route('https://drive.google.com/thumbnail?**',route=>route.abort());
 await page.route('https://i.ytimg.com/**',route=>route.abort());
 await page.route('https://www.youtube-nocookie.com/embed/**',route=>route.fulfill({body:'<p>Mock preview</p>',contentType:'text/html'}));
 await page.goto('/admin/');
 await page.getByRole('button',{name:'الفعاليات والصور',exact:true}).click();
 await expect(page.locator('#drive-endpoint')).toHaveCount(0);
 const add=async(url:string,title:string)=>{await page.locator('#media-url').fill(url);await page.locator('#media-title').fill(title);await page.getByRole('button',{name:'إضافة للمسودة',exact:true}).click()};
 await add('https://drive.google.com/drive/folders/photo_123456789','Folder');
 await expect(page.getByText('رابط غير صالح. اختر ملفًا منفردًا، وليس مجلدًا.')).toBeVisible();
 await add('https://drive.google.com/file/d/photo_123456789/view','Photo test');
 await expect(page.locator('#f-gallery-0-caption')).toHaveValue('Photo test');
 await add('https://drive.google.com/open?id=photo_123456789','Duplicate');
 await expect(page.getByText('هذا الرابط مكرر في المسودة.')).toBeVisible();
 await page.getByRole('button',{name:'إخفاء',exact:true}).click();
 await expect(page.getByText('مخفي من الموقع',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'تراجع',exact:true}).click();
 await expect(page.getByText('ظاهر عند النشر',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'الفيديوهات',exact:true}).click();
 await add('https://youtu.be/abcdefghijk','Video test');
 await expect(page.locator('#f-videos-0-title')).toHaveValue('Video test');
 await page.getByRole('button',{name:'اختبار تشغيل الفيديو',exact:true}).click();
 await expect(page.locator('.media-preview iframe')).toHaveAttribute('src',/youtube-nocookie/);
 await add('https://drive.google.com/file/d/video_123456789/view','Drive video');
 await expect(page.locator('#f-videos-0-title')).toHaveValue('Drive video');
 await page.reload();await page.getByRole('button',{name:'الفيديوهات',exact:true}).click();
 await expect(page.locator('#f-videos-1-title')).toHaveValue('Video test');
 expect(sync).toBe(0);expect(errors).toEqual([]);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});

test('analytics protects code and renders aggregate reports only',async({page,browserName})=>{
 let seen=0;
 // WebKit interception of cross-origin POSTs can omit request bodies; mock fetch at the client boundary in that engine.
 if(browserName==='webkit')await page.addInitScript(()=>{const original=window.fetch.bind(window);window.fetch=(input,init)=>{if(typeof input==='string'&&input.startsWith('https://script.google.com/macros/s/')){const code=JSON.parse(String(init?.body)).code;return Promise.resolve(new Response(JSON.stringify(code==='test-code'?{ok:true,visits:{today:2,month:10,total:30,people:11},attention:[{ref:'SHOULD_NOT_RENDER'}]}:{ok:false,error:'denied'}),{status:200,headers:{'content-type':'application/json'}}))}return original(input,init)}});
 else await page.route('https://script.google.com/macros/s/**',async route=>{seen++;const data=route.request().postDataJSON();await route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*','cache-control':'no-store'},body:JSON.stringify(data.code==='test-code'?{ok:true,visits:{today:2,month:10,total:30,people:11},attention:[{ref:'SHOULD_NOT_RENDER'}]}:{ok:false,error:'denied'})})});
 await page.goto('/admin/');await page.locator('#analyticsLink').click();
 await expect(page.getByRole('heading',{name:'الزيارات',exact:true})).toBeVisible();expect(seen).toBe(0);
 await page.locator('#stats-code').fill('bad-code');await page.locator('#stats-load').click();await expect(page.locator('#stats-status')).toContainText('تعذر تحميل الأرقام');await expect(page.locator('#v-total')).toHaveText('—');
 await page.locator('#stats-code').fill('test-code');await page.locator('#stats-load').click();await expect(page.locator('#v-total')).not.toHaveText('—');await expect(page.locator('#stats-code')).toHaveValue('');await expect(page.getByText('SHOULD_NOT_RENDER')).toHaveCount(0);
 expect(await page.evaluate(()=>Object.values(localStorage).some(x=>x.includes('test-code')))).toBe(false);
 await page.locator('#stats-clear').click();await expect(page.locator('#v-total')).toHaveText('—');
 await page.locator('#search-csv').setInputFiles({name:'Dates.csv',mimeType:'text/csv',buffer:Buffer.from('Date,Clicks,Impressions,CTR,Position\n2026-12-26,2,10,20%,4\n2026-12-27,1,30,3.33%,2')});
 await expect(page.locator('#search-status')).toContainText('2026-12-26');await expect(page.locator('#search-rows tr')).toHaveCount(2);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});

test('Publication resumes after reload, confirms live content, and keeps key out of storage',async({page})=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const payload=await (await page.request.get('/admin/content.json')).json();
 const sent=JSON.parse(JSON.stringify(payload));sent.person.commonName='اسم مؤكد للاختبار';
 const sha='a'.repeat(40),parent='b'.repeat(40);
 await page.addInitScript(({payload,sent,sha,parent})=>{
  // Mock at the Fetch boundary to avoid WebKit service-worker interception differences.
  const original=window.fetch.bind(window);(window as any).__cmsComplete=false;
  window.fetch=(input,init)=>{const url=String(input),complete=(window as any).__cmsComplete;
   if(url.includes('api.github.com/')&&url.includes('/actions/runs?'))return Promise.resolve(new Response(JSON.stringify({workflow_runs:[{name:'Deploy GitHub Pages',status:complete?'completed':'in_progress',conclusion:complete?'success':null}]}),{headers:{'content-type':'application/json'}}));
   if(url.includes('content.json?check='))return Promise.resolve(new Response(JSON.stringify(complete?sent:payload),{headers:{'content-type':'application/json'}}));
   return original(input,init);
  };
  if(sessionStorage.getItem('seeded'))return;sessionStorage.setItem('seeded','yes');
  localStorage.setItem('kulaib-cms-publish-key','old-secret');
  localStorage.setItem('kulaib-cms-local-v1',JSON.stringify({base:payload,draft:sent}));
  localStorage.setItem('kulaib-cms-publication-v2',JSON.stringify({sha,parent,before:payload,sent,keys:['person'],created:Date.now(),state:'submitted'}));
 },{payload,sent,sha,parent});
 await page.goto('/admin/');
 await expect(page.locator('#publication')).toBeVisible();
 await expect(page.locator('#review')).toBeDisabled();
 expect(await page.evaluate(()=>localStorage.getItem('kulaib-cms-publish-key'))).toBeNull();
 await page.reload();
 await expect(page.locator('#publication')).toBeVisible();
 await expect(page.locator('#f-person-commonName')).toHaveValue('اسم مؤكد للاختبار');
 await expect(page.locator('#refreshPublication')).toBeEnabled();
 await page.evaluate(()=>{(window as any).__cmsComplete=true});
 await page.locator('#refreshPublication').click();
 await expect(page.locator('#publication')).toBeHidden();
 expect(await page.evaluate(()=>localStorage.getItem('kulaib-cms-publication-v2'))).toBeNull();
 // Real production response is mocked only for after-build confirmation; no writes to GitHub.
 expect(errors).toEqual([]);
});

test('History restores a compatible version as a draft without publishing',async({page})=>{
 const base=await (await page.request.get('/admin/content.json')).json();
 const old=JSON.parse(JSON.stringify(base));old.person.commonName='اسم من إصدار سابق';
 const head='b'.repeat(40),version='a'.repeat(40);let writes=0;
 await page.route('https://api.github.com/**',async r=>{
  const u=new URL(r.request().url());if(r.request().method()!=='GET')writes++;
  let data:any;
  if(u.pathname.endsWith('/git/ref/heads/main'))data={object:{sha:head}};
  else if(u.pathname.endsWith('/commits'))data=[{sha:version,commit:{committer:{date:'2026-12-29T00:00:00Z'},message:'CMS test revision'}}];
  else{const k=u.pathname.match(/data\/(\w+)\.json$/)![1];data={content:Buffer.from(JSON.stringify((u.searchParams.get('ref')===version?old:base)[k])).toString('base64')}}
  await r.fulfill({json:data,headers:{'access-control-allow-origin':'*'}});
 });
 await page.goto('/admin/');await page.locator('#versions').click();
 page.once('dialog',d=>d.accept());
 await page.getByRole('button',{name:'استعادة للمسودة'}).click();
 await expect(page.locator('#f-person-commonName')).toHaveValue('اسم من إصدار سابق');
 await expect(page.locator('#review')).toBeEnabled();await page.reload();
 await expect(page.locator('#f-person-commonName')).toHaveValue('اسم من إصدار سابق');
 expect(writes).toBe(0);
});


test('Legacy editor cannot request a token or issue a direct write', async ({page})=>{
 await page.goto('/admin/');
 await expect(page.locator('input[type=password], #publish, #keyDialog, #lockKey')).toHaveCount(0);
 await expect(page.getByText(/تم إيقاف النشر المباشر ورفع الصور/)).toBeVisible();
 const checks=await page.evaluate(async ()=>{
  const endpoint=new URL('/admin/publish.mjs',location.origin).href;
  const mod=await import(/* @vite-ignore */ endpoint);
  let requests=0;
  const fake=()=>{requests++;throw Error('Unexpected network call')};
  let rejected=0;
  for(const fn of [()=>mod.publish({}, {}, 'unused',fake),()=>mod.uploadImage('test.png','', 'unused',fake)]){
    try{await fn()}catch{rejected++}
  }
  return {requests,rejected};
 });
 expect(checks).toEqual({requests:0,rejected:2});
 const input=page.locator('#f-person-commonName');
 await input.fill('مسودة اختبار محلية'); await input.blur();
 await expect(page.locator('#review')).toBeEnabled();
 await page.getByRole('button',{name:'مراجعة التعديلات'}).click();
 await expect(page.locator('#downloadPatch')).toBeEnabled();
});
