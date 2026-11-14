import test from 'node:test';
import assert from 'node:assert/strict';
import { enterParticipant } from '../src/participant-entry.js';

function screen(){const commits=[];return{commits,isCurrent:()=>true,showRoom:r=>commits.push(['room',r]),showJoin:()=>commits.push(['join']),showError:e=>commits.push(['error',e.status])};}
test('slow session checks keep the current screen and enter the complete chat only once',async()=>{
  const view=screen();let resolve;
  const pending=enterParticipant({...view,load:()=>new Promise(r=>resolve=r)});
  await Promise.resolve();assert.deepEqual(view.commits,[]);
  const room={id:'existing',messages:[{text:'기존 대화'}]};resolve({room});await pending;
  assert.deepEqual(view.commits,[['room',room]]);
});
test('a visitor without a session goes directly to the join form',async()=>{
  const view=screen();await enterParticipant({...view,load:async()=>{throw Object.assign(new Error('join'),{status:401});}});
  assert.deepEqual(view.commits,[['join']]);
});
test('a completed session returns to code selection instead of reopening the finished conversation',async()=>{
  const view=screen();await enterParticipant({...view,load:async()=>({room:{id:'finished',ended:true}})});
  assert.deepEqual(view.commits,[['join']]);
});
test('connection failures never replace the current page with a join form',async()=>{
  const view=screen();await enterParticipant({...view,load:async()=>{throw Object.assign(new Error('unavailable'),{status:503});}});
  assert.deepEqual(view.commits,[['error',503]]);
});
test('a late session response cannot replace a page the user has navigated to',async()=>{
  const view=screen();let resolve,current=true;
  const pending=enterParticipant({...view,isCurrent:()=>current,load:()=>new Promise(r=>resolve=r)});
  current=false;resolve({room:{id:'old'}});await pending;assert.deepEqual(view.commits,[]);
});
