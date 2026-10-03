import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validatePilot, scoreMenu, learningTotals, canSaveRecord, appendRecord, activityCSV } from '../src/activities.js';
const config = JSON.parse(await readFile(new URL('../data/pilot.json',import.meta.url),'utf8'));
const q = config.questions[0];
const correct = {...q.facts,flavors:[...q.expectedFlavors].reverse()};
test('example content validates and ambiguous answer keys fail before build', () => {
  assert.equal(validatePilot(config),config);
  const bad = structuredClone(config); bad.questions[0].expectedFlavors = ['자몽','자몽'];
  assert.throws(() => validatePilot(bad));
  const missing = structuredClone(config); missing.questions[0].options.country = ['대한민국'];
  assert.throws(() => validatePilot(missing));
});
test('menu scoring separates provided facts and expression mapping, independent of selection order', () => {
  const result = scoreMenu(q,correct);
  assert.equal(result.factsCorrect,3); assert.equal(result.flavorsCorrect,2);
  const partial = scoreMenu(q,{...correct,country:q.options.country.find(v => v !== q.facts.country),flavors:[q.expectedFlavors[0],q.flavors.find(v => !q.expectedFlavors.includes(v))]});
  assert.equal(partial.factsCorrect,2); assert.equal(partial.flavorsCorrect,1);
  assert.deepEqual(correct.flavors,[...q.expectedFlavors].reverse());
});
test('incomplete, repeated and unknown choices cannot be scored', () => {
  for (const answer of [{...correct,country:''},{...correct,flavors:[]},{...correct,flavors:[q.expectedFlavors[0]]},{...correct,flavors:['자몽','자몽']},{...correct,flavors:['자몽','알 수 없는 향미']}]) assert.throws(() => scoreMenu(q,answer));
});
test('skipped questions never count as wrong answers', () => {
  const result = learningTotals([{status:'answered',score:scoreMenu(q,correct)},{status:'skipped',score:null}]);
  assert.deepEqual(result,{answered:1,skipped:1,factsCorrect:3,factsTotal:3,flavorsCorrect:2,flavorsTotal:2});
  assert.deepEqual(learningTotals([{status:'skipped'}]),{answered:0,skipped:1,factsCorrect:0,factsTotal:0,flavorsCorrect:0,flavorsTotal:0});
});
const base = {schema:2,id:'test-one',mode:'learning',recordingMode:'experiment',participant:'참여자 가',completed:true};
test('records require explicit completed experiment mode, and retrying save is idempotent', () => {
  assert.ok(canSaveRecord(base));
  for (const change of [{recordingMode:'practice'},{participant:'  '},{completed:false},{mode:'cards'}]) {
    assert.equal(canSaveRecord({...base,...change}),false); assert.throws(() => appendRecord([],{...base,...change}));
  }
  const original = [base], duplicate = appendRecord(original,{...base});
  assert.equal(original.length,1); assert.equal(duplicate.length,1);
  assert.equal(appendRecord(original,{...base,id:'test-two'}).length,2);
});
test('export preserves response data, distinguishes skips, and escapes spreadsheet formulas', () => {
  const record = {...base,participant:'=FORMULA()',isDemo:true,contentVersion:config.version,answers:[{status:'answered',description:'맛 설명',score:scoreMenu(q,correct),explanation:'예시'},{status:'skipped',description:'건너뛴 문항'}],transfer:{menuName:'새 메뉴',prediction:'복숭아, "달콤함"',reason:'내 취향\n다음 줄',choice:'고르고 싶어요',confidence:3}};
  const csv = activityCSV([record]);
  assert.ok(csv.startsWith('\uFEFF')); assert.ok(csv.includes("'=FORMULA()")); assert.ok(csv.includes('미응답, 채점 제외'));
  assert.ok(csv.includes('복숭아, ""달콤함""')); assert.ok(csv.includes('내 취향\n다음 줄'));
  assert.equal(csv.includes('정답률'),false); assert.ok(csv.includes('예상 확신: 3'));
});
