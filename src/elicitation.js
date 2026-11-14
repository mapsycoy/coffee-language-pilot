import { selectElaborationQuestion } from './elaboration-prompts.js';
import { contextualAcknowledgment } from './acknowledgments.js';

// These prepared prompts guide observation; they never label or score a taste.
export const ELICITATION_POLICY={
  version:'sensory-observation-2026-11-14-v2',maxPrompts:2,mode:'direct',
  // Short paraphrases of WCR definitions. Questions are our observation tasks,
  // not validated diagnostic tests or claims about the participant's coffee.
  information:{
    sweet:{text:'설탕물처럼 혀로 느끼는 단맛과 달콤한 향은 구분할 수 있어요. 캐러멜 향은 설탕을 익혔을 때의 향이며, 탄 냄새와는 달라요.',detail:'Sweet / Caramelized / Sweet Aromatics, pp. 14, 46–47',question:'한 모금 더 마신 뒤, 달콤한 느낌과 닮은 경험을 자기 말로 이야기해 주세요.'},
    bitter:{text:'쓴맛은 혀로 느끼는 맛이에요. 입안이 마르고 오그라드는 떫음은 촉감으로 따로 살펴볼 수 있어요.',detail:'Bitter / Mouth Drying, pp. 14, 53',question:'한 모금 더 마시고, 쓴맛이 언제 가장 뚜렷한지 이야기해 주세요.'},
    sour:{text:'레몬즙의 시큼한 맛과 레몬 껍질의 향은 구분할 수 있어요. 신맛의 세기와 과일 향을 따로 살펴보세요.',detail:'Sour / Citrus Fruit / Lemon, pp. 14, 21',question:'한 모금 더 마시고, 신맛이 입안에서 어떻게 느껴지는지 이야기해 주세요.'},
    nutty:{text:'견과 향에는 고소함에 나무나 기름을 떠올리는 느낌이 겹칠 수 있어요. 카카오는 코코아 가루 같은 향으로 구분해 볼 수 있어요.',detail:'Nutty / Cocoa, pp. 42–44',question:'잔의 향을 다시 맡아보세요. 닮았다고 느낀 냄새를 자기 말로 이야기해 주세요.'},
    roasted:{text:'볶은 향과 탄 향은 달라요. 연기 향은 나무가 탈 때의 톡 쏘는 냄새를 떠올리면 돼요.',detail:'Smoky / Roasted, pp. 37–38',question:'잔의 향을 다시 맡아보세요. 구운 느낌의 특징 하나만 이야기해 주세요.'},
    fruity:{text:'말린 과일 향은 건포도처럼 짙고 달큰한 인상이에요. 신맛의 세기만으로 과일 향을 정하지 않아도 돼요.',detail:'Sour / Fruity / Dried Fruit, pp. 14, 16–18',question:'잔의 향을 다시 맡아보세요. 과일을 떠올리게 한 특징 하나만 이야기해 주세요.'},
    floral:{text:'꽃향은 생화처럼 가볍고 달콤한 향이에요. 장미 향에는 부드러운 인상이, 자스민 향에는 조금 톡 쏘는 인상이 겹칠 수 있어요.',detail:'Floral / Rose / Jasmine, pp. 48–49',question:'잔의 향을 다시 맡아보세요. 향긋함의 특징 하나만 자기 말로 이야기해 주세요.'},
    spicy:{text:'계피 향은 달큰하고 약간 나무 같으며 알싸해요. 후추 향에는 톡 쏘는 느낌과 나무 같은 냄새가 있어요.',detail:'Pepper / Cinnamon, pp. 40–41',question:'잔의 향을 다시 맡아보세요. 알싸한 느낌이 향에서 어떻게 드러나는지 이야기해 주세요.'},
    texture:{text:'질감은 커피를 머금고 혀를 움직일 때 느끼는 두께감으로 살펴볼 수 있어요.',detail:'Thickness, p. 53',question:'한 모금을 머금고 혀를 천천히 움직여 보세요. 커피가 입안에서 어떻게 느껴지나요?'},
    dry:{text:'떫음은 혀나 입안이 마르고 오그라드는 느낌이에요. 쓴맛과는 별개의 촉감이에요.',detail:'Mouth Drying / Bitter, pp. 53, 14',question:'한 모금 더 마신 뒤, 입안에 남는 촉감을 자기 말로 이야기해 주세요.'},
    generic:{text:'삼킨 뒤에도 이어지는 감각을 여운이라고 해요. 맛 이름 대신 그 느낌이 어떻게 남는지 표현해도 돼요.',detail:'Longevity, p. 51',question:'한 모금 더 마신 뒤, 입안에 남는 느낌 하나만 이야기해 주세요.'},
    aroma:{text:'잔에서 맡는 향은 혀로 느끼는 단맛·신맛·쓴맛과 나눠 살펴볼 수 있어요.',detail:'References / Taste Basics, pp. 9, 14',question:'잔에 코를 가까이 대고 향을 맡아보세요. 떠오르는 냄새를 자기 말로 이야기해 주세요.'}
  },
  invitation:'구분되지 않으면 그대로 말해도 괜찮아요.',
  description:{
    pre:'예상한 느낌과 닮은 음식이나 음료를 하나 떠올려 보세요. 이름이 안 떠오르면 닮았다고 느낀 부분만 이야기해 주세요.',
    tasting:'지금의 느낌과 닮은 음식이나 음료를 하나 떠올려 보세요. 맛 이름 대신 닮은 점 하나만 이야기해 주세요.'
  },
  pre:[
    {axis:'menu-impression',text:'메뉴 이름과 색을 다시 보고, 가장 먼저 떠오르는 느낌 하나만 이야기해 주세요. 아직 맛을 알지 못해도 괜찮아요.'},
    {axis:'remembered-experience',text:'예상한 인상과 닮은, 전에 먹거나 마셨던 것을 하나 떠올려 보세요. 닮은 느낌 하나만 이야기해 주세요.'}
  ],
  observations:{
    sweet:[{axis:'sweet-entry',text:'한 모금 더 마셔보고, 입에 처음 닿을 때의 단 느낌만 살펴보세요. 어떤 느낌인가요?'},{axis:'sweet-aftertaste',text:'한 모금 더 마신 뒤, 입안에 단 느낌이 얼마나 남는지만 살펴보세요. 어떻게 남나요?'}],
    bitter:[{axis:'bitter-aftertaste',text:'한 모금 더 마시고, 삼킨 뒤 쓴맛이 어떻게 남는지만 살펴보세요. 어떤 느낌인가요?'},{axis:'bitter-entry',text:'이번에는 한 모금을 입에 머금고, 처음 닿는 순간의 쓴맛만 살펴보세요. 어떤 느낌인가요?'}],
    sour:[{axis:'sour-entry',text:'한 모금 더 마시고, 입에 처음 닿는 신맛에만 집중해 보세요. 어떤 느낌인가요?'},{axis:'sour-aftertaste',text:'한 모금 더 마신 뒤, 입안에 신 느낌이 얼마나 남는지만 살펴보세요. 어떻게 남나요?'}],
    nutty:[{axis:'nutty-aroma',text:'잔에 코를 가까이 대고 향을 다시 맡아보세요. 고소한 향과 닮은, 익숙한 냄새 하나가 떠오르나요?'},{axis:'nutty-aftertaste',text:'한 모금 더 마신 뒤, 입안에 고소한 느낌이 얼마나 남는지만 살펴보세요. 어떻게 남나요?'}],
    roasted:[{axis:'roasted-aroma',text:'잔의 향을 다시 맡아보세요. 구수하거나 그을린 향과 닮은 냄새 하나가 떠오르나요?'},{axis:'roasted-aftertaste',text:'한 모금 더 마신 뒤, 구수하거나 그을린 느낌이 입안에 어떻게 남는지만 살펴보세요.'}],
    fruity:[{axis:'fruity-aroma',text:'잔의 향을 다시 맡아보세요. 과일을 떠올리게 하는 향 하나에만 집중해 이야기해 주세요.'},{axis:'fruity-aftertaste',text:'한 모금 더 마신 뒤, 과일 같은 느낌이 입안에 어떻게 남는지만 살펴보세요.'}],
    floral:[{axis:'floral-aroma',text:'잔의 향을 다시 맡아보세요. 향긋한 느낌과 닮은, 전에 맡아 본 냄새 하나를 떠올려 주세요.'},{axis:'floral-aftertaste',text:'한 모금 더 마신 뒤, 향긋한 느낌이 얼마나 이어지는지만 살펴보세요. 어떻게 남나요?'}],
    spicy:[{axis:'spicy-aroma',text:'잔의 향을 다시 맡아보세요. 알싸한 느낌이 향에서도 느껴지는지만 살펴보고 이야기해 주세요.'},{axis:'spicy-mouthfeel',text:'한 모금 더 마시고, 알싸한 느낌이 입안 어디에 남는지만 살펴보세요.'}],
    texture:[{axis:'mouthfeel',text:'한 모금을 입에 잠시 머금어 보세요. 입안에 닿는 질감 하나만 이야기해 주세요.'},{axis:'mouthfeel-aftertaste',text:'한 모금 더 마신 뒤, 입안에 어떤 촉감이 남는지만 살펴보세요.'}],
    dry:[{axis:'dry-aftertaste',text:'한 모금 더 마시고, 삼킨 뒤 떫거나 텁텁한 느낌이 어디에 남는지만 살펴보세요.'},{axis:'dry-duration',text:'한 모금 더 마신 뒤 잠시 기다려 보세요. 떫거나 텁텁한 느낌이 얼마나 이어지는지만 이야기해 주세요.'}],
    generic:[{axis:'aftertaste',text:'한 모금 더 마신 뒤, 입안에 남는 느낌 하나만 살펴보세요. 어떤 느낌인가요?'},{axis:'aroma',text:'잔에 코를 가까이 대고 향을 한 번 더 맡아보세요. 떠오르는 느낌 하나만 이야기해 주세요.'}]
  }
};

export function helpChoices(policy,phase){return (policy.choices||[]).map(({id,label,preLabel})=>({id,label:phase==='pre'?preLabel:label}));}

export function sensoryInformation(text,support,history=[],fallbackCategory=null,focus=null){
  const selected=selectElaborationQuestion(text,'branch',support.elaboration,history);
  const fallback={nutty_cocoa:'nutty',spices:'spicy',floral:'floral',fruity:'fruity',roasted:'roasted',sweet:'sweet'}[fallbackCategory];
  const topic=selected?.metadata.promptTargetIds?.[0]||fallback||(focus==='aroma'?'aroma':'generic');
  const info=support.elicitation.information[topic];
  return {...info,topic,source:{...support.sources.lexicon,detail:info.detail}};
}

// One current/prior user-provided sensation, not the bot's examples. If a user
// cannot identify the sensation, the observe choice starts from a neutral task.
export function observationPrompt({source,phase,round,context,support,history=[],choice,lastFocus,acknowledge=true,includeInformation=false}){
  const policy=support.elicitation;
  const selected=phase==='pre'||choice==='observe'?null:selectElaborationQuestion(source.text,phase,support.elaboration,history);
  const target=selected?.metadata.promptTargetIds?.[0];
  const label=support.elaboration?.topics.find(topic=>topic.id===target)?.label;
  let instruction,focus,method='observe';
  if(choice==='describe'){
    instruction=policy.description[phase==='pre'?'pre':'tasting'];focus='familiar-experience';method='describe';
  }else{
    const pool=phase==='pre'?policy.pre:policy.observations[target]||policy.observations.generic;
    const candidate=pool.find(p=>p.axis!==lastFocus&&(round===1||p!==pool[0]))||pool.find(p=>p.axis!==lastFocus)||pool[0];
    instruction=candidate.text;focus=candidate.axis;
  }
  const acknowledgment=choice||!acknowledge?null:contextualAcknowledgment(source.text,context,phase==='pre'?'prediction':phase==='cooled'?'cooledPrompt':'branchPrompt',support,history);
  const candidateInfo=includeInformation&&policy.mode==='direct'&&phase!=='pre'?sensoryInformation(source.text,support,history,null,focus):null;
  const info=candidateInfo&&!history.some(m=>m.author==='script'&&m.responseContext?.informationTopic===candidateInfo.topic)?candidateInfo:null;
  return {text:[acknowledgment,info?.text,instruction,phase==='pre'?null:policy.invitation].filter(Boolean).join('\n\n'),sources:info?[info.source]:undefined,
    responseContext:{...context,type:'sensory-observation',phase,elicitationRound:round,elicitationMethod:method,observationFocus:focus,helpChoice:choice||null,
      ...(info?{informationTopic:info.topic}:{}),
      promptTargets:target?[label]:[],promptTargetIds:target?[target]:[],promptKeywords:selected?.metadata.promptKeywords||[],
      promptOrigin:selected?.metadata.promptOrigin||'generic',promptSourceMessageId:selected?.metadata.promptSourceMessageId||null}};
}
