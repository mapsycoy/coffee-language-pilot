import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import http from 'node:http';
import { createChatStore } from '../server/chat-store.js';
import { createChatHandler } from '../server/chat-handler.js';
import { createRoom } from '../server/chat-model.js';
import { FIRST_COFFEE_NAME, POST_COFFEE_NAME, LOWKEY_BLEND_SPECTRUM } from '../src/coffee-menu.js';

const script=JSON.parse(await readFile(new URL('../data/chat-script.json',import.meta.url),'utf8'));

test('preset codes create no empty records, start on selection exactly once, and stay unavailable after completion',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'coffee-presets-'));
  const env={CHAT_LOCAL_DIR:dir,CHAT_ADMIN_PASSWORD:'testpw',CHAT_SESSION_SECRET:'test-secret-012345678901234567890123456789'};
  const store=createChatStore(env),server=http.createServer(createChatHandler({env,store,script}));
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const call=(action,body,cookie='')=>fetch('http://127.0.0.1:'+server.address().port+'/?action='+action,{method:body?'POST':'GET',headers:{...(body?{'Content-Type':'application/json'}:{}),cookie},body:body?JSON.stringify(body):undefined});
  try{
    const options=await(await call('join-options')).json();assert.equal(options.codes.length,11);
    assert.deepEqual(await store.list(),[]);
    assert.equal((await call('join',{code:'P99'})).status,404);
    const login=await call('admin-login',{password:'testpw'}),cookie=login.headers.get('set-cookie').split(';')[0];
    const menus={firstMenu:FIRST_COFFEE_NAME,postMenu:'사후 메뉴 검증'};
    assert.equal((await call('admin-settings',menus)).status,401);
    const results=await Promise.all(Array.from({length:4},()=>call('join',{code:'P10'})));
    assert.ok(results.every(r=>r.status===200),JSON.stringify(await Promise.all(results.filter(r=>r.status!==200).map(async r=>({status:r.status,body:await r.clone().text()})))));
    const joined=await Promise.all(results.map(r=>r.json())),s=joined[0].room;
    assert.ok(joined.every(r=>r.room.id===s.id&&r.room.messages.length===3));
    assert.equal((await store.list()).length,1);assert.equal(s.participant,'P10');
    assert.equal(s.messages[1].menu.name,FIRST_COFFEE_NAME);assert.deepEqual((await store.get(s.id)).menus[1],{name:POST_COFFEE_NAME,spectrum:LOWKEY_BLEND_SPECTRUM});
    assert.equal((await call('admin-settings',menus,cookie)).status,200);
    assert.deepEqual(await createChatStore(env).getSettings(),menus);
    assert.deepEqual((await store.get(s.id)).menus[1],{name:POST_COFFEE_NAME,spectrum:LOWKEY_BLEND_SPECTRUM});
    assert.equal((await(await call('admin-list',null,cookie)).json()).rooms[0].code,'P10');
    const ended=await call('admin-command',{id:s.id,type:'end',requestId:randomUUID(),revision:s.revision},cookie);assert.equal(ended.status,200);
    assert.deepEqual((await(await call('join-options')).json()).codes[9],{code:'P10',ended:true});
    const rejected=await call('join',{code:'P10'});assert.equal(rejected.status,409);assert.equal(rejected.headers.get('set-cookie'),null);
    await call('admin-settings',{firstMenu:'변경 후 메뉴',postMenu:'변경 후 사후 메뉴'},cookie);
    assert.equal((await store.get(s.id)).menus[0].name,FIRST_COFFEE_NAME);
    const next=await(await call('join',{code:'P01'})).json();assert.equal(next.room.messages[1].menu.name,'변경 후 메뉴');
    const restored=createChatStore(env);assert.equal(await restored.byCode('P10'),s.id);assert.equal((await restored.get(s.id)).mode,'ended');
    assert.equal((await restored.list()).length,2);
    assert.equal((await call('admin-settings',{postMenu:''},cookie)).status,200);
    const optional=await(await call('join',{code:'P02'})).json();assert.ok(optional.room);assert.equal((await store.get(optional.room.id)).menus[1],null);
  }finally{await new Promise(r=>server.close(r));await rm(dir,{recursive:true,force:true});}
});

test('explicit slots cannot collide with legacy automatic numbering or be claimed twice',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'coffee-slot-store-'));
  const store=createChatStore({CHAT_LOCAL_DIR:dir});
  const make=()=>createRoom({id:randomUUID(),code:randomUUID(),participant:'검증',menus:[{name:'A'},{name:'B'}],script,at:new Date().toISOString()});
  try{
    const a=make(),b=make(),c=make();assert.equal(await store.create(a,'P02'),true);
    assert.equal(await store.create(b,'P02'),false);assert.equal(await store.get(b.id),null);
    assert.equal(await store.create(b),true);assert.equal(b.participantCode,'P01');
    assert.equal(await store.create(c),true);assert.equal(c.participantCode,'P03');
    assert.equal(await store.byCode('P02'),a.id);
  }finally{await rm(dir,{recursive:true,force:true});}
});
