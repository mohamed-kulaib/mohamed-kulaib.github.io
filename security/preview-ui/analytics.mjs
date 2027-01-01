import {fetchVisits,visitKeys,parseSearchCsv} from './analytics-core.mjs';
const $=id=>document.getElementById(id),fmt=new Intl.NumberFormat('ar-EG'),write=(id,value)=>{$(id).textContent=value===null?'—':fmt.format(value)};
let current=null;
function clearVisits(){current?.abort();current=null;$('stats-code').value='';visitKeys.forEach(k=>write('v-'+k,null));$('stats-load').disabled=false;$('stats-status').textContent='تم إخفاء الأرقام.'}
$('stats-clear').addEventListener('click',clearVisits);
$('stats-form').addEventListener('submit',async e=>{
 e.preventDefault();const code=$('stats-code').value;current?.abort();const request=new AbortController();current=request;const timer=setTimeout(()=>request.abort(),25000);$('stats-load').disabled=true;$('stats-code').value='';visitKeys.forEach(k=>write('v-'+k,null));$('stats-status').textContent='جارٍ تحميل الأرقام…';
 try{const v=await fetchVisits(code,fetch,request.signal);if(current!==request)return;visitKeys.forEach(k=>write('v-'+k,v[k]));$('stats-status').textContent='آخر تحديث: '+new Date().toLocaleString('ar-EG',{timeZone:'Africa/Cairo'})}
 catch(e){if(current===request)$('stats-status').textContent='تعذر تحميل الأرقام. راجع صلاحية الجلسة والاتصال.'}
 finally{clearTimeout(timer);if(current===request){current=null;$('stats-load').disabled=false}}
});
let importSeq=0;
$('search-csv').addEventListener('change',async()=>{const file=$('search-csv').files[0],seq=++importSeq;for(const key of ['clicks','impressions','ctr','position'])write('s-'+key,null);$('search-rows').replaceChildren();$('date-report').hidden=true;if(!file)return;
 try{if(file.size>2e6)throw Error('الملف كبير.');const r=parseSearchCsv(await file.text());if(seq!==importSeq)return;write('s-clicks',r.clicks);write('s-impressions',r.impressions);$('s-ctr').textContent=r.ctr===null?'—':fmt.format(Math.round(r.ctr*100)/100)+'%';write('s-position',r.position===null?null:Math.round(r.position*100)/100);$('search-status').textContent='فترة التقرير: '+r.from+' — '+r.to+' · '+r.rows.length+' يوم';for(const day of r.rows.slice(0,14)){const tr=document.createElement('tr');for(const val of [day.date,fmt.format(day.impressions),fmt.format(day.clicks)]){const td=document.createElement('td');td.textContent=val;tr.append(td)}$('search-rows').append(tr)}$('date-report').hidden=false}
 catch(e){if(seq===importSeq)$('search-status').textContent=e.message||'تعذر قراءة الملف.'}
});
window.addEventListener('pagehide',clearVisits);

$('stats-form').requestSubmit();
