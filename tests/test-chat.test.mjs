import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile,writeFile,mkdtemp,rm,readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import http from 'node:http';
import { createTestChat } from '../src/test-chat.js';
import { createRoom } from '../server/chat-model.js';
import { createChatStore } from '../server/chat-store.js';
import { createChatHandler } from '../server/chat-handler.js';
const script=JSON.parse(await readFile(new URL('../data/chat-script.json',import.meta.url),'utf8'));
const config={menus:[{name:'Lowkey Champagne Blend'},null],script};

test('memory-only TEST follows the same branch and end flow; another run starts with no previous messages',()=>{
  const one=createTestChat(config),two=createTestChat(config);
  let room=one.snapshot();assert.equal(room.messages.length,3);assert.equal(room.isTest,true);
  room=one.send('상큼할 것 같아요',room.stage);
  room=one.send('고소하고 블루베리 향이 나요',room.stage);
  assert.equal(room.stage,'branch');assert.match(room.messages.at(-1).text,/Nutty\/Cocoa/);
  room=one.send('볶은 아몬드 같아요',room.stage);
  room=one.send('식으니 달아요',room.stage);assert.equal(room.ended,true);
  assert.equal(room.messages.filter(m=>m.kind==='menu').length,1);
  assert.equal(two.snapshot().messages.length,3);assert.equal(two.snapshot().stage,'pre');
  assert.notEqual(two.snapshot().id,one.snapshot().id);
});

test('TEST setup only reads menus, sends no session cookie, and does not call any persistence methods',async()=>{
  const calls=[],store=new Proxy({getSettings:async()=>{calls.push('getSettings');return null;}},{get(target,key){if(key in target)return target[key];return async()=>{throw new Error('Unexpected store access: '+key);};}});
  const env={CHAT_ADMIN_PASSWORD:'testpw',CHAT_SESSION_SECRET:'test-secret-012345678901234567890123456789'};
  const server=http.createServer(createChatHandler({env,store,script}));await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const base='http://127.0.0.1:'+server.address().port+'/?action=';
  try{
    const response=await fetch(base+'test-config');assert.equal(response.status,200);assert.equal(response.headers.get('set-cookie'),null);
    const data=await response.json();assert.equal(createTestChat(data.config).snapshot().isTest,true);
    const oldClient=await fetch(base+'join',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:'TEST'})});assert.equal(oldClient.status,410);
    assert.deepEqual(calls,['getSettings']);
  }finally{await new Promise(r=>server.close(r));}
});

test('legacy TEST cleanup removes only positively identified TEST records and their index entries',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'coffee-test-cleanup-')),store=createChatStore({CHAT_LOCAL_DIR:dir});
  const make=(participant,isTest=false)=>createRoom({id:randomUUID(),code:randomUUID(),participant,isTest,menus:config.menus,script,at:new Date().toISOString()});
  try{
    const real=make('P01'),legacy=make('TEST',true),archived=make('TEST',true);archived.archivedAt=new Date().toISOString();
    await store.create(real,'P01');const before=await readFile(join(dir,real.id+'.json'),'utf8');
    await assert.rejects(store.create(legacy,'TEST'),/must not be persisted/);
    const registry=JSON.parse(await readFile(join(dir,'participant-codes.json'),'utf8'));
    for(const s of [legacy,archived]){await writeFile(join(dir,s.id+'.json'),JSON.stringify(s));registry.codes[s.id]='TEST';}
    await writeFile(join(dir,'participant-codes.json'),JSON.stringify(registry));
    assert.equal((await store.list()).length,1);assert.equal((await store.list({archived:true})).length,0);
    assert.equal(await store.compareAndSet(legacy.id,0,{...legacy,revision:1}),false);
    assert.equal(await store.purgeTestRooms(),2);assert.equal(await store.purgeTestRooms(),0);
    assert.equal(await store.get(legacy.id),null);assert.equal(await store.get(archived.id),null);
    assert.equal(await readFile(join(dir,real.id+'.json'),'utf8'),before);assert.equal(await store.byCode('P01'),real.id);
    const after=JSON.parse(await readFile(join(dir,'participant-codes.json'),'utf8'));assert.equal(after.next,registry.next);assert.deepEqual(after.codes,{[real.id]:'P01'});
    assert.equal((await readdir(dir)).filter(n=>n.endsWith('.json')).length,2);
  }finally{await rm(dir,{recursive:true,force:true});}
});
