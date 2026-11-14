import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import http from 'node:http';
import { createRoom, applyCommand, publicRoom, exportRoom } from '../server/chat-model.js';
import { createChatStore } from '../server/chat-store.js';
import { createChatHandler } from '../server/chat-handler.js';
import { FIRST_COFFEE_NAME, CHAMPAGNE_SPECTRUM } from '../src/coffee-menu.js';
const script=JSON.parse(await readFile(new URL('../data/chat-script.json',import.meta.url),'utf8'));
const admin={role:'admin',id:randomUUID()},participant={role:'participant',id:randomUUID()};
const make=()=>createRoom({id:randomUUID(),code:'ABCDEFGHJK',participant:'P01',menus:[{name:'메뉴 A'},{name:'메뉴 B'}],script,at:new Date().toISOString()});
const act=(s,type,actor=admin,extra={})=>applyCommand(s,{type,requestId:randomUUID(),revision:s.revision,stage:s.stage,...extra},actor);
const start=()=>act(make(),'start',participant);

test('full scripted flow pauses at branching; manual replies and handoff preserve every answer',()=>{
  let s=start();assert.equal(s.messages.length,3);
  s=act(s,'message',participant,{text:'산미가 있을 것 같아요'});assert.equal(s.stage,'first');
  s=act(s,'message',participant,{text:'고소해요'});assert.equal(s.stage,'branch');assert.equal(s.mode,'waiting');
  const count=s.messages.length;s=act(s,'message',participant,{text:'초콜릿도 떠올라요'});assert.equal(s.messages.length,count+1);assert.equal(s.stage,'branch');
  s=act(s,'takeover');assert.throws(()=>act(s,'resume'),/안내를 먼저/);
  s=act(s,'message',admin,{text:'그 느낌을 뒷맛에서도 느끼셨나요?',branch:'custom'});
  s=act(s,'message',participant,{text:'뒷맛은 달라요'});assert.equal(s.stage,'branch');
  s=act(s,'resume');assert.equal(s.stage,'cooled');assert.equal(s.mode,'bot');
  s=act(s,'message',participant,{text:'식으니 과일 같아요'});assert.equal(s.stage,'post');
  s=act(s,'message',participant,{text:'새 메뉴는 산뜻할 것 같아요'});assert.equal(s.mode,'ended');
  assert.equal(s.messages.filter(m=>m.author==='participant').length,6);
  assert.equal(s.messages.filter(m=>m.author==='admin').length,1);
  assert.ok(s.events.some(e=>e.type==='takeover'));assert.ok(s.events.some(e=>e.type==='resume'));
  assert.throws(()=>act(s,'message',participant,{text:'닫힌 방'}),/종료된/);
});
test('takeover during a question suspends automatic progression and can wait for another reply',()=>{
  let s=act(start(),'takeover');s=act(s,'message',participant,{text:'예상하기 어려워요'});assert.equal(s.stage,'pre');
  s=act(s,'message',admin,{text:'떠오르는 인상을 이야기해 주세요.',branch:'custom'});
  s=act(s,'resume',admin,{advance:false});assert.equal(s.stage,'pre');assert.equal(s.pendingReply,false);
  s=act(s,'message',participant,{text:'가벼운 맛'});assert.equal(s.stage,'first');
});
test('duplicate requests are idempotent and stale participant sends never answer the next question',()=>{
  const s=start(),command={type:'message',requestId:randomUUID(),stage:'pre',text:'사과'};
  const next=applyCommand(s,command,participant);assert.equal(applyCommand(next,command,participant),next);
  assert.throws(()=>applyCommand(next,{...command,requestId:randomUUID()},participant),/다음 질문/);
  assert.throws(()=>applyCommand(next,{type:'takeover',requestId:randomUUID(),revision:s.revision},admin),/새로운 대화/);
});
test('admin ownership prevents cross-operator sends; explicit handoff recovery is possible',()=>{
  const other={role:'admin',id:randomUUID()},s=act(start(),'takeover');
  assert.throws(()=>act(s,'message',other,{text:'침입',branch:'custom'}),/개입하기/);
  assert.throws(()=>act(s,'resume',other),/개입 중인/);
  assert.throws(()=>act(s,'takeover',other),/다른 관리자/);
  const recovered=act(s,'takeover',other,{force:true});assert.equal(recovered.owner,other.id);
  assert.equal(publicRoom(recovered,true,admin.id).canControl,false);
});
test('participant projection hides join codes, admin identity, branches and control events',()=>{
  let s=act(start(),'takeover');s=act(s,'message',admin,{text:'안내',branch:'why'});
  const p=publicRoom(s);assert.equal(p.code,undefined);assert.equal(p.events,undefined);assert.equal(p.messages.at(-1).author,undefined);assert.equal(p.messages.at(-1).side,'barista');
  const record=exportRoom(s);assert.equal(record.messages.at(-1).author,'admin');assert.equal(record.messages.at(-1).branch,'why');assert.equal(record.code,undefined);assert.equal(record.requests,undefined);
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
test('HTTP authentication, private rooms, intervention, reconnection and export work end to end',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'coffee-chat-http-'));
  const env={CHAT_LOCAL_DIR:dir,CHAT_ADMIN_PASSWORD:'testpw',CHAT_SESSION_SECRET:'test-secret-012345678901234567890123456789'};
  const server=http.createServer(createChatHandler({env,script}));await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const base='http://127.0.0.1:'+server.address().port;
  async function call(action,body,cookie='',extra={}){return fetch(base+'/api/chat?action='+action,{method:body?'POST':'GET',headers:{...(body?{'Content-Type':'application/json'}:{}),cookie,...extra},body:body?JSON.stringify(body):undefined});}
  try{
    assert.equal((await(await call('status')).json()).ready,true);
    const options=(await(await call('join-options')).json()).codes;assert.equal(options.length,30);assert.deepEqual(options[0],{code:'P01',ended:false});assert.equal(options.at(-1).code,'P30');
    assert.equal((await call('admin-list')).status,401);assert.equal((await call('admin-login',{password:'bad'})).status,401);
    const login=await call('admin-login',{password:env.CHAT_ADMIN_PASSWORD});assert.equal(login.status,200);assert.match(login.headers.get('set-cookie'),/HttpOnly; SameSite=Strict/);
    const ac=login.headers.get('set-cookie').split(';')[0];
    const create={requestId:randomUUID(),participant:'P01',firstMenu:FIRST_COFFEE_NAME,postMenu:'메뉴 B'};
    assert.equal((await call('admin-create',create,'',{Origin:'https://attacker.test'})).status,403);
    const created=await(await call('admin-create',create,ac)).json();assert.ok(created.room.code);
    assert.equal(created.room.code,'P01');
    assert.deepEqual(created.room.menus,[{name:FIRST_COFFEE_NAME,spectrum:CHAMPAGNE_SPECTRUM},{name:'메뉴 B'}]);
    assert.deepEqual((await(await call('join-options')).json()).codes[0],{code:created.room.code,ended:false});
    const repeat=await(await call('admin-create',create,ac)).json();assert.equal(repeat.room.id,created.room.id);
    const joined=await call('join',{code:created.room.code}),pc=joined.headers.get('set-cookie').split(';')[0];let s=(await joined.json()).room;
    assert.equal(s.messages.length,3);assert.equal((await call('admin-list',null,pc)).status,401);
    assert.deepEqual(s.messages[1].menu,created.room.menus[0]);
    assert.equal((await call('admin-command',{id:s.id,type:'takeover',requestId:randomUUID(),revision:s.revision},pc)).status,401);
    const send={type:'message',requestId:randomUUID(),stage:s.stage,text:'상큼해요'};
    s=(await(await call('command',send,pc)).json()).room;assert.equal(s.stage,'first');
    assert.equal((await(await call('command',send,pc)).json()).room.messages.length,s.messages.length);
    assert.equal((await(await call('room',null,pc)).json()).room.id,s.id);
    let a=(await(await call('admin-room&id='+s.id,null,ac)).json()).room;
    a=(await(await call('admin-command',{id:a.id,type:'takeover',requestId:randomUUID(),revision:a.revision},ac)).json()).room;assert.equal(a.mode,'manual');
    const response=await call('admin-command',{id:a.id,type:'message',requestId:randomUUID(),revision:a.revision,text:'원하는 만큼 천천히 드셔 보세요.',branch:'custom'},ac);assert.equal(response.status,200);
    const restored=(await(await call('room',null,pc)).json()).room;assert.equal(restored.messages.at(-1).text,'원하는 만큼 천천히 드셔 보세요.');
    const exported=await(await call('admin-export&id='+s.id,null,ac)).json();assert.equal(exported.messages.at(-1).author,'admin');assert.equal((await call('admin-export&id='+s.id,null,pc)).status,401);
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
    const response=await fetch('http://127.0.0.1:'+server.address().port+'/?action=join',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:live.code})});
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
