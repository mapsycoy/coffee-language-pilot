import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { ELABORATION_PROMPTS,selectElaborationQuestion } from '../src/elaboration-prompts.js';
import { DIALOGUE_SUPPORT,predictionPrompt,tastingPrompt } from '../src/dialogue-support.js';
import { BRANCH_RULES,classifyFlavor } from '../src/branch-rules.js';
import {applyCommand,exportRoom,publicRoom } from '../src/chat-flow.js';
import { createLegacyRoom as createRoom } from './fixtures/legacy-chat.mjs';
import { conversationCsv } from '../src/chat-export.js';
const script=JSON.parse(await readFile(new URL('../data/chat-script.json',import.meta.url),'utf8'));
const actor={role:'participant',id:randomUUID()};
// Taste-response tests explicitly confirm readiness before their next tasting answer.
const confirmCooling=s=>s.stage==='cooling'?applyCommand(s,{type:'cooling',ready:true,stage:s.stage,requestId:randomUUID()},actor):s;
const send=(s,text)=>{s=confirmCooling(s);return applyCommand(s,{type:'message',text,stage:s.stage,requestId:randomUUID()},actor);};
const start=()=>applyCommand(createRoom({id:randomUUID(),participant:'P01',code:'P01',menus:[{name:'A'},{name:'B'}],script,at:new Date().toISOString()}),{type:'start',requestId:randomUUID()},actor);
const branch=text=>send(send(start(),'아몬드 같아요'),text);
const legacySupport=start().dialogueSupport;

test('each flavor asks about an appropriate sensory detail, with different wording before and during tasting',()=>{
  for(const [text,target,expected] of [
    ['달콤해요','sweet',/어떤 음식이나 음료의 단맛/],['달아요','sweet',/단맛/],['달고요','sweet',/단맛/],
    ['써요','bitter',/처음 입에 닿을 때.*삼킨 뒤/],['쓰네요','bitter',/삼킨 뒤/],['쌉쌀해요','bitter',/삼킨 뒤/],['쓴 맛이 나요','bitter',/삼킨 뒤/],
    ['산미가 있어요','sour',/신맛.*무엇과 닮/],['시큼해요','sour',/신맛/],['셔요','sour',/신맛/],
    ['고소해요','nutty',/고소함.*음식/],['구수해요','roasted',/향을 맡을 때.*입안/],
    ['과일 같아요','fruity',/어떤 과일/],['향긋해요','floral',/맡아 본 어떤 향/],
    ['알싸해요','spicy',/향.*입안의 자극/],['부드러워요','texture',/가볍게 흐르는지/],['떫어요','dry',/어디에 남았나요/]
  ]){
    const questions=['pre','branch','cooled'].map(stage=>selectElaborationQuestion(text,stage,ELABORATION_PROMPTS));
    assert.ok(questions.every(q=>q.metadata.promptTargetIds[0]===target),text);
    assert.equal(new Set(questions.map(q=>q.question)).size,3,text);
    assert.match(questions[1].question,expected,text);
    const reply=tastingPrompt(text,'branch',classifyFlavor('고소해요'),BRANCH_RULES,legacySupport);
    assert.ok(reply,text);assert.equal(reply.responseContext.promptTargetIds[0],target);
  }
  assert.match(predictionPrompt('쓸 것 같아요',BRANCH_RULES).text,/느껴질 것 같나요/);
});

test('sweet plus bitter gets a sequencing question rather than ignoring one of the reported sensations',()=>{
  for(const text of ['달콤하고 써요','쓰고 달아요','글쎄요 뭔가 달콤하고 살짝 쌉쌀할 거 같아요.']){
    for(const stage of ['pre','branch','cooled']){
      const selected=selectElaborationQuestion(text,stage,ELABORATION_PROMPTS);
      assert.deepEqual(new Set(selected.metadata.promptTargetIds),new Set(['sweet','bitter']));
      assert.match(selected.question,/단맛과 쓴맛/);assert.match(selected.question,/동시에|순서/);
    }
    assert.ok(predictionPrompt(text,BRANCH_RULES));
  }
});

test('negated and corrected flavors are excluded; current taste takes priority over the earlier branch',()=>{
  for(const [text,target] of [
    ['달지는 않고 써요','bitter'],['달콤하지 않고 써요','bitter'],['단맛은 없고 쓴맛이 나요','bitter'],
    ['쓴맛보다는 단맛이 있어요','sweet'],['쓴맛은 아니고 새콤해요','sour'],['고소한 건 아니고 써요','bitter'],
    ['안 달아요. 써요','bitter']
  ]){
    const chosen=selectElaborationQuestion(text,'branch',ELABORATION_PROMPTS);
    assert.deepEqual(chosen.metadata.promptTargetIds,[target],text);
  }
  const s=branch('헤이즐넛'),next=send(s,'달지는 않고 써요');
  assert.equal(next.stage,'branch_detail');assert.deepEqual(next.branchDecision,s.branchDecision);
  assert.equal(next.branchDecision.group,'super');
  assert.deepEqual(next.messages.at(-1).responseContext.promptTargetIds,['bitter']);
  assert.equal(next.messages.at(-1).responseContext.promptOrigin,'current');
  assert.equal(next.messages.at(-1).responseContext.promptSourceMessageId,next.messages.at(-2).id);
});

test('a short acknowledgment uses the most recent participant flavor, not the bot examples or the prediction',()=>{
  const first=branch('고소해요'),asked=send(first,'네');
  assert.equal(asked.stage,'branch_detail');assert.match(asked.messages.at(-1).text,/고소함.*어떤 음식/);
  assert.equal(asked.messages.at(-1).responseContext.promptOrigin,'prior');
  assert.equal(asked.messages.at(-1).responseContext.promptSourceMessageId,first.branchDecision.sourceMessageId);
  const cooled=send(asked,'써요'),cooledAsked=send(cooled,'잘 모르겠어요');
  assert.deepEqual(cooledAsked.messages.at(-1).responseContext.promptTargetIds,['bitter']);
  assert.equal(cooledAsked.messages.at(-1).responseContext.promptSourceMessageId,cooled.messages.findLast(m=>m.author==='participant').id);
  assert.match(cooledAsked.messages.at(-1).text,/정확한 이름을 고르지 않아도/);
  assert.match(cooledAsked.messages.at(-1).text,/식은 커피의 쓴맛/);
  const history=[{author:'script',stage:'branch',text:'레몬 같나요?'},{author:'participant',stage:'pre',text:'달콤해요'}];
  assert.equal(selectElaborationQuestion('네','branch',ELABORATION_PROMPTS,history).metadata.promptOrigin,'generic');
});

test('rejected or missing cues use a neutral fallback instead of inventing a flavor',()=>{
  const history=[{id:'rejected',author:'participant',stage:'branch',text:'고소한 건 아니에요'},{id:'old',author:'participant',stage:'first',text:'고소해요'}];
  for(const text of ['네','잘 모르겠어요'])assert.equal(selectElaborationQuestion(text,'cooled',ELABORATION_PROMPTS,history).metadata.promptOrigin,'generic');
  for(const text of ['달지 않아요','아니요','맛있어요','한 달 뒤에요']){
    const chosen=selectElaborationQuestion(text,'branch',ELABORATION_PROMPTS);
    assert.equal(chosen.question,null,text);
  }
  const reply=tastingPrompt('달지 않아요','branch',classifyFlavor('달아요'),BRANCH_RULES,legacySupport);
  assert.match(reply.text,/방금 느낀 맛과 닮은/);assert.deepEqual(reply.responseContext.promptTargets,[]);
});

test('adaptive questions preserve one-probe limits and original Poor/Super decisions through completion',()=>{
  for(const initial of ['고소해요','헤이즐넛','맛있어요','고소하고 블루베리 향이 나요']){
    let s=branch(initial);const frozen=structuredClone(s.branchDecision);
    s=send(s,'써요');assert.equal(s.stage,'branch_detail');
    s=send(s,'써요');assert.equal(s.stage,'cooling');
    s=send(s,'달아요');assert.equal(s.stage,'cooled_detail');
    s=send(s,'넘어갈게요');assert.equal(s.stage,'post');
    assert.deepEqual(s.branchDecision,frozen);
    for(const key of ['branch','branchDetail','cooledDetail'])assert.equal(s.messages.filter(m=>m.scriptKey===key).length,1);
  }
});

test('prompt focus, evidence, source answer and frozen wording are available in exports but hidden from participants',()=>{
  const s=send(branch('고소해요'),'네'),record=exportRoom(s),message=s.messages.at(-1);
  const {aliases,referenceFocus,...legacyPrompts}=ELABORATION_PROMPTS;
  assert.deepEqual(record.dialogueSupport.elaboration,legacyPrompts);
  assert.notEqual(record.dialogueSupport.elaboration,ELABORATION_PROMPTS);
  assert.deepEqual(message.responseContext.promptKeywords,['고소']);
  const csv=conversationCsv(record);
  for(const text of ['추가 질문 초점','고소한 느낌','질문 참조','prior','참조 답변 ID',s.branchDecision.sourceMessageId])assert.ok(csv.includes(text),text);
  assert.ok(publicRoom(s).messages.every(m=>!m.responseContext&&!m.branchDecision));
});

test('older rooms keep their fixed question wording and existing prompt criteria',()=>{
  const old=branch('고소해요');old.schema=7;delete old.dialogueSupport.elaboration;delete old.dialogueSupport.acknowledgments;delete old.dialogueSupport.acknowledgmentPolicy;old.dialogueSupport.version='rp3-dialogue-2026-11-14-v3';
  const asked=send(old,'써요');assert.equal(asked.messages.at(-1).responseContext.promptTargets,undefined);
  assert.ok(asked.messages.at(-1).text.includes(DIALOGUE_SUPPORT.tasting.branchQuestion));
  assert.match(asked.messages.at(-1).text,/말씀해 주셨네요/);
  assert.equal(send(asked,'아몬드').stage,'cooled');
});
