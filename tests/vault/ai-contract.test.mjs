import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {VAULT_SYSTEM_PROMPT,buildVaultAnswerMessages,rewriteVaultSearchQuery,getVaultChatModels,streamVaultAnswer} from '../../supabase/functions/_shared/vault-ai.js';
import {needsVaultRewrite} from '../../supabase/functions/_shared/vault-answer.js';
const baseline=JSON.parse(readFileSync(new URL('./fixtures/ai-prompts.json',import.meta.url)));
const options={question:'What connects memory and photography?',rows:[{note_title:'Memory',heading:'Images',tags:['memory'],chunk_text:'Photographs can evoke memories.'}],history:[{role:'user',content:'Tell me about photographs.'}],searchQuery:'memory and photographs',allowModelKnowledgeFallback:true,outsideKnowledgeHint:'Example alias'};

test('the working system and answer prompts are byte-for-byte unchanged',()=>{
 assert.equal(createHash('sha256').update(VAULT_SYSTEM_PROMPT).digest('hex'),baseline.systemHash);
 assert.deepEqual(buildVaultAnswerMessages(options),baseline.answer);
});
test('follow-up rewriting preserves its exact prompt and history',async(t)=>{
 const previous=process.env.OPENROUTER_API_KEY;process.env.OPENROUTER_API_KEY='test';
 try{t.mock.method(globalThis,'fetch',async(_url,request)=>{
   assert.deepEqual(JSON.parse(request.body).messages,baseline.rewrite);
   return Response.json({choices:[{message:{content:'{"search_query":"NID National Institute of Design","used_history":true}'}}]});
 });
 const result=await rewriteVaultSearchQuery({question:'What is its full name?',history:[{role:'user',content:'Tell me about NID.'}]});
 assert.equal(result.usedHistory,true);assert.match(result.searchQuery,/NID/);
 }finally{if(previous===undefined)delete process.env.OPENROUTER_API_KEY;else process.env.OPENROUTER_API_KEY=previous;}
});
test('retired defaults are skipped while working configured models remain first',()=>{
 const old=process.env.OPENROUTER_VAULT_CHAT_MODELS;
 process.env.OPENROUTER_VAULT_CHAT_MODELS='google/gemini-2.5-flash,openai/gpt-4.1-mini';
 try{assert.equal(getVaultChatModels()[0],'openai/gpt-4.1-mini');assert.ok(!getVaultChatModels().includes('google/gemini-2.5-pro'));}
 finally{if(old===undefined)delete process.env.OPENROUTER_VAULT_CHAT_MODELS;else process.env.OPENROUTER_VAULT_CHAT_MODELS=old;}
});
test('adaptive routing always rewrites history, acronyms and ambiguous questions',()=>{
 assert.equal(needsVaultRewrite('What do the notes say about nostalgia and memory?',[]),false);
 for(const question of ['What is NID?','How does that relate to photography?','Tell me more','What does its name mean in this context?'])assert.equal(needsVaultRewrite(question,[]),true);
 assert.equal(needsVaultRewrite('What do the notes say about nostalgia and memory?',[{role:'user',content:'Earlier topic'}]),true);
});
test('streaming uses the original messages and never appends a fallback after partial text',async(t)=>{
 const old=process.env.OPENROUTER_API_KEY;process.env.OPENROUTER_API_KEY='test';let calls=0;const text=[];
 t.mock.method(globalThis,'fetch',async(_url,request)=>{
  calls++;const body=JSON.parse(request.body);assert.deepEqual(body.messages,baseline.answer);
  assert.equal(body.temperature,0.35);assert.equal(body.max_tokens,900);assert.equal(body.stream,true);
  return new Response('data: {"choices":[{"delta":{"content":"Partial"}}]}\n\ndata: {"error":{"message":"failure"}}\n\n');
 });
 try{await assert.rejects(streamVaultAnswer(options,chunk=>text.push(chunk)),/interrupted/);assert.deepEqual(text,['Partial']);assert.equal(calls,1);}
 finally{if(old===undefined)delete process.env.OPENROUTER_API_KEY;else process.env.OPENROUTER_API_KEY=old;}
});
