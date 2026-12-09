import { createHash, createHmac } from 'node:crypto';
import {
  VAULT_SYSTEM_PROMPT, buildVaultAnswerMessages, createEmbedding, extractKeywordTerms,
  getBooleanEnv, getVaultChatModels, getVaultEmbeddingModel, mergeRetrievedRows,
  normalizeChatHistory, rewriteVaultSearchQuery, serializeSource, streamVaultAnswer,
} from './vault-ai.js';
import { groupSourcesByNote, remapVisibleCitations } from './vault-sources.js';

const hash = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
export function needsVaultRewrite(question, history) {
  return history.length > 0 || question.trim().split(/\s+/).length < 6
    || /\b[A-Z][A-Z\d&]{1,}\b/.test(question)
    || /\b(it|that|this|those|they|them|previous|above|its|their)\b/i.test(question);
}
const cleanFilter = (value) => typeof value === 'string' && value.trim() ? value.trim().slice(0,300) : null;

export async function answerFromVault({ body, client, apiKey, clientIp, emit, signal }) {
  const start = performance.now();
  const question = typeof (body.question || body.message) === 'string' ? (body.question || body.message).trim() : '';
  if (question.length < 2 || question.length > 800) throw new Error('Keep your question between 2 and 800 characters.');
  const history = normalizeChatHistory(body.history);
  const filters = { tag: cleanFilter(body.filters?.tag)?.replace(/^#/,'') || null,
    folder: cleanFilter(body.filters?.folder || body.filters?.folder_path),
    filePath: cleanFilter(body.filters?.filePath || body.filters?.file_path) };
  const allowModelKnowledgeFallback = getBooleanEnv('VAULT_CHAT_ALLOW_MODEL_KNOWLEDGE',true);
  const rewriteEnabled = getBooleanEnv('VAULT_CHAT_ENABLE_QUERY_REWRITE',true);
  const adaptive = getBooleanEnv('VAULT_CHAT_ADAPTIVE_REWRITE',true);
  const models = getVaultChatModels();
  const embeddingModel = getVaultEmbeddingModel();
  const policy = { version: 1, models, embeddingModel, rewriteEnabled, adaptive, allowModelKnowledgeFallback,
    prompt: buildVaultAnswerMessages({ question:'',rows:[],allowModelKnowledgeFallback }), system:VAULT_SYSTEM_PROMPT };
  // Completed answers are scoped to a browser session and the entire recent
  // conversation. Similar wording never substitutes for an exact cache match.
  const session = typeof body.sessionId === 'string' && /^[a-f0-9-]{36}$/i.test(body.sessionId) ? body.sessionId : null;
  const answerKey = session ? hash([session,question,history,filters,policy]) : null;
  const rewriteKey = hash([question,history,models,'rewrite-v1']);
  const clientHash = createHmac('sha256',apiKey).update(`vault:${clientIp}`).digest('hex');
  const { data: prepared, error: preparationError } = await client.rpc('prepare_vault_answer', {
    p_client_hash:clientHash,p_answer_key:answerKey,p_rewrite_key:rewriteKey,
  });
  if (preparationError || !prepared) throw new Error('Vault search is temporarily unavailable.');
  if (!prepared.allowed) throw new Error('Too many vault questions. Please try again shortly.');
  if (prepared.answer) {
    emit('done',{...prepared.answer,cached:true,timing:{totalMs:Math.round(performance.now()-start)}});
    return;
  }
  let rewrite = {searchQuery:question,rewritten:false,outsideKnowledgeHint:null};
  let usedRewrite = false;
  const rewriteQuery = async () => {
    usedRewrite = true;
    emit('status',{stage:'search',text:'Finding connections in your notes…'});
    rewrite = prepared.rewrite || await rewriteVaultSearchQuery({question,history,signal});
    if (!prepared.rewrite && !rewrite.error) {
      await client.rpc('cache_vault_text',{p_kind:'rewrite',p_key_hash:rewriteKey,p_payload:rewrite});
    }
  };
  if (rewriteEnabled && (prepared.rewrite || !adaptive || needsVaultRewrite(question,history))) await rewriteQuery();

  const retrieve = async (query) => {
    const embeddingKey = hash([query.normalize('NFKC').replace(/\s+/g,' ').trim(),embeddingModel,1536]);
    const args = {p_query:query,p_terms:extractKeywordTerms(query),p_embedding_key:embeddingKey,
      p_model:embeddingModel,p_tag:filters.tag,p_folder:filters.folder,p_file_path:filters.filePath};
    let result = await client.rpc('retrieve_vault_context',args);
    if (result.error) throw new Error('Vault retrieval is temporarily unavailable.');
    if (result.data?.needsEmbedding) {
      // Cancellation belongs to this visitor; persistent vectors are shared
      // only after a successful provider response is stored in Postgres.
      const embedding = await createEmbedding(query,{signal});
      if (embedding.length !== 1536 || !embedding.every(Number.isFinite)) throw new Error('Invalid vault search vector.');
      result = await client.rpc('retrieve_vault_context',{...args,p_embedding:embedding});
      if (result.error) throw new Error('Vault retrieval is temporarily unavailable.');
    }
    if (!Array.isArray(result.data?.vectorRows) || !Array.isArray(result.data?.keywordRows)) throw new Error('Vault retrieval returned an invalid result.');
    return result.data;
  };
  let retrieval = await retrieve(rewrite.searchQuery || question);
  // Conservative direct path: weaker first-turn matches retain the original
  // rewrite-and-retrieve path, including alias expansion and source hints.
  if (rewriteEnabled && adaptive && !usedRewrite
      && Math.max(0,...retrieval.vectorRows.map(row=>row.similarity || 0)) < 0.40) {
    await rewriteQuery();
    retrieval = await retrieve(rewrite.searchQuery || question);
  }
  const rows = mergeRetrievedRows(retrieval.vectorRows,retrieval.keywordRows).slice(0,12);
  const sources = rows.map((row,index)=>serializeSource(row,{citationNumber:index+1,excerptLength:760}));
  emit('notes',{sources});
  emit('status',{stage:'answer',text:rows.length?'Preparing an answer from your notes…':'Preparing an answer…'});
  const retrievalMs = Math.round(performance.now()-start);
  let firstTextMs = null;
  const answer = rows.length || allowModelKnowledgeFallback ? await streamVaultAnswer({
    question,rows,history,searchQuery:rewrite.searchQuery || question,allowModelKnowledgeFallback,
    outsideKnowledgeHint:rewrite.outsideKnowledgeHint,
  },text=>{if(firstTextMs===null)firstTextMs=Math.round(performance.now()-start);emit('text',{text});},signal)
    : {answer:'I could not find enough relevant public notes in the vault to answer that well.'};
  const remapped = remapVisibleCitations(answer.answer,sources);
  const payload = {...remapped,source_notes:groupSourcesByNote(remapped.sources)};
  {
    const saved = await client.rpc('cache_vault_text',{p_kind:'answer',p_key_hash:answerKey,
      p_payload:payload,p_revision:retrieval.revision});
    if (saved.error) console.warn('Vault answer cache unavailable:',saved.error.code);
    // A privacy/edit change during generation invalidates its visible evidence.
    if (saved.data === false) throw new Error('The notes changed while preparing this answer. Please try again.');
  }
  emit('done',{...payload,cached:false,timing:{retrievalMs,firstTextMs,totalMs:Math.round(performance.now()-start)}});
}
