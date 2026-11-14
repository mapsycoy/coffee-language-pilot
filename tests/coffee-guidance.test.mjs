import {asV17} from './fixtures/v17-snapshot.mjs';
const createRoom=options=>asV17(createCurrentRoom(options));
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {coffeeGuidanceFor} from '../src/coffee-guidance.js';
import {BRANCH_RULES,PDF_BRANCH_RULES,classifyFlavor} from '../src/branch-rules.js';
import {createRoom as createCurrentRoom,applyCommand,exportRoom,publicRoom,upgradeRoom} from '../src/chat-flow.js';
import {createTestChat} from '../src/test-chat.js';

const script=JSON.parse(await readFile(new URL('../data/chat-script.json',import.meta.url),'utf8'));
const config={menus:[{name:'Lowkey Champagne Blend'},{name:'Lowkey Blend'}],script};
const actor={role:'participant',id:randomUUID()};
const start=(menus=config.menus)=>applyCommand(createRoom({id:randomUUID(),code:'P01',participant:'P01',menus,script,at:new Date().toISOString()}),{type:'start',requestId:randomUUID()},actor);
const send=(s,text)=>applyCommand(s,{type:'message',text,stage:s.stage,requestId:randomUUID()},actor);
const first=text=>send(send(start(),'아몬드 같아요'),text);
const branch=s=>s.messages.findLast(m=>m.scriptKey==='branch');

test('only the actual Champagne menu receives the five sourced notes and the original PDF rows',()=>{
  for(const name of ['Lowkey Champagne Blend','champagne blend','로우키 샴페인 블렌드','샴페인블렌드']){
    const p=coffeeGuidanceFor({name});assert.equal(p.id,'lowkey-champagne');
    assert.deepEqual(p.notes.map(n=>n.name),['Red Currant','Cherry','Winey','Chocolate','Juicy']);
    assert.equal(p.source.url,'https://lowkeycoffee.com/shop/4829014102');assert.equal(p.facts.processing,null);
    assert.deepEqual(p.pdf.rows,PDF_BRANCH_RULES.categories.map(({id,responses})=>({id,...responses})));
  }
  for(const name of ['Lowkey Blend','다른 커피','샴페인 느낌의 다른 원두',''])assert.equal(coffeeGuidanceFor({name}),null);
  const other=start([{name:'다른 커피'},{name:'Lowkey Champagne Blend'}]);assert.equal(other.dialogueSupport.coffeeGuidance,undefined);
});

test('coffee notes are not displayed during the pre-tasting prediction',()=>{
  const s=send(start(),'모르겠어요');assert.equal(s.stage,'pre_detail');
  const text=publicRoom(s).messages.map(m=>m.text).join('\n');
  assert.doesNotMatch(text,/레드커런트|체리|와인 같은|초콜릿|과즙감|마이야르|에스터/);
});

test('every PDF branch now explains the served Champagne coffee with official notes and its PDF content',()=>{
  const cases=[
    ['향긋해요','자스민 같아요','floral','생화','리날로올'],
    ['상큼해요','체리 같아요','fruity','익은 과일','에스터'],
    ['구수해요','보리차 같아요','roasted','보리차','클로로겐산'],
    ['알싸해요','계피 같아요','spices','수정과','페놀류'],
    ['고소해요','헤이즐넛 같아요','nutty_cocoa','달큰하고 기름진','마이야르'],
    ['달콤해요','꿀 같아요','sweet','설탕을 가열','캐러멜화']
  ];
  for(const [broad,specific,category,definition,mechanism] of cases){
    for(const [text,group] of [[broad,'poor'],[specific,'super']]){
      const s=first(text),m=branch(s),expected=classifyFlavor(text);
      assert.deepEqual({...s.branchDecision,sourceMessageId:null},{...expected,sourceMessageId:null});
      assert.equal(s.branchDecision.group,group);assert.equal(s.branchDecision.category,category);
      assert.equal(m.responseContext.coffeeId,'lowkey-champagne');assert.equal(m.responseContext.pdfCategory,category);
      assert.ok(m.text.includes(definition),text+': '+definition);
      assert.ok(m.text.includes(s.dialogueSupport.wheelGuidance.familyFirst.labels[category]));
      assert.doesNotMatch(m.text,/공식 커핑 노트는/);
      assert.equal(m.sources[0].id,'lowkey-champagne-official');
      if(group==='poor'){assert.doesNotMatch(m.text,/에스터류|리날로올|피라진류|마이야르|페놀류|클로로겐산/);assert.equal(m.responseContext.type,'source-information');}
      else {assert.ok(m.text.includes(mechanism));assert.equal(m.responseContext.type,'why-principle');assert.ok(m.sources.some(s=>['zakidou-2021','vale-2023'].includes(s.id)));}
    }
  }
});

test('Winey and Juicy remain product notes, not extra experimental categories',()=>{
  for(const text of ['와인 향 같아요','과즙이 느껴져요']){
    const s=first(text),m=branch(s);assert.equal(s.branchDecision.group,'poor');assert.equal(s.branchDecision.category,null);
    assert.equal(m.text,BRANCH_RULES.common);assert.equal(m.responseContext.type,'common-question');
  }
  for(const [text,topic,expected] of [['RED CURRANT 같아요','fruity','레드커런트·체리']]){
    const s=first(text),m=branch(s);assert.equal(s.branchDecision.group,'super');assert.equal(s.branchDecision.category,topic==='red_currant'?'fruity':topic);
    assert.equal(m.responseContext.pdfCategory,'fruity');
    assert.equal(m.responseContext.informationTopic,topic);assert.ok(m.text.includes(expected));
    assert.match(m.text,/에스터류/);
  }
  const m=branch(first('맛있어요'));assert.equal(m.text,BRANCH_RULES.common);
});

test('follow-up families can change without relabelling the initial score or adding a seventh family',()=>{
  const s=first('고소해요'),fruit=send(s,'체리 향이 나요');
  assert.match(fruit.messages.findLast(m=>m.scriptKey==='cooledGuide').text,/과일\(Fruity\)/);assert.deepEqual(fruit.branchDecision,s.branchDecision);
  const wine=send(s,'와인 향이 나요');assert.equal(wine.messages.at(-1).responseContext.guidanceCategory,null);
  assert.match(wine.messages.at(-1).text,/꽃의 향긋함/);
  const denied=send(s,'초콜릿은 아니에요');assert.equal(denied.messages.at(-1).responseContext.coffeePromptNote,null);
  const unrelated=first('twine');assert.equal(branch(unrelated).responseContext.informationTopic,'generic');
});

test('different and denied notes are not stated to be the official profile or a known processing method',()=>{
  for(const text of ['장미 향이 나요','보리차 같아요','계피 같아요']){
    const m=branch(first(text));assert.match(m.text,/적혀 있지는|공식 노트로 적힌 것은/);
    assert.doesNotMatch(m.text,/워시드 커피예요|내추럴로 가공한|중강배전 커피|강배전으로 볶/);
  }
  assert.match(branch(first('다크초콜릿 같아요')).text,/가장 라이트한 로스팅/);
  assert.match(branch(first('레몬 같아요')).text,/가공 방식이 내추럴이라고 확인된 것은 아니에요/);
  const denied=branch(first('초콜릿은 안 느껴져요'));
  assert.ok(denied.text.includes(BRANCH_RULES.common));assert.doesNotMatch(denied.text,/초콜릿을 느끼셨|초콜릿 맛이 맞/);
});

test('follow-up and clarification keep the coffee context and never relabel the initial group',()=>{
  let s=first('고소해요');const decision=structuredClone(s.branchDecision);
  s=send(s,'무슨 뜻인지 모르겠어요');assert.equal(s.stage,'branch_observe');
  assert.match(s.messages.at(-1).text,/이 커피의 공식 노트 중에는 초콜릿/);
  assert.equal(s.messages.at(-1).sources[0].id,'lowkey-champagne-official');assert.deepEqual(s.branchDecision,decision);
  let superRoom=first('헤이즐넛 같아요');superRoom=send(superRoom,'쉽게 설명해 주세요');
  assert.match(superRoom.messages.at(-1).text,/이 커피의 초콜릿 노트/);assert.ok(superRoom.messages.at(-1).sources.some(s=>s.id==='lowkey-champagne-official'));
  const vague=first('맛있어요'),guided=send(vague,'다크초콜릿 같아요');assert.deepEqual(guided.branchDecision,vague.branchDecision);
  assert.match(guided.messages.findLast(m=>m.scriptKey==='cooledGuide').text,/이 커피의 공식 노트/);
});

test('coffee evidence and PDF rows are frozen with records while old rooms keep their protocol',()=>{
  const s=first('상큼해요'),record=JSON.parse(JSON.stringify(exportRoom(s)));
  assert.equal(record.dialogueSupport.coffeeGuidance.version,'lowkey-champagne-guidance-2026-11-14-v2');
  assert.equal(record.messages.find(m=>m.scriptKey==='branch').sources[0].id,'lowkey-champagne-official');
  const copy=coffeeGuidanceFor(config.menus[0]);copy.notes[0].name='changed';assert.equal(s.dialogueSupport.coffeeGuidance.notes[0].name,'Red Currant');
  let old=start();old.schema=14;delete old.dialogueSupport.coffeeGuidance;
  assert.equal(upgradeRoom(old),old);old=send(send(old,'아몬드 같아요'),'고소해요');
  assert.doesNotMatch(branch(old).text,/샴페인 블렌드/);assert.equal(branch(old).sources[0].id,'sca-wcr-wheel-2016');
  assert.ok(publicRoom(s).messages.every(m=>!m.branchDecision&&!m.responseContext));
});

test('memory-only TEST uses the same menu-linked Poor and Super explanations',()=>{
  for(const reply of ['고소해요','헤이즐넛 같아요']){
    const chat=createTestChat(config);let r=chat.send('아몬드 같아요','pre');r=chat.send(reply,r.stage);
    assert.equal(r.messages.at(-1).text,PDF_BRANCH_RULES.categories.find(c=>c.id==='nutty_cocoa').responses[classifyFlavor(reply).group]);
    assert.equal(createTestChat(config).snapshot().messages.some(m=>m.text.includes(reply)),false);
  }
});
