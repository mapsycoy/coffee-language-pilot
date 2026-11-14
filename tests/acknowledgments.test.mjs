import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import {applyCommand,exportRoom } from '../src/chat-flow.js';
import { createLegacyRoom as createRoom } from './fixtures/legacy-chat.mjs';
import { BRANCH_RULES,classifyFlavor } from '../src/branch-rules.js';
import { DIALOGUE_SUPPORT,predictionPrompt,tastingPrompt,followUpBridge,supportedBranch,replyContext } from '../src/dialogue-support.js';
import { contextualAcknowledgment } from '../src/acknowledgments.js';
const script=JSON.parse(await readFile(new URL('../data/chat-script.json',import.meta.url),'utf8'));
const actor={role:'participant',id:'ack-test'};
// Taste-response tests explicitly confirm readiness before their next tasting answer.
const confirmCooling=s=>s.stage==='cooling'?applyCommand(s,{type:'cooling',ready:true,stage:s.stage,requestId:randomUUID()},actor):s;
const send=(s,text)=>{s=confirmCooling(s);return applyCommand(s,{type:'message',text,stage:s.stage,requestId:randomUUID()},actor);};
const start=()=>applyCommand(createRoom({id:randomUUID(),participant:'TEST',code:'TEST',isTest:true,menus:[{name:'A'},{name:'B'}],script,at:new Date().toISOString()}),{type:'start',requestId:randomUUID()},actor);
const opening=message=>message.text.split('\n\n')[0];

test('acknowledgments follow sweet, bitter and combined sensations without echoing the answer',()=>{
  const cases=[['달콤할 것 같아요',/단맛/],['쓸 것 같아요',/쓴맛/],['달콤하고 쓸 것 같아요',/여러 느낌/],['부드러울 것 같아요',/질감/]];
  const openings=cases.map(([text,pattern])=>{
    const answer=predictionPrompt(text,BRANCH_RULES);
    assert.match(opening(answer),pattern);assert.ok(!answer.text.includes(text));return opening(answer);
  });
  assert.equal(new Set(openings).size,cases.length);
});

test('uncertainty, corrections and rejection take priority over confident flavor framing',()=>{
  for(const [text,pattern] of [['달콤한지 잘 모르겠어요',/정확한 이름/],['달지는 않고 써요',/처음 표현과 달라져도/],['단맛은 안 느껴져요',/안내에 맞추지 않아도/]]){
    const reply=tastingPrompt(text,'branch',classifyFlavor('고소해요'),BRANCH_RULES);
    assert.match(opening(reply),pattern);
    assert.doesNotMatch(opening(reply),/단맛의 느낌부터|맞아요|정답/);
  }
});

test('repeated uncertainty changes acknowledgment through a full session without adding questions',()=>{
  let s=send(send(start(),'아몬드 같아요'),'고소해요');
  const decision=structuredClone(s.branchDecision),openings=[];
  for(const stage of ['branch_detail','cooling','cooled_detail','post']){
    s=send(s,'아직 모르겠어요');assert.equal(s.stage,stage);
    const message=s.messages.findLast(m=>m.author==='script'&&['branchDetail','cooledGuide','cooledDetail','explanation'].includes(m.scriptKey));
    openings.push(opening(message));
    assert.deepEqual(s.branchDecision,decision);
  }
  assert.equal(new Set(openings).size,4);
  assert.equal(s.messages.filter(m=>m.scriptKey==='branchDetail').length,1);
  assert.equal(s.messages.filter(m=>m.scriptKey==='cooledDetail').length,1);
  assert.equal(s.messages.filter(m=>m.author==='participant'&&m.text==='아직 모르겠어요').length,4);
});

test('same taste across phases uses unused compatible openings instead of rotating unrelated reactions',()=>{
  let s=start();const openings=[];
  for(const text of ['달콤해요','꿀 같아요','달콤해요','달콤해요','달콤해요','달콤해요']){
    s=send(s,text);
    const prompt=s.messages.findLast(m=>m.author==='script'&&['preDetail','branchDetail','cooledDetail'].includes(m.scriptKey));
    if(prompt&&!openings.some(p=>p.id===prompt.id))openings.push(prompt);
  }
  assert.equal(openings.length,3);
  assert.equal(new Set(openings.map(opening)).size,3);
  for(const m of openings){assert.match(opening(m),/단맛/);assert.doesNotMatch(opening(m),/쓴맛|산미|모르|안내에 맞추/);}
});

test('selection is deterministic, skips participant wording, and reuses the oldest compatible line only after exhaustion',()=>{
  const text='달콤해요',context=replyContext(text,BRANCH_RULES),history=[],seen=[];
  for(let i=0;i<4;i++){
    const a=contextualAcknowledgment(text,context,'branchPrompt',DIALOGUE_SUPPORT,history);
    assert.equal(a,contextualAcknowledgment(text,context,'branchPrompt',DIALOGUE_SUPPORT,history));
    seen.push(a);history.unshift({author:'script',text:`${a}\n\n질문`});
  }
  assert.equal(new Set(seen.slice(0,3)).size,3);assert.equal(seen[3],seen[0]);assert.notEqual(seen[3],seen[2]);
  assert.equal(contextualAcknowledgment(text,context,'branchPrompt',DIALOGUE_SUPPORT,[{author:'participant',text:seen[0]}]),seen[0]);
});

test('clarification still explains, unanswered questions remain honest, and unchanged taste is accepted',()=>{
  const decision=classifyFlavor('고소해요');
  assert.match(followUpBridge('무슨 말인지 모르겠어요','고소해요',decision,BRANCH_RULES).text,/^쉽게 말하면,/);
  assert.match(followUpBridge('병은 왜 초록색인가요?','고소해요',decision,BRANCH_RULES).text,/준비되어 있지 않아요/);
  let s=send(send(send(send(start(),'아몬드 같아요'),'고소해요'),'땅콩 같아요'),'똑같아요');
  assert.equal(s.stage,'post');assert.match(s.messages.find(m=>m.scriptKey==='explanation').text,/^달라진 점이 없어도 괜찮아요/);
  const why=supportedBranch('왜 꿀 향이 나나요?',classifyFlavor('왜 꿀 향이 나나요?'),BRANCH_RULES);
  assert.doesNotMatch(why.text,/준비되어 있지 않아요/);assert.match(why.text,/로스팅/);
});

test('room policy is snapshotted, while existing v5 rooms keep their original acknowledgments',()=>{
  const room=start(),snapshot=exportRoom(room);
  assert.deepEqual(snapshot.dialogueSupport.acknowledgmentPolicy,DIALOGUE_SUPPORT.acknowledgmentPolicy);
  assert.notEqual(snapshot.dialogueSupport.acknowledgmentPolicy,DIALOGUE_SUPPORT.acknowledgmentPolicy);
  const old=structuredClone(room);old.schema=9;delete old.dialogueSupport.acknowledgmentPolicy;old.dialogueSupport.version='rp3-dialogue-2026-11-14-v5';
  let s=send(old,'달콤해요');assert.match(s.messages.at(-1).text,/^한 가지 더 여쭤볼게요/);
  s=send(s,'꿀 같아요');assert.equal(s.messages.at(-2).text,`좋아요.\n\n${script.firstGuide}`);
  assert.equal(s.schema,9);assert.equal(s.dialogueSupport.acknowledgmentPolicy,undefined);
});
