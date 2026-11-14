import {asV17} from './fixtures/v17-snapshot.mjs';
const createRoom=options=>asV17(createCurrentRoom(options));
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import http from 'node:http';
import {createRoom as createCurrentRoom,applyCommand,publicRoom,exportRoom,upgradeRoom} from '../src/chat-flow.js';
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

test('all six guides anchor in the wheel, and only Super adds sourced mechanisms',()=>{
  for(const [broad,specific] of [['꽃','자스민'],['상큼','레몬'],['구수','보리차'],['향신료','계피'],['고소','아몬드'],['달콤','꿀']]){
    for(const [text,group] of [[broad,'poor'],[specific,'super']]){
      const s=first(text),m=s.messages.findLast(m=>m.scriptKey==='branch');
      assert.equal(s.branchDecision.group,group);assert.equal(m.responseContext.type,group==='poor'?'source-information':'why-principle');
      assert.equal(m.sources[0].id,'sca-wcr-wheel-2016');assert.ok(m.sources.some(s=>s.id==='wcr-2017'));
      assert.match(m.text,/향미휠/);
      assert.equal(m.sources.some(s=>['zakidou-2021','vale-2023'].includes(s.id)),group==='super');
      if(group==='poor')assert.doesNotMatch(m.text,/리날로올|에스터|피라진|마이야르|열분해|4-비닐/);
      else {assert.ok(m.text.includes(`‘${specific}’의 어떤 특징`));assert.equal(m.responseContext.promptReference,specific);assert.doesNotMatch(m.text,/하나 떠올릴 수 있나요|어떤 과일.*떠오르나요/);}
    }
  }
  for(const text of ['맛있어요','써요','ㅋㅋㅋ','123','🙂']){
    const s=first(text),m=s.messages.at(-1);assert.equal(s.branchDecision.group,'poor');
    assert.equal(m.responseContext.type,'common-question');assert.deepEqual(m.sources,[]);
    assert.ok(m.text.includes(BRANCH_RULES.common));assert.equal(m.responseContext.guidanceCategory,null);
    assert.equal(m.responseContext.elicitationMethod,'observe');assert.equal(s.elicitationProgress.branch.round,1);
  }
});

test('vague first tasting answers get exactly one observation focus alongside the original branch guide',()=>{
  for(const [text,target] of [['달콤해요','sweet'],['써요',null],['시큼해요',null],['고소해요','nutty_cocoa'],['구수해요','roasted'],['과일 같아요','fruity'],['향긋해요','floral'],['알싸해요','spices'],['부드러워요',null],['떫어요',null],['달콤하고 써요','sweet']]){
    const s=first(text),m=s.messages.at(-1);
    assert.equal(s.stage,'branch');assert.deepEqual(m.responseContext.promptTargetIds,target?[target]:[]);
    if(target)assert.match(m.text,/향을 다시/);else assert.ok(m.text.includes(BRANCH_RULES.common));
    assert.equal(s.messages.filter(m=>m.scriptKey==='branch').length,1);
    assert.equal(s.branchDecision.sourceMessageId,s.messages.findLast(m=>m.author==='participant').id);
    assert.equal(m.responseContext.promptSourceMessageId,target?s.branchDecision.sourceMessageId:null);
  }
});

test('repeated vagueness changes the observation once, then reaches cooling without a prompt loop',()=>{
  let s=first('써요');const decision=structuredClone(s.branchDecision),focus=s.messages.at(-1).responseContext.observationFocus;
  s=send(s,'써요');assert.equal(s.stage,'branch_observe');assert.equal(s.elicitationProgress.branch.round,2);
  assert.notEqual(s.messages.at(-1).responseContext.observationFocus,focus);
  s=send(s,'써요');assert.equal(s.stage,'cooling');assert.deepEqual(s.branchDecision,decision);
  assert.equal(s.elicitationProgress.branch.round,2);
});

test('uncertainty stays in free-text conversation with two bounded observations and no help menu',()=>{
  for(const [text,group] of [['모르겠어요','poor'],['고소한지 모르겠어요','poor'],['아몬드인지 모르겠어요','super']]){
    let s=first(text);const decision=structuredClone(s.branchDecision);
    assert.equal(s.stage,'branch');assert.equal(s.branchDecision.group,group);assert.equal(publicRoom(s).help,undefined);
    assert.doesNotMatch(s.messages.at(-1).text,/어떤 도움이 필요|어디에 가까운|중 어디/);
    for(let n=0;n<3&&s.stage!=='cooling';n++)s=send(s,'여전히 모르겠어요');
    assert.equal(s.stage,'cooling');assert.deepEqual(s.branchDecision,decision);
    assert.ok(s.elicitationProgress.branch.round<=2);assert.equal(s.messages.some(m=>m.kind==='help-choice'),false);
  }
});

test('Poor gives concrete wheel examples and traceable definitions without a dictionary introduction',()=>{
  const examples=[['달콤해요','sweet','캐러멜'],['고소해요','nutty_cocoa','헤이즐넛'],['구수해요','roasted','맥아'],['과일 같아요','fruity','건포도'],['향긋해요','floral','생화'],['알싸해요','spices','계피']];
  for(const [text,topic,evidence] of examples){
    const s=first(text),m=s.messages.at(-1);assert.equal(s.branchDecision.group,'poor');
    assert.equal(m.responseContext.informationTopic,topic);assert.ok(m.text.includes(evidence),text);
    assert.doesNotMatch(m.text,/WCR 감각 사전|공통된 용어|어떤 도움이 필요|중 어디|선택해/);
    assert.equal(m.sources[0].id,'sca-wcr-wheel-2016');assert.match(m.sources.find(s=>s.id==='wcr-2017').detail,/pp\./);
    assert.equal((m.text.match(/\?/g)||[]).length<=1,true,text);
  }
});

test('repeated uncertainty changes the wheel observation without another unrelated definition',()=>{
  let s=first('모르겠어요');const source=s.branchDecision.sourceMessageId;
  assert.equal(s.messages.at(-1).responseContext.informationTopic,'generic');
  s=send(s,'모르겠어요');assert.equal(s.stage,'branch_observe');assert.equal(s.messages.at(-1).responseContext.informationTopic,undefined);
  assert.doesNotMatch(s.messages.at(-1).text,/여운이라고|두께감|여섯 계열/);assert.match(s.messages.at(-1).text,/꽃의 향긋함.*과일 향/);
  s=send(s,'모르겠어요');assert.equal(s.stage,'cooling');assert.equal(s.branchDecision.sourceMessageId,source);
  let bitter=first('써요');bitter=send(bitter,'써요');assert.doesNotMatch(bitter.messages.at(-1).text,/쓴맛은 혀로/);
});

test('prediction uncertainty gets an open question without tasting instructions or sensory teaching',()=>{
  let s=send(start(),'모르겠어요');assert.equal(s.stage,'pre_detail');assert.equal(publicRoom(s).help,undefined);
  assert.doesNotMatch(s.messages.at(-1).text,/한 모금|마셔|삼킨|향을.*맡|잔에|여운|WCR/);
  s=send(s,'모르겠어요');assert.equal(s.stage,'pre_observe');assert.equal(send(s,'모르겠어요').stage,'first');
  assert.equal(send(send(start(),'모르겠어요'),'넘어갈게요').stage,'first');
});

test('skips and unchanged cooled taste remain available as text; cooling still requires readiness',()=>{
  let s=send(first('모르겠어요'),'넘어갈게요');assert.equal(s.stage,'cooling');
  assert.equal(s.messages.some(m=>m.scriptKey==='cooled'),false);
  s=send(cool(s),'모르겠어요');assert.equal(s.stage,'cooled_detail');assert.equal(publicRoom(s).help,undefined);
  assert.equal(send(s,'넘어갈게요').stage,'post');
});

test('concrete short answers and unchanged cooled taste are accepted without demanding length',()=>{
  for(const text of ['꿀','아몬드','삼킨 뒤 쓴맛','입안이 매끈해요']){
    const s=first(text);assert.equal(s.stage,'branch');assert.equal(s.elicitationProgress.branch.round,1);
  }
  const s=cool(send(first('고소해요'),'땅콩'));assert.equal(send(s,'똑같아요').stage,'post');
});

test('negation, corrections, prior answers and unrelated input never force an unreported taste',()=>{
  const s=first('아몬드 같아요');
  for(const [text,target] of [['달지는 않고 써요',null],['쓴맛은 아니고 달아요','sweet'],['고소한 건 아니고 상큼해요','fruity'],['고소한 건 아니고 시큼해요',null]]){
    const next=send(s,text);assert.deepEqual(next.messages.at(-1).responseContext.promptTargetIds,target?[target]:[]);assert.deepEqual(next.branchDecision,s.branchDecision);
  }
  const nutty=first('고소해요'),asked=send(nutty,'네');assert.deepEqual(asked.messages.at(-1).responseContext.promptTargetIds,['nutty_cocoa']);
  assert.equal(asked.messages.at(-1).responseContext.promptSourceMessageId,nutty.branchDecision.sourceMessageId);
  const denied=send(first('아몬드 같아요'),'고소하지 않아요');assert.deepEqual(denied.messages.at(-1).responseContext.promptTargetIds,[]);
});

test('clarification keeps the sourced explanation; unsupported questions cannot create a third branch',()=>{
  const s=first('아몬드'),next=send(s,'무슨 뜻인지 모르겠어요');
  assert.match(next.messages.at(-1).text,/쉽게 말하면/);assert.ok(next.messages.at(-1).sources.length);
  assert.equal(next.branchDecision.group,'super');
  for(const text of ['왜 그런가요?','병이 왜 초록색인가요?']){
    const room=first(text);assert.equal(room.branchDecision.group,'poor');assert.deepEqual(room.messages.at(-1).sources,[]);
  }
});

test('direct observations survive restoration, reject stale answers and do not accept help commands',()=>{
  const s=first('모르겠어요'),restored=JSON.parse(JSON.stringify(s));assert.equal(upgradeRoom(restored),restored);
  assert.throws(()=>help(s,'observe'),/도움을 선택하는 단계/);
  const command={type:'message',text:'모르겠어요',stage:s.stage,requestId:randomUUID()},next=applyCommand(restored,command,actor);
  assert.equal(applyCommand(next,command,actor),next);
  assert.throws(()=>applyCommand(next,{...command,requestId:randomUUID()},actor),/다음 질문/);
});

test('old choice-policy rooms can complete their already-started protocol',async()=>{
  let s=start();s.schema=12;delete s.dialogueSupport.wheelGuidance;s.dialogueSupport.elicitation=JSON.parse(await readFile(new URL('./fixtures/choice-policy.json',import.meta.url),'utf8'));
  s=send(send(s,'아몬드'),'모르겠어요');assert.equal(s.stage,'branch_help');
  assert.deepEqual(publicRoom(s).help.choices.map(c=>c.id),['describe','observe','skip']);
  s=help(s,'observe');assert.equal(send(s,'모르겠어요').stage,'cooling');
});

test('schema 13 rooms retain their already-started direct sensory protocol',async()=>{
  let s=start();s.schema=13;delete s.dialogueSupport.wheelGuidance;
  s.dialogueSupport.elicitation=JSON.parse(await readFile(new URL('./fixtures/direct-policy.json',import.meta.url),'utf8'));
  s=send(send(s,'아몬드'),'써요');assert.match(s.messages.at(-1).text,/떫음/);assert.equal(s.messages.at(-1).sources[0].id,'wcr-2017');
  s=send(s,'써요');assert.equal(s.stage,'branch_observe');assert.equal(send(s,'써요').stage,'cooling');
});

test('a specific guided reply receives its new wheel information without relabelling the initial Poor answer',()=>{
  let s=first('모르겠어요');const decision=structuredClone(s.branchDecision);
  s=send(s,'땅콩 같아요');assert.equal(s.stage,'cooling');assert.deepEqual(s.branchDecision,decision);
  const m=s.messages.findLast(m=>m.scriptKey==='cooledGuide');assert.match(m.text,/향미휠의 견과·카카오/);
  assert.equal(m.responseContext.informationTopic,'nutty_cocoa');assert.equal(m.responseContext.initialGroup,'poor');
  assert.ok(m.sources.some(s=>s.id==='sca-wcr-wheel-2016'));assert.doesNotMatch(m.text,/마이야르|피라진/);
  const known=send(first('고소해요'),'땅콩 같아요');assert.doesNotMatch(known.messages.findLast(m=>m.scriptKey==='cooledGuide').text,/향미휠의 견과·카카오/);
});

test('exports separate spontaneous and guided speech with actual source and information topic',()=>{
  let s=first('모르겠어요');const source=s.branchDecision.sourceMessageId;s=send(s,'땅콩 같아요');
  const record=exportRoom(s),answer=record.messages.findLast(m=>m.author==='participant');
  assert.equal(answer.text,'땅콩 같아요');assert.equal(answer.elicitationRound,1);assert.equal(answer.elicitationMethod,'observe');
  assert.ok(record.messages.some(m=>m.id===answer.elicitationPromptId));assert.equal(s.branchDecision.sourceMessageId,source);
  assert.equal(record.messages.some(m=>m.kind==='help-choice'),false);
  assert.equal(record.messages.find(m=>m.scriptKey==='branch').responseContext.informationTopic,'generic');
  const csv=conversationCsv(record);for(const label of ['유도 차수','관찰 초점','observe'])assert.ok(csv.includes(label));
  const rows=csv.replace(/^\uFEFF/,'').split(/\r\n(?=(?:[^"]*"[^"]*")*[^"]*$)/u),columns=row=>(row.match(/","/g)||[]).length;assert.ok(rows.every(row=>columns(row)===columns(rows[0])));
  assert.ok(publicRoom(s).messages.every(m=>!m.elicitationRound&&!m.branchDecision));
});

test('TEST uses the same direct dialogue without persistence or help controls',()=>{
  const chat=createTestChat(config);let r=chat.send('아몬드 같아요','pre');r=chat.send('모르겠어요',r.stage);
  assert.equal(r.stage,'branch');assert.equal(r.help,undefined);
  r=chat.send('모르겠어요',r.stage);r=chat.send('모르겠어요',r.stage);assert.equal(r.stage,'cooling');
  assert.equal(createTestChat(config).snapshot().stage,'pre');
});

test('HTTP direct prompting persists across reload and retains the original binary decision',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'coffee-direct-'));
  const env={CHAT_LOCAL_DIR:dir,CHAT_ADMIN_PASSWORD:'testpw',CHAT_SESSION_SECRET:'test-secret-012345678901234567890123456789'};
  const store=createChatStore(env),server=http.createServer(createChatHandler({env,store,script}));await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const call=(action,body,cookie='')=>fetch(`http://127.0.0.1:${server.address().port}/?action=${action}`,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',cookie},body:body?JSON.stringify(body):undefined});
  try{
    const joined=await call('join',{code:'P01'}),cookie=joined.headers.get('set-cookie').split(';')[0];let s=(await joined.json()).room;
    for(const text of ['아몬드 같아요','모르겠어요'])s=(await(await call('command',{type:'message',text,stage:s.stage,requestId:randomUUID()},cookie)).json()).room;
    assert.equal(s.stage,'branch');assert.equal(s.help,undefined);const before=structuredClone((await store.get(s.id)).branchDecision);
    const restored=(await(await call('room',null,cookie)).json()).room;assert.equal(restored.stage,s.stage);assert.equal(restored.help,undefined);
    for(const text of ['모르겠어요','모르겠어요'])s=(await(await call('command',{type:'message',text,stage:s.stage,requestId:randomUUID()},cookie)).json()).room;
    assert.equal(s.stage,'cooling');assert.deepEqual((await store.get(s.id)).branchDecision,before);
  }finally{await new Promise(r=>server.close(r));await rm(dir,{recursive:true,force:true});}
});
