import test from 'node:test';
import assert from 'node:assert/strict';
import { BRANCH_RULES, classifyFlavor, branchResponse } from '../server/branch-rules.js';
import { conversationCsv } from '../src/chat-export.js';

test('all eight RP3 PDF test cases match their specified group and category',()=>{
  for(const [input,group,category] of [
    ['맛있어요! 고소한 견과류 맛이 나네요.','poor','nutty_cocoa'],
    ['헤이즐넛 같아요.','super','nutty_cocoa'],
    ['다크초콜릿 같아요.','super','nutty_cocoa'],
    ['블루베리 향이 나요.','super','fruity'],
    ['달아요.','poor','sweet'],
    ['고소하고 새콤해요.','poor','nutty_cocoa'],
    ['고소하고 블루베리 향이 나요.','poor','nutty_cocoa'],
    ['맛있어요.','poor',null]
  ]){
    const actual=classifyFlavor(input);assert.equal(actual.group,group,input);assert.equal(actual.category,category,input);
  }
});

test('all six categories route broad and specific expressions to their corresponding response',()=>{
  for(const [broad,specific,category,question,explanation] of [
    ['꽃','자스민','floral','자스민차, 로즈티','리날로올'],
    ['상큼','레몬','fruity','베리류, 말린 과일','에스터류'],
    ['구수','보리차','roasted','장작불처럼','클로로겐산'],
    ['향신료','계피','spices','후추처럼','페놀류'],
    ['고소','아몬드','nutty_cocoa','구운 아몬드','피라진류'],
    ['달콤','꿀','sweet','캐러멜, 바닐라','설탕 성분']
  ]){
    const poor=classifyFlavor(broad),superDecision=classifyFlavor(specific);
    assert.equal(poor.group,'poor');assert.equal(superDecision.group,'super');
    assert.equal(poor.category,category);assert.equal(superDecision.category,category);
    assert.ok(branchResponse(poor).includes(question));assert.ok(branchResponse(superDecision).includes(explanation));
  }
});

test('nested matches remain in one category; mixed categories always use poor and the first-mentioned category',()=>{
  const nested=classifyFlavor('다크초콜릿');
  assert.equal(nested.group,'super');assert.deepEqual(nested.matches.map(m=>m.keyword),['다크초콜릿','초콜릿']);
  const mixed=classifyFlavor('블루베리 향과 고소한 맛');assert.equal(mixed.group,'poor');assert.equal(mixed.category,'fruity');
  assert.deepEqual(mixed.categories,['fruity','nutty_cocoa']);assert.equal(mixed.reason,'multiple-categories');
  assert.equal(branchResponse(classifyFlavor('맛있어요.')),BRANCH_RULES.common);
  // The supplied protocol specifies substring matches; it does not infer negation or unlisted synonyms.
  assert.equal(classifyFlavor('초콜릿은 안 느껴져요.').category,'nutty_cocoa');
  assert.equal(classifyFlavor('coffee chocolate').category,'nutty_cocoa');
});

test('CSV includes reproducible branch evidence and omitted tests; historical manual records remain exportable',()=>{
  const branchDecision=classifyFlavor('고소하고 블루베리 향이 나요.');
  const record={participant:'=P01',script:{stages:{branch:'분기 안내',post:'사후 맛 예상'},branches:{why:'이유 안내'}},
    messages:[{at:'2026-11-14T00:00:00Z',stage:'branch',author:'script',scriptKey:'branch',text:'자동 안내',branchDecision},{at:'2026-11-14T00:00:01Z',stage:'branch',author:'admin',text:'과거 답변',branch:'why'}],
    events:[],skippedStages:[{at:'2026-11-14T00:00:02Z',stage:'post',reason:'menu-not-configured'}]};
  const csv=conversationCsv(record);
  for(const text of ['분기 그룹','poor','nutty_cocoa','fruity','고소','블루베리','multiple-categories',BRANCH_RULES.version,'단계 건너뜀','menu-not-configured','이유 안내',"'=P01"])assert.ok(csv.includes(text),text);
});
