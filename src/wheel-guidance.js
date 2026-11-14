import { BRANCH_RULES } from './branch-rules.js';
import { flavorCues, referenceFocus, referenceQuestion } from './elaboration-prompts.js';
import { coffeeInformation } from './coffee-guidance.js';

// Snapshot this with each room. These are prepared descriptions, not a new
// classifier, inferred tasting notes, or measurements of the served coffee.
export const WHEEL_GUIDANCE={
  version:'rp3-wheel-guidance-2026-11-14-v2',
  aliases:BRANCH_RULES.aliases,
  common:BRANCH_RULES.common,
  keywords:BRANCH_RULES.categories.map(({id,label,poor,super:specific})=>({id,label,words:[...new Set([...poor,...specific])]})),
  source:{id:'sca-wcr-wheel-2016',label:'SCA·WCR 향미휠',url:'https://atlanticspecialtycoffee.com/wp-content/uploads/SCA_TasterWheel_English_8.5x11.pdf',title:'SCA / WCR Coffee Taster’s Flavor Wheel (2016)'},
  families:{
    winey:{label:'와인 같은 향',path:'Sour/Fermented → Alcohol/Fermented → Winey',section:'Winey, p. 26',
      text:'와인 같은 향은 향미휠의 발효 계열에서 살펴봐요. 과일과 발효를 떠올리게 하는 향을 비교하는 표현이에요.',
      questions:['잔의 향을 다시 맡아보세요. 와인과 닮은 향의 특징이 있나요?','한 모금 더 마신 뒤 남는 향을 살펴보세요. 와인과 닮은 점이 있나요?'],
      superQuestion:'와인을 떠올리게 한 향의 특징은 무엇인가요?'},
    juicy:{label:'과즙감',path:null,section:null,
      text:'과즙감은 과일즙을 마시는 듯한 인상으로, 향미휠의 독립된 항목은 아니에요. 향과 산미, 입안의 느낌을 나누어 살펴보세요.',
      questions:['한 모금 더 마셔보세요. 과일즙을 떠올리는 향과 입안의 느낌이 있나요?','삼킨 뒤에도 과일즙 같은 느낌이 남는지 살펴보세요.'],
      superQuestion:'과일 향과 새콤한 맛, 입안의 느낌을 각각 이야기해 주세요.'},
    floral:{
      label:'꽃',path:'Floral → Black Tea / Floral → Chamomile, Rose, Jasmine',section:'Floral, pp. 48–49',
      superQuestion:'꽃이나 차를 떠올리게 한 향의 특징을 조금 더 이야기해 주실래요?',
      text:'향미휠의 꽃 계열은 생화처럼 가볍고 달콤한 향을 살펴보는 기준이에요. 자스민·장미·캐모마일 같은 꽃향과 홍차 향이 이 계열에 있어요.',
      questions:['잔의 향을 다시 맡아보세요. 향긋함과 닮은, 전에 맡아 본 향이 떠오르나요?','꽃이나 차를 맡았을 때를 떠올려 보세요. 지금 향과 닮은 특징 하나가 있나요?']
    },
    fruity:{
      label:'과일',path:'Fruity → Berry / Dried Fruit / Other Fruit / Citrus Fruit',section:'Fruity, pp. 16–22',
      superQuestion:'떠올린 과일과 어떤 향이 닮았는지 조금 더 이야기해 주실래요?',
      text:'향미휠의 과일 계열에는 베리류, 말린 과일, 감귤류 등이 있어요. 딸기 같은 베리 향, 건포도 같은 짙고 달큰한 향, 레몬 껍질 같은 감귤 향을 구분해 볼 수 있어요.',
      questions:['잔의 향을 다시 맡아보세요. 떠오르는 과일과 닮은 특징 하나를 이야기해 주실래요?','익숙한 과일을 먹거나 향을 맡았을 때를 떠올려 보세요. 지금 커피와 닮은 점이 있나요?']
    },
    roasted:{
      label:'구운 향',path:'Roasted → Cereal → Malt, Grain / Burnt → Brown, Roast; Smoky; Ashy; Acrid',section:'Roasted / Cereal, pp. 36–39',
      superQuestion:'떠올린 구수하거나 그을린 냄새와 지금 커피의 어떤 점이 닮았나요?',
      text:'향미휠의 구운 향 계열에는 곡물·맥아의 구수한 향과 그을리거나 연기를 떠올리게 하는 향이 있어요. 볶은 곡물의 구수함과 나무가 타는 듯한 연기 향을 나누어 살펴볼 수 있어요.',
      questions:['잔의 향을 다시 맡아보세요. 구수하거나 그을린 향과 닮은 익숙한 냄새가 떠오르나요?','곡물을 볶거나 음식을 구울 때 맡았던 냄새를 떠올려 보세요. 닮은 특징 하나가 있나요?']
    },
    spices:{
      label:'향신료',path:'Spices → Pungent / Pepper / Brown Spice → Anise, Nutmeg, Cinnamon, Clove',section:'Spices, pp. 40–41',
      superQuestion:'떠올린 향신료와 닮았다고 느낀 향의 특징은 무엇인가요?',
      text:'향미휠의 향신료 계열에는 계피·정향·후추 등이 있어요. 계피의 달큰하고 나무 같은 향, 정향의 강한 향신료 향, 후추의 톡 쏘는 향을 비교해 볼 수 있어요.',
      questions:['잔의 향을 다시 맡아보세요. 어떤 향신료나 음식의 향과 닮았나요?','평소 음식에서 맡았던 향신료 향을 떠올려 보세요. 지금 향과 닮은 특징 하나가 있나요?']
    },
    nutty_cocoa:{
      label:'견과·카카오',path:'Nutty/Cocoa → Nutty → Peanuts, Hazelnut, Almond / Cocoa → Chocolate, Dark Chocolate',section:'Nutty / Cocoa, pp. 42–44',
      superQuestion:'떠올린 견과나 초콜릿과 어떤 향이 닮았는지 조금 더 이야기해 주실래요?',
      text:'향미휠의 견과·카카오 계열은 견과 향과 초콜릿 향으로 나뉘어요. 땅콩·아몬드·헤이즐넛의 고소한 향과 초콜릿·다크초콜릿의 카카오 향을 구분해 볼 수 있어요.',
      questions:['잔의 향을 다시 맡아보세요. 고소함과 닮은 음식의 향을 하나 떠올릴 수 있나요?','견과를 씹거나 초콜릿을 먹었을 때의 향을 떠올려 보세요. 지금 커피와 닮은 점이 있나요?']
    },
    sweet:{
      label:'달콤한 향',path:'Sweet → Brown Sugar → Honey, Caramelized, Maple Syrup, Molasses / Vanilla / Vanillin / Overall Sweet / Sweet Aromatics',section:'Sweet, pp. 45–47',
      superQuestion:'떠올린 달콤한 음식과 지금 커피의 어떤 향이 닮았나요?',
      text:'향미휠의 단맛 계열에서는 꿀·캐러멜·메이플시럽·바닐라를 떠올리는 달콤한 향도 살펴봐요. 꿀의 달큰한 향과 설탕을 익힌 캐러멜 향처럼, 닮은 향을 구체적으로 표현할 수 있어요.',
      questions:['잔의 향을 다시 맡아보세요. 달콤함과 닮은 음식이나 음료의 향이 떠오르나요?','전에 먹거나 마셨던 달콤한 것을 떠올려 보세요. 지금 향과 닮은 특징 하나가 있나요?']
    }
  },
  general:'꽃의 향긋함, 과일 향, 볶은 곡물의 구수함, 향신료의 알싸함, 견과·카카오의 고소함, 꿀·캐러멜의 달콤한 향을 참고해 볼 수 있어요.',
  generalObservation:'잔의 향을 다시 맡아보세요. 여섯 계열 중 떠오르는 느낌이 있다면, 무엇과 닮았는지 자기 말로 이야기해 주세요.',
  invitation:'맞는 느낌이 없거나 구분되지 않으면 그대로 이야기해 주세요.'
};

const escapePattern=text=>text.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const tastingStages=new Set(['first','branch','branch_detail','branch_observe','cooled','cooled_detail','cooled_observe']);

// Only participant words can supply the focus. Negative mentions are excluded
// from follow-up questions, without changing the PDF's literal classification.
export function wheelFocus(text,support,history=[]){
  const rejects=value=>/아니|안\s*맞|다르|다른|그렇(?:지|진)\s*않/u.test(value)||!!support.elaboration.referenceFocus&&/아닌|\b(?:not|without|no)\b/iu.test(value);
  const policy={aliases:support.wheelGuidance.aliases,topics:support.wheelGuidance.keywords.map(c=>({id:c.id,label:c.label,pattern:c.words.map(escapePattern).join('|')}))};
  const coffeePolicy={aliases:support.wheelGuidance.aliases,topics:(support.coffeeGuidance?.notes||[]).map(({id,pattern})=>({id,pattern}))};
  const inspect=input=>({wheel:flavorCues(input,policy),other:flavorCues(input,support.elaboration),coffee:flavorCues(String(input).toLowerCase(),coffeePolicy)});
  const current=inspect(text);
  let cues=current.wheel.positive,coffeeCues=current.coffee.positive,origin='current',sourceId=null;
  if(!current.wheel.matches.length&&!current.other.matches.length&&!current.coffee.matches.length&&!rejects(text)){
    for(const message of history){
      if(message.author!=='participant'||!tastingStages.has(message.stage))continue;
      const previous=inspect(message.text);
      if(support.elaboration.referenceFocus&&rejects(message.text)&&!previous.wheel.positive.length&&!previous.other.positive.length&&!previous.coffee.positive.length)break;
      if(!previous.wheel.matches.length&&!previous.other.matches.length&&!previous.coffee.matches.length)continue;
      cues=previous.wheel.positive;coffeeCues=previous.coffee.positive;origin='prior';sourceId=message.id;break;
    }
  }
  const category=cues[0]?.topic.id||null;
  const coffeeNote=coffeeCues[0]?.topic.id||null;
  const coffeeMetadata=support.coffeeGuidance?{coffeePromptNote:coffeeNote,coffeePromptOrigin:coffeeNote?origin:'generic',coffeePromptSourceMessageId:coffeeNote?sourceId:null}:{};
  return {category,metadata:{promptTargets:category?[support.wheelGuidance.families[category].label]:[],promptTargetIds:category?[category]:[],
    promptKeywords:cues.filter(c=>c.topic.id===category).map(c=>c.keyword),promptOrigin:category?origin:'generic',promptSourceMessageId:category?sourceId:null,...coffeeMetadata}};
}

export function wheelInformation(text,support,history=[],category){
  const selected=wheelFocus(text,support,history);
  const reference=referenceFocus(text,support.elaboration,history);
  // Response focus and the original RP3 score are deliberately independent.
  const topic=reference?reference.category:category===undefined?selected.category:category;
  const policy=support.wheelGuidance,family=policy.families[topic];
  const sources=[{...policy.source,detail:family?.path||'RP3 selected families: Floral, Fruity, Roasted, Spices, Nutty/Cocoa, Sweet'}];
  if(family?.section)sources.push({...support.sources.lexicon,detail:family.section});
  if(topic==='juicy'&&support.sources.character)sources.splice(0,sources.length,support.sources.character);
  const metadata={...selected.metadata};
  if(reference&&support.coffeeGuidance){
    const notes={aliases:policy.aliases,topics:support.coffeeGuidance.notes.map(({id,pattern})=>({id,pattern}))};
    const note=flavorCues(reference.label,notes).positive[0]?.topic.id||null;
    Object.assign(metadata,{coffeePromptNote:note,coffeePromptOrigin:note?reference.origin:'generic',coffeePromptSourceMessageId:note?reference.sourceId:null});
  }
  const wheel={text:family?.text||policy.general,question:family?.questions[0]||policy.common,topic:topic||'generic',category:topic||null,sources,metadata};
  const info=coffeeInformation({text:reference?.label||text,support,wheel,category:topic});
  if(!reference)return info;
  const question=referenceQuestion(reference,'branch',support.elaboration);
  return {...info,reference,question,superQuestion:question,metadata:{...info.metadata,...reference.metadata}};
}

export function wheelObservation({source,phase,round,support,history=[],lastFocus,includeInformation=false,category}){
  const info=wheelInformation(source.text,support,history,category),policy=support.wheelGuidance;
  const family=policy.families[info.category];
  const index=round>1||lastFocus===`${info.topic}-aroma`?1:0;
  const focus=`${info.topic}-${index?'experience':'aroma'}`;
  const question=referenceQuestion(info.reference,phase,support.elaboration,index+1)||(info.questions?info.questions[index]:family?family.questions[index]:index?policy.generalObservation:policy.common);
  const unseen=includeInformation&&!history.some(m=>m.author==='script'&&m.responseContext?.informationTopic===info.topic);
  return {text:[unseen?info.text:null,question,support.coffeeGuidance?.invitation||policy.invitation].filter(Boolean).join('\n\n'),sources:unseen?info.sources:undefined,
    responseContext:{type:'sensory-observation',phase,elicitationRound:round,elicitationMethod:'observe',observationFocus:focus,helpChoice:null,
      guidanceCategory:info.category,...(unseen?{informationTopic:info.topic}:{}),...info.metadata}};
}
