import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { BRANCH_RULES } from '../src/branch-rules.js';
import { DIALOGUE_SUPPORT,predictionPrompt } from '../src/dialogue-support.js';
import {applyCommand,exportRoom,publicRoom } from '../src/chat-flow.js';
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

test('broad predictions invite elaboration regardless of length, without suggesting flavor answers',()=>{
  for(const text of ['뭔가 달콤할 거 같아요..','글쎄요 뭔가 달콤하고 살짝 쌉쌀할 거 같아요.','달콤하고 쓸 것 같아요','달콤하고 상큼해요','은은하게 달 것 같아요','잘 모르겠지만 달콤할 것 같아요','고소해요','상큼할 것 같아요','맛있겠어요','부드러울 것 같아요','메뉴 이름을 보니 왠지 달콤할 것 같은데 지금 생각으로는 아무래도 달콤한 맛이 날 것 같아요']){
    const reply=predictionPrompt(text,BRANCH_RULES);
    assert.ok(reply,text);assert.ok(!reply.text.includes(text),'Do not echo the participant sentence');
    assert.ok(reply.text.includes('떠오르지 않으면 넘어가도 괜찮아요.'));
    // No answer examples or source teaching before the participant tastes.
    assert.doesNotMatch(reply.text,/꿀|캐러멜|레몬|아몬드|WCR|정답/);
    assert.equal(reply.responseContext.type,'prediction-elaboration');
  }
  assert.match(predictionPrompt('뭔가 달콤할 거 같아요..',BRANCH_RULES).text,/어떤 단맛/);
  assert.match(predictionPrompt('고소해요',BRANCH_RULES).text,/어떤 고소함/);
});

test('a short concrete reference or richer description needs no extra prompt; uncertainty and refusal are respected',()=>{
  for(const text of ['헤이즐넛','초콜릿','요거트','산미가 강하고 끝맛이 쓸 것 같아요','입안이 매끈할 것 같아요','잘 모르겠어요','안 떠올라요','떠오르지 않아요','생각이 안 나요','말하기 어려워요','안 떠오르니 넘어갈게요','다음으로 갈게요']){
    assert.equal(predictionPrompt(text,BRANCH_RULES),null,text);
    assert.equal(send(start(),text).stage,'first',text);
  }
});

test('one elicitation stays before tasting, then accepts any reply without changing the RP3 classification source',()=>{
  for(const text of ['꿀 같아요','달콤해요','잘 모르겠어요','넘어갈게요','네']){
    const initial=start(),asked=send(initial,'달콤할 것 같아요');
    assert.equal(asked.stage,'pre_detail');assert.equal(asked.branchDecision,null);
    assert.equal(asked.messages.some(m=>m.scriptKey==='first'),false);
    assert.equal(initial.messages.length,3);
    const first=send(asked,text);
    assert.equal(first.stage,'first');assert.equal(first.messages.at(-1).text,script.first);
    assert.equal(first.messages.filter(m=>m.scriptKey==='preDetail').length,1);
    const branch=send(first,'고소해요');
    assert.equal(branch.branchDecision.group,'poor');assert.equal(branch.branchDecision.category,'nutty_cocoa');
    assert.equal(branch.messages.find(m=>m.id===branch.branchDecision.sourceMessageId).text,'고소해요');
    const cooled=send(branch,'땅콩 같아요');
    assert.equal(cooled.stage,'cooling');assert.deepEqual(cooled.branchDecision,branch.branchDecision);
    const post=send(cooled,'꿀 같아요');assert.equal(post.stage,'post');
    assert.equal(send(post,'달콤할 것 같아요').mode,'ended');
  }
});

test('extra-question requests are idempotent and stale answers cannot be consumed as elaboration',()=>{
  const initial=start(),command={type:'message',text:'달콤할 것 같아요',stage:'pre',requestId:randomUUID()};
  const asked=applyCommand(initial,command,actor);
  assert.equal(applyCommand(asked,command,actor),asked);
  assert.throws(()=>applyCommand(asked,{...command,requestId:randomUUID()},actor),/다음 질문/);
  const detail={...command,text:'꿀 같아요',stage:'pre_detail',requestId:randomUUID()};
  const next=applyCommand(asked,detail,actor);
  assert.equal(applyCommand(next,detail,actor),next);
  assert.throws(()=>applyCommand(next,{...detail,requestId:randomUUID()},actor),/다음 질문/);
});

test('initial and prompted responses remain distinct in exports, with frozen rule text and no participant scoring labels',()=>{
  const asked=send(start(),'달콤할 것 같아요'),s=send(asked,'꿀 같아요'),record=exportRoom(s);
  const answers=record.messages.filter(m=>m.author==='participant');
  assert.deepEqual(answers.map(m=>[m.stage,m.text]),[['pre','달콤할 것 같아요'],['pre_detail','꿀 같아요']]);
  const question=record.messages.find(m=>m.scriptKey==='preDetail');
  assert.equal(question.sourceMessageId,answers[0].id);assert.equal(question.supportVersion,record.dialogueSupport.version);
  assert.equal(record.script.stages.pre_detail,'사전 맛 예상 · 추가 표현');
  assert.deepEqual(record.dialogueSupport.prediction,DIALOGUE_SUPPORT.prediction);
  assert.notEqual(record.dialogueSupport.prediction,DIALOGUE_SUPPORT.prediction);
  assert.match(conversationCsv(record),/prediction-elaboration/);
  assert.ok(publicRoom(s).messages.every(m=>!m.responseContext&&!m.branchDecision));
});

test('existing schema 4 and 5 rooms retain their original pre-tasting protocol',()=>{
  for(const schema of [4,5]){
    const old=start();old.schema=schema;
    if(schema===4)delete old.dialogueSupport;
    else{delete old.dialogueSupport.prediction;old.dialogueSupport.version='rp3-dialogue-2026-11-14-v1';}
    const first=send(old,'달콤할 것 같아요');
    assert.equal(first.stage,'first');assert.equal(first.messages.some(m=>m.scriptKey==='preDetail'),false);
  }
});
