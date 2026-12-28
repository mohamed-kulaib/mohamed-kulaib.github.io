const safeUrl=value=>{try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port?u:null}catch{return null}};
const driveID=/^[\w-]{10,150}$/;
const ytID=/^[\w-]{11}$/;
export function isFolder(value){const u=safeUrl(value);return !!u&&u.hostname==='drive.google.com'&&(/\/folders(?:\/|$)/.test(u.pathname)||u.pathname==='/embeddedfolderview')}
export function mediaLink(value,type){
 const u=safeUrl(typeof value==='string'?value.trim():'');if(!u)return null;
 if(u.hostname==='drive.google.com'&&!isFolder(value)){
  const id=u.pathname.match(/^\/file\/d\/([\w-]+)(?:\/(?:view|preview|edit))?\/?$/)?.[1]??(['/open','/uc','/thumbnail'].includes(u.pathname)?u.searchParams.get('id'):null);
  if(!id||!driveID.test(id))return null;
  const raw=u.searchParams.get('resourcekey')??'',key=/^[\w-]{10,90}$/.test(raw)?raw:'',suffix=key?'?resourcekey='+key:'';
  const root='https://drive.google.com/file/d/'+id;
  return {provider:'Drive',id,key:'drive:'+id,url:root+'/view'+suffix,preview:root+'/preview'+suffix,thumbnail:'https://drive.google.com/thumbnail?id='+id+'&sz=w1200'+(key?'&resourcekey='+key:'')};
 }
 if(type!=='videos')return null;
 let id=null;
 if(u.hostname==='youtu.be')id=u.pathname.match(/^\/([\w-]+)\/?$/)?.[1];
 else if(['youtube.com','www.youtube.com','m.youtube.com','www.youtube-nocookie.com','youtube-nocookie.com'].includes(u.hostname))id=u.pathname==='/watch'?u.searchParams.get('v'):u.pathname.match(/^\/(?:shorts|live|embed)\/([\w-]+)\/?$/)?.[1];
 if(!id||!ytID.test(id))return null;
 return {provider:'YouTube',id,key:'youtube:'+id,url:'https://www.youtube.com/watch?v='+id,preview:'https://www.youtube-nocookie.com/embed/'+id+'?autoplay=1',thumbnail:'https://i.ytimg.com/vi/'+id+'/hqdefault.jpg'};
}
