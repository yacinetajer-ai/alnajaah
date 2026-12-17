import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyTask, prioritizeProviders } from '../supabase/functions/ai-gateway/routing.js';

test('classifies image attachments as vision tasks', () => {
  assert.equal(classifyTask([{role:'user',content:[{type:'image_url',image_url:{url:'data:image/png;base64,AA=='}},{type:'text',text:'اشرح الصورة'}]}]),'vision');
});

test('classifies Algerian middle-school mathematics prompts', () => {
  assert.equal(classifyTask([{role:'user',content:'حل المعادلة واحسب الجذر'}]),'math');
});

test('prioritizes vision-capable providers without mutating the source array', () => {
  const providers=[
    {name:'General model',model_id:'small-chat',priority:1},
    {name:'Gemini vision',model_id:'gemini-2.5-flash',priority:8},
    {name:'Qwen VL',model_id:'qwen-vl',priority:5}
  ];
  const ordered=prioritizeProviders(providers,'vision');
  assert.deepEqual(ordered.map(p=>p.name),['Gemini vision','Qwen VL','General model']);
  assert.equal(providers[0].name,'General model');
});

test('keeps stable priority ordering for general tasks', () => {
  const providers=[{name:'second',priority:2,created_at:'2026-01-02'},{name:'first',priority:1,created_at:'2026-01-01'}];
  assert.deepEqual(prioritizeProviders(providers,'general').map(p=>p.name),['first','second']);
});
