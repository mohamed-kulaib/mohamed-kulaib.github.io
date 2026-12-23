import test from 'node:test';
import assert from 'node:assert/strict';
import {rewrite} from '../tools/apply-texts.mjs';
test('replaces text, attributes and meta, escapes markup, leaves scripts',()=>{
 const found=new Set();
 const out=rewrite('<meta name="description" content="وصف"><a title="زر"> زر </a><script>"زر"</script>',new Map([['زر','<b>جديد'],['وصف','آخر']]),found);
 assert.equal(out,'<meta name="description" content="آخر"><a title="&lt;b&gt;جديد"> &lt;b&gt;جديد </a><script>"زر"</script>');
 assert.deepEqual([...found].sort(),['زر','وصف']);
});
