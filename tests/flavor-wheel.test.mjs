import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { wheelNodes, wheelAnswer } from '../src/flavor-model.js';
import { createFlavorDetector, finalizeMentionEvent } from '../src/flavor-detection.js';
import { createResearchHandler } from '../server/research-handler.js';
import { createResearchStore } from '../server/research-store.js';
import { createResearchLogger } from '../src/research-client.js';
import { activityCSV } from '../src/activities.js';
const dataset=JSON.parse(await readFile(new URL('../data/terms.json',import.meta.url)));
const pilot=JSON.parse(await readFile(new URL('../data/pilot.json',import.meta.url)));
const detect=createFlavorDetector(dataset);
test('reference wheel has 85 unique terminal flavors, including 12 that stop at the middle ring',()=>{
 const nodes=wheelNodes(dataset), leaves=nodes.filter(n=>n.selectable);
 assert.equal(leaves.length,85);assert.equal(new Set(leaves.map(n=>n.id)).size,85);
 assert.equal(leaves.filter(n=>n.tier===2).length,12);assert.equal(leaves.filter(n=>n.tier===3).length,73);
 assert.equal(nodes.filter(n=>n.tier===1).length,9);
 assert.equal(leaves[0].start,0);assert.equal(leaves.at(-1).end,360);
 for(let i=1;i<leaves.length;i++)assert.equal(leaves[i].start,leaves[i-1].end);
 for(const node of nodes.filter(n=>n.parentId)){const parent=nodes.find(p=>p.id===node.parentId);assert.equal(parent.tier,node.tier-1);assert.ok(parent.start<=node.start&&parent.end>=node.end);}
 assert.ok(new Set(leaves.map(n=>n.color)).size>50);
});
test('missing terms, ripeness, direct flavors and Papery/Musty follow the supplied reference without changing source data',()=>{
 const before=JSON.stringify(dataset),nodes=wheelNodes(dataset),byName=name=>nodes.find(n=>n.selectable&&n.label===name);
 for(const name of ['Sweet Aromatics','Meaty Brothy','Phenolic','Under-ripe'])assert.ok(byName(name)?.korean);
 assert.equal(byName('Sweet Aromatics').parentId,'major:Sweet');
 for(const name of ['Vanilla','Vanillin','Overall Sweet','Black Tea','Olive Oil','Raw','Beany','Pipe Tobacco','Tobacco','Pungent','Pepper'])assert.equal(byName(name).tier,2);
 for(const name of ['Meaty Brothy','Phenolic'])assert.equal(byName(name).parentId,'minor:Other:Papery/Musty');
 assert.equal(byName('Under-ripe').korean,'덜 익은');assert.equal(byName('Under-roasted'),undefined);
 assert.equal(byName('Under-ripe').parentId,'minor:Green/Vegetative:Green/Vegetative');
 assert.equal(nodes.filter(n=>n.label==='Sweet Aromatics').length,1);
 assert.equal(nodes.find(n=>n.id==='minor:Sweet:Brown Sugar').tier,2);
 assert.equal(JSON.stringify(dataset),before);
});
test('wheel records actual selected terms without manufacturing a correctness score',()=>{
 const a=wheelAnswer(pilot.wheelMenus[0],['flavor-grapefruit','flavor-black-tea'],dataset);
 assert.equal(a.selectedTerms[0].korean,'자몽');assert.equal(a.score,undefined);
 assert.throws(()=>wheelAnswer(pilot.wheelMenus[0],[],dataset));
 assert.throws(()=>wheelAnswer(pilot.wheelMenus[0],['fake'],dataset));
 assert.throws(()=>wheelAnswer(pilot.wheelMenus[0],dataset.terms.slice(0,9).map(t=>t.id),dataset));
 const csv=activityCSV([{task:'flavor-wheel',mode:'learning',answers:[a]}]);assert.ok(csv.includes('Grapefruit'));assert.ok(csv.includes('정답 채점 없음'));
});
test('literal detection handles Korean particles, English boundaries, overlaps and negation without sentiment guesses',()=>{
 assert.deepEqual(detect('자몽은 아니고 홍차 같아요.').map(m=>m.id),['flavor-grapefruit','flavor-black-tea']);
 assert.deepEqual(detect('Dark chocolate, chocolate.').map(m=>m.id),['flavor-dark-chocolate','flavor-chocolate']);
 assert.equal(detect('배운 내용을 말해요, blackberryish.').length,0);
 assert.equal(detect('배 같은데 배는 아니에요.').length,2);
 assert.ok(detect('배 같은데 배는 아니에요.').every(m=>m.ambiguous));
 assert.equal(detect('코코아 향')[0].id,'minor:Nutty/Cocoa:Cocoa');
 assert.equal(detect('카모마일 향')[0].id,'flavor-chamomile');
});
test('final events retain only final matches and label recognition-observed timestamps',()=>{
 const s={id:randomUUID(),coffeeId:'coffee-a',startedAt:'2026-10-07T01:00:00.000Z'};
 const event=finalizeMentionEvent({session:s,turn:{id:'aroma'},text:'홍차 향',now:Date.parse(s.startedAt)+3000,attempt:{id:randomUUID(),firstSeen:{'flavor-grapefruit':[{at:'2026-10-07T01:00:01.000Z',elapsedMs:1000}],'flavor-black-tea':[{at:'2026-10-07T01:00:02.000Z',elapsedMs:2000}]}},detect});
 assert.equal(event.matches.length,1);assert.equal(event.matches[0].sessionElapsedMs,2000);assert.equal(event.matches[0].timingSource,'first-recognition-observation');
});
test('backend stores idempotently on disk, validates auth and recomputes matches instead of trusting the browser',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'coffee-fw-test-'));
 const env={FW_LOCAL_DIR:dir,FW_STUDY_CODE:'test-study',FW_SESSION_SECRET:'test-secret-01234567890123456789012345',FW_ADMIN_KEY:'test-admin'};
 const handler=createResearchHandler({env,dataset,pilot});
 const server=http.createServer(handler);await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const url='http://127.0.0.1:'+server.address().port+'/api/research';
 const call=(action,body,token)=>fetch(url+'?action='+action,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(body)});
 try{
   const sid=randomUUID(), s={sessionId:sid,participant:'시험 가',coffeeId:'coffee-a',startedAt:new Date(Date.now()-5000).toISOString()};
   assert.equal((await call('session',s,'wrong')).status,401);
   const session=await(await call('session',s,'test-study')).json();assert.ok(session.token);
   assert.equal((await call('session',{...s,participant:'다른 사람'},'test-study')).status,409);
   const event={id:randomUUID(),sessionId:sid,coffeeId:'coffee-a',kind:'voice.final',turnId:'aroma',recognizedAt:new Date().toISOString(),sessionElapsedMs:4000,transcript:'자몽은 아니고 홍차 같아요.',matches:[{id:'fake',start:0,end:2}]};
   assert.equal((await call('event',event,'wrong')).status,401);
   assert.equal((await call('event',{...event,sessionId:randomUUID()},session.token)).status,400);
   const first=await(await call('event',event,session.token)).json();assert.equal(first.stored,true);assert.equal(first.matchCount,2);
   const second=await(await call('event',event,session.token)).json();assert.equal(second.duplicate,true);
   assert.equal((await call('export',{sessionId:sid},session.token)).status,401);
   const saved=await(await call('export',{sessionId:sid},'test-admin')).json();
   assert.equal(saved.events.length,1);assert.equal(saved.events[0].matches[0].id,'flavor-grapefruit');
   assert.equal(saved.events[0].audioStored,false);assert.ok(saved.events[0].receivedAt);
   const reopened=createResearchStore(env);assert.equal((await reopened.events(sid)).length,1);
   assert.equal(createResearchStore({...env,VERCEL:'1'}),null);
 }finally{await new Promise(r=>server.close(r));await rm(dir,{recursive:true,force:true});}
});
test('unconfigured production backend returns unavailable instead of reporting a successful save',async()=>{
 const handler=createResearchHandler({env:{},dataset,pilot});
 const server=http.createServer(handler);await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{const response=await fetch('http://127.0.0.1:'+server.address().port+'/?action=event',{method:'POST',body:'{}'});assert.equal(response.status,503);}finally{await new Promise(r=>server.close(r));}
});
test('practice never queues data; a failed experiment upload survives reload and can be retried',async()=>{
 const values=new Map(),storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};
 let fail=true,calls=0;
 const fetcher=async url=>{calls++;if(url.includes('session'))return {ok:true,json:async()=>({token:'token'})};return {ok:!fail,json:async()=>fail?{error:'offline'}:{stored:true}};};
 const logger=createResearchLogger({storage,fetcher});
 const session={id:randomUUID(),recordingMode:'practice'};
 logger.enqueue(session,{id:'practice'});assert.equal(logger.pendingCount(),0);assert.equal(calls,0);
 session.recordingMode='experiment';session.coffeeId='coffee-a';
 await logger.connect(session,'code');logger.enqueue(session,{id:'event'});await logger.flush();assert.equal(logger.pendingCount(),1);
 const reloaded=createResearchLogger({storage,fetcher});assert.equal(reloaded.pendingCount(),1);
 fail=false;assert.equal(await reloaded.retry('code'),0);
});
