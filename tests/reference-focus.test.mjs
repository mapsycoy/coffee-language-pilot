import {asV17} from './fixtures/v17-snapshot.mjs';
const createRoom=options=>asV17(createCurrentRoom(options));
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {ELABORATION_PROMPTS,referenceFocus,selectElaborationQuestion} from '../src/elaboration-prompts.js';
import {classifyFlavor} from '../src/branch-rules.js';
import {createRoom as createCurrentRoom,applyCommand,exportRoom,publicRoom,upgradeRoom} from '../src/chat-flow.js';
import {createTestChat} from '../src/test-chat.js';
import {wheelInformation} from '../src/wheel-guidance.js';

const script=JSON.parse(await readFile(new URL('../data/chat-script.json',import.meta.url),'utf8'));
const config={menus:[{name:'Lowkey Champagne Blend'},{name:'Lowkey Blend'}],script};
const actor={role:'participant',id:randomUUID()};
const start=()=>applyCommand(createRoom({id:randomUUID(),code:'P01',participant:'P01',...config,at:new Date().toISOString()}),{type:'start',requestId:randomUUID()},actor);
const send=(s,text)=>applyCommand(s,{type:'message',text,stage:s.stage,requestId:randomUUID()},actor);
const first=text=>send(send(start(),'아몬드 같아요'),text);
const last=s=>s.messages.at(-1);
const focus=(text,history=[],phase='branch')=>referenceFocus(text,ELABORATION_PROMPTS,history,phase);

test('the reported prediction follows berry, not the preceding adjective or a request for another example',()=>{
  const s=send(start(),'뭔가 달달한 베리 느낌이 날 거 같아.');
  assert.equal(s.stage,'pre_detail');assert.match(last(s).text,/‘베리’의 어떤 특징/);
  assert.doesNotMatch(last(s).text,/여러 느낌|어떤 단맛|닮은 음식이나 음료|한 모금|샴페인 블렌드|레드커런트/);
  assert.equal(last(s).responseContext.promptReference,'베리');
  assert.equal(last(s).responseContext.promptSourceMessageId,s.messages.at(-2).id);
});

test('named references across sensory families take priority over adjectives in either order',()=>{
  for(const [text,label,category] of [
    ['달달한 베리','베리','fruity'],['베리처럼 달달','베리','fruity'],['sweet berry','베리','fruity'],
    ['고소하고 딸기 같아요','딸기','fruity'],['달콤한 초콜릿','초콜릿','nutty_cocoa'],
    ['달콤한 헤이즐넛','헤이즐넛','nutty_cocoa'],['향긋한 자스민','자스민','floral'],
    ['달콤한 계피','계피','spices'],['쌉쌀한 누룽지','누룽지','roasted'],
    ['신맛이 나고 꿀 같아요','꿀','sweet'],['sweet dark chocolate','다크초콜릿','nutty_cocoa'],
    ['새콤한 망고','망고','fruity']
  ]){
    const r=focus(text);assert.equal(r.label,label,text);assert.equal(r.category,category,text);
    for(const phase of ['pre','branch','cooled']){
      const q=selectElaborationQuestion(text,phase,ELABORATION_PROMPTS);
      assert.ok(q.question.includes(`‘${label}’`),text);assert.doesNotMatch(q.question,/어떤 음식|어떤 과일|어떤 단맛/);
    }
  }
  assert.equal(focus('베리 중 블루베리').label,'블루베리');
  assert.equal(focus('체리와 초콜릿').label,'체리');
});

test('explicit unlisted comparisons retain the user object without inventing a flavor category',()=>{
  for(const [text,label,category] of [
    ['블루베리잼 같아요','블루베리잼','fruity'],['자두청 같은 느낌','자두청','fruity'],
    ['달콤한 솜사탕 같아요','솜사탕',null],['달콤하고 인절미 향 같아요','인절미',null],
    ['인절미의 향 같아요','인절미',null],['달콤하고 인절미가 떠올라요','인절미',null],
    ['plum jam-like','plum jam',null],['tastes like plum jam','plum jam',null]
  ]){
    const r=focus(text);assert.equal(r.label,label,text);assert.equal(r.category,category,text);
    assert.equal(r.metadata.promptReferenceKind,'user-comparison');
    const s=first(text),d=classifyFlavor(text);
    if(d.category&&d.category===category)assert.ok(last(s).text.includes(`‘${label}’`));
    else assert.equal(last(s).responseContext.promptReference,undefined);
    assert.equal(last(s).responseContext.guidanceCategory,d.category);
    assert.deepEqual(s.branchDecision.group,classifyFlavor(text).group);
  }
});

test('denials, corrections, vague adjectives and non-sensory phrases do not create object evidence',()=>{
  for(const text of ['베리는 아니고 달콤해요','not berry','아직 잘 모르겠어요','아무 느낌 없어요','그런 맛은 없어요','한 달 뒤에요','커피 같은 느낌','향긋한 향','과일 같아요','달콤하고 쓸 것 같아요'])assert.equal(focus(text),null,text);
  assert.equal(focus('딸기보단 체리').label,'체리');
  assert.equal(focus('not blueberry, cherry').label,'체리');
  assert.match(selectElaborationQuestion('달콤하고 쓸 것 같아요','pre',ELABORATION_PROMPTS).question,/단맛과 쓴맛/);
});

test('short follow-ups retain the last user reference; current sensations and rejections replace it',()=>{
  const initial=send(start(),'달달한 베리 같아요'),s=send(initial,'네');
  assert.equal(s.stage,'pre_observe');assert.match(last(s).text,/‘베리’의 향이나 맛을 경험/);
  assert.equal(last(s).responseContext.promptOrigin,'prior');
  assert.equal(last(s).responseContext.promptSourceMessageId,initial.messages.at(-2).id);
  assert.equal(send(s,'모르겠어요').stage,'first');
  const unknown=send(initial,'모르겠어요');assert.match(last(unknown).text,/‘베리’/);
  const history=[{id:'berry',author:'participant',stage:'first',text:'달달한 베리'}];
  assert.equal(focus('네',history).label,'베리');
  assert.equal(focus('써요',history),null);assert.equal(focus('아닌 것 같아요',history),null);
  assert.equal(focus('네',[{author:'script',stage:'branch',text:'체리 같나요?'},{author:'participant',stage:'pre',text:'딸기'}]),null);
  assert.equal(focus('네',[{author:'participant',stage:'branch',text:'베리는 아니에요'},...history]),null);
  assert.equal(focus('네',[{author:'participant',stage:'branch',text:'아닌 것 같아요'},...history]),null);
  assert.equal(wheelInformation('네',start().dialogueSupport,[{author:'participant',stage:'branch',text:'아닌 것 같아요'},...history]).category,null);
});

test('actual tasting follows the PDF family and uses a concrete reference only within that family',()=>{
  for(const text of ['달달한 베리','달콤하고 딸기','고소한 체리','달콤한 계피','sweet berry']){
    const s=first(text),r=focus(text),m=last(s),d=classifyFlavor(text);
    assert.equal(s.branchDecision.group,d.group);assert.equal(s.branchDecision.category,d.category);
    assert.equal(m.responseContext.guidanceCategory,d.category);
    if(r.category===d.category){assert.equal(m.responseContext.promptReference,r.label);assert.ok(m.text.includes(`‘${r.label}’`));}
    else assert.equal(m.responseContext.promptReference,undefined);
    assert.ok(m.sources.some(x=>x.id==='lowkey-champagne-official'));
    assert.doesNotMatch(m.text,/에스터류|마이야르|피라진류|미생물/);
    assert.equal(m.responseContext.promptSourceMessageId,s.branchDecision.sourceMessageId);
  }
  const s=first('자스민'),m=last(s);
  assert.equal(s.branchDecision.group,'super');assert.match(m.text,/리날로올/);assert.match(m.text,/‘자스민’/);
  assert.equal(m.responseContext.type,'why-principle');
});

test('cooled follow-ups preserve references, fixed branch scores and two-prompt limits',()=>{
  let s=first('베리처럼 달달해요');const initial=structuredClone(s.branchDecision);
  s=send(s,'네');assert.equal(s.stage,'branch_observe');assert.match(last(s).text,/‘베리’ 같은 느낌/);
  s=send(s,'모르겠어요');assert.equal(s.stage,'cooling');
  s=applyCommand(s,{type:'cooling',ready:true,stage:s.stage,requestId:randomUUID()},actor);
  s=send(s,'베리 느낌이에요');assert.equal(s.stage,'cooled_detail');assert.match(last(s).text,/식기 전과 비교해 ‘베리’/);
  s=send(s,'네');assert.equal(s.stage,'cooled_observe');assert.match(last(s).text,/‘베리’ 같은 느낌/);
  s=send(s,'모르겠어요');assert.equal(s.stage,'post');assert.deepEqual(s.branchDecision,initial);
});

test('reference evidence is exported, participant metadata stays hidden and old snapshots remain unchanged',()=>{
  const s=first('베리처럼 달달해요'),record=exportRoom(s);
  assert.equal(record.messages.find(m=>m.scriptKey==='branch').responseContext.promptReference,'베리');
  assert.ok(publicRoom(s).messages.every(m=>!m.responseContext));
  const old=start();old.schema=16;delete old.dialogueSupport.elaboration.referenceFocus;
  const preserved=structuredClone(old);assert.deepEqual(upgradeRoom(old),preserved);
  const legacy=send(old,'달달한 베리');assert.match(last(legacy).text,/어떤 단맛/);assert.equal(last(legacy).responseContext.promptReference,undefined);
});

test('in-memory TEST follows the same reference-first prediction without saving records',()=>{
  const transport=createTestChat(config);
  const result=transport.send('달달한 베리',transport.snapshot().stage);
  assert.match(result.messages.at(-1).text,/‘베리’/);
});
