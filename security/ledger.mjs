// The ledger accepts internal bindings only, never client-supplied identifiers.
// No IP address, email, user agent, or citizen form data is retained.
export const WINDOW=15*60*1000;
export const RETENTION=14*24*60*60*1000;
export function record(state,{subject,kind,now=Date.now()}){
 const next={buckets:{},events:[]};
 for(const [k,v] of Object.entries(state?.buckets||{}))if(v.until>now)next.buckets[k]=v;
 next.events=(state?.events||[]).filter(e=>e.at>now-RETENTION).slice(-499);
 if(kind==='audit')return {next,allowed:true,events:next.events};
 if(kind==='check'){const v=next.buckets['denied:'+subject];return {next,allowed:!v||v.count<5,retryAfter:v?Math.max(1,Math.ceil((v.until-now)/1000)):0}}
 const limit=kind==='denied'?5:kind==='proposal'||kind==='oauth_start'?10:100;
 const k=kind+':'+subject;
 let bucket=next.buckets[k]||{count:0,until:now+WINDOW};
 if(Object.keys(next.buckets).length>=5000&&!Object.hasOwn(next.buckets,k))return {next,allowed:false,retryAfter:900};
 const previous=bucket.count;bucket={count:Math.min(previous+1,limit+1),until:bucket.until};next.buckets[k]=bucket;
 if(previous<=limit) next.events.push({at:now,subject,kind,blocked:bucket.count>=limit,attempts:bucket.count});
 return {next,alert:kind==='denied'&&previous<limit&&bucket.count>=limit,allowed:bucket.count<limit,retryAfter:Math.max(1,Math.ceil((bucket.until-now)/1000))};
}
export class OfficeLedger {
 constructor(ctx){this.ctx=ctx}
 async fetch(request){
  const body=await request.json();
  if(!['denied','proposal','audit','login','accepted','check','oauth_start'].includes(body.kind)||typeof body.subject!=='string'||!/^[a-f0-9]{32}$/.test(body.subject))return Response.json({error:'invalid'},{status:400});
  // Serialized updates: one global durable object; use its transaction to prevent races.
  const result=await this.ctx.storage.transaction(async tx=>{
    const r=record(await tx.get('ledger'),{subject:body.subject,kind:body.kind});await tx.put('ledger',r.next);return {allowed:r.allowed,retryAfter:r.retryAfter,events:r.events,alert:r.alert===true};
  });
  if(result.alert)console.warn(JSON.stringify({event:'office_security_rate_limit',kind:'denied',at:Date.now()}));
  if((await this.ctx.storage.getAlarm())===null)await this.ctx.storage.setAlarm(Date.now()+24*60*60*1000);
  return Response.json(result);
 }
 async alarm(){
  await this.ctx.storage.transaction(async tx=>{const r=record(await tx.get('ledger'),{kind:'audit',subject:'',now:Date.now()});await tx.put('ledger',r.next);});
  await this.ctx.storage.setAlarm(Date.now()+24*60*60*1000);
 }
}
