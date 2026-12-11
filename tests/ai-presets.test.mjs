import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
test('home page presents Alnajaah AI first and built-in presets require only API keys',async()=>{
 const html=await read('index.html'),module=await read('src/ai-presets.js');
 assert.ok(html.indexOf('<section id="aiTutor"')<html.indexOf('<section id="lessons"'));
 assert.match(html,/id="aiBuiltInPresets"/);assert.match(html,/إضافة نموذج أو مزود مخصص/);
 assert.match(module,/name="api_key" type="password"/);assert.match(module,/provider_type:p\[2\],model_id:p\[3\],base_url:p\[4\],api_key:key/);
 for(const id of ['gpt-5.5','gemini-3.8-flash','claude-sonnet-5-5','openai/gpt-oss-120b','nvidia/nemotron-3-ultra:free','nvidia/nemotron-3.5-lightning-30b-a3b','nvidia/nemotron-3-nano-30b-a3b'])assert.ok(module.includes(id),id);
 assert.match(module,/ai-gateway/);
});
