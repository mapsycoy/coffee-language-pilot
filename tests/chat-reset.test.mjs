import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile,mkdtemp,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import http from 'node:http';
import { createChatStore } from '../server/chat-store.js';
import { createChatHandler } from '../server/chat-handler.js';
import { createRoom,applyCommand,archiveRoom } from '../server/chat-model.js';
const script=JSON.parse(await readFile(new URL('../data/chat-script.json',import.meta.url),'utf8'));
async function fixture(run){
  const dir=await mkdtemp(join(tmpdir(),'coffee-reset-')),env={CHAT_LOCAL_DIR:dir,CHAT_ADMIN_PASSWORD:'testpw',CHAT_SESSION_SECRET:'test-secret-012345678901234567890123456789'},store=createChatStore(env);
  const server=http.createServer(createChatHandler({env,store,script}));await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const call=(action,body,cookie='')=>fetch('http://127.0.0.1:'+server.address().port+'/?action='+action,{method:body?'POST':'GET',headers:{...(body?{'Content-Type':'application/json'}:{}),cookie},body:body?JSON.stringify(body):undefined});
  const login=await call('admin-login',{password:'testpw'}),admin=login.headers.get('set-cookie').split(';')[0];
  try{await run({store,call,admin,env});}finally{await new Promise(r=>server.close(r));await rm(dir,{recursive:true,force:true});}
}
test('reset frees a code, archives its record, and revokes the old session without affecting the new one',()=>fixture(async({store,call,admin,env})=>{
  const first=await call('join',{code:'P01'}),oldCookie=first.headers.get('set-cookie').split(';')[0],old=(await first.json()).room;
  const reset={id:old.id,revision:old.revision,requestId:randomUUID()};
  assert.equal((await call('admin-reset',reset,oldCookie)).status,401);
  assert.equal((await call('admin-reset',{...reset,revision:0},admin)).status,409);
  assert.equal((await call('admin-reset',reset,admin)).status,200);
  assert.equal((await call('room',null,oldCookie)).status,404);
  assert.equal((await call('command',{type:'message',stage:'pre',requestId:randomUUID(),text:'늦게 보낸 메시지'},oldCookie)).status,404);
  assert.equal((await(await call('admin-list',null,admin)).json()).rooms.length,0);
  assert.equal((await(await call('admin-list&archived=1',null,admin)).json()).rooms[0].id,old.id);
  const exported=await(await call('admin-export&id='+old.id,null,admin)).json();assert.ok(exported.archivedAt);assert.equal(exported.messages.length,3);
  assert.equal((await(await call('join-options')).json()).codes[0].ended,false);
  const again=await call('join',{code:'P01'}),newCookie=again.headers.get('set-cookie').split(';')[0],next=(await again.json()).room;
  assert.notEqual(next.id,old.id);assert.equal(next.messages.length,3);assert.equal(next.stage,'pre');
  assert.equal((await call('admin-reset',reset,admin)).status,200);
  assert.equal(await store.byCode('P01'),next.id);
  assert.equal((await call('room',null,newCookie)).status,200);
  const reopened=createChatStore(env);assert.equal(await reopened.byCode('P01'),next.id);assert.ok((await reopened.get(old.id)).archivedAt);
}));
test('only ten participant codes are exposed, while TEST creates isolated repeatable runs without consuming a slot',()=>fixture(async({store,call,admin})=>{
  const options=(await(await call('join-options')).json()).codes;
  assert.deepEqual(options.map(c=>c.code),['P01','P02','P03','P04','P05','P06','P07','P08','P09','P10','TEST']);
  assert.equal(options.at(-1).ended,false);assert.equal(options.at(-1).isTest,true);
  // Previously created out-of-range codes stay in records but cannot be joined or reappear in the selector.
  const legacy=createRoom({id:randomUUID(),code:'LEGACYCODE',participant:'P11',menus:[{name:'A'},null],script,at:new Date().toISOString()});
  await store.create(legacy,'P11');assert.equal((await call('join',{code:'P11'})).status,404);
  assert.equal((await(await call('join-options')).json()).codes.length,11);
  const request={code:'TEST',requestId:randomUUID()};
  const parallel=await Promise.all([call('join',request),call('join',request)]),same=await Promise.all(parallel.map(r=>r.json()));
  assert.equal(same[0].room.id,same[1].room.id);assert.equal(same[0].room.isTest,true);
  const one=same[0].room;
  const otherResponse=await call('join',{code:'TEST',requestId:randomUUID()}),otherCookie=otherResponse.headers.get('set-cookie').split(';')[0],other=(await otherResponse.json()).room;
  assert.notEqual(one.id,other.id);
  await call('admin-command',{id:one.id,type:'end',revision:one.revision,requestId:randomUUID()},admin);
  const third=(await(await call('join',{code:'TEST',requestId:randomUUID()})).json()).room;
  assert.notEqual(third.id,one.id);assert.equal(third.messages.length,3);
  await call('admin-reset',{id:one.id,revision:one.revision+1,requestId:randomUUID()},admin);
  assert.equal((await(await call('room',null,otherCookie)).json()).room.id,other.id);
  const current=(await(await call('join-options')).json()).codes;assert.equal(current.at(-1).ended,false);assert.ok(current.slice(0,10).every(c=>!c.ended));
  const record=await(await call('admin-export&id='+third.id,null,admin)).json();assert.equal(record.isTest,true);assert.equal(record.participantCode,'TEST');
}));
test('a concurrent message and reset cannot overwrite one another or release another room’s code',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'coffee-reset-race-')),store=createChatStore({CHAT_LOCAL_DIR:dir});
  const actor={role:'admin',id:randomUUID()},participant={role:'participant',id:randomUUID()};
  const room=createRoom({id:randomUUID(),code:'RACECODE',participant:'P01',menus:[{name:'A'},null],script,at:new Date().toISOString()});
  try{
    await store.create(room,'P01');const started=applyCommand(room,{type:'start',requestId:randomUUID()},participant);await store.compareAndSet(room.id,0,started);
    const archived=archiveRoom(started,{revision:1,requestId:randomUUID()},actor),message=applyCommand(started,{type:'message',stage:'pre',requestId:randomUUID(),text:'고소할 것 같아요'},participant);
    const results=await Promise.all([store.archive(room.id,1,archived),store.compareAndSet(room.id,1,message)]);assert.equal(results.filter(Boolean).length,1);
    if(results[0])assert.equal(await store.byCode('P01'),null);else assert.equal(await store.byCode('P01'),room.id);
  }finally{await rm(dir,{recursive:true,force:true});}
});
