import { flavorCues, referenceFocus } from './elaboration-prompts.js';
import { normalizeFlavorText } from './flavor-language.js';
import { COOLING_LANGUAGE, expandedCooling } from './cooling-language.js';

// Frozen with each room, like the RP3 guide. Serving temperature is not brew
// temperature. These studies did not measure the participant's cup or blend.
export const COOLING_EXPLANATION={
  version:'cooling-explanation-2026-11-14-v3',
  language:COOLING_LANGUAGE,
  additionalTasteCues:[{id:'bitter',pattern:'쓰긴|써졌|써진|\\bbitter(?:ness)?\\b'}],
  sources:{
    bitter:{id:'green-andrew-2017-temperature',label:'온도와 쓴맛 지각 연구',url:'https://pubmed.ncbi.nlm.nih.gov/28119357/',title:'Green & Andrew (2017), Stimulus-Dependent Effects of Temperature on Bitter Taste in Humans',detail:'Controlled tastant solutions including caffeine; temperature effects depend on the stimulus. Does not measure this blend or prove the direction of its bitterness change.'},
    storage:{id:'sun-2019-aroma-binding',label:'추출 커피의 향 성분 변화 연구',url:'https://pubmed.ncbi.nlm.nih.gov/31174781/',title:'Sun et al. (2019), Aroma binding and stability in brewed coffee: A case study of 2-furfurylthiol',detail:'Storage and model-matrix experiments distinguish volatile loss, reversible binding and irreversible loss. Used only for explicitly reported time-related aroma loss; no diagnosis of oxidation in this cup.'},
    sensory:{id:'chapko-seo-2019-temperature',label:'온도별 커피 감각 연구',url:'https://pubmed.ncbi.nlm.nih.gov/31108788/',title:'Chapko & Seo (2019), Characterizing product temperature-dependent sensory perception of brewed coffee beverages: Descriptive sensory analysis',
      detail:'Abstract: 6 trained panelists, 3 coffees, serving temperatures 70/55/40/25 °C. Sensory intensities differed across temperatures; not measurements of this blend or a universal direction for every attribute.'},
    release:{id:'steen-2017-temperature',label:'온도와 향 성분 방출 연구',url:'https://pubmed.ncbi.nlm.nih.gov/27765259/',title:'Steen et al. (2017), Influence of serving temperature on flavour perception and release of Bourbon Caturra coffee',
      detail:'Abstract: Bourbon Caturra at six serving temperatures, 31–62 °C. Volatile release profiles and sensory descriptors varied. A possible explanatory mechanism, not proof of the cause of this participant’s experience.'},
    range:{id:'ristenpart-2022-temperature',label:'온도 범위와 소비자 평가 연구',url:'https://pmc.ncbi.nlm.nih.gov/articles/PMC9712614/',title:'Ristenpart, Cotter & Guinard (2022), Impact of beverage temperature on consumer preferences for black coffee',
      detail:'56–71 °C, consumer adequacy (JAR) ratings of flavor intensity, acidity and mouthfeel changed little. Does not establish no sensory effect at other temperatures or in this participant.'}
  },
  brief:{
    reference:'식은 커피에서는 {reference} 같은 느낌이 드는군요.',
    referenceTaste:'{taste}과 {reference} 같은 느낌이 함께 있군요.',
    taste:'{taste}도 온도에 따라 다르게 느껴질 수 있어요.',
    more:'{taste}이 더 도드라지는군요.',
    less:'{taste}이 한결 옅게 느껴지시는군요.',
    referenceMore:'{taste}이 더 도드라지고, {reference} 같은 느낌도 있군요.',
    referenceLess:'{taste}이 옅어지고, {reference} 같은 느낌도 있군요.',
    texture:'식으면 입안에 남는 질감도 다르게 느껴질 수 있어요.',
    generic:'같은 커피도 식으면 향과 맛의 인상이 달라질 수 있어요.',
    uncertain:'바로 구분되지 않아도 괜찮아요.',
    unchanged:'식어도 맛의 차이가 크지 않을 때가 있어요.',
    observation:'식으면서 향과 맛의 균형이 다르게 느껴질 수 있어요.',
    mechanism:'식으면서 향이 올라오는 정도가 달라져, 맛의 인상도 달라질 수 있거든요.',
    unchangedMechanism:'향이 올라오는 정도가 달라져도 전체적인 인상은 비슷할 수 있어요.',
    plain:'같은 커피도 식으면 다르게 느껴질 수 있다는 뜻이에요.',
    plainMechanism:'온도가 달라지면 코로 올라오는 향의 양도 달라질 수 있거든요.'
  },
  // Legacy room snapshots keep their original, longer presentation below.
  // Participant wording identifies a comparison axis, never a scientifically
  // confirmed increase/decrease or a new Poor/Super assignment.
  focus:{
    reference:'{reference} 같은 느낌은 뜨거울 때와 식었을 때 나누어 비교해 볼 수 있어요.',
    referenceTaste:'{reference} 같은 향과 {taste}의 강도는 따로 비교해 볼 수 있어요.',
    bitter:'쓴맛은 식기 전후의 강도와 삼킨 뒤 남는 느낌을 나누어 살펴볼 수 있어요.',
    sour:'신맛의 강도와 과일을 떠올리게 하는 향은 나누어 살펴볼 수 있어요.',
    sweet:'혀에서 느끼는 단맛과 달콤한 향은 나누어 살펴볼 수 있어요.',
    texture:'입안의 질감과 삼킨 뒤 남는 느낌도 식기 전후로 비교해 볼 수 있어요.',
    generic:'같은 커피도 마시는 온도에 따라 향과 맛의 인상이 달라질 수 있어요.',
    uncertain:'차이를 지금 뚜렷하게 구분하지 못해도 괜찮아요.',
    unchanged:'차이가 크지 않게 느껴질 수도 있어요.'
  },
  observation:'커피 연구에서도 마시는 온도에 따라 향미의 강도가 다르게 평가됐어요. 변화의 방향은 커피와 온도 범위에 따라 달라요.',
  unchangedObservation:'소비자 연구에서는 비교적 좁은 온도 범위에서 향미 강도·산미·질감의 적절성 평가가 크게 달라지지 않은 경우도 있었어요.',
  mechanism:'한 가지 가능한 이유는 온도에 따라 공기 중으로 나오는 향 성분의 양과 구성이 달라져, 느껴지는 향미에 영향을 주기 때문이에요.',
  plainObservation:'식기 전과 식은 뒤에는 같은 커피의 향과 맛이 다르게 느껴질 수 있다는 뜻이에요. 모두 같은 방향으로 바뀌는 것은 아니에요.',
  plainMechanism:'향 성분이 공기 중으로 나와야 코로 향을 느낄 수 있어요. 온도가 바뀌면 나오는 양과 구성이 달라질 수 있다는 뜻이에요.',
  limit:'온도가 이번 느낌에 얼마나 영향을 줬는지는 이 대화만으로 단정할 수 없어요.'
};

const cooledStages=new Set(['cooled','cooled_detail','cooled_observe']);
const unchanged=/^(?:맛(?:은|이)?\s*)?(?:(?:아까|이전|식기\s*전)(?:와|과|랑)?\s*)?(?:그대로(?:예요|에요|야)?|똑같(?:아요|네요|아|은\s*것\s*같아요)|같아요|변화(?:가|는)?\s*없(?:어요|네요)|차이(?:가|는)?\s*없(?:어요|네요)|달라진\s*(?:게|것이)\s*없어요)[.!\s]*$/u;

// Read direction only near a positive taste cue in the current reply. It is a
// reflection of the participant's report, not a predicted temperature effect.
function tasteDirection(text,basic,cues,support){
  if(!basic)return null;
  const input=normalizeFlavorText(text,support.elaboration);
  const before=input.slice(Math.max(0,basic.index-12),basic.index).split(/[,.!?\n]/u).at(-1);
  const after=input.slice(basic.end,cues.find(c=>c.index>=basic.end)?.index??input.length).split(/[,.!?\n]/u)[0];
  const less=/(?:덜|less)\s*$/iu.test(before)||/^(?:맛|은|는|이|가|도|\s)*(?:(?:더|많이|좀)\s*)?(?:줄|약해|옅|덜|약하)/u.test(after);
  const more=/(?:더|훨씬|more)\s*$/iu.test(before)||/^(?:맛|은|는|이|가|도|\s)*(?:(?:더|많이|좀)\s*)?(?:강해|강하|진해|진하|늘|세졌|또렷|뚜렷)/u.test(after);
  return less?'less':more?'more':null;
}

function briefExplanation({policy,focus,reference,basic,direction,rephrase,superGroup}){
  const wording=policy.brief;
  let first;
  if(rephrase)first=wording.plain;
  else if(focus==='referenceTaste')first=wording[direction==='more'?'referenceMore':direction==='less'?'referenceLess':'referenceTaste'];
  else if(['bitter','sour','sweet'].includes(focus))first=wording[direction||'taste'];
  else first=wording[focus];
  const second=superGroup?(rephrase?wording.plainMechanism:focus==='unchanged'?wording.unchangedMechanism:wording.mechanism):
    !rephrase&&(reference||direction)?wording.observation:null;
  const taste={bitter:'쓴맛',sour:'신맛',sweet:'단맛'}[basic?.topic.id]||'맛';
  return [first,second].filter(Boolean).join(' ').replaceAll('{reference}',`‘${reference?.label||''}’`).replaceAll('{taste}',taste);
}

export function explainCooling({source,decision,support,history=[],context}){
  const policy=support.coolingExplanation;
  if(!policy||context.intent==='skip')return null;
  if(policy.language)return expandedCooling({source,decision,support,history,context});
  const rephrase=context.intent==='clarify',noChange=unchanged.test(source.text.trim());
  const prior=history.filter(m=>m.author==='participant'&&cooledStages.has(m.stage));
  const reference=context.intent==='uncertain'||noChange?null:referenceFocus(source.text,support.elaboration,prior,'cooled');
  const cues=flavorCues(source.text,{...support.elaboration,topics:[...support.elaboration.topics,...policy.additionalTasteCues]}).positive;
  const basic=cues.find(c=>['bitter','sour','sweet'].includes(c.topic.id));
  const focus=noChange?'unchanged':context.intent==='uncertain'?'uncertain':reference?(basic?'referenceTaste':'reference'):basic?.topic.id||
    (cues.some(c=>['texture','dry'].includes(c.topic.id))?'texture':'generic');
  const opening=policy.focus[focus].replaceAll('{reference}',`‘${reference?.label||''}’`).replaceAll('{taste}',{bitter:'쓴맛',sour:'신맛',sweet:'단맛'}[basic?.topic.id]||'맛');
  const superGroup=decision?.group==='super';
  const observation=rephrase?policy.plainObservation:noChange?policy.unchangedObservation:policy.observation;
  const mechanism=superGroup?(rephrase?policy.plainMechanism:policy.mechanism):null;
  const direction=policy.brief?tasteDirection(source.text,basic,cues,support):null;
  const text=policy.brief?briefExplanation({policy,focus,reference,basic,direction,rephrase,superGroup}):[rephrase?null:opening,observation,mechanism,policy.limit].filter(Boolean).join('\n\n');
  return {text,
    sources:[noChange&&!rephrase?policy.sources.range:policy.sources.sensory,...(mechanism?[policy.sources.release]:[])],
    responseContext:{type:'cooling-explanation',phase:'cooled',initialGroup:decision?.group||null,temperatureFocus:focus,
      temperatureMechanism:superGroup,temperatureRephrased:rephrase,temperaturePolicyVersion:policy.version,
      ...(policy.brief?{reportedTasteDirection:direction,temperaturePresentation:'brief'}:{}),
      ...reference?.metadata,promptSourceMessageId:reference?(reference.origin==='prior'?reference.sourceId:source.id):null,
      informationTopic:'serving-temperature',causalAttribution:'not-established',intent:context.intent}};
}
