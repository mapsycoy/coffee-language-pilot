import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PDF_BRANCH_RULES,BRANCH_RULES,classifyFlavor} from '../src/branch-rules.js';
import {DIALOGUE_SUPPORT,supportedBranch} from '../src/dialogue-support.js';
import {createRoom,applyCommand,exportRoom,publicRoom} from '../src/chat-flow.js';
import {createTestChat} from '../src/test-chat.js';
import {branchInputMatrix} from './fixtures/branch-input-matrix.mjs';
const script=JSON.parse(await readFile(new URL('../data/chat-script.json',import.meta.url)));
const config={menus:[{name:'Lowkey Champagne Blend'},{name:'Lowkey Blend'}],script};
const actor={role:'participant',id:'verbatim-check'};
const command=(s,c)=>applyCommand(s,{...c,requestId:crypto.randomUUID()},actor);
const start=()=>command(createRoom({id:crypto.randomUUID(),participant:'TEST',code:'TEST',isTest:true,...config,at:new Date().toISOString()}),{type:'start'});
const send=(s,text)=>command(s,{type:'message',stage:s.stage,text});
const first=text=>send(send(start(),'아몬드 같아요'),text);
const expected=d=>d.category?PDF_BRANCH_RULES.categories.find(c=>c.id===d.category).responses[d.group]:PDF_BRANCH_RULES.common;

test('all 12 branch outputs are exactly the provided PDF row, without rewritten introductions or note lists',()=>{
  for(const c of BRANCH_RULES.categories)for(const group of ['poor','super']){
    const text=c[group][0],s=first(text),m=s.messages.at(-1);
    assert.equal(s.branchDecision.group,group);assert.equal(m.text,expected(s.branchDecision));
    assert.equal(m.responseContext.protocolVerbatim,true);assert.equal(m.responseContext.guidanceCategory,c.id);
    assert.equal(m.responseContext.informationTopic,c.id);assert.ok(m.sources.length);
    assert.doesNotMatch(m.text,/샴페인|공식 노트|정확한 이름|살펴볼게요|공식 설명과 다르게/);
    assert.equal(s.elicitationProgress.branch.round,1);
    if(group==='super')assert.ok(!m.text.includes('?'),'Do not append a question that is absent from the PDF.');
  }
});

test('every prepared keyword, alias, context and keyword-pair case keeps the PDF output and binary family rule',()=>{
  for(const c of branchInputMatrix()){
    const d=classifyFlavor(c.input),m=supportedBranch(c.input,d,BRANCH_RULES);
    assert.equal(d.category,c.category,c.input);assert.equal(d.group,c.group,c.input);
    assert.equal(m.text,expected(d),c.input);assert.equal(m.responseContext.protocolVerbatim,true);
    for(const hit of d.matches)assert.equal(c.input.slice(hit.index,hit.index+hit.keyword.length),hit.keyword);
  }
});

test('additional everyday spelling routes to existing families without adding Winey or Juicy branches',()=>{
  for(const [text,category,group] of [['달큰해요','sweet','poor'],['카카오 같아요','nutty_cocoa','poor'],['코코아 같아요','nutty_cocoa','poor'],['다크 초코','nutty_cocoa','super'],['블루 베리','fruity','super'],['헤이즐 넛','nutty_cocoa','super'],['Sweetness','sweet','poor'],['플로럴','floral','poor']]){
    const s=first(text);assert.equal(s.branchDecision.category,category);assert.equal(s.branchDecision.group,group);assert.equal(s.messages.at(-1).text,expected(s.branchDecision));
  }
  assert.equal(BRANCH_RULES.categories.length,6);
});

test('unknown replies get the PDF common question exactly; sources and dialogue extras stay outside the text',()=>{
  for(const text of ['모르겠어요','와인 향','Juicy','🙂']){
    const m=first(text).messages.at(-1);assert.equal(m.text,PDF_BRANCH_RULES.common);assert.deepEqual(m.sources,[]);
  }
});

test('mixed and negated inputs retain the stated lexical protocol, not an invented semantic score',()=>{
  for(const [text,category,group] of [['과일향이 나고 초코 같아요','fruity','poor'],['고소하고 블루베리 향','nutty_cocoa','poor'],['다크초콜릿은 아니에요','nutty_cocoa','super'],['달큰하고 체리 같아요','sweet','poor']]){
    const s=first(text);assert.equal(s.branchDecision.category,category);assert.equal(s.branchDecision.group,group);assert.equal(s.messages.at(-1).text,expected(s.branchDecision));
  }
});

test('guided details advance without repeating the PDF or appending a rewritten family lecture',()=>{
  for(const initial of ['초코 같은데 잘 모르겠어요','과일향이 있고 초코 같아요']){
    const s=first(initial),next=send(s,'카카오가 가진 쓴 맛이 약간 남는 것 같아요.'),added=next.messages.slice(s.messages.length).filter(m=>m.author==='script');
    assert.equal(next.stage,'cooling');assert.deepEqual(next.branchDecision,s.branchDecision);
    assert.ok(added.every(m=>!m.text.includes('공식 노트')&&!m.text.includes('계열을 살펴볼게요')&&!m.text.includes('어떤 특징')));
    assert.equal(next.messages.filter(m=>m.scriptKey==='branch').length,1);
  }
});

test('a vague reply gets one different observation, then cooling, without replacing the fixed PDF reply',()=>{
  for(const initial of ['고소해요','모르겠어요','꿀 같아요']){
    let s=first(initial),pdf=s.messages.at(-1).text;s=send(s,'모르겠어요');assert.equal(s.stage,'branch_observe');
    assert.notEqual(s.messages.at(-1).text,pdf);assert.doesNotMatch(s.messages.at(-1).text,/공식 노트/);
    s=send(s,'여전히 모르겠어요');assert.equal(s.stage,'cooling');
  }
});

test('TEST and persisted-room logic use identical PDF output; the protocol snapshot is exported only to researchers',()=>{
  for(const c of BRANCH_RULES.categories)for(const group of ['poor','super']){
    const input=c[group][0],chat=createTestChat(config);let s=chat.send('아몬드 같아요','pre');s=chat.send(input,s.stage);
    assert.equal(s.messages.at(-1).text,first(input).messages.at(-1).text);
  }
  const s=first('고소해요'),record=exportRoom(s);assert.equal(record.schema,23);
  assert.equal(record.dialogueSupport.literalBranch.version,'rp3-pdf-verbatim-v1');
  assert.ok(publicRoom(s).messages.every(m=>!m.responseContext));
});
