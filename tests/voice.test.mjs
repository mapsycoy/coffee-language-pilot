import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createSpeechController } from '../src/speech.js';
import { tastingTurns, voiceTastingPayload } from '../src/voice-model.js';
import { activityCSV } from '../src/activities.js';
function fixture() {
  const instances = [], spoken = [], timers = new Map(), events = [], responses = [];
  let serial = 0;
  class Recognition {
    constructor() { instances.push(this); }
    start() { this.started = true; this.onstart?.(); }
    stop() { this.onend?.(); }
    abort() { this.aborted = true; }
  }
  const environment = {
    SpeechRecognition:Recognition,
    SpeechSynthesisUtterance:class { constructor(text) { this.text = text; } },
    speechSynthesis:{cancel(){},getVoices:()=>[{lang:'en-US',name:'English'},{lang:'ko-KR',name:'한국어'}],speak:u=>spoken.push(u)},
    setTimeout:(fn,delay)=>{timers.set(++serial,{fn,delay});return serial;},clearTimeout:id=>timers.delete(id),
  };
  const controller = createSpeechController({environment,onState:state=>events.push(state),onFinal:text=>responses.push(text)});
  const tick = max => { for (const [id,item] of [...timers]) if (item.delay <= max) { timers.delete(id);item.fn(); } };
  return {controller,instances,spoken,events,responses,tick,timers};
}
function result(text,isFinal) { return Object.assign([{transcript:text}],{isFinal}); }
test('question audio completes before the microphone starts; Korean voice is selected',()=>{
  const f = fixture(); f.controller.speak('어떤 향이 나나요?');
  assert.equal(f.instances.length,0); assert.equal(f.spoken[0].lang,'ko-KR'); assert.equal(f.spoken[0].voice.lang,'ko-KR');
  f.spoken[0].onend(); assert.equal(f.instances.length,0); f.tick(350);
  assert.equal(f.instances.length,1); assert.equal(f.controller.getState().status,'listening');
  assert.equal(f.instances[0].lang,'ko-KR');
});
test('only a final recognized response advances, and ending twice cannot duplicate it',()=>{
  const f = fixture(); f.controller.listen(); const rec = f.instances[0];
  rec.onresult({results:[result('과일',false)]}); assert.equal(f.responses.length,0);
  rec.onresult({results:[result('과일 향이 나요.',true)]});
  const end=rec.onend; end(); end();
  assert.deepEqual(f.responses,['과일 향이 나요.']);
});
test('no-speech, permission rejection and connection errors preserve the current turn',()=>{
  for (const error of ['no-speech','not-allowed','network','audio-capture']) {
    const f = fixture(); f.controller.listen(); f.instances[0].onerror({error});
    assert.equal(f.controller.getState().status,'error'); assert.equal(f.controller.getState().error,error); assert.equal(f.responses.length,0);
    assert.equal(f.instances[0].aborted,true);
    f.controller.listen(); assert.equal(f.controller.getState().status,'listening');
  }
});
test('pause cancels speech, scheduled listening and obsolete callbacks',()=>{
  const f=fixture(); f.controller.speak('질문'); const staleEnd=f.spoken[0].onend;
  f.controller.stop(); staleEnd(); f.tick(100000);
  assert.equal(f.instances.length,0); assert.equal(f.controller.getState().status,'paused');
  f.controller.listen(); const rec=f.instances[0], staleResult=rec.onresult, staleFinish=rec.onend;
  f.controller.stop(); staleResult({results:[result('늦게 온 응답',true)]}); staleFinish();
  assert.deepEqual(f.responses,[]); assert.equal(rec.aborted,true);
});
test('explicit answer completion returns the recognized response without starting a new microphone',()=>{
  const f=fixture(); f.controller.listen(); f.instances[0].onresult({results:[result('홍차 같아요.',true)]});
  f.controller.finishListening();
  assert.deepEqual(f.responses,['홍차 같아요.']); assert.equal(f.instances.length,1);
});
test('unsupported browsers report capability failure; they do not simulate a successful conversation',()=>{
  const f=createSpeechController({environment:{setTimeout,clearTimeout}});
  assert.deepEqual(f.capabilities,{recognition:false,synthesis:false});
  f.listen(); assert.equal(f.getState().error,'recognition-unavailable');
  f.speak('질문'); assert.equal(f.getState().error,'speech-unavailable');
});
const pilot=JSON.parse(await readFile(new URL('../data/pilot.json',import.meta.url),'utf8'));
test('voice result preserves utterances, skips and metadata without pretending to interpret them',()=>{
  const turns=tastingTurns(pilot,pilot.coffees[0].id);
  assert.equal(turns.length,10); assert.ok(turns[5].question.includes(pilot.coffees[0].voiceDescription));
  const session={coffeeId:pilot.coffees[0].id,before:{clarity:2},after:{clarity:4,relation:'다르게 느꼈어요'},voiceAnswers:{}};
  assert.throws(()=>voiceTastingPayload(session,pilot));
  for(const turn of turns) session.voiceAnswers[turn.id]={text:turn.id==='finish'?'':turn.id+'에 대한 내 말',status:turn.id==='finish'?'skipped':'answered',inputMode:'voice'};
  const payload=voiceTastingPayload(session,pilot);
  assert.equal(payload.inputMode,'voice'); assert.equal(payload.audioStored,false); assert.equal(payload.voiceTurns.length,10);
  assert.equal(payload.comparison.text,'comparison에 대한 내 말'); assert.equal(payload.comparison.relation,'다르게 느꼈어요');
  assert.equal(payload.preference.choice,'choice에 대한 내 말'); assert.equal(payload.answers[2].status,'skipped');
  const csv=activityCSV([{...payload,mode:'tasting',id:'voice-test'}]);
  assert.ok(csv.includes('"음성"')); assert.ok(csv.includes('next에 대한 내 말'));
});
