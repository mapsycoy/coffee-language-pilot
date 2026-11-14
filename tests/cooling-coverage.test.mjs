import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {COOLING_LANGUAGE as language,coolingMentions} from '../src/cooling-language.js';
import {DIALOGUE_SUPPORT as support,expressionDetail} from '../src/dialogue-support.js';
import {BRANCH_RULES} from '../src/branch-rules.js';
import {explainCooling} from '../src/cooling-explanation.js';
import {wheelNodes} from '../src/flavor-model.js';
import {createRoom,applyCommand} from '../src/chat-flow.js';

const reply=(text,group='super')=>explainCooling({source:{id:'input',text},decision:{group},support,context:expressionDetail(text,BRANCH_RULES,support.prediction).context});
const states=[
  ['present',s=>`${s} 느낌이 나요`,s=>`I notice ${s}`],
  ['more',s=>`${s} 느낌이 더 강해요`,s=>`${s} is stronger`],
  ['less',s=>`${s} 느낌이 약해요`,s=>`${s} is weaker`],
  ['appeared',s=>`새로 ${s} 느낌이 나요`,s=>`now ${s}`],
  ['gone',s=>`${s} 느낌이 사라졌어요`,s=>`no longer ${s}`],
  ['unchanged',s=>`${s} 느낌은 그대로예요`,s=>`${s} is unchanged`],
  ['lingering',s=>`${s} 느낌이 삼킨 뒤에도 남아요`,s=>`${s} lingers after swallowing`],
  ['negated',s=>`${s} 느낌은 아니에요`,s=>`not ${s}`]
];

test('all 85 wheel leaves retain their original identity and family',async()=>{
  const data=JSON.parse(await readFile(new URL('../data/terms.json',import.meta.url)));
  const actual=wheelNodes(data).filter(n=>n.selectable);
  assert.equal(actual.length,85);assert.equal(language.entries.filter(e=>e.wheel).length,85);
  for(const n of actual){const e=language.entries.find(e=>e.id===n.id.slice(7));assert.equal(e.english,n.label);assert.equal(e.korean,n.korean);assert.equal(e.family,n.category);}
});

test('85 wheel terms × 8 reported states × Korean/English × Poor/Super stay bounded and grounded',()=>{
  for(const e of language.entries.filter(e=>e.wheel))for(const [state,ko,en] of states)for(const text of [ko(e.korean),en(e.english)]){
    const m=coolingMentions(text,language).find(c=>c.id===e.id);
    assert.ok(m,`${e.id}: ${text}`);assert.equal(m.state,state,`${e.id}: ${text}`);
    for(const group of ['poor','super']){
      const result=reply(text,group);assert.ok(result,text);assert.ok(result.text.length<=190,result.text);
      assert.ok(result.text.split(/[.!?]+/u).filter(s=>s.trim()).length<=2,result.text);
      assert.equal(result.responseContext.initialGroup,group);
      assert.ok(result.sources.every(s=>s?.url?.startsWith('https://')));
      assert.doesNotMatch(result.text,/연구에서는|단정할 수|정답|카페인.*날아|산이.*생겨|식으면서.*발효|항상|반드시/);
    }
  }
});

test('directions stay with their own flavor; exact references outrank broad adjectives',()=>{
  const m=reply('단맛은 약해지고 베리 향은 더 강해요');
  assert.deepEqual(m.responseContext.temperatureMentions.map(c=>[c.id,c.state]),[['overall-sweet','less'],['berry','more']]);
  assert.match(m.text,/단맛.*옅.*베리.*더 도드라/);
  assert.equal(reply('입안이 더 묵직해요').responseContext.temperatureMentions[0].state,'more');
  const mix=reply('더 쓰고 베리 향이 나요');assert.match(mix.text,/쓴맛.*더 도드라.*베리/);
  assert.equal(reply('더 쓰지는 않아요').responseContext.temperatureMentions[0].state,'notMore');
  assert.equal(reply('단맛이 약해진 건 아니에요').responseContext.temperatureMentions[0].state,'notLess');
});

test('negation, disappearance, uncertainty, old comparisons and contradictions are distinct',()=>{
  assert.doesNotMatch(reply('베리는 아니고 레몬 같아요').text,/베리/);
  assert.equal(reply('베리 향이 사라졌어요').responseContext.temperatureMentions[0].state,'gone');
  assert.equal(reply('베리인지 모르겠어요').responseContext.temperatureMentions[0].state,'uncertain');
  for(const text of ['뜨거울 때는 초콜릿이었는데 지금은 베리가 나요','초콜릿에서 베리로 바뀌었어요']){
    const m=reply(text);assert.deepEqual(m.responseContext.temperatureMentions.map(c=>c.state),['past','appeared']);
    assert.doesNotMatch(m.text,/초콜릿/);assert.match(m.text,/베리/);
  }
  const m=reply('베리 향이 강해요. 베리 향이 약해요');assert.match(m.text,/한 모금 더 비교/);
  assert.match(reply('맛은 아까와 똑같아요').text,/차이가 크지 않을/);
});

test('longer matches win and unfamiliar comparisons are kept without assigning wheel chemistry',()=>{
  const a=reply('다크 초콜릿과 레드 커런트 같아요');
  assert.deepEqual(a.responseContext.temperatureSelected,['dark-chocolate','red-currant']);
  assert.equal(reply('RED CURRANT').text,reply('레드커런트').text);
  assert.match(reply('인절미 향 같아요').text,/인절미/);
  assert.match(reply('망고 같아요').text,/망고/);
  assert.equal(reply('떫은 느낌이 남아요').responseContext.temperatureExplanation,'mouthfeel');
  assert.doesNotMatch(reply('떫은 느낌이 남아요').text,/‘떫은’/);
  assert.doesNotMatch(reply('아무말이나 합니다').text,/베리|체리|초콜릿/);
  assert.equal(reply('넘어갈게요'),null);
});

test('chemical storage explanation requires explicit time and aroma loss, never cooling alone',()=>{
  const m=reply('한참 두니 구운 향이 사라졌어요');
  assert.equal(m.responseContext.temperatureExplanation,'storage');assert.match(m.text,/성분과 결합/);
  assert.ok(m.sources.some(s=>s.id==='sun-2019-aroma-binding'));
  assert.notEqual(reply('식으니 구운 향이 사라졌어요').responseContext.temperatureExplanation,'storage');
  assert.doesNotMatch(reply('한참 두니 구운 향이 사라졌어요','poor').text,/성분과 결합/);
});

test('all new cooling paths preserve the original experiment classification in real conversations',async()=>{
  const script=JSON.parse(await readFile(new URL('../data/chat-script.json',import.meta.url)));
  const actor={role:'participant',id:'test'},send=(s,text)=>applyCommand(s,{type:'message',text,stage:s.stage,requestId:crypto.randomUUID()},actor);
  for(const initial of ['고소해요','헤이즐넛']){
    let s=createRoom({id:crypto.randomUUID(),participant:'P01',code:'P01',menus:[{name:'Lowkey Champagne Blend'},{name:'Lowkey Blend'}],script,at:new Date().toISOString()});
    s=applyCommand(s,{type:'start',requestId:crypto.randomUUID()},actor);
    for(const t of ['아몬드 같아요',initial,'땅콩 같아요'])s=send(s,t);
    const decision=structuredClone(s.branchDecision);
    s=applyCommand(s,{type:'cooling',ready:true,stage:s.stage,requestId:crypto.randomUUID()},actor);
    for(const t of ['베리 향이 강해요','herb-like is weaker','초콜릿에서 체리로 바뀌었어요']){
      const next=send(s,t);assert.deepEqual(next.branchDecision,decision);
      assert.equal(next.messages.filter(m=>m.scriptKey==='coolingExplanation').length,1);
    }
    const conflict=send(s,'베리 향이 강해요. 베리 향이 약해요');
    assert.equal(conflict.stage,'cooled_detail');assert.match(conflict.messages.at(-1).text,/지금 가장 뚜렷한 느낌/);
    const changes=send(s,'단맛은 약해지고 베리 향은 더 강해요');
    assert.equal(changes.stage,'post');assert.equal(changes.messages.some(m=>m.scriptKey==='cooledDetail'),false);
  }
});
