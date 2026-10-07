export function tastingTurns(pilot,coffeeId) {
  const coffee = pilot.coffees.find(c => c.id === coffeeId);
  if (!coffee) throw new Error('시음할 커피를 선택해 주세요.');
  return [
    {id:'experience',label:'평소 취향',question:pilot.voice.experience},
    ...pilot.steps,
    {id:'comparison',label:'설명과 비교',question:`${coffee.voiceDescription} ${pilot.voice.comparison}`},
    {id:'liked',label:'좋았던 점',question:pilot.voice.liked},
    {id:'disliked',label:'아쉬웠던 점',question:pilot.voice.disliked},
    {id:'next',label:'다음 선택',question:pilot.voice.next},
    {id:'choice',label:'다시 고른다면',question:pilot.voice.choice},
  ];
}
export function wozTastingPayload(session,pilot) {
  const turns=tastingTurns(pilot,session.coffeeId);
  if(turns.some(turn=>!session.wozSteps?.[turn.id]?.advancedAt)) throw new Error('아직 마치지 않은 단계가 있어요.');
  if(![session.before?.clarity,session.after?.clarity].every(n=>Number.isInteger(n)&&n>=1&&n<=5) || !['대체로 맞아요','다르게 느꼈어요','아직 모르겠어요'].includes(session.after?.relation)) throw new Error('시음 전후 평가를 확인해 주세요.');
  const coffee=pilot.coffees.find(c=>c.id===session.coffeeId);
  return {
    inputMode:'wizard-of-oz',facilitation:'wizard-of-oz',speechEngine:null,
    audioStored:false,transcriptStored:false,automaticTermLogging:false,
    coffeeId:coffee.id,coffeeName:coffee.name,
    before:{clarity:session.before.clarity},after:{clarity:session.after.clarity,relation:session.after.relation},
    steps:turns.map(turn=>({id:turn.id,label:turn.label,question:turn.question,status:'not-recorded',advancedAt:session.wozSteps[turn.id].advancedAt})),
  };
}

export function voiceTastingPayload(session,pilot) {
  const coffee = pilot.coffees.find(c => c.id === session.coffeeId);
  const turns = tastingTurns(pilot,session.coffeeId);
  if (turns.some(turn => !session.voiceAnswers[turn.id])) throw new Error('아직 마치지 않은 대화가 있어요.');
  const response = id => session.voiceAnswers[id].text;
  return {
    fwEvents:session.fwEvents || [],
    inputMode:'voice',speechEngine:'browser-web-speech',audioStored:false,
    facilitation:session.facilitation || 'browser-tts',
    coffeeId:coffee.id,coffeeName:coffee.name,
    before:{experience:response('experience'),clarity:session.before.clarity},
    answers:pilot.steps.map(step => ({...session.voiceAnswers[step.id],id:step.id,label:step.label,question:step.question})),
    comparison:{relation:session.after.relation || '음성 자유 응답',text:response('comparison')},
    reference:{note:coffee.note,process:coffee.process,explanation:coffee.explanation,processNote:coffee.processNote},
    preference:{liked:response('liked'),disliked:response('disliked'),next:response('next') || '다음 선택 기준은 아직 정하지 않았어요.',choice:response('choice') || '응답하지 않음',clarity:Number(session.after.clarity)},
    voiceTurns:turns.map(turn => ({id:turn.id,label:turn.label,question:turn.question,...session.voiceAnswers[turn.id]})),
  };
}
