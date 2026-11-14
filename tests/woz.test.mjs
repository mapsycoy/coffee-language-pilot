import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { wozTastingPayload } from '../src/voice-model.js';
import { createVoiceTasting } from '../src/voice-tasting.js';
import { activityCSV, canSaveRecord } from '../src/activities.js';

const pilot=JSON.parse(await readFile(new URL('../data/pilot.json',import.meta.url),'utf8'));
function session() {
  return {coffeeId:pilot.coffees[0].id,before:{clarity:2},after:{clarity:4,relation:'다르게 느꼈어요'}};
}

test('free-form WoZ does not invent steps, transcripts or automatic flavor events',()=>{
  const s=session(); s.voiceAnswers={experience:{text:'stale transcript'}}; s.fwEvents=[{transcript:'stale event'}];
  s.wozSteps={experience:{advancedAt:'stale timestamp'}};
  const r=wozTastingPayload(s,pilot);
  assert.equal(r.inputMode,'wizard-of-oz'); assert.equal(r.speechEngine,null);
  assert.equal(r.audioStored,false); assert.equal(r.transcriptStored,false); assert.equal(r.automaticTermLogging,false);
  assert.deepEqual(r.before,{clarity:2}); assert.deepEqual(r.after,{clarity:4,relation:'다르게 느꼈어요'});
  assert.deepEqual(r.steps,[]);
  assert.ok(!('voiceTurns' in r)); assert.ok(!('fwEvents' in r)); assert.ok(!('preference' in r));
  assert.ok(!JSON.stringify(r).includes('stale'));
});

test('WoZ completion requires valid coffee and ratings, without staged progress',()=>{
  assert.doesNotThrow(()=>wozTastingPayload(session(),pilot));
  assert.throws(()=>wozTastingPayload({...session(),coffeeId:'missing'},pilot));
  for(const change of [{clarity:0,relation:'다르게 느꼈어요'},{clarity:4,relation:''}]) {
    const invalid=session(); invalid.after=change; assert.throws(()=>wozTastingPayload(invalid,pilot));
  }
});

test('WoZ export preserves entered ratings and labels uncollected responses explicitly',()=>{
  const r={schema:2,id:'woz-test',participant:'참여자 가',mode:'tasting',recordingMode:'experiment',completed:true,...wozTastingPayload(session(),pilot)};
  assert.ok(canSaveRecord(r));
  const csv=activityCSV([r]);
  assert.ok(csv.includes('WoZ · 수동 진행')); assert.ok(csv.includes('다르게 느꼈어요'));
  assert.equal(csv.split('음성·응답 미수집').length-1,1);
  assert.ok(!csv.includes('단계 이동:'));
  assert.ok(!csv.includes('자유 응답')); assert.ok(!csv.includes('FW 용어')); assert.ok(!csv.includes('건너뜀'));
});

test('previously saved WoZ step records remain exportable',()=>{
  const r={mode:'tasting',...wozTastingPayload(session(),pilot),steps:[{question:'어떤 향이 나나요?',advancedAt:'2026-10-08T00:00:00.000Z'}]};
  const csv=activityCSV([r]);
  assert.ok(csv.includes('어떤 향이 나나요?'));
  assert.ok(csv.includes('단계 이동: 2026-10-08T00:00:00.000Z'));
});

test('WoZ conversation can finish and return without advancing any steps',t=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,'matchMedia');
  Object.defineProperty(globalThis,'matchMedia',{configurable:true,value:()=>({matches:true,addEventListener(){}})});
  t.after(()=>{ if(original) Object.defineProperty(globalThis,'matchMedia',original); else delete globalThis.matchMedia; });
  const s={...session(),phase:'voice-conversation'};
  const voice=createVoiceTasting({getSession:()=>s,getPilot:()=>pilot,render:()=>{}});
  const markup=voice.template(s);
  assert.ok(markup.includes('data-action="voice-end"'));
  assert.ok(!markup.includes('voice-topic'));
  assert.ok(!markup.includes('voice-session-note'));
  assert.ok(!markup.includes('단계'));
  voice.handle('voice-end');
  assert.equal(s.phase,'voice-summary');
  voice.handle('voice-return');
  assert.equal(s.phase,'voice-conversation');
  voice.handle('voice-end');
  assert.equal(s.phase,'voice-summary');
  assert.doesNotThrow(()=>wozTastingPayload(s,pilot));
});

test('manual pause stops the timer and microphone, survives visibility sync, and restores either speaker',t=>{
  const elements={
    '#voice-status':{},
    '[data-action="voice-mock-mic"]':{setAttribute(name,value){this[name]=value;}},
    '[data-action="voice-pause-toggle"]':{},
    '.voice-orb':{isConnected:false,dataset:{},setAttribute(name,value){this[name]=value;}},
  };
  const root={dataset:{},querySelector:selector=>elements[selector]};
  const options={open:true,querySelector:()=>({focus(){}})};
  const doc={hidden:false,querySelector:selector=>selector==='.voice-room'?root:options};
  const mocks={matchMedia:()=>({matches:true,addEventListener(){}}),document:doc,cancelAnimationFrame(){}};
  for(const [name,value] of Object.entries(mocks)) {
    const original=Object.getOwnPropertyDescriptor(globalThis,name);
    Object.defineProperty(globalThis,name,{configurable:true,value});
    t.after(()=>{ if(original) Object.defineProperty(globalThis,name,original); else delete globalThis[name]; });
  }
  for(const listening of [false,true]) {
    let time=0;
    const s={...session(),phase:'voice-conversation',mockMicOn:listening,elapsed:0,activeSince:null};
    const pauseClock=s=>{if(s.activeSince!==null){s.elapsed+=time-s.activeSince;s.activeSince=null;}};
    const resumeClock=s=>{if(s.activeSince===null)s.activeSince=time;};
    const voice=createVoiceTasting({getSession:()=>s,getPilot:()=>pilot,render:()=>{},pauseClock,resumeClock});
    voice.template(s); voice.sync(); time=100;
    voice.handle('voice-pause-toggle');
    assert.equal(s.voicePaused,true); assert.equal(s.activeSince,null); assert.equal(s.elapsed,100);
    assert.equal(root.dataset.state,'paused'); assert.equal(elements['#voice-status'].textContent,'일시정지 중');
    assert.equal(elements['[data-action="voice-mock-mic"]'].disabled,true);
    assert.equal(elements['[data-action="voice-mock-mic"]']['aria-pressed'],'false');
    assert.equal(elements['[data-action="voice-pause-toggle"]'].textContent,'대화 계속하기');
    assert.equal(options.open,false);
    voice.handle('voice-mock-mic'); assert.equal(s.mockMicOn,listening);
    doc.hidden=true; voice.pause(); voice.sync();
    time=1000; doc.hidden=false; voice.sync();
    assert.equal(s.voicePaused,true); assert.equal(s.activeSince,null); assert.equal(s.elapsed,100);
    voice.handle('voice-pause-toggle');
    assert.equal(s.voicePaused,false); assert.equal(s.activeSince,1000);
    assert.equal(root.dataset.state,listening?'mock-listening':'mock-speaking');
    assert.equal(elements['[data-action="voice-mock-mic"]'].disabled,false);
    assert.equal(elements['[data-action="voice-mock-mic"]']['aria-pressed'],String(listening));
    time=1100; voice.handle('voice-pause-toggle');
    assert.equal(s.elapsed,200);
    voice.handle('voice-end');
    assert.equal(s.phase,'voice-summary'); assert.equal(s.voicePaused,false); assert.equal(s.activeSince,1100);
  }
});
