import { createHmac, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createResearchStore } from './research-store.js';
import { createFlavorDetector, DETECTOR_VERSION } from '../src/flavor-detection.js';
import { tastingTurns } from '../src/voice-model.js';
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(v);
const equal=(a,b)=>typeof a==='string'&&typeof b==='string'&&Buffer.byteLength(a)===Buffer.byteLength(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const sign=(data,key)=>{const payload=Buffer.from(JSON.stringify(data)).toString('base64url');return payload+'.'+createHmac('sha256',key).update(payload).digest('base64url');};
function verify(token,key) {
 const [payload,signature,...extra]=(token||'').split('.');
 if(!payload||extra.length||!equal(signature,createHmac('sha256',key).update(payload).digest('base64url')))throw new Error('Unauthorized');
 const data=JSON.parse(Buffer.from(payload,'base64url'));
 if(!uuid(data.sessionId)||data.exp<Date.now())throw new Error('Unauthorized');return data;
}
export function createResearchHandler({env=process.env,store=createResearchStore(env),dataset,pilot}={}) {
 const detect=dataset?createFlavorDetector(dataset):null;
 return async(req,res)=>{
   const send=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data));};
   const ready=!!(store&&env.FW_STUDY_CODE&&env.FW_SESSION_SECRET?.length>=32);
   const action=new URL(req.url,'https://localhost').searchParams.get('action')||'status';
   if(action==='status'&&req.method==='GET'){send(200,{ready});return;}
   if(req.method!=='POST'){send(405,{error:'POST required'});return;}
   const origin=req.headers.origin;
   try{if(origin && new URL(origin).host!==req.headers.host){send(403,{error:'Origin not allowed'});return;}}catch{send(403,{error:'Origin not allowed'});return;}
   if(!ready){send(503,{error:'서버 저장소 미연결'});return;}
   try{
     if(!String(req.headers['content-type']||'').startsWith('application/json')){send(415,{error:'JSON required'});return;}
     let body=req.body;
     if(!body){let raw='';for await(const chunk of req){raw+=chunk;if(Buffer.byteLength(raw)>20000){send(413,{error:'Request too large'});return;}}body=JSON.parse(raw);}
     if(typeof body==='string')body=JSON.parse(body);
     if(!body||Buffer.byteLength(JSON.stringify(body))>20000){send(413,{error:'Request too large'});return;}
     const bearer=(req.headers.authorization||'').replace(/^Bearer /,'');
     if(action==='session'){
       if(!equal(bearer,env.FW_STUDY_CODE)){send(401,{error:'서버 기록 코드를 확인해 주세요.'});return;}
       if(!uuid(body.sessionId)||typeof body.participant!=='string'||!body.participant.trim()||body.participant.length>60||!pilot.coffees.some(c=>c.id===body.coffeeId)||!Number.isFinite(Date.parse(body.startedAt))){send(400,{error:'Invalid session'});return;}
       const session={sessionId:body.sessionId,participant:body.participant.trim(),coffeeId:body.coffeeId,startedAt:body.startedAt,contentVersion:String(body.contentVersion||'').slice(0,100),vocabularyVersion:String(body.vocabularyVersion||'').slice(0,100)};
       const saved=await store.session({...session,receivedAt:new Date().toISOString()});
       if(['participant','coffeeId','startedAt','vocabularyVersion','contentVersion'].some(key=>saved[key]!==session[key])){send(409,{error:'Session metadata conflict'});return;}
       send(200,{token:sign({...session,exp:Date.now()+86400000},env.FW_SESSION_SECRET)});return;
     }
     if(action==='export'){
       if(!env.FW_ADMIN_KEY||!equal(bearer,env.FW_ADMIN_KEY)){send(401,{error:'Unauthorized'});return;}
       if(body.sessionId&&!uuid(body.sessionId)){send(400,{error:'Invalid session'});return;}
       send(200,body.sessionId?{events:await store.events(body.sessionId)}:{sessions:await store.list()});return;
     }
     if(action!=='event'){send(404,{error:'Not found'});return;}
     let session;try{session=verify(bearer,env.FW_SESSION_SECRET);}catch{send(401,{error:'Session expired or invalid'});return;}
     if(body.sessionId!==session.sessionId||body.coffeeId!==session.coffeeId||!uuid(body.id)||body.kind!=='voice.final'||typeof body.transcript!=='string'||!body.transcript.trim()||body.transcript.length>1500||!Number.isFinite(Date.parse(body.recognizedAt))||!Number.isFinite(body.sessionElapsedMs)||body.sessionElapsedMs<0||body.sessionElapsedMs>86400000){send(400,{error:'Invalid event'});return;}
     const turn=tastingTurns(pilot,session.coffeeId).find(t=>t.id===body.turnId);
     if(!turn){send(400,{error:'Invalid turn'});return;}
     const matches=detect(body.transcript).map(match=>{
       const observed=Array.isArray(body.matches)?body.matches.find(x=>x.id===match.id&&x.start===match.start&&x.end===match.end):null;
       const at=observed?.observedAt, elapsed=observed?.sessionElapsedMs;
       const timing=Number.isFinite(Date.parse(at))&&Date.parse(at)<=Date.parse(body.recognizedAt)&&Number.isFinite(elapsed)&&elapsed>=0&&elapsed<=body.sessionElapsedMs;
       return {...match,observedAt:timing?at:body.recognizedAt,sessionElapsedMs:timing?elapsed:body.sessionElapsedMs,timingSource:timing&&observed.timingSource==='first-recognition-observation'?'first-recognition-observation':'final-recognition-only'};
     });
     const event={id:body.id,kind:'voice.final',sessionId:session.sessionId,participant:session.participant,coffeeId:session.coffeeId,turnId:turn.id,turnLabel:turn.label,prompt:turn.question,recognizedAt:body.recognizedAt,sessionElapsedMs:body.sessionElapsedMs,receivedAt:new Date().toISOString(),transcript:body.transcript,detectorVersion:DETECTOR_VERSION,matches,audioStored:false};
     const inserted=await store.put(session.sessionId,event);
     send(200,{stored:true,duplicate:!inserted,matchCount:matches.length});
   }catch(error){send(error instanceof SyntaxError?400:500,{error:error instanceof SyntaxError?'Invalid JSON':'기록 저장 실패 · 다시 전송할 수 있습니다.'});}
 };
}
let handler;
export default async function researchHandler(req,res) {
 if(!handler){
   const [dataset,pilot]=await Promise.all(['terms','pilot'].map(name=>readFile(new URL('../data/'+name+'.json',import.meta.url),'utf8').then(JSON.parse)));
   handler=createResearchHandler({dataset,pilot});
 }
 return handler(req,res);
}
