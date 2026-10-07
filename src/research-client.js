const QUEUE_KEY='coffee-in-words.fw-pending.v1';
export function createResearchLogger({fetcher=globalThis.fetch?.bind(globalThis),storage}={}) {
 if(!storage){try{storage=globalThis.localStorage;}catch{}}
 let queue=[];try{queue=JSON.parse(storage?.getItem(QUEUE_KEY)||'[]');if(!Array.isArray(queue))queue=[];}catch{}
 const tokens=new Map();let sending=null;
 const persist=()=>{try{if(!storage)return false;storage.setItem(QUEUE_KEY,JSON.stringify(queue));return true;}catch{return false;}};
 async function call(action,body,token) {
   const response=await fetcher('/api/research?action='+action,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
   const result=await response.json();
   if(!response.ok)throw new Error(result.error||'서버 기록 연결 실패');
   return result;
 }
 async function connect(s,code) {
   if(s.recordingMode!=='experiment')return {ready:false,practice:true};
   if(!code)return {ready:false,message:'서버 기록 코드 없음 · 이 기기에 임시 보관'};
   try{
     const result=await call('session',{sessionId:s.id,participant:s.participant,coffeeId:s.coffeeId,startedAt:s.startedAt,vocabularyVersion:s.vocabularyVersion,contentVersion:s.contentVersion},code);
     tokens.set(s.id,result.token);s.serverLogStatus='connected';flush();return {ready:true};
   }catch(error){s.serverLogStatus='offline';return {ready:false,message:error.message+' · 이 기기에 임시 보관'};}
 }
 function enqueue(s,event) {
   if(s.recordingMode!=='experiment')return;
   queue.push({session:{id:s.id,participant:s.participant,coffeeId:s.coffeeId,startedAt:s.startedAt,vocabularyVersion:s.vocabularyVersion,contentVersion:s.contentVersion,recordingMode:'experiment'},event});
   const saved=persist();s.serverLogStatus=saved?'pending':'storage-error';
   flush();return saved;
 }
 async function flush() {
   if(sending)return sending;
   sending=(async()=>{
     let item;
     while((item=queue.find(q=>tokens.has(q.session.id)))){
       const token=tokens.get(item.session.id);
       try{await call('event',item.event,token);queue=queue.filter(x=>x.event.id!==item.event.id);persist();}
       catch{break;}
     }
   })();
   try{await sending;}finally{sending=null;}
 }
 async function retry(code) {
   for(const s of new Map(queue.map(q=>[q.session.id,q.session])).values())await connect(s,code);
   await flush();return queue.length;
 }
 globalThis.addEventListener?.('online',()=>flush());
 return {connect,enqueue,flush,retry,pending:()=>structuredClone(queue),pendingCount:()=>queue.length};
}
