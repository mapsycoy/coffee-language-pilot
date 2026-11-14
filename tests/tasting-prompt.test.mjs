import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { BRANCH_RULES,classifyFlavor } from '../src/branch-rules.js';
import { DIALOGUE_SUPPORT,tastingPrompt } from '../src/dialogue-support.js';
import {applyCommand,exportRoom,publicRoom,upgradeRoom } from '../src/chat-flow.js';
import { createLegacyRoom as createRoom } from './fixtures/legacy-chat.mjs';
import { conversationCsv } from '../src/chat-export.js';
const script=JSON.parse(await readFile(new URL('../data/chat-script.json',import.meta.url),'utf8'));
const actor={role:'participant',id:randomUUID()};
// Taste-response tests explicitly confirm readiness before their next tasting answer.
const confirmCooling=s=>s.stage==='cooling'?applyCommand(s,{type:'cooling',ready:true,stage:s.stage,requestId:randomUUID()},actor):s;
const send=(s,text)=>{s=confirmCooling(s);return applyCommand(s,{type:'message',text,stage:s.stage,requestId:randomUUID()},actor);};
function start(){
  const s=createRoom({id:randomUUID(),participant:'P01',code:'P01',menus:[{name:'메뉴 A'},{name:'메뉴 B'}],script,at:new Date().toISOString()});
  return applyCommand(s,{type:'start',requestId:randomUUID()},actor);
}
const branch=text=>send(send(start(),'아몬드 같을 것 같아요'),text);
const legacySupport=start().dialogueSupport;

test('the screenshot prediction and broad tasting replies each receive one bounded invitation',()=>{
  let s=send(start(),'글쎄요 뭔가 달콤하고 살짝 쌉쌀할 거 같아요.');
  assert.equal(s.stage,'pre_detail');
  s=send(s,'달콤하고 쓸 것 같아요');assert.equal(s.stage,'first');
  s=send(s,'달콤하고 써요');assert.equal(s.stage,'branch');
  assert.equal(s.branchDecision.group,'poor');assert.match(s.messages.at(-1).text,/WCR 감각 사전/);
  const decision=structuredClone(s.branchDecision);
  s=send(s,'달아요');assert.equal(s.stage,'branch_detail');
  assert.doesNotMatch(s.messages.at(-1).text,/식힌 후 다시|캐러멜|바닐라|정답/);
  s=send(s,'네');assert.equal(s.stage,'cooling');
  s=send(s,'맛있어요');assert.equal(s.stage,'cooled_detail');
  assert.equal(s.messages.some(m=>m.scriptKey==='post'),false);
  s=send(s,'잘 모르겠어요');assert.equal(s.stage,'post');
  assert.deepEqual(s.branchDecision,decision);
  for(const key of ['preDetail','branch','branchDetail','cooledDetail'])assert.equal(s.messages.filter(m=>m.scriptKey===key).length,1);
});

test('Poor, Super, mixed and unmatched first answers keep their source and original guide through elaboration',()=>{
  for(const [text,group,category,responseType] of [
    ['고소해요','poor','nutty_cocoa','source-information'],['헤이즐넛','super','nutty_cocoa','why-principle'],
    ['고소하고 블루베리 향이 나요','poor','nutty_cocoa','source-information'],['맛있어요','poor',null,'common-question']
  ]){
    const initial=branch(text),snapshot=structuredClone(initial.branchDecision);
    assert.equal(snapshot.group,group);assert.equal(snapshot.category,category);
    assert.equal(initial.messages.at(-1).responseContext.type,responseType);
    if(!category)assert.ok(initial.messages.at(-1).text.endsWith(BRANCH_RULES.common));
    const asked=send(initial,'네');assert.equal(asked.stage,'branch_detail');
    const next=send(asked,'블루베리');assert.equal(next.stage,'cooling');
    assert.deepEqual(next.branchDecision,snapshot);
    assert.equal(next.messages.find(m=>m.id===snapshot.sourceMessageId).text,text);
    assert.equal(next.messages.filter(m=>m.scriptKey==='branch').length,1);
  }
});

test('concrete descriptions need no probe; broad, uncertain and acknowledgment replies get one',()=>{
  const decision=classifyFlavor('고소해요');
  for(const stage of ['branch','cooled']){
    for(const text of ['고소해요','달콤하고 써요','은은하게 달아요','달아요?','네','아니요','맛있어요','잘 모르겠어요','안 떠올라요']){
      const prompt=tastingPrompt(text,stage,decision,BRANCH_RULES,legacySupport);
      assert.ok(prompt,`${stage}: ${text}`);
      assert.ok(prompt.text.includes('떠오르지 않으면 넘어가도 괜찮아요.'));
      assert.equal(prompt.responseContext.type,'tasting-elaboration');
    }
    for(const text of ['땅콩','요거트','입안이 매끈해요','삼킨 뒤 쓴맛이 남아요','끝맛이 달아요','넘어갈게요'])assert.equal(tastingPrompt(text,stage,decision,BRANCH_RULES,legacySupport),null,`${stage}: ${text}`);
  }
  for(const text of ['똑같아요','식기 전과 같아요','차이가 없어요','맛은 그대로예요'])assert.equal(tastingPrompt(text,'cooled',decision,BRANCH_RULES,legacySupport),null,text);
  assert.ok(tastingPrompt('똑같아요','branch',decision,BRANCH_RULES,legacySupport));
});

test('explicit skips progress immediately and repeated uncertainty never creates a prompt loop',()=>{
  for(const reply of ['모르겠어요','네','그냥 달아요','넘어갈게요']){
    const asked=send(branch('고소해요'),'잘 모르겠어요');assert.equal(asked.stage,'branch_detail');
    const cooled=send(asked,reply);assert.equal(cooled.stage,'cooling');
    const next=send(cooled,'잘 모르겠어요');assert.equal(next.stage,'cooled_detail');
    assert.equal(send(next,reply).stage,'post');
  }
  const cooled=send(branch('고소해요'),'넘어갈게요');assert.equal(cooled.stage,'cooling');
  assert.equal(send(cooled,'넘어갈게요').stage,'post');
});

test('elaboration stages survive restoration and reject stale or duplicate submissions',()=>{
  for(const base of [branch('고소해요'),confirmCooling(send(branch('고소해요'),'아몬드'))]){
    const command={type:'message',stage:base.stage,text:'달아요',requestId:randomUUID()};
    const asked=applyCommand(base,command,actor),restored=JSON.parse(JSON.stringify(asked));
    assert.equal(restored.stage,`${base.stage}_detail`);assert.equal(upgradeRoom(restored),restored);
    assert.equal(applyCommand(asked,command,actor),asked);
    assert.throws(()=>applyCommand(restored,{...command,requestId:randomUUID()},actor),/다음 질문/);
    const reply={...command,stage:restored.stage,text:'아몬드',requestId:randomUUID()};
    const next=applyCommand(restored,reply,actor);
    assert.equal(next.stage,base.stage==='branch'?'cooling':'post');
    assert.equal(applyCommand(next,reply,actor),next);
    assert.throws(()=>applyCommand(next,{...reply,requestId:randomUUID()},actor),/다음 질문|예 또는 아직이요/);
  }
});

test('exports distinguish spontaneous replies from guided details and preserve the prompt policy',()=>{
  let s=branch('고소해요');s=send(s,'달아요');s=send(s,'땅콩');s=send(s,'맛있어요');s=send(s,'꿀');
  const record=exportRoom(s),answers=record.messages.filter(m=>m.author==='participant'&&m.kind!=='cooling-choice');
  assert.deepEqual(answers.slice(2).map(m=>m.stage),['branch','branch_detail','cooled','cooled_detail']);
  for(const question of record.messages.filter(m=>m.responseContext?.type==='tasting-elaboration')){
    assert.equal(record.messages.find(m=>m.id===question.sourceMessageId).stage,question.responseContext.phase);
    assert.equal(question.responseContext.initialGroup,'poor');assert.equal(question.supportVersion,record.dialogueSupport.version);
  }
  assert.deepEqual(record.dialogueSupport.tasting,DIALOGUE_SUPPORT.tasting);
  const csv=conversationCsv(record);
  for(const text of ['tasting-elaboration','분기 안내 후 · 추가 표현','식힌 후 시음 · 추가 표현'])assert.ok(csv.includes(text));
  assert.ok(publicRoom(s).messages.every(m=>!m.responseContext&&!m.branchDecision));
});

test('schema 6 rooms retain their earlier prompting thresholds and one-follow-up protocol',()=>{
  const old=start();old.schema=6;delete old.dialogueSupport.tasting;
  delete old.dialogueSupport.prediction.requireConcreteDetail;delete old.dialogueSupport.prediction.sensoryContext;
  old.dialogueSupport.version='rp3-dialogue-2026-11-14-v2';
  const first=send(old,'달콤하고 쓸 것 같아요');assert.equal(first.stage,'first');
  const guided=send(first,'고소해요'),cooled=send(guided,'네');assert.equal(cooled.stage,'cooled');
  assert.equal(send(cooled,'달아요').stage,'post');
});
