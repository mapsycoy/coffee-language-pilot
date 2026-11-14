import test from 'node:test';
import assert from 'node:assert/strict';
import { presentReply,REPLY_DELAY_MS,needsOpening,presentOpening,OPENING_STEP_DELAY_MS } from '../src/reply-transition.js';
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};};

test('a fast response acknowledges the user immediately but holds the reply until the pause finishes',async()=>{
  const pause=deferred(),seen=[];
  const task=presentReply({load:async()=>({reply:'next'}),wait:ms=>{assert.equal(ms,REPLY_DELAY_MS);return pause.promise;},isCurrent:()=>true,onAccepted:r=>seen.push(['accepted',r]),onReply:r=>seen.push(['reply',r])});
  await Promise.resolve();assert.deepEqual(seen.map(x=>x[0]),['accepted']);
  pause.resolve();assert.equal(await task,true);assert.deepEqual(seen.map(x=>x[0]),['accepted','reply']);
});
test('slow requests use the same minimum pause without adding a second wait',async()=>{
  const response=deferred(),seen=[];let waits=0;
  const task=presentReply({load:()=>response.promise,wait:async()=>{waits++;},isCurrent:()=>true,onAccepted:()=>seen.push('accepted'),onReply:()=>seen.push('reply')});
  await Promise.resolve();assert.deepEqual(seen,[]);
  response.resolve({reply:'next'});await task;assert.equal(waits,1);assert.deepEqual(seen,['accepted','reply']);
});
test('leaving during the pause prevents an obsolete reply from reaching another screen',async()=>{
  const pause=deferred(),seen=[];let current=true;
  const task=presentReply({load:async()=>({reply:'old'}),wait:()=>pause.promise,isCurrent:()=>current,onAccepted:()=>seen.push('accepted'),onReply:()=>seen.push('reply')});
  await Promise.resolve();current=false;pause.resolve();assert.equal(await task,false);assert.deepEqual(seen,['accepted']);
});
test('a failed send never displays a fabricated reply',async()=>{
  const seen=[];
  await assert.rejects(presentReply({load:async()=>{throw new Error('offline');},wait:async()=>{},isCurrent:()=>true,onAccepted:()=>seen.push('accepted'),onReply:()=>seen.push('reply')}),/offline/);
  assert.deepEqual(seen,[]);
});

const openingRoom=()=>({ended:false,messages:[
  {id:'greeting',side:'barista',text:'안녕하세요.'},
  {id:'menu',side:'barista',kind:'menu'},
  {id:'question',side:'barista',text:'어떤 맛일까요?'}
]});

test('only an unanswered opening is presented gradually; existing participant history stays intact',()=>{
  assert.equal(needsOpening(openingRoom()),true);
  assert.equal(needsOpening({...openingRoom(),ended:true}),false);
  assert.equal(needsOpening({ended:false,messages:[]}),false);
  assert.equal(needsOpening({...openingRoom(),messages:[...openingRoom().messages,{side:'participant',text:'고소해요.'}]}),false);
});

test('entry starts empty, then reveals greeting, menu and question separately without editing records',async()=>{
  const room=openingRoom(),original=structuredClone(room),pauses=[],seen=[];
  const task=presentOpening({room,isCurrent:()=>true,onMessage:m=>seen.push(m.id),wait:ms=>{const pause=deferred();pauses.push({ms,...pause});return pause.promise;}});
  assert.deepEqual(seen,[]);assert.equal(pauses[0].ms,REPLY_DELAY_MS);
  pauses[0].resolve();await Promise.resolve();assert.deepEqual(seen,['greeting']);assert.equal(pauses[1].ms,OPENING_STEP_DELAY_MS);
  pauses[1].resolve();await Promise.resolve();assert.deepEqual(seen,['greeting','menu']);
  pauses[2].resolve();assert.equal(await task,true);assert.deepEqual(seen,['greeting','menu','question']);
  assert.deepEqual(room,original);
});

test('leaving an opening stops its remaining messages from appearing in another conversation',async()=>{
  let current=true;const pauses=[],seen=[];
  const task=presentOpening({room:openingRoom(),isCurrent:()=>current,onMessage:m=>seen.push(m.id),wait:()=>{const pause=deferred();pauses.push(pause);return pause.promise;}});
  pauses[0].resolve();await Promise.resolve();assert.deepEqual(seen,['greeting']);
  current=false;pauses[1].resolve();assert.equal(await task,false);assert.deepEqual(seen,['greeting']);assert.equal(pauses.length,2);
});
