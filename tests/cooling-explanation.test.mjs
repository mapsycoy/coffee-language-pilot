import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {createRoom,applyCommand,publicRoom,exportRoom,upgradeRoom} from '../src/chat-flow.js';
import {createTestChat} from '../src/test-chat.js';
import {conversationCsv} from '../src/chat-export.js';

const script=JSON.parse(await readFile(new URL('../data/chat-script.json',import.meta.url),'utf8'));
const config={menus:[{name:'Lowkey Champagne Blend'},{name:'Lowkey Blend'}],script};
const actor={role:'participant',id:randomUUID()};
const send=(s,text)=>applyCommand(s,{type:'message',text,stage:s.stage,requestId:randomUUID()},actor);
const start=()=>applyCommand(createRoom({id:randomUUID(),participant:'P01',code:'P01',...config,at:new Date().toISOString()}),{type:'start',requestId:randomUUID()},actor);
function waiting(first='고소해요',room=start()){
  let s=send(send(send(room,'아몬드 같아요'),first),'땅콩 같아요');
  assert.equal(s.stage,'cooling');return s;
}
const ready=(s=waiting())=>applyCommand(s,{type:'cooling',ready:true,stage:s.stage,requestId:randomUUID()},actor);
const explanation=s=>s.messages.findLast(m=>m.scriptKey==='coolingExplanation');
function assertBrief(m){
  assert.ok(m.text.length<=150,m.text);assert.ok(m.text.split(/[.!?]+/u).filter(x=>x.trim()).length<=2,m.text);
  assert.doesNotMatch(m.text,/연구|평가됐|적절성|단정|이 대화만으로|가능한 이유|온도 범위|양과 구성|Chapko|Steen/);
  assert.ok(m.sources.length);
}

test('the screenshot response receives sourced temperature explanation before the post-test, keeping its concrete reference',()=>{
  for(const initial of ['고소해요','헤이즐넛']){
    const s=ready(waiting(initial)),decision=structuredClone(s.branchDecision);
    const next=send(s,'처음부터 많이 쓰긴 한데 뒷맛이 깔끔해요! 베리 맛도 나고요.'),m=explanation(next);
    assert.equal(next.stage,'post');assert.ok(m);assert.match(m.text,/쓴맛.*‘베리’/);assertBrief(m);
    assert.doesNotMatch(m.text,/^맞아요|정답|산이 생|성분이 분해|쓴맛이 줄어|쓴맛이 강해/);
    assert.equal(m.responseContext.initialGroup,decision.group);assert.equal(m.responseContext.temperatureMechanism,decision.group==='super');
    assert.equal(m.text.includes('향이 올라오는 정도'),decision.group==='super');
    assert.equal(m.sources.some(x=>x.id==='steen-2017-temperature'),decision.group==='super');
    assert.ok(m.sources.some(x=>x.id==='chapko-seo-2019-temperature'));
    assert.deepEqual(next.branchDecision,decision);
    assert.ok(next.messages.indexOf(m)<next.messages.findIndex(x=>x.scriptKey==='post'));
    assert.equal(next.messages.some(x=>x.scriptKey==='explanation'),false,'no duplicate generic explanation');
  }
});

test('no temperature information primes the prediction, first taste or cooling readiness',()=>{
  const s=waiting();assert.equal(explanation(s),undefined);
  const no=applyCommand(s,{type:'cooling',ready:false,stage:'cooling',requestId:randomUUID()},actor);
  assert.equal(explanation(no),undefined);assert.equal(explanation(ready(no)),undefined);
});

test('bitter, sweet, sour, texture and unlisted objects get relevant axes without inventing a direction',()=>{
  for(const [text,focus,phrase] of [
    ['식으니 더 쓰네요','bitter','쓴맛'],['식으니 덜 써요','bitter','쓴맛'],
    ['더 달콤해요','sweet','단맛'],['더 새콤해요','sour','신맛'],
    ['더 묵직해요','texture','질감'],['블루베리 같아요','reference','블루베리'],
    ['인절미 향 같아요','reference','인절미']
  ]){
    const s=send(ready(),text),m=explanation(s);
    assert.equal(m.responseContext.temperatureFocus,focus,text);assert.ok(m.text.includes(phrase),text);
    assertBrief(m);assert.doesNotMatch(m.text,/항상|반드시|정답|맞아요/);
  }
  const ko=explanation(send(ready(),'더 쓰고 베리 향이 나요'));
  const en=explanation(send(ready(),'more bitter, berry'));
  assert.equal(ko.text,en.text);
});

test('uncertainty and unchanged experience are accepted, with no invented reference from earlier stages',()=>{
  const uncertain=send(ready(),'잘 모르겠어요');
  assert.match(explanation(uncertain).text,/구분되지 않아도 괜찮아요/);assertBrief(explanation(uncertain));
  assert.doesNotMatch(explanation(uncertain).text,/땅콩|헤이즐넛|베리/);
  assert.equal(uncertain.stage,'cooled_detail');
  const same=send(ready(),'똑같아요'),m=explanation(same);
  assert.equal(same.stage,'post');assert.match(m.text,/차이가 크지 않을/);assertBrief(m);
  assert.equal(m.sources[0].id,'ristenpart-2022-temperature');assert.doesNotMatch(m.text,/느낀 변화|맛이 달라졌/);
  const negated=explanation(send(ready(),'베리는 아니고 끝맛이 써요'));
  assert.doesNotMatch(negated.text,/‘베리’/);assert.equal(negated.responseContext.promptReference,undefined);
});

test('one explanation is followed by bounded probes; skipping respects the request and does not add a lecture',()=>{
  let s=send(ready(),'달콤해요');assert.equal(s.stage,'cooled_detail');assert.ok(explanation(s));
  const m=explanation(s);assert.ok(s.messages.indexOf(m)<s.messages.findIndex(x=>x.scriptKey==='cooledDetail'));
  s=send(s,'네');assert.equal(s.stage,'cooled_observe');s=send(s,'모르겠어요');assert.equal(s.stage,'post');
  assert.equal(s.messages.filter(x=>x.scriptKey==='coolingExplanation').length,1);
  const skipped=send(ready(),'넘어갈게요');assert.equal(skipped.stage,'post');assert.equal(explanation(skipped),undefined);
});

test('clarification rephrases cooling information, not the earlier roasting explanation',()=>{
  let s=send(ready(waiting('헤이즐넛')),'달콤해요');s=send(s,'무슨 뜻인지 모르겠어요');
  const m=explanation(s);assert.ok(m.responseContext.temperatureRephrased);
  assert.match(m.text,/코로 올라오는 향/);assert.doesNotMatch(m.text,/마이야르|피라진|로스팅/);assertBrief(m);
  assert.equal(s.stage,'cooled_observe');assert.equal(send(s,'모르겠어요').stage,'post');
});

test('sources and policy are snapshotted and exported; schema 17 rooms retain their earlier script',()=>{
  const s=send(ready(),'베리 향이 나고 끝맛이 깔끔해요'),m=explanation(s),record=exportRoom(s);
  assert.equal(record.dialogueSupport.coolingExplanation.version,'cooling-explanation-2026-11-14-v3');
  assert.equal(m.sourceMessageId,s.messages.findLast(x=>x.author==='participant').id);
  assert.equal(m.responseContext.causalAttribution,'not-established');
  const csv=conversationCsv(record);assert.match(csv,/Chapko/);assert.match(csv,/cooling-explanation/);
  const visible=publicRoom(s).messages.find(x=>x.id===m.id);assert.ok(visible.sources.length);assert.equal(visible.responseContext,undefined);
  const old=start();old.schema=17;delete old.dialogueSupport.coolingExplanation;
  const saved=structuredClone(old);assert.deepEqual(upgradeRoom(old),saved);
  const legacy=send(ready(waiting('고소해요',old)),'식으니 끝맛이 달아요');
  assert.equal(explanation(legacy),undefined);assert.ok(legacy.messages.find(x=>x.scriptKey==='explanation').text.includes(script.explanation));
});

test('TEST receives the same sourced cooled explanation in memory',()=>{
  const chat=createTestChat(config);
  for(const text of ['아몬드 같아요','헤이즐넛','땅콩 같아요'])chat.send(text,chat.snapshot().stage);
  chat.chooseCooling(true,'cooling');const s=chat.send('처음보다 쓰고 베리 향이 나요','cooled');
  assert.ok(s.messages.some(m=>m.text.includes('향이 올라오는 정도')));
  assert.equal(createTestChat(config).snapshot().messages.length,3);
});

test('brief wording follows reported increases and decreases without transferring a modifier from another taste',()=>{
  for(const [text,direction,phrase] of [
    ['식으니 더 쓰네요','more','쓴맛이 더 도드라'],['식으니 덜 써요','less','쓴맛이 한결 옅게'],
    ['쓴맛이 더 강해요','more','쓴맛이 더 도드라'],['쓴맛이 줄었어요','less','쓴맛이 한결 옅게'],
    ['단맛은 줄고 쓴맛이 더 강해요','less','단맛이 한결 옅게'],
    ['더 쓰고 베리 향도 나요','more','쓴맛이 더 도드라지고'],['덜 쓰고 베리 향도 나요','less','쓴맛이 한결 옅게'],
    ['쓴맛은 있고 베리 향이 더 강해요',null,'‘베리’ 같은 느낌이 더 도드라'],['더 쓰지는 않아요',null,'더 강해진 느낌은 아니군요']
  ]){
    const m=explanation(send(ready(),text));assertBrief(m);
    assert.equal(m.responseContext.reportedTasteDirection,direction,text);assert.ok(m.text.includes(phrase),text);
  }
});

test('existing schema 18 snapshots retain their saved presentation',()=>{
  const old=start();old.schema=18;delete old.dialogueSupport.coolingExplanation.brief;
  delete old.dialogueSupport.coolingExplanation.language;
  old.dialogueSupport.coolingExplanation.version='cooling-explanation-2026-11-14-v1';
  const m=explanation(send(ready(waiting('고소해요',old)),'식으니 끝맛이 달아요'));
  assert.match(m.text,/커피 연구에서도/);assert.match(m.text,/단정할 수 없어요/);
});

test('existing schema 19 snapshots retain their short v2 explanation',()=>{
  const old=start();old.schema=19;delete old.dialogueSupport.coolingExplanation.language;
  old.dialogueSupport.coolingExplanation.version='cooling-explanation-2026-11-14-v2';
  const m=explanation(send(ready(waiting('고소해요',old)),'더 쓰고 베리 향도 나요'));
  assert.equal(m.text,'쓴맛이 더 도드라지고, ‘베리’ 같은 느낌도 있군요. 식으면서 향과 맛의 균형이 다르게 느껴질 수 있어요.');
  assert.equal(m.responseContext.temperatureMentions,undefined);
});
