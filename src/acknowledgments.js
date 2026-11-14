import { flavorCues, referenceFocus } from './elaboration-prompts.js';

// Prepared wording only. This policy is copied into each new room alongside
// its script; it never changes RP3 classification, questions, or source content.
export const ACKNOWLEDGMENT_POLICY={
  version:'contextual-acknowledgments-2026-11-14-v2',
  intent:{
    uncertain:['정확한 이름을 고르지 않아도 돼요.','아직 애매한 채로 두어도 괜찮아요.','서둘러 정할 필요는 없어요.','떠오르는 만큼만 이야기해 주세요.'],
    correction:['처음 표현과 달라져도 괜찮아요.','지금 더 가까운 느낌을 기준으로 볼게요.','새롭게 느낀 쪽으로 이어가 볼게요.'],
    reject:['안내에 맞추지 않아도 돼요.','설명과 다르게 느낄 수도 있어요.','직접 느끼신 쪽을 기준으로 할게요.'],
    skip:['네, 이 부분은 넘어갈게요.','여기까지 이야기해도 괜찮아요.','더 설명하지 않고 이어갈게요.'],
    agree:['네, 이어서 살펴볼게요.','그 느낌을 두고 이어가 볼게요.','그럼 이어서 비교해 볼게요.'],
    agreePrompt:['한 가지만 더 여쭤볼게요.','조금만 더 짚어볼게요.','그 느낌을 조금 더 풀어볼게요.'],
    question:['그 질문에 대한 설명은 아직 준비되어 있지 않아요.','지금은 그 부분에 답할 수 있는 자료가 없어요.','준비된 설명만으로는 답하기 어려운 질문이에요.'],
    unchanged:['달라진 점이 없어도 괜찮아요.','비슷하게 느껴진 것도 하나의 경험이에요.','꼭 차이를 찾아야 하는 건 아니에요.']
  },
  focus:{
    reference:['떠올린 대상의 특징을 조금 더 짚어볼게요.','닮았다고 느낀 부분을 더 살펴볼게요.','그 인상을 조금 더 구체적으로 이어가 볼게요.'],
    sweet:['단맛의 느낌부터 짚어볼게요.','단맛도 여러 느낌으로 나눠볼 수 있어요.','단맛을 조금 더 구분해 볼게요.'],
    bitter:['쓴맛이 느껴지는 때를 짚어볼게요.','쓴맛이 나타나는 순간에 초점을 맞춰볼게요.','쓴맛을 조금 더 나눠서 살펴볼게요.'],
    sour:['산미의 느낌부터 살펴볼게요.','신맛도 여러 느낌으로 구분해 볼 수 있어요.','산미와 닮은 경험을 떠올려볼게요.'],
    nutty:['고소함을 조금 더 구분해 볼게요.','고소한 느낌에서부터 시작해 볼게요.','고소함과 닮은 경험을 떠올려볼게요.'],
    roasted:['구운 듯한 느낌부터 살펴볼게요.','구운 느낌도 향과 맛으로 나눠볼 수 있어요.','구수하거나 그을린 느낌을 짚어볼게요.'],
    fruity:['과일 같은 느낌을 조금 더 좁혀볼게요.','과일을 떠올리게 한 느낌부터 살펴볼게요.','익숙한 과일의 향과 비교해 볼게요.'],
    floral:['향긋함을 조금 더 구분해 볼게요.','떠오르는 향을 실마리로 삼아볼게요.','익숙한 향과 연결해 볼게요.'],
    spicy:['알싸한 느낌이 오는 곳을 짚어볼게요.','향과 입안의 자극을 나눠볼게요.','알싸함을 조금 더 살펴볼게요.'],
    texture:['입안의 질감에 초점을 맞춰볼게요.','맛 이름 대신 질감으로 풀어봐도 돼요.','입안에서 느껴지는 모양을 짚어볼게요.'],
    dry:['입안에 남는 느낌부터 살펴볼게요.','떫거나 텁텁한 느낌을 나눠볼게요.','삼킨 뒤의 느낌도 함께 살펴볼게요.'],
    mixed:['여러 느낌을 나눠서 짚어볼게요.','한 가지 맛으로 정하지 않아도 돼요.','겹쳐 느껴진 맛을 하나씩 살펴볼게요.']
  },
  phase:{
    prediction:['떠오른 인상에서 조금 더 이어가 볼게요.','한 가지 더 여쭤볼게요.','예상을 조금 더 구체적으로 풀어볼게요.'],
    first:['그 예상을 두고 직접 맛을 볼게요.','이제 예상과 실제 느낌을 비교해 볼게요.','마셔보면서 같은 인상이 드는지 살펴볼게요.'],
    branchPrompt:['한 가지 더 짚어볼게요.','닮은 경험을 떠올려봐도 돼요.','느낌을 조금 더 풀어볼게요.'],
    cooledPrompt:['식기 전과 나눠서 살펴볼게요.','지금 느껴지는 쪽에 초점을 맞춰볼게요.','비교할 부분을 조금 더 좁혀볼게요.'],
    poor:['구분할 때 참고할 만한 설명이 있어요.','이런 기준으로 나눠볼 수 있어요.','느낌을 살펴보는 데 이 설명을 참고해 보세요.'],
    super:['그런 향이 생기는 원리를 볼게요.','왜 그렇게 느껴질 수 있는지 설명해 드릴게요.','향이 만들어지는 과정과 연결해 볼게요.'],
    unmatched:['지금 느낀 인상에서 시작해 볼게요.','맞는 이름을 바로 찾지 않아도 돼요.','떠오르는 느낌부터 이야기해도 돼요.'],
    follow:['그 느낌을 기억해 두고 이어가 볼게요.','방금의 느낌을 기준으로 이어가 볼게요.','지금의 인상과 나란히 비교해 볼게요.'],
    reflection:['두 번의 시음 경험을 함께 놓고 볼게요.','지금 느낀 인상까지 함께 살펴볼게요.','각 온도에서의 경험을 그대로 두고 볼게요.']
  }
};

const unchanged=/^(?:맛(?:은|이)?\s*)?(?:(?:아까|이전|식기\s*전)(?:와|과|랑)?\s*)?(?:그대로(?:예요|에요|야)?|똑같(?:아요|네요|아|은\s*것\s*같아요)|같아요|변화(?:가|는)?\s*없(?:어요|네요)|차이(?:가|는)?\s*없(?:어요|네요)|달라진\s*(?:게|것이)\s*없어요)[.!\s]*$/u;
const promptPhases=new Set(['prediction','branchPrompt','cooledPrompt']);

// History is newest first. Prefer an unused line, then the least recently used
// eligible one. Ignore participant text so their wording never seeds an answer.
function leastRecent(pool,history){
  const openings=history.filter(m=>m.author==='script').map(m=>m.text.split('\n\n')[0]);
  return pool.map((text,order)=>{const index=openings.indexOf(text);return {text,order,age:index<0?openings.length+1:index};})
    .sort((a,b)=>b.age-a.age||a.order-b.order)[0].text;
}

export function contextualAcknowledgment(text,context,phase,support,history=[]){
  const policy=support.acknowledgmentPolicy;
  if(!policy)return null; // Existing rooms keep their original wording.
  const input=String(text??'').normalize('NFC').trim();
  const cues=support.elaboration?flavorCues(input,support.elaboration):{matches:[],positive:[]};
  const topics=[...new Set(cues.positive.map(c=>c.topic.id))];
  const hasNegation=cues.matches.length>cues.positive.length||context.negative.length>0;
  let intent=context.intent;
  // These refinements choose only the acknowledgment, never the branch group.
  if(!['skip','uncertain','clarify','question'].includes(intent)){
    if(topics.length&&(hasNegation||/정정|다시\s*생각|아니(?:라|고)/u.test(input)))intent='correction';
    else if(topics.length)intent='described';
    else if(hasNegation)intent='reject';
  }
  if(intent==='clarify')return null; // Keep the actual clarification, not a filler.
  let pool;
  if(['skip','uncertain','correction','reject'].includes(intent)||(intent==='question'&&phase==='follow'))pool=policy.intent[intent];
  else if(phase==='reflection'&&unchanged.test(input))pool=policy.intent.unchanged;
  else if(intent==='agree')pool=policy.intent[promptPhases.has(phase)?'agreePrompt':'agree'];
  else if(promptPhases.has(phase)&&referenceFocus(input,support.elaboration,history,phase==='prediction'?'pre':phase==='cooledPrompt'?'cooled':'branch'))pool=policy.focus.reference;
  else if(promptPhases.has(phase)&&topics.length)pool=policy.focus[topics.length>1?'mixed':topics[0]];
  else pool=policy.phase[phase];
  return pool?.length?leastRecent(pool,history):null;
}
