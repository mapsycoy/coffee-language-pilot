import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import http from 'node:http';
import {createRoom,applyCommand,publicRoom,exportRoom,upgradeRoom} from '../src/chat-flow.js';
import {BRANCH_RULES,classifyFlavor} from '../src/branch-rules.js';
import {createTestChat} from '../src/test-chat.js';
import {conversationCsv} from '../src/chat-export.js';
import {createChatStore} from '../server/chat-store.js';
import {createChatHandler} from '../server/chat-handler.js';
const script=JSON.parse(await readFile(new URL('../data/chat-script.json',import.meta.url),'utf8'));
const config={menus:[{name:'A'},{name:'B'}],script},actor={role:'participant',id:randomUUID()};
const start=()=>applyCommand(createRoom({id:randomUUID(),code:'P01',participant:'P01',...config,at:new Date().toISOString()}),{type:'start',requestId:randomUUID()},actor);
const send=(s,text)=>applyCommand(s,{type:'message',text,stage:s.stage,requestId:randomUUID()},actor);
const help=(s,choice)=>applyCommand(s,{type:'help',choice,stage:s.stage,requestId:randomUUID()},actor);
const cool=s=>applyCommand(s,{type:'cooling',ready:true,stage:s.stage,requestId:randomUUID()},actor);
const first=text=>send(send(start(),'아몬드 같아요'),text);

test('every branch outcome is binary, including every keyword, category pairing and unlisted response',()=>{
  for(const category of BRANCH_RULES.categories){
    for(const group of ['poor','super'])for(const keyword of category[group]){
      // A broader keyword can also contain a literal Super keyword (e.g. 흑설탕).
      const expected=category.super.some(word=>keyword.includes(word))?'super':'poor';
      assert.equal(classifyFlavor(keyword).group,expected,keyword);
    }
    for(const other of BRANCH_RULES.categories.filter(c=>c!==category)){
      for(const left of [category.poor[0],category.super[0]])for(const right of [other.poor[0],other.super[0]]){
        const d=classifyFlavor(`${left}하고 ${right}`);assert.equal(d.group,'poor');assert.equal(d.category,category.id);
      }
    }
  }
  for(const text of ['모르겠어요','맛있어요','써요','질감이 매끈해요','아니요','네','넘어갈게요','무슨 말인가요?','오늘 날씨가 좋아요','ㅋㅋㅋ','123','🙂','chocolate',''])assert.equal(classifyFlavor(text).group,'poor',text);
  for(const text of ['아몬드가 아니에요','레몬인지 모르겠어요','다크초콜릿','블루베리보다는 고소해요'])assert.ok(['poor','super'].includes(classifyFlavor(text).group));
});

test('all six Poor and Super guides keep their sources, with generic Poor also providing WCR guidance',()=>{
  for(const [broad,specific] of [['꽃','자스민'],['상큼','레몬'],['구수','보리차'],['향신료','계피'],['고소','아몬드'],['달콤','꿀']]){
    for(const [text,group] of [[broad,'poor'],[specific,'super']]){
      const s=first(text),m=s.messages.findLast(m=>m.scriptKey==='branch');
      assert.equal(s.branchDecision.group,group);assert.equal(m.responseContext.type,group==='poor'?'source-information':'why-principle');
      assert.ok(m.sources.length);if(group==='poor')assert.equal(m.sources[0].id,'wcr-2017');
    }
  }
  for(const text of ['맛있어요','써요','ㅋㅋㅋ','123','🙂']){
    const s=first(text),m=s.messages.at(-1);assert.equal(s.branchDecision.group,'poor');
    assert.equal(m.responseContext.type,'source-information');assert.equal(m.sources[0].id,'wcr-2017');
    assert.equal(m.responseContext.elicitationMethod,'observe');assert.equal(s.elicitationProgress.branch.round,1);
  }
});

test('vague first tasting answers get exactly one observation focus alongside the original branch guide',()=>{
  for(const [text,target] of [['달콤해요','sweet'],['써요','bitter'],['시큼해요','sour'],['고소해요','nutty'],['구수해요','roasted'],['과일 같아요','fruity'],['향긋해요','floral'],['알싸해요','spicy'],['부드러워요','texture'],['떫어요','dry'],['달콤하고 써요','sweet']]){
    const s=first(text),m=s.messages.at(-1);
    assert.equal(s.stage,'branch');assert.deepEqual(m.responseContext.promptTargetIds,[target]);
    assert.match(m.text,/한 모금|향을 다시|잔의 향|한 모금을/);
    assert.equal(s.messages.filter(m=>m.scriptKey==='branch').length,1);
    assert.equal(s.branchDecision.sourceMessageId,s.messages.findLast(m=>m.author==='participant').id);
    assert.equal(m.responseContext.promptSourceMessageId,s.branchDecision.sourceMessageId);
  }
});

test('repeated vagueness changes the observation once, then reaches cooling without a prompt loop',()=>{
  let s=first('써요');const decision=structuredClone(s.branchDecision),focus=s.messages.at(-1).responseContext.observationFocus;
  s=send(s,'써요');assert.equal(s.stage,'branch_observe');assert.equal(s.elicitationProgress.branch.round,2);
  assert.notEqual(s.messages.at(-1).responseContext.observationFocus,focus);
  s=send(s,'써요');assert.equal(s.stage,'cooling');assert.deepEqual(s.branchDecision,decision);
  assert.equal(s.elicitationProgress.branch.round,2);
});

test('uncertain first tastes remain Poor or Super and offer help exactly once without a second question bubble',()=>{
  for(const [text,group] of [['모르겠어요','poor'],['고소한지 모르겠어요','poor'],['아몬드인지 모르겠어요','super']]){
    const s=first(text),m=s.messages.at(-1);assert.equal(s.stage,'branch_help');assert.equal(s.branchDecision.group,group);
    assert.equal((m.text.match(/어떤 도움이 필요하세요/g)||[]).length,1);
    assert.equal(s.messages.filter(m=>m.scriptKey==='helpChoice').length,0);
    assert.deepEqual(publicRoom(s).help.choices.map(c=>c.id),['describe','observe','skip']);
  }
});

test('word-finding and sensory uncertainty lead to different tasks without injecting a flavor answer',()=>{
  const s=first('모르겠어요'),decision=structuredClone(s.branchDecision);
  const describing=help(s,'describe'),observing=help(s,'observe');
  assert.equal(describing.stage,'branch_detail');assert.equal(observing.stage,'branch_detail');
  assert.match(describing.messages.at(-1).text,/닮은 음식이나 음료/);
  assert.match(observing.messages.at(-1).text,/한 모금 더 마신 뒤.*입안에 남는 느낌/s);
  assert.notEqual(describing.messages.at(-1).text,observing.messages.at(-1).text);
  for(const next of [describing,observing]){
    assert.doesNotMatch(next.messages.at(-1).text,/꿀|바닐라|아몬드|레몬|정답/);
    const finished=send(next,'여전히 모르겠어요');assert.equal(finished.stage,'cooling');assert.deepEqual(finished.branchDecision,decision);
    assert.equal(finished.elicitationProgress.branch.helpOffered,true);
  }
});

test('help after an observation uses the remaining prompt and never changes a recorded Super decision',()=>{
  let s=first('아몬드 같아요');const decision=structuredClone(s.branchDecision);
  s=send(s,'써요');assert.equal(s.stage,'branch_detail');
  s=send(s,'잘 모르겠어요');assert.equal(s.stage,'branch_help');
  s=help(s,'observe');assert.equal(s.stage,'branch_observe');assert.equal(s.elicitationProgress.branch.round,2);
  s=send(s,'잘 모르겠어요');assert.equal(s.stage,'cooling');assert.deepEqual(s.branchDecision,decision);
});

test('prediction help never instructs a participant to taste or smell a coffee they have not received',()=>{
  for(const choice of ['describe','observe']){
    let s=send(start(),'모르겠어요');assert.equal(s.stage,'pre_help');
    assert.match(publicRoom(s).help.choices[1].label,/어떤 맛일지/);
    s=help(s,choice);assert.equal(s.stage,'pre_detail');
    assert.doesNotMatch(s.messages.at(-1).text,/한 모금|마셔|삼킨|향을.*맡|잔에/);
    s=send(s,'모르겠어요');assert.equal(s.stage,'first');
  }
  let s=send(start(),'달콤할 것 같아요');s=send(s,'달콤할 것 같아요');assert.equal(s.stage,'pre_observe');
  assert.doesNotMatch(s.messages.at(-1).text,/한 모금|마셔|삼킨/);
  assert.equal(send(s,'달콤할 것 같아요').stage,'first');
});

test('skip help respects each phase and never bypasses cooling confirmation',()=>{
  assert.equal(help(send(start(),'모르겠어요'),'skip').stage,'first');
  const s=help(first('모르겠어요'),'skip');assert.equal(s.stage,'cooling');
  assert.equal(s.messages.some(m=>m.scriptKey==='cooled'),false);
  const cold=send(cool(s),'잘 모르겠어요');assert.equal(cold.stage,'cooled_help');
  assert.equal(help(cold,'skip').stage,'post');
});

test('concrete short answers and unchanged cooled taste are accepted without demanding length',()=>{
  for(const text of ['꿀','아몬드','삼킨 뒤 쓴맛','입안이 매끈해요']){
    const s=first(text);assert.equal(s.stage,'branch');assert.equal(s.elicitationProgress?.branch?.round||0,0);
  }
  const s=cool(send(first('고소해요'),'땅콩'));assert.equal(send(s,'똑같아요').stage,'post');
});

test('negation, corrections, prior answers and unrelated input never force an unreported taste',()=>{
  const s=first('아몬드 같아요');
  for(const [text,target] of [['달지는 않고 써요','bitter'],['쓴맛은 아니고 달아요','sweet'],['고소한 건 아니고 시큼해요','sour']]){
    const next=send(s,text);assert.deepEqual(next.messages.at(-1).responseContext.promptTargetIds,[target]);assert.deepEqual(next.branchDecision,s.branchDecision);
  }
  const bitter=first('써요'),asked=send(bitter,'네');assert.deepEqual(asked.messages.at(-1).responseContext.promptTargetIds,['bitter']);
  assert.equal(asked.messages.at(-1).responseContext.promptSourceMessageId,bitter.branchDecision.sourceMessageId);
  const denied=send(first('아몬드 같아요'),'고소하지 않아요');assert.deepEqual(denied.messages.at(-1).responseContext.promptTargetIds,[]);
});

test('clarification keeps the sourced explanation; unsupported questions cannot create a third branch',()=>{
  const s=first('아몬드'),next=send(s,'무슨 뜻인지 모르겠어요');
  assert.match(next.messages.at(-1).text,/쉽게 말하면/);assert.ok(next.messages.at(-1).sources.length);
  assert.equal(next.branchDecision.group,'super');
  for(const text of ['왜 그런가요?','병이 왜 초록색인가요?']){
    const room=first(text);assert.equal(room.branchDecision.group,'poor');assert.equal(room.messages.at(-1).sources[0].id,'wcr-2017');
  }
});

test('help choices are validated, retry-safe and restored; free text cannot answer a hidden prompt',()=>{
  const s=first('모르겠어요'),restored=JSON.parse(JSON.stringify(s));assert.equal(upgradeRoom(restored),restored);
  assert.throws(()=>send(s,'아몬드'),/도움을 선택/);
  assert.throws(()=>help(s,'invented'),/화면에 있는 도움/);
  assert.throws(()=>help(start(),'observe'),/도움을 선택하는 단계/);
  const command={type:'help',choice:'describe',stage:s.stage,requestId:randomUUID()},next=applyCommand(restored,command,actor);
  assert.equal(applyCommand(next,command,actor),next);
  assert.throws(()=>applyCommand(next,{...command,requestId:randomUUID()},actor),/도움을 선택하는 단계/);
  assert.throws(()=>applyCommand(s,command,{role:'admin'}),/개입은 지원하지/);
});

test('exports separate spontaneous speech, help selection and guided answers without changing participant text',()=>{
  let s=first('모르겠어요');const source=s.branchDecision.sourceMessageId;s=help(s,'describe');s=send(s,'땅콩 같아요');
  const record=exportRoom(s),answer=record.messages.findLast(m=>m.author==='participant');
  assert.equal(answer.text,'땅콩 같아요');assert.equal(answer.elicitationRound,1);assert.equal(answer.elicitationMethod,'describe');
  assert.ok(record.messages.some(m=>m.id===answer.elicitationPromptId));
  assert.equal(record.branchRules.version,BRANCH_RULES.version);assert.equal(s.branchDecision.sourceMessageId,source);
  assert.ok(record.messages.some(m=>m.kind==='help-choice'&&m.helpChoice==='describe'));
  assert.equal(record.dialogueSupport.elicitation.maxPrompts,2);
  const csv=conversationCsv(record);for(const label of ['도움 선택','유도 차수','관찰 초점','선택한 도움','describe'])assert.ok(csv.includes(label));
  const rows=csv.replace(/^\uFEFF/,'').split(/\r\n(?=(?:[^"]*"[^"]*")*[^"]*$)/u),columns=row=>(row.match(/\",\"/g)||[]).length;assert.ok(rows.every(row=>columns(row)===columns(rows[0])));
  assert.ok(publicRoom(s).messages.every(m=>!m.elicitationRound&&!m.branchDecision));
});

test('TEST help selection stays in memory and has the same cooling gate',()=>{
  const chat=createTestChat(config);let r=chat.send('모르겠어요','pre');assert.equal(r.stage,'pre_help');
  r=chat.chooseHelp('skip',r.stage);r=chat.send('모르겠어요',r.stage);assert.equal(r.stage,'branch_help');
  r=chat.chooseHelp('observe',r.stage);r=chat.send('모르겠어요',r.stage);assert.equal(r.stage,'cooling');
  assert.equal(createTestChat(config).snapshot().stage,'pre');
});

test('HTTP help selection survives reconnect and is never included in the classification source',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'coffee-elicitation-'));
  const env={CHAT_LOCAL_DIR:dir,CHAT_ADMIN_PASSWORD:'testpw',CHAT_SESSION_SECRET:'test-secret-012345678901234567890123456789'};
  const store=createChatStore(env),server=http.createServer(createChatHandler({env,store,script}));await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const call=(action,body,cookie='')=>fetch(`http://127.0.0.1:${server.address().port}/?action=${action}`,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',cookie},body:body?JSON.stringify(body):undefined});
  try{
    const joined=await call('join',{code:'P01'}),cookie=joined.headers.get('set-cookie').split(';')[0];let s=(await joined.json()).room;
    for(const text of ['아몬드 같아요','모르겠어요'])s=(await(await call('command',{type:'message',text,stage:s.stage,requestId:randomUUID()},cookie)).json()).room;
    assert.equal(s.stage,'branch_help');const before=structuredClone((await store.get(s.id)).branchDecision);
    const restored=(await(await call('room',null,cookie)).json()).room;assert.deepEqual(restored.help,s.help);
    const response=await call('command',{type:'help',choice:'observe',stage:restored.stage,requestId:randomUUID()},cookie);assert.equal(response.status,200);s=(await response.json()).room;
    s=(await(await call('command',{type:'message',text:'땅콩 같아요',stage:s.stage,requestId:randomUUID()},cookie)).json()).room;assert.equal(s.stage,'cooling');
    assert.deepEqual((await store.get(s.id)).branchDecision,before);
  }finally{await new Promise(r=>server.close(r));await rm(dir,{recursive:true,force:true});}
});
