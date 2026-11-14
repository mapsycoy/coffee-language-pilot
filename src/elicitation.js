import { selectElaborationQuestion } from './elaboration-prompts.js';
import { contextualAcknowledgment } from './acknowledgments.js';

// These prepared prompts guide observation; they never label or score a taste.
export const ELICITATION_POLICY={
  version:'sensory-observation-2026-11-14-v1',maxPrompts:2,
  generalPoor:'WCR 감각 사전은 커피에서 느낄 수 있는 향과 맛을 공통된 용어로 설명하는 자료예요. 이름이 바로 떠오르지 않으면, 직접 느낀 특징 하나부터 살펴볼 수 있어요.',
  helpQuestion:'어떤 도움이 필요하세요?',
  choices:[
    {id:'describe',label:'느낌은 있는데 말이 안 떠올라요',preLabel:'예상은 되는데 말이 안 떠올라요'},
    {id:'observe',label:'어떤 느낌인지 잘 모르겠어요',preLabel:'어떤 맛일지 잘 모르겠어요'},
    {id:'skip',label:'지금은 넘어갈게요',preLabel:'지금은 넘어갈게요'}
  ],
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

export function helpChoices(policy,phase){return policy.choices.map(({id,label,preLabel})=>({id,label:phase==='pre'?preLabel:label}));}

// One current/prior user-provided sensation, not the bot's examples. If a user
// cannot identify the sensation, the observe choice starts from a neutral task.
export function observationPrompt({source,phase,round,context,support,history=[],choice,lastFocus,acknowledge=true}){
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
  return {text:[acknowledgment,instruction,phase==='pre'?null:policy.invitation].filter(Boolean).join('\n\n'),
    responseContext:{...context,type:'sensory-observation',phase,elicitationRound:round,elicitationMethod:method,observationFocus:focus,helpChoice:choice||null,
      promptTargets:target?[label]:[],promptTargetIds:target?[target]:[],promptKeywords:selected?.metadata.promptKeywords||[],
      promptOrigin:selected?.metadata.promptOrigin||'generic',promptSourceMessageId:selected?.metadata.promptSourceMessageId||null}};
}
