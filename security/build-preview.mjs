import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const dist=path.join(root,'dist'),out=path.join(root,'security-dist'),admin=path.join(out,'admin');
// The private editor has its own reviewed source. Never transform or restore the
// retired PAT editor from the public build; the public and private UIs are independent.
await fs.rm(out,{recursive:true,force:true});
await fs.mkdir(admin,{recursive:true});
for(const file of ['QR-LICENSE.txt','admin.css','core.mjs','icon-192.svg','icon-512.svg','media-links.mjs','qr.mjs','texts-index.json']){
 await fs.copyFile(path.join(dist,'admin',file),path.join(admin,file));
}
await fs.cp(path.join(dist,'images'),path.join(out,'images'),{recursive:true});
await fs.cp(path.join(root,'security','preview-ui'),admin,{recursive:true});
await fs.cp(path.join(root,'security','ui'),admin,{recursive:true});
await fs.copyFile(path.join(root,'security','secure-publish.mjs'),path.join(admin,'publish.mjs'));
console.log('Protected preview generated from reviewed private UI; no public deployment performed.');
