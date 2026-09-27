import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateDataset, shuffle, connectPair, evaluate, csvCell, resultsToCSV } from '../src/model.js';

const dataset = validateDataset(JSON.parse(await readFile(new URL('../data/terms.json', import.meta.url),'utf8')));
const terms = dataset.terms.slice(0,4);
const ids = terms.map(t=>t.id);

test('pilot dataset contains all 82 unambiguous pairs without demo placeholders',()=>{
  assert.equal(dataset.isDemo,false);
  assert.equal(dataset.source.sheet,'Flavor Wheel Data(pilot)');
  assert.equal(dataset.terms.length,82);
  assert.equal(new Set(dataset.terms.map(t=>t.id)).size,82);
  assert.equal(new Set(dataset.terms.map(t=>t.expert)).size,82);
  assert.equal(new Set(dataset.terms.map(t=>t.everyday)).size,82);
  assert.ok(dataset.terms.every(t=>t.expert!=='전문용어'&&t.everyday!=='일상어'));
});
test('invalid or ambiguous dataset identifiers cannot silently pass validation',()=>{
  assert.throws(()=>validateDataset({...dataset,terms:[terms[0],terms[0]]}));
  assert.throws(()=>validateDataset({...dataset,terms:[{...terms[0],expert:''},terms[1]]}));
  assert.throws(()=>validateDataset({...dataset,terms:[{...terms[0],id:'__proto__'},terms[1]]}));
  assert.throws(()=>validateDataset({...dataset,terms:[null,terms[1]]}));
});
test('shuffle preserves all items without mutating its input',()=>{
  const before=[...ids];const result=shuffle(ids,()=>0);
  assert.deepEqual(ids,before);assert.deepEqual([...result].sort(),[...ids].sort());assert.notDeepEqual(result,ids);
});
test('reconnecting releases both occupied ends and preserves unrelated links',()=>{
  const initial={[ids[0]]:ids[1],[ids[1]]:ids[2],[ids[3]]:ids[3]};
  const next=connectPair(initial,ids[0],ids[2],ids);
  assert.deepEqual(next,{[ids[0]]:ids[2],[ids[3]]:ids[3]});
  assert.equal(initial[ids[1]],ids[2]);
  assert.throws(()=>connectPair(initial,'missing',ids[0],ids));
});
test('scoring uses stable pair IDs and reports chosen and expected wording',()=>{
  const score=evaluate(terms,{[ids[0]]:ids[0],[ids[1]]:ids[1],[ids[2]]:ids[3],[ids[3]]:ids[2]});
  assert.equal(score.correct,2);assert.equal(score.accuracy,50);assert.equal(score.answers.length,4);
  assert.equal(score.answers[2].chosenEveryday,terms[3].everyday);
  assert.equal(score.answers[2].expectedEveryday,terms[2].everyday);
  assert.equal(evaluate(terms,Object.fromEntries(ids.map(id=>[id,id]))).accuracy,100);
});
test('incomplete, duplicate-target and unknown-target submissions cannot be scored',()=>{
  assert.throws(()=>evaluate(terms,{[ids[0]]:ids[0]}));
  assert.throws(()=>evaluate(terms,Object.fromEntries(ids.map(id=>[id,ids[0]]))));
  assert.throws(()=>evaluate(terms,Object.fromEntries(ids.map(id=>[id,'invalid']))));
});
test('CSV retains Korean, quotes and cell boundaries while neutralizing formulas',()=>{
  assert.equal(csvCell('말, "맛"'),'"말, ""맛"""');
  assert.equal(csvCell('=HYPERLINK("x")'),'"\'=HYPERLINK(""x"")"');
  const csv=resultsToCSV([{id:'run1',participant:'=1+1',mode:'matching',datasetVersion:'demo-01',isDemo:true,startedAt:'a',endedAt:'b',durationMs:123,total:1,correct:1,accuracy:100,completed:true,items:[{termId:'t1',expert:'전문용어',chosenId:'t1',chosenEveryday:'일상어',expectedEveryday:'일상어',correct:true}]}]);
  assert.ok(csv.startsWith('\uFEFF'));assert.ok(csv.includes('전문용어'));assert.ok(csv.includes("'=1+1"));assert.equal(csv.split('\r\n').length,2);
});
