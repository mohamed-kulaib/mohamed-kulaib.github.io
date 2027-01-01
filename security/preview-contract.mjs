import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
const dir=new URL('../security-dist/admin/',import.meta.url);
const [editor,html,client,analytics]=await Promise.all(['editor.mjs','index.html','publish.mjs','analytics-core.mjs'].map(p=>fs.readFile(new URL(p,dir),'utf8')));
assert.doesNotMatch(editor,/\$\('keyDialog'\)|serviceWorker\.register\(/);
assert.doesNotMatch(html,/id="keyDialog"|id="keySave"|rel="manifest"/);
assert.doesNotMatch(client,/api\.github\.com|Authorization|github_pat_/);
assert.match(client,/api\('proposals'/);assert.match(analytics,/endpoint='\/api\/stats'/);
for(const p of ['editor.mjs','publish.mjs','analytics-core.mjs'])execFileSync(process.execPath,['--check',new URL(p,dir).pathname]);
console.log('Private preview contract passed; no live writes.');
for(const p of ['complaints.html','security.html','office-reports.css','office-reports.mjs'])assert.ok((await fs.readFile(new URL(p,dir),'utf8')).length>100);
const reportJS=await fs.readFile(new URL('office-reports.mjs',dir),'utf8');
assert.doesNotMatch(reportJS,/innerHTML|location\.hash|script\.google\.com|github_pat_/);
assert.match(reportJS,/\/api\/complaints-stats/);assert.match(reportJS,/\/api\/audit/);
execFileSync(process.execPath,['--check',new URL('office-reports.mjs',dir).pathname]);

const liveAnalyticsClient=await fs.readFile(new URL('analytics.mjs',dir),'utf8');
assert.match(liveAnalyticsClient,/\$\('stats-form'\)\.requestSubmit\(\)/);
execFileSync(process.execPath,['--check',new URL('analytics.mjs',dir).pathname]);

const lifecycle=await fs.readFile(new URL('lifecycle.mjs',dir),'utf8');
assert.doesNotMatch(editor,/keyVault|github_pat_|api\.github\.com|\$\('keySave'\)/);
assert.doesNotMatch(lifecycle,/keyVault|github_pat_/);
assert.doesNotMatch(analytics,/script\.google\.com/);
for(const file of ['sw.js','manifest.webmanifest','content.json'])await assert.rejects(fs.access(new URL(file,dir)),{code:'ENOENT'});
console.log('Private build is independent of legacy public editor and excludes public service-worker cache.');

assert.match(editor,/async function liveContent\(\)\{return content\(\)\}/);
assert.ok(Array.isArray(JSON.parse(await fs.readFile(new URL('texts-index.json',dir),'utf8'))));
