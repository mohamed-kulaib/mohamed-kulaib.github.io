// No storage, no credentials in source, no visitor identifiers.
export const endpoint='https://script.google.com/macros/s/AKfycbxiT7aeDuNpbX7qhYZrYbYAWm9vgkCRIbJnDZG0u9sdyUjuGPnZyk1AbW8jER9gijVVlQ/exec';
export const visitKeys=['today','month','total','people'];
export function visitCounts(data){
 if(data?.ok!==true||!data.visits||typeof data.visits!=='object')throw Error('تعذر الوصول إلى الأرقام. تحقق من كود المكتب والاتصال.');
 const out={};for(const k of visitKeys){let n=data.visits[k];if(typeof n!=='number'||!Number.isSafeInteger(n)||n<0)throw Error('الأرقام غير متاحة من المصدر.');out[k]=n}return out;
}
export async function fetchVisits(code,fetcher=fetch,signal){
 if(typeof code!=='string'||!code.trim()||code.length>256)throw Error('أدخل كود المكتب.');
 const response=await fetcher(endpoint,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({action:'stats',code:code.trim()}),credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',signal});
 if(!response.ok)throw Error('تعذر الاتصال بمصدر الأرقام.');return visitCounts(await response.json());
}
function csvRows(text){
 const rows=[];let row=[],field='',quoted=false;
 for(let i=0;i<text.length;i++){const ch=text[i];if(ch==='"'){if(quoted&&text[i+1]==='"'){field+='"';i++}else if(!quoted&&field!=='')throw Error('صيغة CSV غير صالحة.');else quoted=!quoted}
 else if(!quoted&&ch===','){row.push(field);field=''}
 else if(!quoted&&(ch==='\n'||ch==='\r')){if(ch==='\r'&&text[i+1]==='\n')i++;row.push(field);if(row.some(x=>x.trim()))rows.push(row);row=[];field=''}
 else field+=ch}
 if(quoted)throw Error('صيغة CSV غير صالحة.');row.push(field);if(row.some(x=>x.trim()))rows.push(row);return rows;
}
const normalize=x=>x.replace(/^\uFEFF/,'').trim().toLowerCase().replace(/[٠-٩]/g,c=>'٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/[۰-۹]/g,c=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(c));
function num(s){const n=normalize(s??'').replace(/[,٬]/g,'').replace('٫','.').trim();if(!/^\d+(?:\.\d+)?$/.test(n))throw Error('قيمة رقمية غير صالحة.');const v=Number(n);if(!Number.isFinite(v)||v<0||v>1e12)throw Error('قيمة رقمية غير صالحة.');return v;}
export function parseSearchCsv(text){
 if(typeof text!=='string'||text.length>2e6)throw Error('الملف كبير أو غير صالح.');
 const [header,...rows]=csvRows(text);if(!header||!rows.length||rows.length>5000)throw Error('التقرير فارغ أو يتجاوز الحد.');
 const h=header.map(normalize);const idx=(names)=>h.findIndex(x=>names.includes(x));
 const d=idx(['date','dates','التاريخ','تاريخ']),cl=idx(['clicks','النقرات','عدد النقرات']),im=idx(['impressions','مرات الظهور','عدد مرات الظهور']),pos=idx(['position','average position','الموضع','متوسط الموضع']);
 if([d,cl,im,pos].some(i=>i<0))throw Error('اختر ملف التواريخ من تقرير أداء البحث (Date, Clicks, Impressions, Position).');
 const dates=new Set();let clicks=0,impressions=0,weighted=0;
 const data=rows.map(row=>{const date=normalize(row[d]??'');if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||dates.has(date)||Number.isNaN(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)throw Error('تواريخ غير صالحة أو مكررة.');dates.add(date);const a=num(row[cl]),b=num(row[im]),p=num(row[pos]);if(!Number.isSafeInteger(a)||!Number.isSafeInteger(b)||a>b||p>10000)throw Error('قيم التقرير غير صالحة.');clicks+=a;impressions+=b;weighted+=p*b;return {date,clicks:a,impressions:b}});
 data.sort((a,b)=>b.date.localeCompare(a.date));return {clicks,impressions,ctr:impressions?100*clicks/impressions:null,position:impressions?weighted/impressions:null,rows:data,from:data.at(-1).date,to:data[0].date};
}
