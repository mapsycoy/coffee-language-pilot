import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import http from 'node:http';
import { createRoom, applyCommand, publicRoom, exportRoom, upgradeRoom } from '../server/chat-model.js';
import { createChatStore } from '../server/chat-store.js';
import { createChatHandler } from '../server/chat-handler.js';
import { FIRST_COFFEE_NAME, CHAMPAGNE_SPECTRUM } from '../src/coffee-menu.js';
const script=JSON.parse(await readFile(new URL('../data/chat-script.json',import.meta.url),'utf8'));
const admin={role:'admin',id:randomUUID()},participant={role:'participant',id:randomUUID()};
const make=()=>createRoom({id:randomUUID(),code:'ABCDEFGHJK',participant:'P01',menus:[{name:'메뉴 A'},{name:'메뉴 B'}],script,at:new Date().toISOString()});
const act=(s,type,actor=admin,extra={})=>{if(type==='message'&&actor.role==='participant'&&s.stage==='cooling')s=applyCommand(s,{type:'cooling',ready:true,stage:s.stage,requestId:randomUUID()},actor);return applyCommand(s,{type,requestId:randomUUID(),revision:s.revision,stage:s.stage,...extra},actor);};
const start=()=>act(make(),'start',participant);

test('automatic branch gives one guide, accepts one follow-up and finishes without an operator',()=>{
  let s=start();assert.equal(s.messages.length,3);
  s=act(s,'message',participant,{text:'레몬 같은 산미가 있을 것 같아요'});assert.equal(s.stage,'first');
  s=act(s,'message',participant,{text:'고소해요'});assert.equal(s.stage,'branch');assert.equal(s.mode,'bot');
  assert.equal(s.branchDecision.group,'poor');assert.equal(s.branchDecision.category,'nutty_cocoa');
  assert.equal(s.messages.at(-1).text,s.branchRules.categories.find(c=>c.id==='nutty_cocoa').responses.poor);
  s=act(s,'message',participant,{text:'아몬드 같아요'});assert.equal(s.stage,'cooling');
  assert.equal(s.messages.filter(m=>m.scriptKey==='branch').length,1);
  s=act(s,'message',participant,{text:'식으니 레몬 같아요'});assert.equal(s.stage,'post');
  s=act(s,'message',participant,{text:'새 메뉴는 산뜻할 것 같아요'});assert.equal(s.mode,'ended');
  assert.equal(s.messages.filter(m=>m.author==='participant'&&m.kind!=='cooling-choice').length,5);
  assert.equal(s.messages.filter(m=>m.author==='admin').length,0);
  assert.throws(()=>act(s,'message',participant,{text:'닫힌 방'}),/종료된/);
});
test('an absent post menu skips only the post test and preserves why it was omitted',()=>{
  let s=make();s.menus[1]=null;s=act(s,'start',participant);
  for(const text of ['레몬 같을 것 같아요','헤이즐넛 같아요','헤이즐넛 향이 더 분명해요','끝맛이 조금 더 달아요'])s=act(s,'message',participant,{text});
  assert.equal(s.mode,'ended');assert.equal(s.branchDecision.group,'super');
  assert.equal(s.messages.filter(m=>m.kind==='menu').length,1);
  assert.equal(s.messages.some(m=>m.scriptKey==='post'),false);
  assert.equal(exportRoom(s).skippedStages[0].reason,'menu-not-configured');
});
test('duplicate requests are idempotent and stale participant sends never answer the next question',()=>{
  const s=start(),command={type:'message',requestId:randomUUID(),stage:'pre',text:'사과'};
  const next=applyCommand(s,command,participant);assert.equal(applyCommand(next,command,participant),next);
  assert.throws(()=>applyCommand(next,{...command,requestId:randomUUID()},participant),/다음 질문/);
  assert.throws(()=>applyCommand(next,{type:'end',requestId:randomUUID(),revision:s.revision},admin),/새로운 대화/);
});
test('administrator intervention is rejected; reading and ending remain available',()=>{
  const s=start();
  for(const type of ['message','takeover','resume'])assert.throws(()=>act(s,type,admin,{text:'직접 개입'}),/개입은 지원하지/);
  assert.equal(act(s,'end').mode,'ended');
  assert.throws(()=>act(s,'end',participant),/접근할 수/);
});
test('participant projection hides classification while export preserves the decision and rule snapshot',()=>{
  let s=act(start(),'message',participant,{text:'꿀처럼 달 것 같아요'});
  s=act(s,'message',participant,{text:'고소하고 블루베리 향이 나요.'});
  const p=publicRoom(s);assert.equal(p.code,undefined);assert.equal(p.events,undefined);assert.equal(p.branchDecision,undefined);
  assert.equal(p.messages.at(-1).branchDecision,undefined);assert.equal(p.messages.at(-1).side,'barista');
  const record=exportRoom(s),decision=record.messages.at(-1).branchDecision;
  assert.equal(decision.group,'poor');assert.deepEqual(decision.categories,['nutty_cocoa','fruity']);
  assert.equal(record.branchRules.version,decision.version);assert.equal(record.code,undefined);assert.equal(record.requests,undefined);
});
test('legacy waiting rooms gain their automatic guide once; old messages and ended records stay intact',()=>{
  let s=act(start(),'message',participant,{text:'레몬처럼 상큼할 것 같아요'});
  s={...s,schema:3,stage:'branch',mode:'waiting',pendingReply:true};
  s.messages.push({id:randomUUID(),author:'participant',stage:'first',text:'고소해요',at:s.updatedAt,sequence:s.messages.length+1});
  const original=structuredClone(s.messages),next=upgradeRoom(s);
  assert.equal(next.mode,'bot');assert.equal(next.branchDecision.category,'nutty_cocoa');
  assert.deepEqual(next.messages.slice(0,original.length),original);assert.deepEqual(s.messages,original);
  assert.equal(upgradeRoom(next),next);
  assert.equal(act(next,'message',participant,{text:'땅콩 같은 느낌'}).stage,'cooled');
  const ended={...s,mode:'ended'};assert.equal(upgradeRoom(ended),ended);
});
test('local compare-and-set has one winner and persists across store instances',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'coffee-chat-'));
  try{const store=createChatStore({CHAT_LOCAL_DIR:dir}),s=make();assert.ok(await store.create(s));
    const a=act(s,'start',participant),b=act(s,'start',participant);
    assert.equal((await Promise.all([store.compareAndSet(s.id,0,a),store.compareAndSet(s.id,0,b)])).filter(Boolean).length,1);
    const reopened=createChatStore({CHAT_LOCAL_DIR:dir});assert.equal((await reopened.get(s.id)).revision,1);assert.equal(await reopened.byCode(s.code),s.id);
    assert.equal(createChatStore({CHAT_LOCAL_DIR:dir,VERCEL:'1'}),null);
  }finally{await rm(dir,{recursive:true,force:true});}
});
test('HTTP authentication, automatic branches, reconnection and export work end to end',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'coffee-chat-http-'));
  const env={CHAT_LOCAL_DIR:dir,CHAT_ADMIN_PASSWORD:'testpw',CHAT_SESSION_SECRET:'test-secret-012345678901234567890123456789'};
  const server=http.createServer(createChatHandler({env,script}));await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const base='http://127.0.0.1:'+server.address().port;
  async function call(action,body,cookie='',extra={}){return fetch(base+'/api/chat?action='+action,{method:body?'POST':'GET',headers:{...(body?{'Content-Type':'application/json'}:{}),cookie,...extra},body:body?JSON.stringify(body):undefined});}
  try{
    assert.equal((await(await call('status')).json()).ready,true);
    const options=(await(await call('join-options')).json()).codes;assert.equal(options.length,11);assert.deepEqual(options[0],{code:'P01',ended:false});assert.equal(options.at(-1).code,'TEST');
    assert.equal((await call('admin-list')).status,401);assert.equal((await call('admin-login',{password:'bad'})).status,401);
    const login=await call('admin-login',{password:env.CHAT_ADMIN_PASSWORD});assert.equal(login.status,200);assert.match(login.headers.get('set-cookie'),/HttpOnly; SameSite=Strict/);
    const ac=login.headers.get('set-cookie').split(';')[0];
    const menus={firstMenu:FIRST_COFFEE_NAME,postMenu:'메뉴 B'};
    assert.equal((await call('admin-settings',menus,'',{Origin:'https://attacker.test'})).status,403);
    assert.equal((await call('admin-settings',menus,ac)).status,200);
    assert.equal((await call('admin-create',{requestId:randomUUID(),participant:'P11'},ac)).status,410);
    const joined=await call('join',{code:'P01'}),pc=joined.headers.get('set-cookie').split(';')[0];let s=(await joined.json()).room;
    const created=await(await call('admin-room&id='+s.id,null,ac)).json();assert.equal(created.room.code,'P01');
    assert.deepEqual(created.room.menus,[{name:FIRST_COFFEE_NAME,spectrum:CHAMPAGNE_SPECTRUM},{name:'메뉴 B'}]);
    const repeat=await(await call('join',{code:'P01'})).json();assert.equal(repeat.room.id,s.id);
    assert.equal(s.messages.length,3);assert.equal((await call('admin-list',null,pc)).status,401);
    assert.deepEqual(s.messages[1].menu,created.room.menus[0]);
    assert.equal((await call('admin-command',{id:s.id,type:'takeover',requestId:randomUUID(),revision:s.revision},pc)).status,401);
    const send={type:'message',requestId:randomUUID(),stage:s.stage,text:'상큼해요'};
    s=(await(await call('command',send,pc)).json()).room;assert.equal(s.stage,'pre_detail');
    assert.equal((await(await call('command',send,pc)).json()).room.messages.length,s.messages.length);
    assert.equal((await(await call('room',null,pc)).json()).room.id,s.id);
    s=(await(await call('command',{type:'message',requestId:randomUUID(),stage:s.stage,text:'레몬을 떠올렸어요'},pc)).json()).room;
    assert.equal(s.stage,'first');
    const a=(await(await call('admin-room&id='+s.id,null,ac)).json()).room;
    for(const type of ['takeover','resume','message']){
      const rejected=await call('admin-command',{id:a.id,type,requestId:randomUUID(),revision:a.revision,text:'직접 답변'},ac);assert.equal(rejected.status,403);
    }
    const response=await call('command',{type:'message',requestId:randomUUID(),stage:s.stage,text:'고소하고 블루베리 향이 나요.'},pc);assert.equal(response.status,200);
    const restored=(await(await call('room',null,pc)).json()).room;assert.equal(restored.stage,'branch');assert.match(restored.messages.at(-1).text,/Nutty\/Cocoa 계열/);
    const exported=await(await call('admin-export&id='+s.id,null,ac)).json();assert.equal(exported.messages.at(-1).branchDecision.group,'poor');assert.equal((await call('admin-export&id='+s.id,null,pc)).status,401);
    assert.deepEqual(exported.messages[1].menu,{name:FIRST_COFFEE_NAME,spectrum:CHAMPAGNE_SPECTRUM});
    assert.equal((await call('room&revision='+restored.revision,null,pc)).status,200);
    const ended=await call('admin-command',{id:s.id,type:'end',requestId:randomUUID(),revision:restored.revision},ac);
    assert.equal(ended.status,200);
    assert.deepEqual((await(await call('join-options')).json()).codes[0],{code:created.room.code,ended:true});
    const rejected=await call('join',{code:created.room.code});assert.equal(rejected.status,409);
    assert.equal(rejected.headers.get('set-cookie'),null);
  }finally{await new Promise(r=>server.close(r));await rm(dir,{recursive:true,force:true});}
});

test('joining rechecks completion after lookup and never issues a session for a newly ended code',async()=>{
  const live=start(),ended=act(live,'end');let reads=0,writes=0;
  const store={rate:async()=>true,byCode:async()=>live.id,get:async()=>++reads===1?live:ended,compareAndSet:async()=>{writes++;return true;}};
  const env={CHAT_ADMIN_PASSWORD:'testpw',CHAT_SESSION_SECRET:'test-secret-012345678901234567890123456789'};
  const server=http.createServer(createChatHandler({env,store,script}));await new Promise(r=>server.listen(0,'127.0.0.1',r));
  try{
    const response=await fetch('http://127.0.0.1:'+server.address().port+'/?action=join',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:'P01'})});
    assert.equal(response.status,409);assert.equal(response.headers.get('set-cookie'),null);assert.equal(writes,0);
  }finally{await new Promise(r=>server.close(r));}
});

test('participant numbers migrate legacy rooms in order, remain stable and are never reused after completion',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'coffee-chat-codes-'));
  const old={...start(),createdAt:'2026-01-01T00:00:00.000Z'},later={...make(),code:'BCDEFGHJKL',createdAt:'2026-01-02T00:00:00.000Z'};
  try{
    await writeFile(join(dir,later.id+'.json'),JSON.stringify(later));await writeFile(join(dir,old.id+'.json'),JSON.stringify(old));
    const store=createChatStore({CHAT_LOCAL_DIR:dir}),rooms=await store.list();
    assert.equal(rooms.find(s=>s.id===old.id).participantCode,'P01');assert.equal(rooms.find(s=>s.id===later.id).participantCode,'P02');
    assert.equal(await store.byCode('P01'),old.id);assert.deepEqual((await store.get(old.id)).messages,old.messages);
    const ended=act(await store.get(old.id),'end');assert.ok(await store.compareAndSet(old.id,old.revision,ended));
    const next={...make(),code:'CDEFGHJKLM',createdAt:'2026-01-03T00:00:00.000Z'};assert.ok(await store.create(next));assert.equal(next.participantCode,'P03');
    const reopened=createChatStore({CHAT_LOCAL_DIR:dir});assert.equal((await reopened.get(old.id)).participantCode,'P01');assert.equal((await reopened.get(old.id)).mode,'ended');assert.equal(await reopened.byCode('P03'),next.id);
  }finally{await rm(dir,{recursive:true,force:true});}
});
