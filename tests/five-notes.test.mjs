import nodeTest from 'node:test';
const test=(name,fn)=>nodeTest('historical v16: '+name,fn);
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {LEGACY_NOTE_BRANCH_RULES as BRANCH_RULES,PDF_BRANCH_RULES,classifyFlavor as classify} from '../src/branch-rules.js';
import {asV16} from './fixtures/v16-snapshot.mjs';
const classifyFlavor=text=>classify(text,BRANCH_RULES);
import {FLAVOR_ALIASES} from '../src/flavor-language.js';
import {createRoom,applyCommand,exportRoom,upgradeRoom} from '../src/chat-flow.js';
import {createTestChat} from '../src/test-chat.js';

const script=JSON.parse(await readFile(new URL('../data/chat-script.json',import.meta.url),'utf8'));
const config={menus:[{name:'Lowkey Champagne Blend'},{name:'Lowkey Blend'}],script};
const actor={role:'participant',id:randomUUID()};
const send=(s,text)=>applyCommand(s,{type:'message',text,stage:s.stage,requestId:randomUUID()},actor);
const start=()=>applyCommand(asV16(createRoom({id:randomUUID(),code:'P01',participant:'P01',...config,at:new Date().toISOString()})),{type:'start',requestId:randomUUID()},actor);
const first=text=>send(send(start(),'아몬드 같아요'),text);
const branch=s=>s.messages.findLast(m=>m.scriptKey==='branch');
const cases=[
  {id:'red_currant',ko:'레드커런트',en:'RED CURRANT',category:'fruity',poor:'레드커런트와 초콜릿',poorEn:'red currant and chocolate',marker:'붉은 커런트',mechanism:'에스터류'},
  {id:'cherry',ko:'체리',en:'Cherry',category:'fruity',poor:'체리와 초콜릿',poorEn:'cherry and chocolate',marker:'체리는 이 커피의 공식 노트',mechanism:'에스터류'},
  {id:'winey',ko:'와인',en:'Winey',category:'winey',poor:'와인과 초콜릿',poorEn:'winey and chocolate',marker:'공식 노트인 Winey',mechanism:'미생물'},
  {id:'chocolate',ko:'다크 초콜릿',en:'Dark Chocolate',category:'nutty_cocoa',poor:'초콜릿',poorEn:'chocolate',marker:'초콜릿은 이 커피의 공식 노트',mechanism:'마이야르'},
  {id:'juicy',ko:'과즙감',en:'JUICY',category:'juicy',poor:'과즙감과 초콜릿',poorEn:'juicy and chocolate',marker:'공식 노트인 Juicy',mechanism:'산은 신맛'}
];

test('all five notes have real Poor/Super paths with note-specific information and traceable sources',()=>{
  for(const c of cases)for(const group of ['poor','super']){
    const inputs=group==='poor'?[c.poor,c.poorEn]:[c.ko,c.en];
    const rooms=inputs.map(first),messages=rooms.map(branch);
    for(const [i,s] of rooms.entries()){
      const m=messages[i];assert.equal(s.branchDecision.group,group,inputs[i]);assert.equal(s.branchDecision.category,c.category);
      assert.equal(m.responseContext.informationTopic,c.id);assert.ok(m.text.includes(c.marker));
      assert.equal(m.sources[0].id,'lowkey-champagne-official');assert.ok(m.sources.every(x=>x.url?.startsWith('https://')));
      assert.ok(m.responseContext.pdfBasis.length);assert.equal(m.responseContext.noteExtension,['winey','juicy'].includes(c.id));
      assert.equal(m.responseContext.type,group==='poor'?'source-information':'why-principle');
      if(group==='poor')assert.doesNotMatch(m.text,/에스터류|마이야르|피라진류|미생물|알코올과 산이 반응/);
      else {assert.ok(m.text.includes(c.mechanism));assert.ok(m.sources.some(x=>['vale-2023','zakidou-2021'].includes(x.id)));}
    }
    assert.equal(messages[0].text,messages[1].text,'same response for '+c.id+' '+group);
  }
});

test('every configured English/Korean alias has the same category and group as its canonical expression',()=>{
  for(const {canonical,forms} of FLAVOR_ALIASES)for(const alias of forms){
    const expected=classifyFlavor(canonical),actual=classifyFlavor(alias.toUpperCase());
    assert.equal(actual.group,expected.group,alias);assert.deepEqual(actual.categories,expected.categories,alias);
  }
  for(const text of ['red-currant','RED   CURRANT','레드 커란트'])assert.equal(classifyFlavor(text).group,'super');
  for(const text of ['cherry-like','체리 향'])assert.equal(classifyFlavor(text).category,'fruity');
  for(const text of ['chocolate','초콜릿'])assert.equal(classifyFlavor(text).group,'poor');
  for(const text of ['milk-chocolate','밀크 초콜릿','dark chocolate','다크초콜릿'])assert.equal(classifyFlavor(text).group,'super');
  for(const text of ['twine','sweetheart','nutcracker','arose','cherrywood','???'])assert.equal(classifyFlavor(text).category,null,text);
});

test('mixed-family Poor follows original input order and exports the original bilingual evidence',()=>{
  for(const [text,category] of [['와인 체리','winey'],['WINEY cherry','winey'],['체리 와인','fruity'],['cherry WINEY','fruity'],['chocolate JUICY','nutty_cocoa'],['JUICY chocolate','juicy']]){
    const d=classifyFlavor(text);assert.equal(d.group,'poor');assert.equal(d.category,category);assert.equal(d.reason,'multiple-categories');
    for(const match of d.matches)assert.equal(text.slice(match.index,match.index+match.keyword.length),match.keyword);
  }
  const s=first('I taste RED CURRANT'),record=exportRoom(s);
  assert.equal(record.messages.find(m=>m.scriptKey==='branch').branchDecision.matches[0].keyword,'RED CURRANT');assert.equal(record.messages.find(m=>m.scriptKey==='branch').branchDecision.matches[0].canonicalKeyword,'레드커런트');
  assert.equal(record.branchRules.version,'rp3-keywords-2026-11-14-v2');
  assert.equal(record.dialogueSupport.coffeeGuidance.pdf.rows.length,6);
});

test('Poor broad cues, unknown replies and explicit denials remain bounded and do not claim a confirmed taste',()=>{
  for(const text of ['발효 향','fermented','촉촉해요','moist']){
    const m=branch(first(text));assert.equal(m.responseContext.type,'source-information');assert.ok(m.sources.some(s=>s.id==='lowkey-champagne-official'));
  }
  for(const [ko,en] of [['체리는 안 느껴져요','not cherry'],['와인은 아니에요','not winey'],['과즙감은 아니에요','not juicy']]){
    for(const text of [ko,en]){const m=branch(first(text));assert.equal(m.responseContext.coffeePromptNote,null);assert.ok(m.text.includes(BRANCH_RULES.common));}
  }
  for(const text of ['맛있어요','모르겠어요','hello',''])assert.equal(classifyFlavor(text).group,'poor');
});

test('follow-up clarifications retain each note and original group, and cooling still requires confirmation',()=>{
  for(const c of cases){
    let s=first(c.en);const decision=structuredClone(s.branchDecision);
    s=send(s,'쉽게 설명해 주세요');assert.equal(s.stage,'branch_detail');
    assert.equal(s.messages.at(-1).responseContext.coffeePromptNote,c.id);
    assert.ok(s.messages.at(-1).sources.some(x=>x.id==='lowkey-champagne-official'));assert.deepEqual(s.branchDecision,decision);
    s=send(s,'넘어갈게요');assert.equal(s.stage,'cooling');assert.deepEqual(s.branchDecision,decision);
  }
  let s=first('고소해요');const original=structuredClone(s.branchDecision);s=send(s,'Winey');
  assert.deepEqual(s.branchDecision,original);assert.equal(s.stage,'cooling');
  assert.match(s.messages.findLast(m=>m.scriptKey==='cooledGuide').text,/공식 노트인 Winey/);
});

test('historical v15 rules and guidance are not silently upgraded',()=>{
  let s=start();s.schema=15;s.branchRules=structuredClone(PDF_BRANCH_RULES);
  delete s.dialogueSupport.elaboration.aliases;delete s.dialogueSupport.wheelGuidance.aliases;
  s.dialogueSupport.wheelGuidance.keywords=s.dialogueSupport.wheelGuidance.keywords.filter(c=>PDF_BRANCH_RULES.categories.some(p=>p.id===c.id));
  delete s.dialogueSupport.coffeeGuidance.noteGuidance;delete s.dialogueSupport.coffeeGuidance.noteCategories;
  assert.equal(upgradeRoom(s),s);
  s=send(send(s,'아몬드 같아요'),'Winey');assert.equal(s.branchDecision.group,'poor');assert.equal(s.branchDecision.category,null);
  assert.equal(branch(s).responseContext.type,'source-information');
});

nodeTest('current TEST preview uses the current room protocol and never restores legacy note branches',()=>{
  for(const c of cases){
    const chat=createTestChat(config);let r=chat.send('아몬드 같아요','pre');r=chat.send(c.en,r.stage);
    let fresh=applyCommand(createRoom({id:randomUUID(),code:'TEST',participant:'TEST',...config,at:new Date().toISOString()}),{type:'start',requestId:randomUUID()},actor);
    fresh=send(send(fresh,'아몬드 같아요'),c.en);
    assert.equal(r.messages.at(-1).text,branch(fresh).text);
    assert.ok(!createTestChat(config).snapshot().messages.some(m=>m.text===c.en));
  }
});
