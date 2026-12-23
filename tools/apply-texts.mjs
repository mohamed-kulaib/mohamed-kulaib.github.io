// بعد البناء: يفهرس نصوص الصفحات للوحة الإدارة، ويطبق التعديلات المحفوظة في src/data/texts.json.
import {readdirSync,readFileSync,writeFileSync,statSync,mkdirSync,existsSync} from 'node:fs';
import {join,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
const TOKEN=/(<!--[\s\S]*?-->|<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<(?:"[^"]*"|'[^']*'|[^'">])*>)/i;
const ATTR=/(\s(?:alt|aria-label|placeholder|title)=)"([^"]*)"/g;
const META=/<meta\b[^>]*(?:name|property)="(?:description|og:title|og:description|twitter:title|twitter:description)"/i;
const NAMED={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:'\u00a0'};
const decode=s=>s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,(m,e)=>e[0]==='#'?String.fromCodePoint(e[1].toLowerCase()==='x'?parseInt(e.slice(2),16):Number(e.slice(1))):NAMED[e]??m);
const encode=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
export const normalize=s=>decode(s).replace(/\s+/g,' ').trim();
export function rewrite(html,map,found){
 const swap=raw=>{const key=normalize(raw);if(!/[\u0600-\u06FF]/.test(key))return raw;found.add(key);if(!map.has(key))return raw;const [,a,,b]=raw.match(/^(\s*)([\s\S]*?)(\s*)$/);return a+encode(map.get(key))+b};
 return html.split(TOKEN).map((part,i)=>{
  if(!(i%2))return swap(part);
  if(/^<(!--|script|style)/i.test(part))return part;
  let tag=part.replace(ATTR,(m,name,v)=>name+'"'+swap(v)+'"');
  if(META.test(tag))tag=tag.replace(/(\scontent=)"([^"]*)"/,(m,name,v)=>name+'"'+swap(v)+'"');
  return tag;
 }).join('');
}
const pages=dir=>readdirSync(dir).flatMap(n=>{const p=join(dir,n);return statSync(p).isDirectory()?n==='admin'?[]:pages(p):p.endsWith('.html')?[p]:[]});
export function run(dist,data){
 const map=new Map(JSON.parse(readFileSync(join(data,'texts.json'))).filter(r=>r.text?.trim()).map(r=>[normalize(r.title),r.text.trim()]));
 // النصوص القادمة من ملفات البيانات تُعدَّل من أقسامها، فلا تتكرر في الفهرس.
 const managed=new Set();const walk=x=>{if(typeof x==='string')managed.add(x.replace(/\s+/g,' ').trim());else if(x&&typeof x==='object')Object.values(x).forEach(walk)};
 for(const n of readdirSync(data))if(n.endsWith('.json')&&n!=='texts.json')walk(JSON.parse(readFileSync(join(data,n))));
 const index=[];
 for(const file of pages(dist).sort()){
  const found=new Set();writeFileSync(file,rewrite(readFileSync(file,'utf8'),map,found));
  index.push({page:'/'+relative(dist,file).replace(/index\.html$/,''),texts:[...found].filter(t=>!managed.has(t))});
 }
 mkdirSync(join(dist,'admin'),{recursive:true});writeFileSync(join(dist,'admin','texts-index.json'),JSON.stringify(index));
 return index;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const root=fileURLToPath(new URL('..',import.meta.url));
 const index=run(join(root,'dist'),join(root,'src','data'));
 console.log('texts index: '+index.length+' pages, '+index.reduce((n,p)=>n+p.texts.length,0)+' strings');
}
