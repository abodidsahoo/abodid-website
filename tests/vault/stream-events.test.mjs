import test from 'node:test';import assert from 'node:assert/strict';
import {readSSE} from '../../src/lib/vault-stream.js';
test('SSE framing survives split UTF-8, CRLF, comments and multiline data',async()=>{
 const bytes=new TextEncoder().encode(': keepalive\r\n\r\nevent: text\r\ndata: {"text":"mémoire"}\r\n\r\nevent: done\ndata: {"answer":\ndata: "yes"}\n\n');let index=0;
 const body=new ReadableStream({pull(controller){if(index===bytes.length)controller.close();else controller.enqueue(bytes.slice(index,++index));}});
 const events=[];await readSSE(body,event=>events.push({event:event.event,data:JSON.parse(event.data)}));
 assert.deepEqual(events,[{event:'text',data:{text:'mémoire'}},{event:'done',data:{answer:'yes'}}]);
});
test('cancelling a reader aborts its body and rejects partial completion',async()=>{
 let cancelled=false;const abort=new AbortController();
 const body=new ReadableStream({start(controller){controller.enqueue(new TextEncoder().encode('data: first\n\n'));},cancel(){cancelled=true;}});
 await assert.rejects(readSSE(body,()=>abort.abort(),abort.signal),{name:'AbortError'});assert.equal(cancelled,true);
});
