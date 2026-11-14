import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import http from 'node:http';
import {createRoom,applyCommand,publicRoom,exportRoom,upgradeRoom} from '../src/chat-flow.js';
import {createChatStore} from '../server/chat-store.js';
import {createChatHandler} from '../server/chat-handler.js';
import {conversationCsv} from '../src/chat-export.js';
import {createTestChat} from '../src/test-chat.js';
const script=JSON.parse(await readFile(new URL('../data/chat-script.json',import.meta.url),'utf8'));
const actor={role:'participant',id:randomUUID()},config={menus:[{name:'A'},{name:'B'}],script};
const message=(s,text)=>applyCommand(s,{type:'message',text,stage:s.stage,requestId:randomUUID()},actor);
const choose=(s,ready)=>applyCommand(s,{type:'cooling',ready,stage:s.stage,requestId:randomUUID()},actor);
function start(){return applyCommand(createRoom({id:randomUUID(),code:'P01',participant:'P01',...config,at:new Date().toISOString()}),{type:'start',requestId:randomUUID()},actor);}
function waiting(s=start()){
  for(const text of ['아몬드 같아요','고소해요','땅콩 같아요'])s=message(s,text);
  return s;
}

test('cooling pauses before any second tasting instruction and advances only after an explicit yes',()=>{
  const s=waiting(),decision=structuredClone(s.branchDecision);
  assert.equal(s.stage,'cooling');assert.equal(s.messages.at(-1).text,'커피가 식었나요?');
  assert.equal(s.messages.some(m=>m.scriptKey==='cooled'||m.scriptKey==='cooledTaste'),false);
  assert.doesNotMatch(s.messages.at(-2).text,/마셔|드셔/);
  const next=choose(s,true);assert.equal(next.stage,'cooled');
  assert.deepEqual(next.messages.slice(-2).map(m=>m.scriptKey),['cooledTaste','cooled']);
  assert.deepEqual(next.branchDecision,decision);assert.ok(next.cooling.confirmedAt);
  assert.equal(message(next,'식으니 끝맛이 달아요').stage,'post');
});

test('not yet is persistent, repeat-safe, and never counts as a taste answer or consumes a probe',()=>{
  const s=waiting(),no={type:'cooling',ready:false,stage:'cooling',requestId:randomUUID()};
  const next=applyCommand(s,no,actor),restored=JSON.parse(JSON.stringify(next));
  assert.equal(next.stage,'cooling');assert.equal(next.cooling.waited,true);
  assert.equal(next.messages.at(-2).text,'아직이요');assert.equal(next.messages.at(-2).kind,'cooling-choice');
  assert.equal(next.messages.at(-1).text,script.coolingWait);
  assert.deepEqual(publicRoom(next).cooling,{waited:true});assert.equal(upgradeRoom(restored),restored);
  assert.equal(applyCommand(next,no,actor),next);assert.equal(choose(next,false),next);
  assert.throws(()=>message(next,'예'),/예 또는 아직이요/);
  assert.equal(choose(restored,true).stage,'cooled');
  const record=exportRoom(next);assert.deepEqual(record.cooling,next.cooling);
  assert.ok(conversationCsv(record).includes('"준비 확인"'));assert.ok(conversationCsv(record).includes('"커피 식힘 확인"'));
  assert.equal(next.messages.some(m=>m.scriptKey==='cooledDetail'),false);
});

test('readiness commands reject wrong stages and values; retries cannot advance twice',()=>{
  assert.throws(()=>choose(start(),true),/확인하는 단계가 아닙니다/);
  const s=waiting();for(const value of ['true','예',null,1,undefined])assert.throws(()=>choose(s,value),/예 또는 아직이요/);
  const yes={type:'cooling',ready:true,stage:'cooling',requestId:randomUUID()},next=applyCommand(s,yes,actor);
  assert.equal(applyCommand(next,yes,actor),next);
  assert.throws(()=>applyCommand(next,{...yes,requestId:randomUUID()},actor),/확인하는 단계가 아닙니다/);
  assert.throws(()=>applyCommand(s,yes,{role:'admin'}),/개입은 지원하지/);
  assert.equal(next.messages.filter(m=>m.scriptKey==='cooled').length,1);
});

test('bounded elaboration still completes before cooling and old rooms retain their protocol',()=>{
  let s=message(message(start(),'아몬드 같아요'),'고소해요');
  s=message(s,'네');assert.equal(s.stage,'branch_observe');s=message(s,'모르겠어요');assert.equal(s.stage,'cooling');
  const old=start();old.schema=10;assert.equal(waiting(old).stage,'cooled');
  assert.equal(waiting(old).messages.some(m=>m.scriptKey==='coolingCheck'),false);
});

test('TEST supports not yet and yes entirely in memory and resets on a new run',()=>{
  const chat=createTestChat(config);for(const text of ['아몬드 같아요','고소해요','땅콩 같아요'])chat.send(text,chat.snapshot().stage);
  const no=chat.chooseCooling(false,'cooling');assert.equal(no.stage,'cooling');
  assert.equal(chat.chooseCooling(true,'cooling').stage,'cooled');
  assert.equal(createTestChat(config).snapshot().stage,'pre');
});

test('HTTP readiness persists across reload, rejects text bypass, and keeps the initial branch decision',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'coffee-cooling-'));
  const env={CHAT_LOCAL_DIR:dir,CHAT_ADMIN_PASSWORD:'testpw',CHAT_SESSION_SECRET:'test-secret-012345678901234567890123456789'};
  const store=createChatStore(env),server=http.createServer(createChatHandler({env,store,script}));
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const call=(action,body,cookie='')=>fetch(`http://127.0.0.1:${server.address().port}/?action=${action}`,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',cookie},body:body?JSON.stringify(body):undefined});
  try{
    const joined=await call('join',{code:'P01'}),cookie=joined.headers.get('set-cookie').split(';')[0];let s=(await joined.json()).room;
    for(const text of ['아몬드 같아요','고소해요','땅콩 같아요'])s=(await(await call('command',{type:'message',text,stage:s.stage,requestId:randomUUID()},cookie)).json()).room;
    assert.equal(s.stage,'cooling');const decision=structuredClone((await store.get(s.id)).branchDecision);
    const no=await call('command',{type:'cooling',ready:false,stage:'cooling',requestId:randomUUID()},cookie);assert.equal(no.status,200);
    const reloaded=(await(await call('room',null,cookie)).json()).room;assert.equal(reloaded.stage,'cooling');assert.equal(reloaded.cooling.waited,true);
    assert.equal((await call('command',{type:'message',text:'예',stage:'cooling',requestId:randomUUID()},cookie)).status,409);
    const yes=await call('command',{type:'cooling',ready:true,stage:'cooling',requestId:randomUUID()},cookie);assert.equal(yes.status,200);assert.equal((await yes.json()).room.stage,'cooled');
    assert.deepEqual((await store.get(s.id)).branchDecision,decision);
  }finally{await new Promise(r=>server.close(r));await rm(dir,{recursive:true,force:true});}
});
