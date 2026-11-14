import { createHmac, timingSafeEqual, randomUUID, randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createChatStore } from './chat-store.js';
import { ChatError, createRoom, applyCommand, publicRoom, exportRoom, upgradeRoom, archiveRoom } from './chat-model.js';
import { coffeeMenu, FIRST_COFFEE_NAME, POST_COFFEE_NAME } from '../src/coffee-menu.js';
import {createGeminiClassifier,classifierFallback} from './gemini-classifier.js';
import {needsClassification} from '../src/classifier-result.js';

const presetCodes=Array.from({length:10},(_,i)=>'P'+String(i+1).padStart(2,'0'));
const randomCode=()=>{const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ234567';return Array.from(randomBytes(10),b=>alphabet[b%alphabet.length]).join('');};
const menusFor=(first,post)=>[coffeeMenu(first||FIRST_COFFEE_NAME),post?.trim()?coffeeMenu(post):null];

const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
const same=(a,b)=>typeof a==='string'&&typeof b==='string'&&Buffer.byteLength(a)===Buffer.byteLength(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const sign=(data,key)=>{const p=Buffer.from(JSON.stringify(data)).toString('base64url');return p+'.'+createHmac('sha256',key).update(p).digest('base64url');};
function verify(token,key,role) {
  const [p,s,...extra]=(token||'').split('.');
  if(!p||extra.length||!same(s,createHmac('sha256',key).update(p).digest('base64url')))throw new ChatError('다시 입장해 주세요.',401);
  const d=JSON.parse(Buffer.from(p,'base64url'));if(d.role!==role||d.exp<Date.now()||!uuid(d.id))throw new ChatError('다시 입장해 주세요.',401);return d;
}
export function createChatHandler({env=process.env,store=createChatStore(env),script,classifier=createGeminiClassifier({env})}={}) {
  const secret=env.CHAT_SESSION_SECRET||env.FW_SESSION_SECRET,password=env.CHAT_ADMIN_PASSWORD||env.FW_ADMIN_KEY;
  const settings=async()=>{
    const saved=await store.getSettings();if(saved)return saved;
    return {firstMenu:FIRST_COFFEE_NAME,postMenu:POST_COFFEE_NAME};
  };
  const currentRoom=async id=>{
    for(let i=0;i<8;i++){
      const old=await store.get(id);if(!old||old.isTest)return null;
      const next=upgradeRoom(old);
      if(next===old||await store.compareAndSet(id,old.revision,next))return next;
    }
    throw new ChatError('대화가 갱신되었습니다. 다시 시도해 주세요.',409);
  };
  return async(req,res)=>{
    const send=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data));};
    const ready=!!(store&&secret?.length>=32&&password?.length>=6);
    const url=new URL(req.url,'http://localhost'),action=url.searchParams.get('action')||'status';
    const cookies=Object.fromEntries((req.headers.cookie||'').split(';').map(s=>s.trim().split('=')));
    const auth=role=>verify(cookies['coffee_chat_'+role],secret,role);
    const setCookie=(role,value,maxAge=86400)=>res.setHeader('Set-Cookie',`coffee_chat_${role}=${value}; Path=/api/chat; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${env.VERCEL||req.headers['x-forwarded-proto']==='https'?'; Secure':''}`);
    try {
      if(req.method==='GET'&&action==='status'){send(200,{ready});return;}
      if(!ready)throw new ChatError('채팅 서버 연결을 준비 중입니다. 진행자에게 알려 주세요.',503);
      if(!['GET','POST'].includes(req.method))throw new ChatError('지원하지 않는 요청입니다.',405);
      const isAdmin=action.startsWith('admin-');
      const ip=env.VERCEL?(req.headers['x-vercel-forwarded-for']||req.headers['x-forwarded-for']||req.socket?.remoteAddress):req.socket?.remoteAddress;
      if(req.method==='POST') {
        if(req.headers['sec-fetch-site']==='cross-site')throw new ChatError('접근할 수 없습니다.',403);
        if(req.headers.origin&&new URL(req.headers.origin).host!==req.headers.host)throw new ChatError('접근할 수 없습니다.',403);
        if(!String(req.headers['content-type']||'').startsWith('application/json'))throw new ChatError('잘못된 요청 형식입니다.',415);
      }
      const read=async()=>{
        let data=req.body;if(data===undefined){let raw='';for await(const chunk of req){raw+=chunk;if(Buffer.byteLength(raw)>16000)throw new ChatError('입력 내용이 너무 깁니다.',413);}data=JSON.parse(raw||'{}');}
        if(typeof data==='string')data=JSON.parse(data);
        if(!data||Array.isArray(data)||typeof data!=='object'||Buffer.byteLength(JSON.stringify(data))>16000)throw new ChatError('잘못된 요청입니다.');return data;
      };
      const body=req.method==='POST'?await read():{};
      if(action==='join-options'&&req.method==='GET') {
        const slots=await store.codeStates(presetCodes);
        send(200,{codes:[...slots,{code:'TEST',ended:false,isTest:true}]});return;
      }
      if(action==='test-config'&&req.method==='GET'){
        const config=await settings();
        const classification=classifier.enabled?{token:sign({role:'test-classifier',id:randomUUID(),exp:Date.now()+4*3600000},secret)}:null;
        send(200,{config:{menus:menusFor(config.firstMenu,config.postMenu),script},classification});return;
      }
      if(action==='test-classify'&&req.method==='POST'){
        const capability=verify(typeof body.token==='string'?body.token:'',secret,'test-classifier');
        const text=typeof body.text==='string'?body.text.trim():'';
        if(!text||text.length>2000)throw new ChatError('메시지를 1~2,000자로 입력해 주세요.');
        const allowed=await store.rate('test-classifier-ip:'+ip,20)&&await store.rate('test-classifier:'+capability.id,20)&&await store.rate('classifier-global',100);
        const classification=allowed?await classifier.classify(text):classifierFallback(text,'rate-limit');
        send(200,{classification});return;
      }
      if(action==='admin-login'&&req.method==='POST') {
        if(!await store.rate('login:'+ip,12))throw new ChatError('잠시 후 다시 시도해 주세요.',429);
        if(!same(body.password,password))throw new ChatError('관리자 암호를 확인해 주세요.',401);
        const actor={role:'admin',id:randomUUID(),exp:Date.now()+8*3600000};setCookie('admin',sign(actor,secret),8*3600);send(200,{ok:true});return;
      }
      if(action==='join'&&req.method==='POST') {
        const code=String(body.code||'').replace(/[ -]/g,'').toUpperCase();
        if(code==='TEST')throw new ChatError('TEST는 기록 없는 방식으로 변경되었습니다. 화면을 새로고침해 주세요.',410);
        if(!await store.rate('join:'+ip,30))throw new ChatError('잠시 후 다시 시도해 주세요.',429);
        if(!presetCodes.includes(code))throw new ChatError('참여 코드를 확인해 주세요.',404);
        let id=await store.byCode(code);
        if(!id){
          const config=await settings();
          for(let i=0;i<5&&!id;i++){
            const candidate=createRoom({id:randomUUID(),code:randomCode(),participant:code,menus:menusFor(config.firstMenu,config.postMenu),script,at:new Date().toISOString()});
            if(await store.create(candidate,code))id=candidate.id;
            else id=await store.byCode(code);
          }
          if(!id)throw new ChatError('대화를 준비하지 못했습니다. 다시 선택해 주세요.',503);
        }
        if(!id)throw new ChatError('참여 코드를 확인해 주세요.',404);
        const actor={role:'participant',id,exp:Date.now()+86400000};
        const room=await currentRoom(id);if(!room||room.mode==='ended'||room.archivedAt)throw new ChatError('종료되었거나 초기화된 대화입니다.',409);
        let saved=room;
        for(let i=0;i<8;i++){
          const current=await currentRoom(id);
          if(!current||current.mode==='ended'||current.archivedAt)throw new ChatError('완료되었거나 초기화된 대화입니다.',409);
          if(current.started){saved=current;break;}
          saved=applyCommand(current,{type:'start',requestId:randomUUID()},actor);
          if(await store.compareAndSet(id,current.revision,saved))break;
          if(i===7)throw new ChatError('다시 시도해 주세요.',409);
        }
        setCookie('participant',sign(actor,secret));send(200,{room:publicRoom(saved)});return;
      }
      const actor=auth(isAdmin?'admin':'participant');
      if(action==='admin-settings'){
        if(req.method==='GET'){send(200,{settings:await settings()});return;}
        const clean=v=>typeof v==='string'?v.trim():'';
        const firstMenu=clean(body.firstMenu)||FIRST_COFFEE_NAME,postMenu=clean(body.postMenu);
        if(firstMenu.length>160||postMenu.length>160)throw new ChatError('메뉴 이름은 160자 이내로 입력해 주세요.');
        await store.saveSettings({firstMenu,postMenu});send(200,{settings:{firstMenu,postMenu}});return;
      }
      if(action==='leave'&&req.method==='POST'){setCookie('participant','',0);send(200,{ok:true});return;}
      if(action==='admin-logout'&&req.method==='POST'){setCookie('admin','',0);send(200,{ok:true});return;}
      if(action==='admin-list'&&req.method==='GET') {
        const rooms=(await store.list({archived:url.searchParams.get('archived')==='1'})).filter(s=>!s.isTest).sort((a,b)=>Number(!!a.isTest)-Number(!!b.isTest)||b.createdAt.localeCompare(a.createdAt));
        send(200,{rooms:rooms.slice(0,200).map(s=>({id:s.id,code:s.participantCode||s.code,participant:s.participant,isTest:!!s.isTest,archivedAt:s.archivedAt||null,stage:s.stage,stageLabel:s.script.stages[s.stage],mode:s.mode,started:s.started,updatedAt:s.updatedAt,createdAt:s.createdAt}))});return;
      }
      if(action==='admin-purge-tests'&&req.method==='POST'){send(200,{deleted:await store.purgeTestRooms()});return;}
      if(action==='admin-create')throw new ChatError('참여코드를 선택하면 대화가 자동으로 시작됩니다.',410);
      const id=isAdmin?(body.id||url.searchParams.get('id')):actor.id;
      if(!uuid(id))throw new ChatError('대화방을 찾을 수 없습니다.',404);
      const room=action==='admin-export'?await store.get(id):await currentRoom(id);if(!room||room.isTest)throw new ChatError('대화방을 찾을 수 없습니다.',404);
      if(action==='admin-reset'&&req.method==='POST'){
        if(!uuid(body.requestId)||!Number.isInteger(body.revision))throw new ChatError('잘못된 요청입니다.');
        const archived=archiveRoom(room,body,actor);
        if(archived!==room&&!await store.archive(id,room.revision,archived))throw new ChatError('새로운 대화 내용이 있습니다. 확인 후 다시 눌러 주세요.',409);
        send(200,{ok:true,code:room.participantCode||room.code});return;
      }
      if(!isAdmin&&room.archivedAt)throw new ChatError('초기화된 대화입니다. 참여 코드를 다시 선택해 주세요.',404);
      if(req.method==='GET'&&['room','admin-room'].includes(action)) {
        send(200,url.searchParams.get('revision')===String(room.revision)?{unchanged:true}:{room:publicRoom(room,isAdmin,actor.id)});return;
      }
      if(req.method==='GET'&&action==='admin-export'){send(200,exportRoom(room));return;}
      if(req.method!=='POST'||!['command','admin-command'].includes(action))throw new ChatError('찾을 수 없는 요청입니다.',404);
      if(!uuid(body.requestId)||(!isAdmin&&!['message','cooling','help'].includes(body.type))||body.type==='start')throw new ChatError('잘못된 동작입니다.');
      if(isAdmin&&body.type!=='end')throw new ChatError('관리자 대화 개입은 지원하지 않습니다.',403);
      if(!await store.rate('command:'+actor.id,90))throw new ChatError('잠시 후 다시 보내 주세요.',429);
      let classification,classified=false;
      for(let i=0;i<8;i++) {
        const current=await currentRoom(id);
        if(!current)throw new ChatError('대화방을 찾을 수 없습니다.',404);
        const validated=applyCommand(current,body,actor);
        if(validated===current){send(200,{room:publicRoom(current,isAdmin,actor.id)});return;}
        if(!classified&&needsClassification(current,body)){
          classified=true;
          const text=body.text.trim();
          const allowed=!classifier.enabled||await store.rate('classifier:'+actor.id,30)&&await store.rate('classifier-global',100);
          classification=allowed?await classifier.classify(text):classifierFallback(text,'rate-limit');
        }
        const next=classification?applyCommand(current,body,actor,undefined,{classification}):validated;
        if(next===current||await store.compareAndSet(id,current.revision,next)) {send(200,{room:publicRoom(next,isAdmin,actor.id)});return;}
      }
      throw new ChatError('대화가 갱신되었습니다. 다시 시도해 주세요.',409);
    } catch(error) {
      send(error instanceof ChatError?error.status:error instanceof SyntaxError?400:503,{error:error instanceof ChatError?error.message:error instanceof SyntaxError?'잘못된 요청입니다.':'연결하지 못했습니다. 입력 내용은 유지됩니다. 잠시 후 다시 시도해 주세요.'});
    }
  };
}
let handler;
export default async function chatHandler(req,res) {
  if(!handler){const script=JSON.parse(await readFile(new URL('../data/chat-script.json',import.meta.url),'utf8'));handler=createChatHandler({script});}
  return handler(req,res);
}
