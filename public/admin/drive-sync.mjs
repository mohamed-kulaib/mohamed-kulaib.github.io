// Read-only inventory; the owner explicitly chooses what enters the publishing draft.
export const DRIVE_SETTINGS='kulaib-cms-drive-manifest-v1';
const ID=/^[A-Za-z0-9_-]{10,90}$/;
export function endpoint(value){
 const u=new URL(value);
 if(u.protocol!=='https:'||u.hostname!=='script.google.com'||u.port||u.username||u.password||u.search||u.hash||!/^\/macros\/s\/[\w-]+\/exec$/.test(u.pathname))throw Error('أدخل رابط تطبيق Google Apps Script المنتهي بـ /exec.');
 return u.href;
}
export function driveFileId(value){
 try{const u=new URL(value);if(u.origin!=='https://drive.google.com'||u.pathname.includes('/folders/')||u.pathname.includes('embeddedfolderview'))return;const id=u.pathname.match(/^\/file\/d\/([\w-]+)(?:\/|$)/)?.[1]??u.searchParams.get('id');return ID.test(id??'')?id:undefined}catch{return}
}
export function isFolder(value){
 try{const u=new URL(value);return u.origin==='https://drive.google.com'&&(/\/folders\//.test(u.pathname)||u.pathname.includes('embeddedfolderview'))}catch{return false}
}
export function normalizeInventory(data){
 if(data?.version!==1||data.ok!==true||!Array.isArray(data.files)||data.files.length>500)throw Error('تعذر قراءة قائمة Drive. راجع إعداد المجلد والتطبيق.');
 const seen=new Set(),files=[];
 for(const f of data.files){
  if(!f||!ID.test(f.id??'')||seen.has(f.id)||typeof f.name!=='string'||!f.name.trim()||f.name.length>300||typeof f.mimeType!=='string')continue;
  const type=/^image\/(jpeg|png|webp|gif|avif|heic|heif|tiff|bmp)$/.test(f.mimeType)?'gallery':/^video\/[a-z0-9.+-]+$/i.test(f.mimeType)?'videos':null;if(!type)continue;
  const key=typeof f.resourceKey==='string'&&ID.test(f.resourceKey)?f.resourceKey:'';
  seen.add(f.id);files.push({id:f.id,name:f.name,type,date:/^\d{4}-\d{2}-\d{2}$/.test(f.date??'')?f.date:'',resourceKey:key,url:'https://drive.google.com/file/d/'+f.id+'/view'+(key?'?resourcekey='+encodeURIComponent(key):'')});
 }
 return {files,truncated:data.truncated===true,skipped:Number.isSafeInteger(data.skipped)&&data.skipped>=0?data.skipped:0};
}
export async function fetchInventory(url,fetcher=fetch,signal){
 const response=await fetcher(endpoint(url),{credentials:'omit',cache:'no-store',redirect:'follow',referrerPolicy:'no-referrer',signal});
 if(!response.ok)throw Error('تعذر الاتصال بـ Drive ('+response.status+').');
 return normalizeInventory(await response.json());
}
export const selected=(rows,file)=>rows.some(r=>driveFileId(r.url)===file.id);
export function addFile(rows,file){
 if(selected(rows,file))return;
 rows.unshift({id:'drive-'+file.id,[file.type==='videos'?'title':'caption']:file.name,category:file.type==='videos'?'فيديو':'فعاليات',date:file.date||null,status:'published',url:file.url,...(file.type==='gallery'?{image:''}:{})});
}
export function removeFile(rows,file){for(let i=rows.length-1;i>=0;i--)if(driveFileId(rows[i].url)===file.id)rows.splice(i,1)}
export function thumbnail(file){return 'https://drive.google.com/thumbnail?id='+encodeURIComponent(file.id)+'&sz=w320'+(file.resourceKey?'&resourcekey='+encodeURIComponent(file.resourceKey):'')}
