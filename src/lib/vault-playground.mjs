// Public-note playground. No external services, no generated claims.
export function createIndex(notes) {
 const byTag = new Map(), byId = new Map();
 for (const note of notes) {
  byId.set(note.id,note);
  for (const tag of note.tags) {
   if (!byTag.has(tag)) byTag.set(tag,[]);
   byTag.get(tag).push(note.id);
  }
 }
 return {notes,byTag,byId};
}

export function pick(items, rng=Math.random) {return items.length ? items[Math.min(items.length-1,Math.floor(rng()*items.length))] : null;}

export function shared(a,b){return a.tags.filter(t=>b.tags.includes(t));}

export function findTrail(index, start, goal) {
 if(!index.byId.has(start)||!index.byId.has(goal)) return null;
 const queue=[start], prev=new Map([[start,null]]), visitedTags=new Set();
 for(let i=0;i<queue.length;i++){
  const id=queue[i];
  if(id===goal){const result=[];let cur=id;while(cur!==null){const step=prev.get(cur);result.unshift({note:index.byId.get(cur),via:step?.tag??null});cur=step?.id??null;}return result;}
  for(const tag of [...index.byId.get(id).tags].sort((a,b)=>index.byTag.get(a).length-index.byTag.get(b).length)){
   if(visitedTags.has(tag))continue;visitedTags.add(tag);
   for(const next of index.byTag.get(tag)){if(prev.has(next))continue;prev.set(next,{id,tag});queue.push(next);}
  }
 }
 return null;
}

export function collide(index, rng=Math.random, avoid="") {
 const pool=index.notes.filter(n=>n.tags.length);
 if(pool.length<2)return null;
 const a=pick(pool,rng);
 const candidates=pool.filter(n=>n.id!==a.id&&!shared(a,n).length);
 const distinct=candidates.filter(n=>[a.id,n.id].sort().join("|")!==avoid);
 const b=pick(distinct.length?distinct:candidates,rng);
 return b?{a,b,key:[a.id,b.id].sort().join("|")}:null;
}

export function makeRound(index,rng=Math.random) {
 const eligible=[...index.byTag].filter(([tag,ids])=>ids.length>=2);
 const tagPool=[...index.byTag.keys()];
 if(tagPool.length<3)return null;
 const first=Math.floor(rng()*eligible.length);
 for(let i=0;i<eligible.length;i++){
  const [answer,ids]=eligible[(first+i)%eligible.length];
  const a=index.byId.get(pick(ids,rng));
  const b=index.byId.get(pick(ids.filter(id=>id!==a.id),rng));
  const common=shared(a,b);
  const wrong=tagPool.filter(t=>!a.tags.includes(t)&&!b.tags.includes(t));
  if(wrong.length<2)continue;
  const d1=pick(wrong,rng),d2=pick(wrong.filter(t=>t!==d1),rng);
  const options=[answer,d1,d2];for(let j=options.length-1;j>0;j--){const k=Math.floor(rng()*(j+1));[options[j],options[k]]=[options[k],options[j]];}
  return {a,b,answer,options,common};
 }
 return null;
}
