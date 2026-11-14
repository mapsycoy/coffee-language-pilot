import { FLAVOR_ALIASES, normalizeFlavorText } from './flavor-language.js';
import { BRANCH_RULES } from './branch-rules.js';
const escapeReference=text=>text.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const namedReferences=BRANCH_RULES.categories.flatMap(c=>c.super.map(label=>({label,category:c.id,rank:2})));
const broadReferences=[['베리','fruity'],['시트러스','fruity'],['감귤','fruity'],['견과','nutty_cocoa'],['카카오','nutty_cocoa'],['꽃','floral'],['향신료','spices']].map(([label,category])=>({label,category,rank:1}));
const extraReferences=[['초콜릿','nutty_cocoa'],['초코','nutty_cocoa'],['호두','nutty_cocoa'],['자두','fruity'],['망고','fruity'],['귤','fruity'],['살구','fruity'],['바나나','fruity'],['수박','fruity'],['배','fruity'],['코코넛','fruity'],['석류','fruity'],['잼',null],['요거트',null],['요구르트',null],['우유',null],['두유',null],['사탕',null],['크림',null],['버터',null],['식빵','roasted'],['토스트','roasted'],['쿠키',null],['비스킷',null],['옥수수','roasted'],['흙',null],['나무',null],['건초',null],['풀',null]]
  .map(([label,category])=>({label,category,rank:2}));
// Question cues are separate from the experiment's fixed RP3 classifier.
export const ELABORATION_PROMPTS={
  aliases:FLAVOR_ALIASES,
  referenceFocus:{version:'reference-first-2026-11-14-v1',
    entries:[...namedReferences,...extraReferences,...broadReferences].map(r=>({...r,pattern:r.label.length===1?`(?<![가-힣])${escapeReference(r.label)}(?=향|맛|처럼|같|의|은|는|이|가|을|를|에서|\\s|[.,!?]|$)`:escapeReference(r.label)})),
    questions:{
      pre:['{reference}의 어떤 특징을 떠올리셨나요? 향이나 맛의 느낌을 조금 더 이야기해 주세요.','{reference}의 향이나 맛을 경험했을 때를 떠올려 보세요. 예상한 커피와 닮았을 것 같은 점이 있나요?'],
      branch:['한 모금 더 마셔보세요. {reference}의 어떤 특징과 닮았나요?','{reference} 같은 느낌이 향을 맡을 때와 마신 뒤에 어떻게 남는지 살펴보세요.'],
      cooled:['식기 전과 비교해 {reference} 같은 느낌이 어떻게 달라졌나요?','식은 커피를 한 모금 더 마셔보세요. {reference} 같은 느낌이 지금도 남아 있나요?']
    }},
  topics:[
    {id:'sweet',label:'단맛',pattern:'단\\s*맛|달콤|달달|달큰|꿀|캐러멜|카라멜|바닐라|(?<![가-힣])달(?:아요|아|고|지만|지|진|다|게|네|더|겠|다고|\\s*(?:것|거|듯))',
      pre:'어떤 단맛을 떠올리셨나요? 닮은 음식이나 음료에 빗대어 이야기해 주세요.',
      branch:'그 단맛은 어떤 음식이나 음료의 단맛과 닮았나요?',
      cooled:'식기 전과 비교해 단맛의 느낌이 어떻게 달라졌나요? 닮은 음식이나 음료로 표현해도 좋아요.'},
    {id:'bitter',label:'쓴맛',pattern:'쓴\\s*맛|쌉쌀|쌉싸름|씁쓸|(?<![가-힣])(?:써(?:요|서|도|\\s|$)|쓰(?:다|다고|네|고|지만|지|진|더|겠)|쓴\\s*(?:것|거|느낌)|쓸\\s*(?:것|거))',
      pre:'예상한 쓴맛은 처음 입에 닿을 때 느껴질 것 같나요, 삼킨 뒤 남을 것 같나요?',
      branch:'쓴맛은 처음 입에 닿을 때 느껴졌나요, 삼킨 뒤에 남았나요?',
      cooled:'식은 커피의 쓴맛은 언제 가장 잘 느껴지나요? 마실 때와 삼킨 뒤를 나눠 이야기해 주세요.'},
    {id:'sour',label:'산미',pattern:'산미|신\\s*맛|상큼|새콤|시큼|레몬|라임|자몽|(?<![가-힣])(?:셔요|시(?:다|다고|고|지만|지|네)|실\\s*(?:것|거))',
      pre:'예상한 산미는 어떤 음식이나 음료의 신맛과 닮았나요?',
      branch:'그 신맛은 전에 먹거나 마셨던 무엇과 닮았나요?',
      cooled:'식기 전과 비교해 산미가 어떻게 달라졌나요? 어떤 음식이나 음료의 신맛에 가까운가요?'},
    {id:'nutty',label:'고소한 느낌',pattern:'고소|견과|땅콩|아몬드|헤이즐넛',
      pre:'어떤 고소함을 떠올리셨나요? 전에 먹어 본 음식과 비교해 주세요.',
      branch:'그 고소함은 어떤 음식의 향이나 맛과 닮았나요?',
      cooled:'고소한 느낌은 식기 전과 비교해 어떻게 달라졌나요? 향과 입안에 남는 느낌 중 어디에서 더 잘 느껴지나요?'},
    {id:'roasted',label:'구운 느낌',pattern:'구수|탄\\s*(?:맛|향|냄새)|스모키|불향|그을|누룽지|보리차',
      pre:'구수하거나 그을린 느낌과 닮은 음식의 향이나 맛이 떠오르나요?',
      branch:'구수하거나 그을린 느낌은 향을 맡을 때 느껴졌나요, 입안에 남는 맛에서 느껴졌나요?',
      cooled:'식으면서 구수하거나 그을린 느낌은 어떻게 달라졌나요? 향과 삼킨 뒤의 맛을 나누어 이야기해 주세요.'},
    {id:'fruity',label:'과일 느낌',pattern:'과일|베리|시트러스|복숭아|사과|포도|체리|오렌지',
      pre:'어떤 과일의 향이나 맛이 떠오르나요?',
      branch:'어떤 과일과 닮았나요? 향에서 떠올랐는지, 입안의 맛에서 떠올랐는지도 이야기해 주세요.',
      cooled:'식은 뒤에는 어떤 과일이 떠오르나요? 식기 전과 같은 느낌인지 이야기해 주세요.'},
    {id:'floral',label:'향긋한 느낌',pattern:'향긋|꽃|자스민|재스민|장미|캐모마일|카모마일',
      pre:'향긋한 느낌은 전에 맡아 본 어떤 향과 닮았을 것 같나요?',
      branch:'그 향긋함은 전에 맡아 본 어떤 향과 닮았나요?',
      cooled:'향긋한 느낌은 식은 뒤에도 남아 있나요? 어떤 향이 떠오르는지 이야기해 주세요.'},
    {id:'spicy',label:'알싸한 느낌',pattern:'향신료|알싸|톡\\s*쏘|계피|시나몬|후추|정향',
      pre:'알싸한 느낌은 어떤 음식이나 향신료를 떠올리게 하나요?',
      branch:'알싸한 느낌은 향에서 느껴졌나요, 입안의 자극으로 느껴졌나요?',
      cooled:'식은 뒤의 알싸한 느낌은 어디에 남나요? 향인지 입안의 자극인지 나누어 이야기해 주세요.'},
    {id:'texture',label:'입안의 질감',pattern:'부드러|묵직|가벼|가볍|매끈|미끈|거칠|무겁',
      pre:'입안에서 어떤 느낌일 것 같나요? 떠오르는 음식이나 음료의 질감에 빗대어 주세요.',
      branch:'입안에서 어떻게 느껴졌나요? 가볍게 흐르는지, 입안을 감싸며 남는지 이야기해 주세요.',
      cooled:'식기 전과 비교해 입안의 질감이 어떻게 달라졌나요? 삼킨 뒤에도 느낌이 남는지 이야기해 주세요.'},
    {id:'dry',label:'떫거나 텁텁한 느낌',pattern:'떫|떨떠름|텁텁|까끌',
      pre:'떫거나 텁텁한 느낌은 어떤 음식을 먹었을 때와 비슷할 것 같나요?',
      branch:'떫거나 텁텁한 느낌은 입안 어디에 남았나요? 삼킨 뒤에도 이어졌나요?',
      cooled:'식은 뒤에는 떫거나 텁텁한 느낌이 얼마나 남나요? 식기 전과 비교해 이야기해 주세요.'}
  ],
  sweetBitter:{
    pre:'예상한 단맛과 쓴맛은 동시에 느껴질 것 같나요, 단맛 뒤에 쓴맛이 남을 것 같나요?',
    branch:'단맛과 쓴맛은 동시에 느껴졌나요, 단맛 뒤에 쓴맛이 남았나요?',
    cooled:'식기 전과 비교해 단맛과 쓴맛이 나타나는 순서가 달라졌나요? 먼저 느껴지는 맛과 뒤에 남는 맛을 이야기해 주세요.'
  },
  invitation:'떠오르지 않으면 넘어가도 괜찮아요.'
};

export function flavorCues(text,policy){
  const input=normalizeFlavorText(text,policy),candidates=[];
  for(const topic of policy.topics){
    for(const match of input.matchAll(new RegExp(topic.pattern,'gu')))candidates.push({topic,keyword:match[0].trim(),index:match.index,end:match.index+match[0].length});
  }
  candidates.sort((a,b)=>a.index-b.index||b.keyword.length-a.keyword.length);
  const matches=candidates.filter((m,i)=>!candidates.slice(0,i).some(other=>other.index<=m.index&&other.end>=m.end));
  const positive=[];
  for(const [i,match] of matches.entries()){
    const after=input.slice(match.end,matches[i+1]?.index??input.length).split(/[.!?。！？,;\n]/u)[0];
    const before=input.slice(Math.max(0,match.index-8),match.index);
    const negated=/안\s*$/u.test(before)||/(?:\bno|\bnot|\bwithout|(?:don't|do not|can't|cannot) (?:taste|smell))(?:\s+like)?\s*$/iu.test(input.slice(0,match.index))||/^(?:\s|맛|향|느낌|은|는|이|가|을|를|도|처럼|같은|쪽|것|건|거|하|한|운|지|진)*?(?:아니|아닌|않|없|안\s*(?:나|느껴|느끼)|못\s*느끼|보다는|보단|보다(?![가-힣]))/u.test(after);
    if(!negated)positive.push(match);
  }
  return {matches,positive};
}

// Prefer an object/reference over an adjective, independent of RP3 scoring.
// Unlisted objects need an explicit comparison/recollection cue, never an
// arbitrary noun. The separate classifier remains a frozen research rule.
export function referenceFocus(text,policy,history=[],phase='branch'){
  if(!policy?.referenceFocus)return null;
  const rejection=value=>/아니|아닌|안\s*맞|다르|다른|그렇(?:지|진)\s*않|\b(?:not|without|no)\b/iu.test(value);
  const inspect=value=>{
    const input=normalizeFlavorText(value,policy),entries=policy.referenceFocus.entries;
    const tokens=[...input.matchAll(/(?<![가-힣A-Za-z])([가-힣]{2,24}?)(?=(?:의)?\s*(?:같|처럼|느낌|향|맛))/gu),
      ...input.matchAll(/(?<![가-힣])([가-힣]{2,24}?)(?=(?:이|가|을|를)\s*(?:떠올|떠오|생각|연상))/gu),
      ...input.matchAll(/\blike\s+([a-z]+(?:\s+(?:jam|juice|tea|syrup|bread|cake))?)/giu),
      ...input.matchAll(/\b([a-z]+(?:\s+(?:jam|juice|tea|syrup|bread|cake))?)(?=-like\b)/giu)];
    const unknown=tokens.filter(m=>!entries.some(e=>e.label===m[1])&&!policy.topics.some(t=>new RegExp(`^(?:${t.pattern})$`,'u').test(m[1]))&&
      !/^(?:뭔가|약간|그냥|정말|조금|뭔지|무엇|이것|저것|그것|이런|저런|그런|어떤|무슨|느낌|커피|맛있|맛없|모르|아닌|아니|그럴|먹는|마시는|좋은|나쁜|좋을|나쁠|강할|약할|the|this|that|something)/iu.test(m[1])&&
      !/(?:달콤|달달|달큰|상큼|새콤|시큼|고소|구수|씁쓸|쌉쌀|부드러|단맛|신맛|쓴맛|산미|sweet|sour|bitter|fruity|nutty)/iu.test(m[1])&&
      !/(?:할|한|하는|했던|같은|같을|느껴질)$/u.test(m[1]))
      .map(m=>({label:m[1],category:entries.filter(e=>m[1].includes(e.label)).sort((a,b)=>b.label.length-a.label.length)[0]?.category||null,rank:2,unlisted:true,pattern:escapeReference(m[1])}));
    const cues=flavorCues(input,{topics:[...entries,...unknown].map(e=>({...e,id:e.category||'reference'}))});
    return {cues,other:flavorCues(input,policy)};
  };
  const current=inspect(text);let chosen=current,origin='current',sourceId=null;
  const rejected=rejection(text);
  if(!current.cues.matches.length&&!current.other.matches.length&&!rejected){
    const stages=phase==='pre'?['pre','pre_detail','pre_observe']:['first','branch','branch_detail','branch_observe','cooled','cooled_detail','cooled_observe'];
    for(const message of history){
      if(message.author!=='participant'||!stages.includes(message.stage))continue;
      const previous=inspect(message.text);
      if(!previous.cues.positive.length&&rejection(message.text)){chosen=previous;break;}
      if(!previous.cues.matches.length&&!previous.other.matches.length)continue;
      chosen=previous;origin='prior';sourceId=message.id;break;
    }
  }
  const picked=chosen.cues.positive.toSorted((a,b)=>b.topic.rank-a.topic.rank||a.index-b.index)[0];
  if(!picked)return null;
  const reference=picked.topic,topic={nutty_cocoa:'nutty',spices:'spicy',winey:'fruity',juicy:'texture'}[reference.category]||reference.category||'reference';
  return {...reference,origin,sourceId,metadata:{promptTargets:[reference.label],promptTargetIds:[topic],promptKeywords:[picked.keyword],
    promptReference:reference.label,promptReferenceKind:reference.unlisted?'user-comparison':reference.rank===2?'named':'family',
    promptReferenceCategory:reference.category,promptOrigin:origin,promptSourceMessageId:sourceId}};
}

export function referenceQuestion(reference,phase,policy,round=1){
  if(!reference)return null;
  const template=policy.referenceFocus.questions[phase]?.[round>1?1:0];
  return template?.replaceAll('{reference}',`‘${reference.label}’`);
}

// Same input + room snapshot => same question. Never use the chatbot's own flavor examples.
export function selectElaborationQuestion(text,stage,policy,history=[]){
  if(!policy)return null;
  const reference=referenceFocus(text,policy,history,stage);
  if(reference)return {question:referenceQuestion(reference,stage,policy),priorLabel:reference.origin==='prior'?reference.label:null,metadata:reference.metadata};
  const current=flavorCues(text,policy);
  let cues=current.positive,origin='current',sourceId=null;
  if(!current.matches.length&&!/아니|안\s*맞|다르|다른|그렇(?:지|진)\s*않/u.test(text)){
    for(const message of history){
      if(message.author!=='participant'||!['first','branch','branch_detail','branch_observe','cooled','cooled_detail','cooled_observe'].includes(message.stage))continue;
      const previous=flavorCues(message.text,policy);
      if(!previous.matches.length)continue;
      cues=previous.positive;origin='prior';sourceId=message.id;break;
    }
  }
  if(!cues.length)return {question:null,metadata:{promptTargets:[],promptTargetIds:[],promptKeywords:[],promptOrigin:'generic'}};
  const topics=[...new Map(cues.map(c=>[c.topic.id,c.topic])).values()];
  const pair=topics.some(t=>t.id==='sweet')&&topics.some(t=>t.id==='bitter');
  const selected=pair?topics.filter(t=>['sweet','bitter'].includes(t.id)):[topics[0]];
  const question=pair?policy.sweetBitter[stage]:selected[0][stage];
  return {question,priorLabel:origin==='prior'?selected.map(t=>t.label).join(' · '):null,metadata:{
    promptTargets:selected.map(t=>t.label),promptTargetIds:selected.map(t=>t.id),
    promptKeywords:cues.filter(c=>selected.some(t=>t.id===c.topic.id)).map(c=>c.keyword),
    promptOrigin:origin,promptSourceMessageId:sourceId
  }};
}
