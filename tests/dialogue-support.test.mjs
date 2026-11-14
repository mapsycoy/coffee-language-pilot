import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { BRANCH_RULES,classifyFlavor } from '../src/branch-rules.js';
import { DIALOGUE_SUPPORT,replyContext,supportedBranch,followUpBridge } from '../src/dialogue-support.js';
import {applyCommand,publicRoom,exportRoom,upgradeRoom } from '../src/chat-flow.js';
import { createLegacyRoom as createRoom } from './fixtures/legacy-chat.mjs';
import { conversationCsv } from '../src/chat-export.js';
import { sourceLinksMarkup } from '../src/screen-markup.js';
const script=JSON.parse(await readFile(new URL('../data/chat-script.json',import.meta.url),'utf8'));
const actor={role:'participant',id:randomUUID()};
const send=(room,text)=>applyCommand(room,{type:'message',text,stage:room.stage,requestId:randomUUID()},actor);
function start(){
  const room=createRoom({id:randomUUID(),participant:'P01',code:'P01',menus:[{name:'메뉴 A'},{name:'메뉴 B'}],script,at:new Date().toISOString()});
  return applyCommand(room,{type:'start',requestId:randomUUID()},actor);
}
const first=text=>send(send(start(),'헤이즐넛 향이 날 것 같아요'),text);

test('PDF classification is unchanged for mixed, nested, negative and absent keywords',()=>{
  for(const [text,group,category] of [
    ['고소하고 블루베리 향이 나요','poor','nutty_cocoa'],['다크초콜릿 같아요','super','nutty_cocoa'],
    ['초콜릿은 안 느껴져요','poor','nutty_cocoa'],['맛있어요','poor',null]
  ]){
    const decision=classifyFlavor(text),before=structuredClone(decision);
    supportedBranch(text,decision,BRANCH_RULES);
    assert.deepEqual(decision,before);assert.equal(decision.group,group);assert.equal(decision.category,category);
  }
});

test('all six branches provide source information for Poor and sourced principles for Super',()=>{
  for(const [broad,specific] of [['꽃','자스민'],['상큼','레몬'],['구수','보리차'],['향신료','계피'],['고소','아몬드'],['달콤','꿀']]){
    const poor=supportedBranch(broad,classifyFlavor(broad),BRANCH_RULES),superReply=supportedBranch(specific,classifyFlavor(specific),BRANCH_RULES);
    assert.equal(poor.responseContext.type,'source-information');assert.doesNotMatch(poor.text,/WCR 감각 사전/);
    assert.equal(poor.sources[0].id,'sca-wcr-wheel-2016');assert.ok(poor.sources.find(s=>s.id==='wcr-2017').detail.includes('pp.'));
    assert.equal(superReply.responseContext.type,'why-principle');assert.ok(superReply.sources.some(s=>['zakidou-2021','vale-2023'].includes(s.id)));
    assert.notEqual(poor.text,superReply.text);
    for(const s of [...poor.sources,...superReply.sources])assert.equal(new URL(s.url).protocol,'https:');
  }
});

test('no-category Poor receives sourced general information without inventing a flavor category',()=>{
  const response=supportedBranch('산미가 강하고 끝맛이 써요',classifyFlavor('산미가 강하고 끝맛이 써요'),BRANCH_RULES);
  assert.ok(response.text.includes(BRANCH_RULES.common));assert.equal(response.sources[0].id,'sca-wcr-wheel-2016');
  assert.equal(response.responseContext.guidanceCategory,null);assert.doesNotMatch(response.text,/레몬즙|여운이라고|두께감/);
  assert.equal(response.responseContext.type,'source-information');
});

test('response cues preserve negation and corrections without confusing Korean statements with questions',()=>{
  for(const [text,intent,positive,negative] of [
    ['아몬드보다는 땅콩 같아요','correction',['땅콩'],['아몬드']],
    ['아몬드가 아니라 땅콩 같아요','correction',['땅콩'],['아몬드']],
    ['고소하지 않고 상큼해요','correction',['상큼한 느낌'],['고소한 느낌']],
    ['초콜릿은 안 느껴져요','reject',[],['초콜릿']],
    ['고소하고 블루베리 향이 나요','described',['고소한 느낌','블루베리'],[]],
    ['네','agree',[],[]],['아니요','reject',[],[]],['그렇진 않아요','reject',[],[]],
    ['모르겠어요','uncertain',[],[]],['무슨 말인지 모르겠어요','clarify',[],[]],
    ['다음으로 갈게요','skip',[],[]],['왜 그런가요?','question',[],[]]
  ])assert.deepEqual(replyContext(text,BRANCH_RULES),{intent,positive,negative},text);
});

test('follow-up retains its context and original Poor/Super group through one optional elaboration',()=>{
  for(const [reply,intent,expected] of [
    ['아몬드보다는 땅콩 같아요','correction','처음 표현과 달라져도'],['아직 모르겠어요','uncertain','애매한 채로'],
    ['아니요','reject','다르게 느낄 수도'],['다음으로 갈게요','skip','이 부분은 넘어갈게요'],['네','agree','이어서 살펴볼게요'],
    ['무슨 말인지 모르겠어요','clarify','쉽게 말하면'],['병이 왜 초록색인가요?','question','준비되어 있지 않아'],
    ['입안이 매끈해요','unrecognized','그 느낌을 기억해 두고']
  ]){
    const room=first('고소해요'),original=structuredClone(room),command={type:'message',text:reply,stage:room.stage,requestId:randomUUID()};
    const result=applyCommand(room,command,actor);
    const needsDetail=['uncertain','reject','agree','clarify'].includes(intent);
    assert.equal(result.stage,needsDetail?'branch_detail':'cooling');
    const next=needsDetail?send(result,reply):result,bridge=next.messages.at(-2);
    assert.equal(next.stage,'cooling');assert.equal(bridge.responseContext.intent,intent);assert.ok(bridge.text.includes(expected));
    assert.equal(next.messages.at(-1).text,script.coolingCheck);assert.deepEqual(next.branchDecision,original.branchDecision);
    assert.equal(next.messages.filter(m=>m.scriptKey==='branch').length,1);assert.deepEqual(room,original);
    assert.doesNotMatch(bridge.text,/라고 (?:말씀|답변)|쪽으로 (?:느낌을 표현|표현을 바꿔)/);
    assert.ok(next.messages.some(m=>m.author==='participant'&&m.text===reply));
    assert.equal(applyCommand(next,command,actor),next);
  }
  const superRoom=first('헤이즐넛 같아요'),next=send(send(superRoom,'아직 잘 모르겠어요'),'아직 잘 모르겠어요');
  assert.equal(next.branchDecision.group,'super');assert.equal(next.messages.at(-2).responseContext.initialGroup,'super');
});

test('source text and response rules are snapshotted, exported, but classifications are hidden from participants',()=>{
  const room=send(first('고소해요'),'아몬드 같아요'),record=exportRoom(room),visible=publicRoom(room);
  assert.equal(record.dialogueSupport.version,room.dialogueSupport.version);
  assert.notEqual(record.dialogueSupport,DIALOGUE_SUPPORT);
  assert.equal(visible.dialogueSupport,undefined);assert.equal(visible.branchDecision,undefined);
  const branch=visible.messages.find(m=>m.sources?.length);
  assert.ok(branch.sources[0].url.startsWith('https:'));assert.equal(branch.responseContext,undefined);
  assert.equal(branch.branchDecision,undefined);
  const csv=conversationCsv(record);
  for(const text of ['설명 근거','wcr','source-information','아몬드',room.dialogueSupport.version])assert.ok(csv.toLowerCase().includes(text.toLowerCase()));
  // RFC4180 quoted rows must keep the same number of columns, including events.
  const rows=csv.replace(/^\uFEFF/,'').split(/\r\n(?=(?:[^"]*"[^"]*")*[^"]*$)/u);
  const columns=row=>(row.match(/\",\"/g)||[]).length;
  assert.ok(rows.every(row=>columns(row)===columns(rows[0])));
});

test('already-started legacy rooms retain their original script and recorded decision',()=>{
  const old=start();old.schema=4;delete old.dialogueSupport;
  const room=send(send(old,'고소할 것 같아요'),'고소해요'),snapshot=structuredClone(room);
  assert.equal(upgradeRoom(room),room);
  const next=send(room,'아몬드 같아요');assert.equal(next.messages.at(-2).text,script.cooledGuide);
  assert.equal(next.messages.at(-2).responseContext,undefined);assert.deepEqual(room,snapshot);
});

test('source links reject executable URLs and escape link labels and attributes',()=>{
  const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  assert.equal(sourceLinksMarkup([{url:'javascript:alert(1)',label:'bad'}],escape),'');
  const markup=sourceLinksMarkup([{url:'https://example.com/?q="test"',label:'<script>bad</script>',title:'" onmouseover="bad'}],escape);
  assert.ok(!markup.includes('<script>'));assert.ok(markup.includes('noopener noreferrer'));assert.ok(markup.includes('&quot;'));
});
