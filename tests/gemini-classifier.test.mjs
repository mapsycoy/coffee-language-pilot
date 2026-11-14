import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import http from 'node:http';
import {createGeminiClassifier,decisionQuestions,classifierFallback} from '../server/gemini-classifier.js';
import {classificationFor,CLASSIFIER_VERSION,CLASSIFIER_MODEL} from '../src/classifier-result.js';
import {BRANCH_RULES,classifyFlavor} from '../src/branch-rules.js';
import {createRoom,applyCommand} from '../src/chat-flow.js';
import {createTestChat} from '../src/test-chat.js';
import {createChatHandler} from '../server/chat-handler.js';
import {createChatStore} from '../server/chat-store.js';

const script=JSON.parse(await readFile(new URL('../data/chat-script.json',import.meta.url)));
const config={menus:[{name:'Lowkey Champagne Blend'},null],script};
const actor={role:'participant',id:crypto.randomUUID()};
const act=(s,command,analysis)=>applyCommand(s,{...command,requestId:crypto.randomUUID()},actor,undefined,{classification:analysis});
function first(){let s=createRoom({...config,id:actor.id,participant:'P01',code:'P01',at:new Date().toISOString()});s=act(s,{type:'start'});return act(s,{type:'message',text:'아몬드 같아요',stage:s.stage});}
const analysis=(text,families,firstFamily=families[0]?.id||null)=>({version:CLASSIFIER_VERSION,model:CLASSIFIER_MODEL,status:'applied',sourceText:text,confidence:.96,families,firstFamily});
const mockAnswers=(families={},firstFamily=Object.keys(families)[0]||'absent')=>({answers:Object.fromEntries([...BRANCH_RULES.categories.map(c=>[c.id,{type:'choice',choice:families[c.id]||'absent',confidence:.96}]),['first_family',{type:'choice',choice:firstFamily,confidence:.96}]])});
const adapter=(payload,opts={})=>createGeminiClassifier({env:{GEMINI_API_KEY:'server-only-test-key'},fetchImpl:async()=>({ok:true,json:async()=>payload}),...opts});

test('Gemini request contains current text and fixed seven questions; key is a server header',async()=>{
  let request;
  const classifier=adapter(mockAnswers({sweet:'broad'}),{fetchImpl:async(url,options)=>{request={url,options};return {ok:true,json:async()=>mockAnswers({sweet:'broad'})};}});
  const result=await classifier.classify('설탕을 넣은 듯해요');
  assert.equal(result.status,'applied');assert.equal(result.firstFamily,'sweet');
  assert.equal(request.url,'https://generativelanguage.googleapis.com/v1beta/decisions');
  assert.equal(request.options.headers['x-goog-api-key'],'server-only-test-key');
  const body=JSON.parse(request.options.body);
  assert.deepEqual(Object.keys(body),['model','input','questions']);assert.equal(body.model,CLASSIFIER_MODEL);
  assert.equal(body.input,'설탕을 넣은 듯해요');assert.equal(Object.keys(body.questions).length,7);
  assert.ok(!request.options.body.includes('server-only-test-key'));
  assert.ok(!request.options.body.includes('말씀하신 향미는')); // No PDF responses sent to the model.
});

test('all twelve branches and every allowed specific term retain the literal PDF response and local rule',async()=>{
  for(const c of BRANCH_RULES.categories)for(const term of [null,...c.super]){
    const text=term||'평소 먹던 음식이 떠올라요',choice=term?'term_'+c.super.indexOf(term):'broad';
    const a=await adapter(mockAnswers({[c.id]:choice})).classify(text),d=classificationFor(text,a);
    assert.equal(d.category,c.id);assert.equal(d.group,term?'super':'poor');
    const s=first(),next=act(s,{type:'message',text,stage:s.stage},a);
    assert.equal(next.messages.at(-1).text,c.responses[d.group]);
    assert.equal(next.branchDecision.classifier.status,'applied');
    assert.equal(next.messages.at(-2).classification.status,'applied');
  }
});

test('every multi-family combination stays Poor and honors first positive family',()=>{
  for(let mask=1;mask<64;mask++){
    const fs=BRANCH_RULES.categories.filter((_,i)=>mask&(1<<i)).map(c=>({id:c.id,term:c.super[0]}));
    for(const firstFamily of fs.map(f=>f.id)){
      const d=classificationFor('테스트 발화',analysis('테스트 발화',fs,firstFamily));
      assert.equal(d.category,firstFamily);assert.equal(d.group,fs.length===1?'super':'poor');
    }
  }
});

test('semantic paraphrase, negation and bilingual results apply without inventing evidence spans',async()=>{
  for(const text of ['초콜릿은 아니고 꽃을 우린 차 같아요','Not chocolate, more like a floral tea']){
    const a=await adapter(mockAnswers({floral:'broad'})).classify(text),d=classificationFor(text,a);
    assert.deepEqual(d.categories,['floral']);assert.equal(d.group,'poor');
    assert.ok(d.matches.every(m=>m.category==='floral'&&text.slice(m.index,m.index+m.keyword.length)===m.keyword));
  }
  const text='잼을 막 연 듯한 향이에요',d=classificationFor(text,analysis(text,[{id:'fruity',term:null}]));
  assert.equal(d.group,'poor');assert.equal(d.category,'fruity');assert.deepEqual(d.matches,[]);
  const no=classificationFor('초코는 안 느껴져요',analysis('초코는 안 느껴져요',[]));
  assert.equal(no.group,'poor');assert.equal(no.category,null);
});

test('follow-up semantic classification fills the missing PDF family but preserves first unprompted group',()=>{
  let s=first();s=act(s,{type:'message',text:'잘 모르겠어요',stage:s.stage},analysis('잘 모르겠어요',[]));
  assert.equal(s.branchDecision.category,null);assert.equal(s.branchDecision.group,'poor');
  s=act(s,{type:'message',text:'견과를 볶은 향이요',stage:s.stage},analysis('견과를 볶은 향이요',[{id:'nutty_cocoa',term:'아몬드'}]));
  assert.equal(s.messages.at(-1).text,BRANCH_RULES.categories.find(c=>c.id==='nutty_cocoa').responses.poor);
  assert.equal(s.messages.at(-1).guidanceDecision.observedGroup,'super');assert.equal(s.branchDecision.group,'poor');
});

test('disabled classifier makes no network call; provider failures use rule fallback',async()=>{
  const text='달고 쓴 느낌',classifier=createGeminiClassifier({env:{},fetchImpl:()=>assert.fail('must not fetch')});
  assert.equal(classifier.enabled,false);assert.equal((await classifier.classify(text)).reason,'disabled');
  assert.deepEqual(classificationFor(text,null),classifyFlavor(text));
  for(const [status,reason] of [[429,'quota'],[403,'authentication'],[401,'authentication'],[503,'provider-error']]){
    const a=await adapter(null,{fetchImpl:async()=>({ok:false,status})}).classify(text);
    assert.equal(a.reason,reason);assert.equal(classificationFor(text,a).category,'sweet');
  }
  assert.equal((await adapter(null,{fetchImpl:async()=>{throw new Error('secret must not leak');}}).classify(text)).reason,'network-or-format');
  assert.equal((await adapter(null,{timeoutMs:10,fetchImpl:()=>new Promise(()=>{})}).classify(text)).reason,'timeout');
});

test('malformed, low-confidence and inconsistent answers never change the rule or produce model text',async()=>{
  const text='초콜릿';
  const cases=[{}, {answers:{}},mockAnswers({nutty_cocoa:'outside'}),mockAnswers({nutty_cocoa:'broad'},'sweet')];
  const low=mockAnswers({nutty_cocoa:'broad'});low.answers.sweet.confidence=.7;cases.push(low);
  const invalid=mockAnswers({nutty_cocoa:'broad'});invalid.answers.nutty_cocoa.confidence='1';cases.push(invalid);
  for(const p of cases){const a=await adapter(p).classify(text);assert.equal(a.status,'fallback');assert.equal(classificationFor(text,a).category,'nutty_cocoa');}
  for(const bad of [analysis(text,[{id:'winey',term:null}]),analysis(text,[{id:'sweet',term:'invented'}]),analysis('different',[{id:'sweet',term:'꿀'}])]){
    assert.equal(classificationFor(text,bad).category,'nutty_cocoa');
  }
});

test('TEST async classification is memory-only, stage-limited and falls back on network failure',async()=>{
  let calls=0;const chat=createTestChat(config,async text=>{calls++;return analysis(text,[{id:'floral',term:null}]);});
  await chat.sendClassified('아몬드 같아요','pre');assert.equal(calls,0);
  const s=await chat.sendClassified('은은한 향수 같아요','first');assert.equal(calls,1);
  assert.equal(s.messages.at(-1).text,BRANCH_RULES.categories[0].responses.poor);
  assert.ok(!s.messages.some(m=>Object.hasOwn(m,'classification'))); // Participant projection.
  const failed=createTestChat(config,async()=>{throw new Error('offline');});
  await failed.sendClassified('아몬드 같아요','pre');const fallback=await failed.sendClassified('달아요','first');
  assert.equal(fallback.messages.at(-1).text,BRANCH_RULES.categories.find(c=>c.id==='sweet').responses.poor);
  assert.equal(createTestChat(config).snapshot().stage,'pre');
});

test('client command cannot forge a classification; old protocol snapshots are not reinterpreted',()=>{
  const s=first(),text='달아요',fake=analysis(text,[{id:'floral',term:'장미'}]);
  const next=act(s,{type:'message',stage:s.stage,text,classification:fake});
  assert.equal(next.branchDecision.category,'sweet');assert.equal(next.branchDecision.group,'poor');
  const old=structuredClone(s);old.schema=22;
  assert.equal(act(old,{type:'message',stage:old.stage,text},fake).branchDecision.category,'sweet');
});

test('authenticated commands and stateless TEST endpoint use server classification and reject invalid input before AI',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'coffee-gemini-'));
  const env={CHAT_ADMIN_PASSWORD:'testpw',CHAT_SESSION_SECRET:'test-secret-012345678901234567890123456789',CHAT_LOCAL_DIR:dir};
  let calls=0;const classifier={enabled:true,classify:async text=>{calls++;return analysis(text,[{id:'floral',term:null}]);}};
  const store=createChatStore(env),server=http.createServer(createChatHandler({env,store,script,classifier}));
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port+'/?action=';
  const call=async(action,body,cookie,extra={})=>{const r=await fetch(base+action,{method:body?'POST':'GET',headers:{...(body?{'Content-Type':'application/json'}:{}),...(cookie?{cookie}:{}),...extra},body:body?JSON.stringify(body):undefined});return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]};};
  try{
    const setup=await call('test-config');assert.equal(setup.cookie,undefined);assert.ok(setup.data.classification.token);
    const body={text:'향수를 떠올리게 해요',token:setup.data.classification.token};
    assert.equal((await call('test-classify',{...body,token:'forged'})).status,401);assert.equal(calls,0);
    assert.equal((await call('test-classify',{...body,text:'x'.repeat(2001)})).status,400);assert.equal(calls,0);
    assert.equal((await call('test-classify',body,undefined,{origin:'https://different.example'})).status,403);
    assert.equal((await call('test-classify',body)).data.classification.status,'applied');assert.equal(calls,1);
    assert.deepEqual(await store.list(),[]); // No TEST room persisted.
    const joined=await call('join',{code:'P01'}),cookie=joined.cookie;
    let room=joined.data.room;
    const message=text=>({type:'message',stage:room.stage,text,requestId:crypto.randomUUID(),id:room.id});
    room=(await call('command',message('아몬드 같아요'),cookie)).data.room;assert.equal(calls,1);
    const command=message('달아요');command.classification=analysis('달아요',[{id:'sweet',term:'꿀'}]);
    const result=await call('command',command,cookie);assert.equal(result.status,200);room=result.data.room;
    assert.equal(calls,2);assert.equal(room.messages.at(-1).text,BRANCH_RULES.categories[0].responses.poor);
    const replay=await call('command',command,cookie);assert.equal(replay.status,200);assert.equal(calls,2);
    assert.equal((await call('command',{...message('꽃'),stage:'first'},cookie)).status,409);assert.equal(calls,2);
    const stored=await store.get(room.id);assert.equal(stored.branchDecision.classifier.status,'applied');
    assert.ok(!JSON.stringify(result.data).includes('classification'));
  }finally{await new Promise(r=>server.close(r));await rm(dir,{recursive:true,force:true});}
});
