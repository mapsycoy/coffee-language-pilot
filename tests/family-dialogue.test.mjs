import {asV17} from './fixtures/v17-snapshot.mjs';
const createRoom=options=>asV17(createCurrentRoom(options));
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {BRANCH_RULES,PDF_BRANCH_RULES,LEGACY_NOTE_BRANCH_RULES,classifyFlavor} from '../src/branch-rules.js';
import {createRoom as createCurrentRoom,applyCommand,exportRoom,upgradeRoom} from '../src/chat-flow.js';
import {tastingEvidence,wheelInformation} from '../src/wheel-guidance.js';
const script=JSON.parse(await readFile(new URL('../data/chat-script.json',import.meta.url)));
const actor={role:'participant',id:'family-test'};
const command=(s,cmd)=>applyCommand(s,{...cmd,requestId:crypto.randomUUID()},actor);
const start=()=>command(createRoom({id:crypto.randomUUID(),code:'TEST',participant:'TEST',isTest:true,menus:[{name:'Lowkey Champagne Blend'},{name:'Lowkey Blend'}],script,at:new Date().toISOString()}),{type:'start'});
const send=(s,text)=>command(s,{type:'message',stage:s.stage,text});
const first=text=>send(send(start(),'아몬드 같아요'),text);
const last=s=>s.messages.at(-1);

test('the active classifier has exactly six PDF families and preserves all eight PDF examples',()=>{
  assert.deepEqual(BRANCH_RULES.categories.map(c=>c.id),PDF_BRANCH_RULES.categories.map(c=>c.id));
  for(const [text,group,category] of [
    ['맛있어요! 고소한 견과류 맛이 나네요.','poor','nutty_cocoa'],['헤이즐넛 같아요.','super','nutty_cocoa'],
    ['다크초콜릿 같아요.','super','nutty_cocoa'],['블루베리 향이 나요.','super','fruity'],['달아요.','poor','sweet'],
    ['고소하고 새콤해요.','poor','nutty_cocoa'],['고소하고 블루베리 향이 나요.','poor','nutty_cocoa'],['맛있어요.','poor',null]
  ]){const d=classifyFlavor(text);assert.equal(d.group,group,text);assert.equal(d.category,category,text);}
  for(const text of ['Winey','와인','Juicy','과즙감']){const d=classifyFlavor(text);assert.equal(d.group,'poor');assert.equal(d.category,null);}
});

test('category-level guidance cannot be replaced by a later specific note from another family',()=>{
  for(const text of ['과일향에 초코 같은 쌉쌀함','고소하고 블루베리 향','달콤한 베리']){
    const s=first(text),m=last(s),category=s.branchDecision.category;
    assert.equal(m.responseContext.guidanceCategory,category);assert.equal(m.responseContext.informationTopic,category);
    assert.match(m.text,new RegExp(s.dialogueSupport.wheelGuidance.familyFirst.labels[category].replace(/[()]/g,'\\$&')));
    assert.equal((m.text.match(/계열을 살펴볼게요/g)||[]).length,1);
    assert.equal(s.elicitationProgress.branch.round,1);
  }
  assert.doesNotMatch(last(first('과일향에 초코 같은 쌉쌀함')).text,/‘초코’/);
});

test('the screenshot sequence accepts cacao bitterness and lingering instead of asking its features again',()=>{
  let s=first('과일향이 좀 느껴지고, 뒤에 쌉쌀한 맛은 초코쪽인 거 같기도한데.. 잘 모르겠네.');
  assert.equal(last(s).responseContext.guidanceCategory,'fruity');
  assert.doesNotMatch(last(s).text,/‘초코’|그 느낌은 삼킨 뒤/);
  const decision=structuredClone(s.branchDecision),count=s.messages.length;
  s=send(s,'카카오가 가진 특유의 쓴 맛 있잖아. 그게 약간 남는 것 같아.');
  assert.equal(s.stage,'cooling');assert.deepEqual(s.branchDecision,decision);
  const added=s.messages.slice(count).filter(m=>m.author==='script');
  assert.equal(added[0].responseContext.guidanceCategory,'nutty_cocoa');
  assert.doesNotMatch(added[0].text,/어떤 특징|한 모금 더|공식 설명과 다르게/);
  assert.equal(added.at(-1).scriptKey,'coolingCheck');
});

test('chocolate and cacao share one category explanation even when the participant renames the reference',()=>{
  const initial=first('초코 같은데 잘 모르겠어요');
  for(const reply of ['카카오 같아요','카카오의 쓴 맛이 남는 것 같아요','아몬드 같아요']){
    const s=send(initial,reply),messages=s.messages.filter(m=>m.author==='script'&&m.responseContext?.informationTopic==='nutty_cocoa');
    assert.equal(messages.length,1,reply);
    assert.equal(s.messages.filter(m=>m.author==='script'&&m.text.includes('공식 설명과 다르게')).length,1);
  }
});

test('a new sweet description routes to Sweet, not generic product copy or an undefined six-family prompt',()=>{
  let s=first('초코 같아요');const decision=structuredClone(s.branchDecision);s=send(s,'음 달큰한 느낌이에요');
  assert.equal(s.stage,'branch_observe');assert.equal(last(s).responseContext.guidanceCategory,'sweet');
  assert.match(last(s).text,/달콤한 향\(Sweet\)/);assert.doesNotMatch(last(s).text,/여섯 계열|에티오피아 커피를 블렌딩/);
  assert.deepEqual(s.branchDecision,decision);
  assert.equal(send(s,'모르겠어요').stage,'cooling');
});

test('short sensory details, including hesitant reports, need no minimum length',()=>{
  const s=first('초코 같은 느낌'),decision=structuredClone(s.branchDecision);
  for(const text of ['쓴 맛이 남아요','카카오가 쓰네요','단맛이 강해요','초코의 쓴맛이 남는 것 같은데 잘 모르겠어요']){
    const next=send(s,text);assert.equal(next.stage,'cooling',text);assert.deepEqual(next.branchDecision,decision);
  }
  for(const text of ['잘 모르겠어요','네','남는 것 같아요','카카오는 아니에요'])assert.equal(tastingEvidence(text,s.dialogueSupport).sufficient,false,text);
});

test('no-keyword responses receive the self-contained PDF common question, without unrelated coffee information',()=>{
  for(const text of ['맛있어요','모르겠어요','Winey','Juicy','🙂']){
    let s=first(text);assert.equal(last(s).text,PDF_BRANCH_RULES.common);assert.equal(last(s).responseContext.type,'common-question');
    assert.deepEqual(last(s).sources,[]);s=send(s,'잘 모르겠어요');
    assert.match(last(s).text,/꽃의 향긋함/);assert.doesNotMatch(last(s).text,/여섯 계열|샴페인|레드커런트/);
    assert.equal(send(s,'아직 모르겠어요').stage,'cooling');
  }
});

test('a concrete guided answer introduces its family once while retaining the original Poor group',()=>{
  const initial=first('모르겠어요'),s=send(initial,'체리 같아요');
  assert.equal(s.stage,'cooling');assert.deepEqual(s.branchDecision,initial.branchDecision);
  const m=s.messages.findLast(m=>m.scriptKey==='cooledGuide');
  assert.match(m.text,/과일\(Fruity\)/);assert.doesNotMatch(m.text,/에스터류/);
  assert.equal(m.responseContext.informationTopic,'fruity');
});

test('same-family reference questions stay within that family, including supported bilingual inputs',()=>{
  for(const [ko,en] of [['레드커런트','red currant'],['체리','cherry'],['다크초콜릿','dark chocolate'],['아몬드','almond'],['꿀','honey']]){
    const a=last(first(ko)),b=last(first(en));assert.equal(a.text,b.text);
    assert.equal(a.responseContext.guidanceCategory,classifyFlavor(ko).category);
    assert.equal(a.responseContext.type,'why-principle');assert.ok(a.sources.some(s=>['zakidou-2021','vale-2023'].includes(s.id)));
  }
});

test('all new response metadata stays within the six families and exports its policy',()=>{
  const s=first('달콤해요'),record=exportRoom(s);
  assert.equal(record.schema,21);assert.equal(record.dialogueSupport.wheelGuidance.familyFirst.version,'rp3-family-dialogue-v1');
  for(const text of ['Winey','Juicy','카카오','달큰','체리','그냥 모르겠어요']){
    const info=wheelInformation(text,s.dialogueSupport);assert.ok(info.category===null||BRANCH_RULES.categories.some(c=>c.id===info.category));
  }
});

test('existing v16 room snapshots retain their original note-level protocol',()=>{
  let old=start();old.schema=20;old.branchRules=structuredClone(LEGACY_NOTE_BRANCH_RULES);
  delete old.dialogueSupport.wheelGuidance.familyFirst;
  old.dialogueSupport.wheelGuidance.keywords=old.branchRules.categories.map(c=>({id:c.id,label:c.label,words:[...c.poor,...c.super]}));
  assert.equal(upgradeRoom(old),old);
  old=send(send(old,'아몬드 같아요'),'Winey');assert.equal(old.branchDecision.category,'winey');
  assert.equal(old.branchDecision.group,'super');assert.match(last(old).text,/공식 노트인 Winey/);
});
