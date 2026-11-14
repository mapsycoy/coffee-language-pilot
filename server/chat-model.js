import { randomUUID } from 'node:crypto';

export class ChatError extends Error {
  constructor(message,status=400) { super(message); this.status=status; }
}
const fail=(condition,message,status=400)=>{if(condition)throw new ChatError(message,status);};
export function createRoom({id,code,participant,menus,script,at}) {
  return {schema:3,id,code,participant,menus,scriptVersion:script.version,script:structuredClone(script),
    revision:0,started:false,stage:'pre',mode:'bot',owner:null,pendingReply:false,branch:null,
    createdAt:at,updatedAt:at,endedAt:null,messages:[],events:[],requests:[]};
}
function append(s,author,text,at,extra={}) {
  s.messages.push({id:randomUUID(),sequence:s.messages.length+1,author,text,at,stage:s.stage,...extra});
}
function bot(s,key,at){append(s,'script',s.script[key],at,{scriptKey:key});}
function menu(s,index,at){append(s,'script','',at,{kind:'menu',menu:structuredClone(s.menus[index])});}
function advance(s,at) {
  s.pendingReply=false;
  if(s.stage==='pre') {s.stage='first';bot(s,'firstGuide',at);bot(s,'first',at);}
  else if(s.stage==='first') {s.stage='branch';s.mode='waiting';}
  else if(s.stage==='branch') {s.stage='cooled';bot(s,'cooledGuide',at);bot(s,'cooled',at);}
  else if(s.stage==='cooled') {bot(s,'explanation',at);s.stage='post';bot(s,'post',at);menu(s,1,at);}
  else if(s.stage==='post') {s.stage='complete';s.mode='ended';s.endedAt=at;bot(s,'complete',at);}
}
export function applyCommand(current,command,actor,at=new Date().toISOString()) {
  if(current.requests.includes(command.requestId))return current;
  const s=structuredClone(current), {type}=command;
  fail(s.mode==='ended','종료된 대화입니다.',409);
  fail(s.messages.length>=500 || s.events.length>=1000,'대화 기록 한도에 도달했습니다. 자료를 내려받고 새 대화를 시작해 주세요.',409);
  if(actor.role==='admin' && type!=='start')fail(command.revision!==s.revision,'새로운 대화 내용이 있습니다. 확인 후 다시 눌러 주세요.',409);
  if(type==='start') {
    fail(actor.role!=='participant','접근할 수 없습니다.',403);
    if(s.started)return current;
    s.started=true;
    append(s,'script',s.script.greeting.replace('{participant}',s.participant),at,{scriptKey:'greeting'});
    menu(s,0,at);bot(s,'pre',at);
  } else {
    fail(!s.started,'참여자가 아직 입장하지 않았습니다.',409);
    if(type==='message') {
      const text=typeof command.text==='string'?command.text.trim():'';
      fail(!text || text.length>2000,'메시지를 1~2,000자로 입력해 주세요.');
      if(actor.role==='participant') {
        fail(command.stage!==s.stage,'다음 질문이 도착했습니다. 내용을 확인한 뒤 보내 주세요.',409);
        append(s,'participant',text,at);
        s.pendingReply=true;
        if(s.mode==='bot')advance(s,at);
      } else {
        fail(s.mode!=='manual' || s.owner!==actor.id,'먼저 개입하기를 눌러 주세요.',409);
        fail(!Object.hasOwn(s.script.branches,command.branch),'안내 종류를 선택해 주세요.');
        s.branch=command.branch;
        append(s,'admin',text,at,{branch:command.branch,operatorId:actor.id});
      }
    } else {
      fail(actor.role!=='admin','접근할 수 없습니다.',403);
      if(type==='takeover') {
        fail(s.mode==='manual' && s.owner!==actor.id && command.force!==true,'다른 관리자가 개입 중입니다.',409);
        s.mode='manual';s.owner=actor.id;
      } else if(type==='resume') {
        fail(s.mode!=='manual' || s.owner!==actor.id,'개입 중인 관리자만 넘길 수 있습니다.',409);
        if(s.stage==='branch')fail(!s.messages.some(m=>m.stage==='branch'&&m.author==='admin'),'이 구간의 안내를 먼저 보내 주세요.',409);
        s.mode='bot';s.owner=null;
        if(s.stage==='branch' || (s.pendingReply && command.advance!==false))advance(s,at);
        else s.pendingReply=false;
      } else if(type==='end') {
        fail(s.mode==='manual'&&s.owner!==actor.id,'다른 관리자가 개입 중입니다.',409);
        s.stage='complete';s.mode='ended';s.owner=null;s.endedAt=at;
        bot(s,'complete',at);
      } else throw new ChatError('지원하지 않는 동작입니다.');
    }
  }
  s.events.push({id:command.requestId,type,actor:actor.role,operatorId:actor.role==='admin'?actor.id:undefined,
    at,fromStage:current.stage,toStage:s.stage,fromMode:current.mode,toMode:s.mode,
    branch:type==='message'&&actor.role==='admin'?command.branch:undefined,
    force:type==='takeover'?command.force===true:undefined,
    advance:type==='resume'?command.advance!==false:undefined});
  s.requests.push(command.requestId);s.revision++;s.updatedAt=at;
  return s;
}
export function publicRoom(s,admin=false,operatorId=null) {
  if(admin)return {id:s.id,code:s.participantCode||s.code,participant:s.participant,menus:s.menus,revision:s.revision,started:s.started,
    stage:s.stage,mode:s.mode,pendingReply:s.pendingReply,branch:s.branch,createdAt:s.createdAt,updatedAt:s.updatedAt,
    endedAt:s.endedAt,messages:s.messages,canControl:s.mode!=='manual'||s.owner===operatorId,
    stages:s.script.stages,branches:s.script.branches};
  return {id:s.id,participant:s.participant,revision:s.revision,stage:s.stage,ended:s.mode==='ended',
    waiting:s.mode==='waiting',messages:s.messages.map(m=>({id:m.id,sequence:m.sequence,
      side:m.author==='participant'?'participant':'barista',text:m.text,at:m.at,kind:m.kind,menu:m.menu}))};
}
export function exportRoom(s) {
  return {schema:s.schema,id:s.id,participantCode:s.participantCode,participant:s.participant,menus:s.menus,scriptVersion:s.scriptVersion,
    script:s.script,createdAt:s.createdAt,endedAt:s.endedAt,stage:s.stage,messages:s.messages,events:s.events};
}
