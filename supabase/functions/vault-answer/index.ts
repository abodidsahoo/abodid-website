import { createClient } from 'npm:@supabase/supabase-js@2.112.0';
import { answerFromVault } from '../_shared/vault-answer.js';

const allowed = (origin: string) => ['https://abodid.com','https://www.abodid.com','http://localhost:4321','http://127.0.0.1:4321'].includes(origin)
  || /^https:\/\/abodid-website-[a-z0-9]+-abodid-sahoos-projects\.vercel\.app$/.test(origin);
const client = createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{
  auth:{persistSession:false,autoRefreshToken:false},
});
Deno.serve(async(request: Request)=>{
  const origin=request.headers.get('origin')||'';
  const headers:Record<string,string>={'Cache-Control':'no-store','Vary':'Origin',
    ...(allowed(origin)?{'Access-Control-Allow-Origin':origin}:{}),
    'Access-Control-Allow-Headers':'authorization,apikey,content-type,accept',
    'Access-Control-Allow-Methods':'POST,OPTIONS','Access-Control-Max-Age':'86400'};
  const json=(body:unknown,status:number)=>Response.json(body,{status,headers});
  if(origin&&!allowed(origin))return json({error:'Ask from the vault page.'},403);
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(request.method!=='POST')return json({error:'POST required.'},405);
  if(!request.headers.get('content-type')?.includes('application/json')||Number(request.headers.get('content-length')||0)>16000)return json({error:'Invalid question request.'},400);
  let body;
  try{const raw=await request.text();if(raw.length>16000)throw Error();body=JSON.parse(raw);
    const question=body.question||body.message;if(typeof question!=='string'||question.trim().length<2||question.length>800)throw Error();
  }catch{return json({error:'Keep your question between 2 and 800 characters.'},400);}
  const abort=new AbortController();
  request.signal.addEventListener('abort',()=>abort.abort(),{once:true});
  const encoder=new TextEncoder();
  const stream=new ReadableStream({
    start(controller){
      const send=(event:string,data:unknown)=>{if(!abort.signal.aborted)controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));};
      send('status',{stage:'search',text:'Finding connections in your notes…'});
      const heartbeat=setInterval(()=>{if(!abort.signal.aborted)controller.enqueue(encoder.encode(': keep-alive\n\n'));},15000);
      answerFromVault({body,client,apiKey:Deno.env.get('OPENROUTER_API_KEY')||'',
        clientIp:request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()||'unknown',
        emit:send,signal:abort.signal,
      }).catch((error:Error)=>{if(!abort.signal.aborted){console.error('Vault answer:',error.message);send('error',{error:/^(Too many vault questions|The notes changed|Vault (search|retrieval) is temporarily)/.test(error.message) ? error.message : 'The answer was interrupted. Please try again.'});}})
        .finally(()=>{clearInterval(heartbeat);if(!abort.signal.aborted)controller.close();});
    },cancel(){abort.abort();},
  });
  return new Response(stream,{headers:{...headers,'Content-Type':'text/event-stream; charset=utf-8','X-Accel-Buffering':'no'}});
});
