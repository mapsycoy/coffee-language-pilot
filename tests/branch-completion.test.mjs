import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {BRANCH_RULES,PDF_BRANCH_RULES,classifyFlavor} from '../src/branch-rules.js';
import {createRoom,applyCommand,publicRoom,exportRoom,upgradeRoom} from '../src/chat-flow.js';
import {createTestChat} from '../src/test-chat.js';
import {conversationCsv} from '../src/chat-export.js';
const script=JSON.parse(await readFile(new URL('../data/chat-script.json',import.meta.url)));
const config={menus:[{name:'Lowkey Champagne Blend'},null],script};
const actor={role:'participant',id:'branch-completion'};
const act=(s,c)=>applyCommand(s,{...c,requestId:crypto.randomUUID()},actor);
const start=()=>act(createRoom({id:crypto.randomUUID(),code:'TEST',participant:'TEST',isTest:true,...config,at:new Date().toISOString()}),{type:'start'});
const send=(s,text)=>act(s,{type:'message',stage:s.stage,text});
const first=text=>send(send(start(),'아몬드 같아요'),text);
const row=(family,group='poor')=>PDF_BRANCH_RULES.categories.find(c=>c.id===family).responses[group];
const guides=s=>s.messages.filter(m=>m.responseContext?.protocolVerbatim&&m.responseContext.guidanceCategory);
const sweetForms=['달고','달고요','달지만','달지','달진','달다','달다고','달게','달네','달네요','달더라','달더라고요','달면','달면서','달기는','달긴','달아도','달아서','달았어요','달았다','달았고','달았네요','달아졌어요','달아졌다','달아졌고','달아졌네요','달아진','달아질','달아야','달겠습니다','단 맛','단 향','단 느낌','단 인상'];

test('Korean sweet inflections retain evidence offsets and the same Poor family across realistic contexts',()=>{
  for(const form of sweetForms)for(const input of [form,`첫맛은 좀 ${form}, 뒷맛은 조금 쓰네`,`음, ${form}!`,`앞에는 조금 ${form}. 나중에는 쓴맛이 남아요.`]){
    const d=classifyFlavor(input);assert.equal(d.category,'sweet',input);assert.equal(d.group,'poor',input);
    for(const hit of d.matches)assert.equal(input.slice(hit.index,hit.index+hit.keyword.length),hit.keyword,input);
    assert.equal(first(input).messages.at(-1).text,row('sweet'),input);
  }
});

test('inflections do not swallow dalgona or unrelated Korean words and bare bitterness is not automatically Roasted',()=>{
  for(const input of ['달고나','달고나 같아요','dalgona'])assert.equal(classifyFlavor(input).group,'super',input);
  for(const input of ['달력','달라고','달라요','달리다','달고리','달군 잔','기다립니다','답니다','전달하고','단계','단정','단순','써요','쓰네','씁쓸해요'])assert.equal(classifyFlavor(input).category,null,input);
  assert.equal(classifyFlavor('달고 블루베리 같아요').group,'poor');
  assert.equal(classifyFlavor('달고 블루베리 같아요').category,'sweet');
  assert.equal(classifyFlavor('블루베리 같고 달고요').category,'fruity');
});

test('the full user screenshot receives Sweet then Nutty/Cocoa verbatim before waiting for cooling',()=>{
  let s=send(start(),'달달해보여');assert.equal(s.stage,'pre_detail');
  s=send(s,'약간 베리와 초코의 단맛?');assert.equal(s.stage,'first');
  s=send(s,'첫맛은 좀 달고, 뒷맛은 조금 쓰네');
  assert.equal(s.branchDecision.category,'sweet');assert.equal(s.branchDecision.group,'poor');assert.equal(s.messages.at(-1).text,row('sweet'));
  const initial=structuredClone(s.branchDecision),before=s.messages.length;
  s=send(s,'초콜릿과 과일에 가까운 것 같아.');assert.equal(s.stage,'branch_observe');
  assert.equal(s.messages.at(-1).text,row('nutty_cocoa'));assert.deepEqual(s.branchDecision,initial);
  assert.ok(s.messages.slice(before).every(m=>m.scriptKey!=='coolingCheck'));
  s=send(s,'초콜릿의 쓴맛이 남아요');assert.equal(s.stage,'cooling');
  assert.deepEqual(guides(s).map(m=>m.responseContext.guidanceCategory),['sweet','nutty_cocoa']);
});

test('after a common question every family and specificity receives its PDF guide before advancing',()=>{
  for(const c of BRANCH_RULES.categories)for(const group of ['poor','super'])for(const initial of ['모르겠어요','맛있어요','써요']){
    const s=first(initial),initialDecision=structuredClone(s.branchDecision),next=send(s,c[group][0]);
    assert.equal(next.stage,'branch_observe');assert.equal(next.messages.at(-1).text,row(c.id));
    assert.deepEqual(next.branchDecision,initialDecision,'Guided input cannot overwrite the first unprompted decision');
    assert.equal(next.messages.at(-1).guidanceDecision.observedGroup,group);
    assert.equal(next.messages.at(-1).guidanceDecision.group,'poor');
    assert.equal(next.messages.at(-1).sourceMessageId,next.messages.at(-2).id);
  }
});

test('a delayed concrete answer still gets the missing guide even after the observation budget is used',()=>{
  let s=send(first('모르겠어요'),'모르겠어요');assert.equal(s.stage,'branch_observe');
  s=send(s,'초콜릿과 과일에 가까운 것 같아.');assert.equal(s.messages.at(-1).text,row('nutty_cocoa'));
  assert.equal(s.stage,'branch_observe');s=send(s,'모르겠어요');assert.equal(s.stage,'cooling');
  assert.equal(guides(s).length,1);
});

test('new-family guides are exact, preserve the initial group, and cannot repeat or cycle',()=>{
  for(const a of BRANCH_RULES.categories)for(const b of BRANCH_RULES.categories)for(const group of ['poor','super']){
    const s=first(a[group][0]),initial=structuredClone(s.branchDecision),next=send(s,b.poor[0]);
    if(a.id!==b.id){assert.equal(next.messages.at(-1).text,row(b.id,group));assert.equal(next.stage,'branch_observe');}
    assert.deepEqual(next.branchDecision,initial);
    const after=send(next,'모르겠어요');assert.equal(after.stage,'cooling');
    const families=guides(after).map(m=>m.responseContext.guidanceCategory);
    assert.equal(new Set(families).size,families.length);assert.ok(families.length<=2);
  }
});

test('sufficient sensory details, rejected families and explicit skips do not trigger another family guide',()=>{
  for(const text of ['카카오의 쓴맛이 남아요','초콜릿은 아니에요','넘어갈게요']){
    const s=send(first('과일 같아요'),text);assert.equal(guides(s).length,1,text);
    if(text!=='초콜릿은 아니에요')assert.equal(s.stage,'cooling',text);
  }
  const common=send(first('모르겠어요'),'초콜릿은 아니고 과일 같아요');assert.equal(common.messages.at(-1).text,row('fruity'));
  const sufficient=send(first('모르겠어요'),'아몬드의 고소한 향이 남아요');assert.equal(sufficient.messages.at(-1).text,row('nutty_cocoa'),'Never skip the very first family explanation');
});

test('late guidance is hidden from participant metadata but traceable in JSON and CSV, and requests are idempotent',()=>{
  const s=first('모르겠어요'),command={type:'message',stage:s.stage,text:'초콜릿과 과일 같아요',requestId:crypto.randomUUID()};
  const next=applyCommand(s,command,actor);assert.equal(applyCommand(next,command,actor),next);
  assert.ok(publicRoom(next).messages.every(m=>!m.guidanceDecision&&!m.responseContext));
  const record=exportRoom(next),last=record.messages.at(-1);assert.equal(last.guidanceDecision.category,'nutty_cocoa');
  assert.equal(last.guidanceDecision.initialSourceMessageId,s.branchDecision.sourceMessageId);
  const csv=conversationCsv(record);assert.match(csv,/분기 보충 안내/);assert.match(csv,/nutty_cocoa/);
});

test('memory-only TEST reproduces the same screenshot sequence and an existing v18 snapshot stays unchanged',()=>{
  const chat=createTestChat(config);let s=chat.snapshot();
  for(const text of ['달달해보여','약간 베리와 초코의 단맛?','첫맛은 좀 달고, 뒷맛은 조금 쓰네','초콜릿과 과일에 가까운 것 같아.'])s=chat.send(text,s.stage);
  assert.equal(s.messages.at(-1).text,row('nutty_cocoa'));assert.equal(s.stage,'branch_observe');
  let old=start();old.schema=22;old.branchRules.version='rp3-keywords-2026-11-14-v4';
  old.branchRules.aliases.forEach(a=>delete a.patterns);delete old.dialogueSupport.literalBranch.followUpFamily;
  assert.equal(upgradeRoom(old),old);old=send(send(old,'아몬드 같아요'),'첫맛은 좀 달고, 뒷맛은 조금 쓰네');
  assert.equal(old.messages.at(-1).text,PDF_BRANCH_RULES.common);
  old=send(old,'초콜릿과 과일에 가까운 것 같아.');assert.equal(old.stage,'cooling');
});
