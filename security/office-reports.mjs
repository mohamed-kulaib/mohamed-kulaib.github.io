// Server-side allowlist. No raw provider payload or personal data crosses the boundary.
const number=x=>{if(!Number.isSafeInteger(x)||x<0)throw Error('invalid count');return x};
const text=x=>{if(typeof x!=='string'||x.length>128||/[<>\u0000-\u001f]/.test(x))throw Error('invalid category');return x};
const counts=(o,keys)=>Object.fromEntries(keys.map(k=>[k,number(o?.[k])]));
export function sanitizeReport(data,complaints=false){
 if(data?.ok!==true)throw Error('invalid report');
 const visits=counts(data.visits,['today','month','total','people']);
 if(!complaints)return {ok:true,visits};
 // Only existing operational fields; never export raw rows, names or phone numbers.
 const status=counts(data.status,['جديدة','قيد المتابعة','أُرسلت للجهة المختصة','تم الحل']);
 const series=o=>Object.fromEntries(Object.entries(o||{}).slice(0,100).map(([k,v])=>[text(k),number(v)]));
 const attention=(Array.isArray(data.attention)?data.attention:[]).slice(0,100).map(a=>({ref:text(a.ref),sector:text(a.sector),area:text(a.area),days:number(a.days),late:a.late===true}));
 return {ok:true,visits,total:number(data.total),month:number(data.month),late:number(data.late),status,sector:series(data.sector),area:series(data.area),attention};
}
