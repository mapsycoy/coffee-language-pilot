import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { tastingTurns, wozTastingPayload } from '../src/voice-model.js';
import { activityCSV, canSaveRecord } from '../src/activities.js';

const pilot=JSON.parse(await readFile(new URL('../data/pilot.json',import.meta.url),'utf8'));
function session() {
  return {coffeeId:pilot.coffees[0].id,before:{clarity:2},after:{clarity:4,relation:'다르게 느꼈어요'},
    wozSteps:Object.fromEntries(tastingTurns(pilot,pilot.coffees[0].id).map(turn=>[turn.id,{advancedAt:'2026-10-08T00:00:00.000Z'}]))};
}

test('manual WoZ progress cannot become a transcript or an automatic flavor event',()=>{
  const s=session(); s.voiceAnswers={experience:{text:'stale transcript'}}; s.fwEvents=[{transcript:'stale event'}];
  const r=wozTastingPayload(s,pilot);
  assert.equal(r.inputMode,'wizard-of-oz'); assert.equal(r.speechEngine,null);
  assert.equal(r.audioStored,false); assert.equal(r.transcriptStored,false); assert.equal(r.automaticTermLogging,false);
  assert.deepEqual(r.before,{clarity:2}); assert.deepEqual(r.after,{clarity:4,relation:'다르게 느꼈어요'});
  assert.equal(r.steps.length,10); assert.ok(r.steps.every(step=>step.status==='not-recorded' && !('text' in step)));
  assert.ok(!('voiceTurns' in r)); assert.ok(!('fwEvents' in r)); assert.ok(!('preference' in r));
  assert.ok(!JSON.stringify(r).includes('stale'));
});

test('WoZ completion requires actual manual progress and valid submitted ratings',()=>{
  const s=session(); delete s.wozSteps.experience;
  assert.throws(()=>wozTastingPayload(s,pilot));
  for(const change of [{clarity:0,relation:'다르게 느꼈어요'},{clarity:4,relation:''}]) {
    const invalid=session(); invalid.after=change; assert.throws(()=>wozTastingPayload(invalid,pilot));
  }
});

test('WoZ export preserves entered ratings and labels uncollected responses explicitly',()=>{
  const r={schema:2,id:'woz-test',participant:'참여자 가',mode:'tasting',recordingMode:'experiment',completed:true,...wozTastingPayload(session(),pilot)};
  assert.ok(canSaveRecord(r));
  const csv=activityCSV([r]);
  assert.ok(csv.includes('WoZ · 수동 진행')); assert.ok(csv.includes('다르게 느꼈어요'));
  assert.equal(csv.split('음성·응답 미수집').length-1,10);
  assert.ok(!csv.includes('자유 응답')); assert.ok(!csv.includes('FW 용어')); assert.ok(!csv.includes('건너뜀'));
});
