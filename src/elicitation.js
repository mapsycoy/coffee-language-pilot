import { selectElaborationQuestion, referenceFocus, referenceQuestion } from './elaboration-prompts.js';
import { contextualAcknowledgment } from './acknowledgments.js';
import { wheelObservation } from './wheel-guidance.js';

// These prepared prompts guide observation; they never label or score a taste.
export const ELICITATION_POLICY={
  "version": "sensory-observation-2026-11-14-v3",
  "maxPrompts": 2,
  "mode": "direct",
  "basis": "flavor-wheel",
  "invitation": "구분되지 않으면 그대로 말해도 괜찮아요.",
  "pre": [
    {
      "axis": "menu-impression",
      "text": "메뉴 이름과 색을 다시 보고, 가장 먼저 떠오르는 느낌 하나만 이야기해 주세요. 아직 맛을 알지 못해도 괜찮아요."
    },
    {
      "axis": "remembered-experience",
      "text": "예상한 인상과 닮은, 전에 먹거나 마셨던 것을 하나 떠올려 보세요. 닮은 느낌 하나만 이야기해 주세요."
    }
  ]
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
export function observationPrompt({source,phase,round,context,support,history=[],choice,lastFocus,acknowledge=true,includeInformation=false,wheelCategory}){
  if(support.wheelGuidance&&phase!=='pre'){
    const prompt=wheelObservation({source,phase,round,support,history,lastFocus,includeInformation,category:wheelCategory});
    // Avoid an opening about texture/aftertaste when the next question follows
    // the wheel. The user's original sensory wording stays in the transcript.
    const phaseName=phase==='cooled'?'cooledPrompt':'branchPrompt';
    const acknowledgment=acknowledge?contextualAcknowledgment(source.text,context,prompt.responseContext.guidanceCategory?phaseName:'unmatched',support,history):null;
    return {...prompt,text:[acknowledgment,prompt.text].filter(Boolean).join('\n\n'),responseContext:{...context,...prompt.responseContext}};
  }
  const policy=support.elicitation;
  const reference=phase==='pre'?referenceFocus(source.text,support.elaboration,history,phase):null;
  const selected=phase==='pre'||choice==='observe'?null:selectElaborationQuestion(source.text,phase,support.elaboration,history);
  const target=selected?.metadata.promptTargetIds?.[0];
  const label=support.elaboration?.topics.find(topic=>topic.id===target)?.label;
  let instruction,focus,method='observe';
  if(reference){
    instruction=referenceQuestion(reference,phase,support.elaboration,round);focus='reference-experience';
  }else if(choice==='describe'){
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
      promptOrigin:selected?.metadata.promptOrigin||'generic',promptSourceMessageId:selected?.metadata.promptSourceMessageId||null,...reference?.metadata}};
}
