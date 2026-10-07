// Literal vocabulary mentions, not sentiment, taste accuracy, or semantic inference.
export const DETECTOR_VERSION='fw-literal-ko-en-v1';
const escapeRx=s=>s.replace(/[.*+?^$()|[\]\\]/g,'\\$&');
const additions={
 'flavor-chamomile':['카모마일'], 'flavor-jasmine':['자스민','쟈스민'],
 'flavor-caramelized':['카라멜','캐러멜'], 'flavor-smoky':['훈연','스모키'],
 'flavor-prune':['푸룬','건자두'], 'flavor-acetic-acid':['초산','아세트산'],
 'flavor-butyric-acid':['부티르산','낙산'], 'flavor-citric-acid':['구연산','시트르산'],
 'flavor-malic-acid':['사과산','말산'], 'flavor-raw':['날것'],
 'flavor-moldy-damp':['곰팡이','축축한'], 'flavor-musty-dusty':['먼지 냄새'],
 'minor:Nutty/Cocoa:Cocoa':['카카오','코코아']
};
const suffix='(?:은|는|이|가|을|를|에|의|도|랑|와|과|로|처럼|같|향|맛|인|하고|이나|이라|인데|이에|예요|네요|입니다|스럽|스러)';
export function createFlavorDetector(dataset) {
 const entries=[], add=(id,english,korean,tier,category,subcategory)=>{
   if(entries.some(e=>e.id===id))return;
   const aliases=[english,korean,korean.replace(/\s*\([^)]*\)/g,'').trim(),...(additions[id]||[])].filter(Boolean);
   entries.push({id,english,korean,tier,category,subcategory,aliases:[...new Set(aliases)]});
 };
 for(const t of dataset.terms) {
   add('major:'+t.category,t.category,dataset.categoryLabels[t.category],1,t.category,null);
   add('minor:'+t.category+':'+t.subcategory,t.subcategory,dataset.categoryLabels[t.subcategory],2,t.category,t.subcategory);
   add(t.id,t.expertOriginal,t.expert,3,t.category,t.subcategory);
 }
 const patterns=entries.flatMap(entry=>entry.aliases.map(alias=>{
   const korean=/[가-힣]/.test(alias), pattern=escapeRx(alias).replace(/\s+/g,'\\s+');
   return {entry,regex:new RegExp(`(?<![\\p{L}\\p{N}])${pattern}(?=$|[^\\p{L}\\p{N}]${korean?'|'+suffix:''})`,'giu')};
 }));
 return text=>{
   const candidates=[];
   for(const {entry,regex} of patterns)for(const m of text.matchAll(regex))candidates.push({...entry,aliases:undefined,matchedText:m[0],start:m.index,end:m.index+m[0].length,ambiguous:entry.id==='flavor-pear'});
   // Prefer a complete, specific term over its contained parent or another shorter word.
   candidates.sort((a,b)=>(b.end-b.start)-(a.end-a.start)||b.tier-a.tier);
   const chosen=[];
   for(const c of candidates)if(!chosen.some(x=>c.start<x.end&&c.end>x.start))chosen.push(c);
   return chosen.sort((a,b)=>a.start-b.start);
 };
}
export function finalizeMentionEvent({session,turn,text,attempt,detect,now=Date.now()}) {
 const occurrences=new Map();
 const matches=detect(text).map(m=>{
   const nth=occurrences.get(m.id)||0;occurrences.set(m.id,nth+1);
   const seen=attempt?.firstSeen?.[m.id]?.[nth];
   const observedAt=seen?.at || new Date(now).toISOString();
   return {...m,observedAt,sessionElapsedMs:seen?.elapsedMs ?? Math.max(0,now-Date.parse(session.startedAt)),timingSource:seen?'first-recognition-observation':'final-recognition-only'};
 });
 return {id:attempt?.id || crypto.randomUUID(),kind:'voice.final',sessionId:session.id,turnId:turn.id,coffeeId:session.coffeeId,recognizedAt:new Date(now).toISOString(),sessionElapsedMs:Math.max(0,now-Date.parse(session.startedAt)),detectorVersion:DETECTOR_VERSION,transcript:text,matches};
}
