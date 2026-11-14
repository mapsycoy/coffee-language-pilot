const randomUUID=()=>globalThis.crypto.randomUUID();
import { BRANCH_RULES, branchResponse } from './branch-rules.js';
import { DIALOGUE_SUPPORT, supportedBranch, followUpBridge, reflectStage, predictionPrompt, predictionBridge, tastingPrompt, tastingReflection, expressionDetail } from './dialogue-support.js';
import { helpChoices, observationPrompt } from './elicitation.js';
import { coffeeGuidanceFor } from './coffee-guidance.js';
import { explainCooling } from './cooling-explanation.js';
import { coolingMentions } from './cooling-language.js';
import { tastingEvidence, wheelFocus } from './wheel-guidance.js';
import {classificationFor,needsClassification} from './classifier-result.js';

export class ChatError extends Error {
  constructor(message,status=400) { super(message); this.status=status; }
}
const fail=(condition,message,status=400)=>{if(condition)throw new ChatError(message,status);};
export function createRoom({id,code,participant,menus,script,at,isTest=false}) {
  const dialogueSupport=structuredClone(DIALOGUE_SUPPORT),coffeeGuidance=coffeeGuidanceFor(menus[0]);
  if(coffeeGuidance)dialogueSupport.coffeeGuidance=coffeeGuidance;
  return {schema:23,id,code,participant,isTest,menus:structuredClone(menus),scriptVersion:script.version,script:structuredClone(script),dialogueSupport,
    branchRules:structuredClone(BRANCH_RULES),branchDecision:null,skippedStages:[],
    revision:0,started:false,stage:'pre',mode:'bot',
    createdAt:at,updatedAt:at,endedAt:null,messages:[],events:[],requests:[]};
}
function append(s,author,text,at,extra={}) {
  const message={id:randomUUID(),sequence:s.messages.length+1,author,text,at,stage:s.stage,...extra};
  s.messages.push(message);return message;
}
function bot(s,key,at){append(s,'script',s.script[key],at,{scriptKey:key});}
function menu(s,index,at){append(s,'script','',at,{kind:'menu',menu:structuredClone(s.menus[index])});}
function finish(s,at){s.stage='complete';s.mode='ended';s.endedAt=at;bot(s,'complete',at);}
const hasElicitation=s=>s.schema>=12&&!!s.dialogueSupport?.elicitation;
const elicitationPhase=stage=>/^(pre|branch|cooled)(?:_detail|_observe|_help)?$/.exec(stage)?.[1];
function progressFor(s,phase){s.elicitationProgress??={};return s.elicitationProgress[phase]??={round:0,helpOffered:false};}
function queueElicitation(s,phase,source,prompt,at){
  const progress=progressFor(s,phase);progress.round++;
  s.stage=`${phase}_${progress.round===1?'detail':'observe'}`;
  prompt.responseContext={...prompt.responseContext,elicitationRound:progress.round};
  if(prompt.responseContext.promptOrigin==='current')prompt.responseContext.promptSourceMessageId=source.id;
  if(prompt.responseContext.coffeePromptOrigin==='current')prompt.responseContext.coffeePromptSourceMessageId=source.id;
  const message=append(s,'script',prompt.text,at,{scriptKey:`${phase}${progress.round===1?'Detail':'Observe'}`,sourceMessageId:source.id,sources:prompt.sources,responseContext:prompt.responseContext,supportVersion:s.dialogueSupport.version});
  progress.lastFocus=prompt.responseContext.observationFocus;progress.lastMethod=prompt.responseContext.elicitationMethod||'question';progress.promptId=message.id;
}
function maybeElicit(s,phase,source,at,history,{questionAlreadySent=false}={}){
  const support=s.dialogueSupport,policy=support.elicitation,progress=progressFor(s,phase);
  if(progress.round>=policy.maxPrompts)return false;
  const {context}=expressionDetail(source.text,s.branchRules,support.prediction);
  const includeInformation=!support.literalBranch&&s.branchDecision?.group==='poor'&&!(phase==='cooled'&&support.coolingExplanation);
  if(context.intent==='skip')return false;
  if(phase==='branch'&&context.intent!=='clarify'&&tastingEvidence(source.text,support).sufficient)return false;
  if(phase==='cooled'&&support.coolingExplanation?.language&&!['uncertain','clarify'].includes(context.intent)){
    const reported=coolingMentions(source.text,support.coolingExplanation.language);
    const conflict=reported.some(c=>c.state==='more'&&reported.some(o=>o.channel===c.channel&&o.label===c.label&&o.state==='less'));
    if(conflict){
      queueElicitation(s,phase,source,{text:'한 모금 더 마시고, 지금 가장 뚜렷한 느낌을 이야기해 주세요.',responseContext:{type:'sensory-observation',phase,elicitationMethod:'observe',observationFocus:'conflicting-change',promptOrigin:'current',promptTargets:[]}},at);
      return true;
    }
    const specific=reported.some(c=>!['negated','past','uncertain','conflict'].includes(c.state)&&
      (c.rank===2&&c.channel!=='taste'||c.rank>=1&&c.channel==='aroma'&&['more','less','appeared','gone','unchanged','lingering'].includes(c.state)));
    if(specific)return false;
  }
  if(phase==='cooled'&&support.coolingExplanation&&context.intent==='clarify'){
    // advance() has just rephrased the temperature explanation. Continue with
    // observation, rather than re-explaining the original first-taste branch.
    const prompt=observationPrompt({source,phase,round:progress.round+1,context,support,history,lastFocus:progress.lastFocus,acknowledge:false});
    queueElicitation(s,phase,source,prompt,at);return true;
  }
  if(context.intent==='uncertain'&&policy.mode!=='direct'){
    if(progress.helpOffered)return false;
    progress.helpOffered=true;s.stage=`${phase}_help`;
    s.elicitationHelp={phase,sourceMessageId:source.id,choices:helpChoices(policy,phase)};
    if(!questionAlreadySent)append(s,'script',policy.helpQuestion,at,{scriptKey:'helpChoice',sourceMessageId:source.id,responseContext:{...context,type:'help-choice',phase},supportVersion:support.version});
    return true;
  }
  if(context.intent==='uncertain'&&policy.mode==='direct'){
    const prompt=observationPrompt({source,phase,round:progress.round+1,context,support,history,lastFocus:progress.lastFocus,includeInformation});
    queueElicitation(s,phase,source,prompt,at);return true;
  }
  const existing=phase==='pre'?predictionPrompt(source.text,s.branchRules,support,history):tastingPrompt(source.text,phase,s.branchDecision,s.branchRules,support,history);
  if(!existing)return false;
  const prompt=(phase==='pre'&&progress.round===0)||context.intent==='clarify'?existing:observationPrompt({source,phase,round:progress.round+1,context,support,history,lastFocus:progress.lastFocus,includeInformation});
  queueElicitation(s,phase,source,prompt,at);return true;
}
function guide(s,source,at){
  const decision={...classificationFor(source.text,source.classification,s.branchRules),sourceMessageId:source.id};
  s.branchDecision=decision;
  const history=s.messages.filter(m=>m.id!==source.id).toReversed();
  let ending,observation,needsHelp=false;
  if(hasElicitation(s)&&!s.dialogueSupport.literalBranch){
    const support=s.dialogueSupport,{context}=expressionDetail(source.text,s.branchRules,support.prediction);
    needsHelp=context.intent==='uncertain'&&support.elicitation.mode!=='direct';
    if(needsHelp)ending=support.elicitation.helpQuestion;
    else if(support.wheelGuidance?.familyFirst||context.intent!=='clarify'&&tastingPrompt(source.text,'branch',decision,s.branchRules,support,history)){
      observation=observationPrompt({source,phase:'branch',round:1,context,support,history,acknowledge:false,
        ...(support.wheelGuidance?.familyFirst?{wheelCategory:context.negative.length&&!context.positive.length?null:decision.category}:{})});ending=observation.text;
    }
  }
  const reply=s.dialogueSupport?supportedBranch(source.text,decision,s.branchRules,s.dialogueSupport,history,ending):{text:branchResponse(decision,s.branchRules)};
  if(observation){
    reply.responseContext={...observation.responseContext,...reply.responseContext};
  }
  if(reply.responseContext?.promptOrigin==='current')reply.responseContext.promptSourceMessageId=source.id;
  if(reply.responseContext?.coffeePromptOrigin==='current')reply.responseContext.coffeePromptSourceMessageId=source.id;
  const message=append(s,'script',reply.text,at,{scriptKey:'branch',branchDecision:decision,sources:reply.sources,responseContext:reply.responseContext,supportVersion:s.dialogueSupport?.version});
  if(observation){const progress=progressFor(s,'branch');progress.round=1;progress.lastFocus=observation.responseContext.observationFocus;progress.lastMethod='observe';progress.promptId=message.id;}
  if(s.dialogueSupport?.literalBranch){const progress=progressFor(s,'branch');progress.round=1;progress.lastFocus=`${decision.category||'generic'}-aroma`;progress.lastMethod='protocol';progress.promptId=message.id;}
  if(needsHelp)maybeElicit(s,'branch',source,at,history,{questionAlreadySent:true});
}
// A generic question is not a family explanation. Complete that missing guide
// before testing whether the reply is detailed enough to move on. Preserve the
// first unprompted Poor/Super score; prompted words are not a fresh test score.
function completeFamilyGuide(s,source,at,history){
  const support=s.dialogueSupport,policy=support?.literalBranch?.followUpFamily;
  if(!policy||!s.branchDecision)return false;
  const {context}=expressionDetail(source.text,s.branchRules,support.prediction);
  if(['skip','clarify'].includes(context.intent))return false;
  const observed=classificationFor(source.text,source.classification,s.branchRules);
  const focus=wheelFocus(source.text,support,[]);
  const category=observed.classifier?.status==='applied'?observed.category:context.negative.length?focus.category:observed.category;
  if(!category||!observed.categories.includes(category))return false;
  const given=s.messages.filter(m=>m.author==='script'&&m.responseContext?.protocolVerbatim&&m.responseContext.guidanceCategory&&
    /^branch(?:_detail|_observe)?$/.test(m.stage));
  if(given.some(m=>m.responseContext.guidanceCategory===category)||given.length>=policy.maxFamilyGuides)return false;
  if(given.length&&context.intent!=='uncertain'&&tastingEvidence(source.text,support).sufficient)return false;
  const decision={...observed,category,group:s.branchDecision.group,sourceMessageId:source.id,
    observedGroup:observed.group,initialSourceMessageId:s.branchDecision.sourceMessageId};
  const reply=supportedBranch(source.text,decision,s.branchRules,support,history);
  const progress=progressFor(s,'branch');progress.round++;
  s.stage='branch_observe';
  const message=append(s,'script',reply.text,at,{scriptKey:'branchFamily',sourceMessageId:source.id,
    guidanceDecision:decision,sources:reply.sources,supportVersion:support.version,
    responseContext:{...reply.responseContext,phase:'branch',elicitationRound:progress.round,
      initialGroup:s.branchDecision.group,observedGroup:observed.group,completionPolicy:policy.version,
      promptSourceMessageId:source.id}});
  progress.lastFocus=`${category}-aroma`;progress.lastMethod='protocol';progress.promptId=message.id;
  return true;
}
function advance(s,at,source,{skipElicitation=false}={}) {
  const history=s.messages.filter(m=>m.id!==source.id).toReversed();
  const phase=elicitationPhase(s.stage),elicitation=hasElicitation(s);
  if(phase==='branch'&&!skipElicitation&&completeFamilyGuide(s,source,at,history))return;
  if(phase==='cooled'&&s.dialogueSupport?.coolingExplanation){
    const {context}=expressionDetail(source.text,s.branchRules,s.dialogueSupport.prediction);
    if(!history.some(m=>m.scriptKey==='coolingExplanation')||context.intent==='clarify'){
      const reply=explainCooling({source,decision:s.branchDecision,support:s.dialogueSupport,history,context});
      if(reply)append(s,'script',reply.text,at,{scriptKey:'coolingExplanation',sourceMessageId:source.id,sources:reply.sources,responseContext:reply.responseContext,supportVersion:s.dialogueSupport.version});
    }
  }
  if(elicitation&&phase&&!skipElicitation&&maybeElicit(s,phase,source,at,history))return;
  if(!elicitation&&['branch','cooled'].includes(s.stage)&&s.dialogueSupport?.tasting){
    const prompt=tastingPrompt(source.text,s.stage,s.branchDecision,s.branchRules,s.dialogueSupport,history);
    if(prompt){
      const phase=s.stage;s.stage=`${phase}_detail`;
      if(prompt.responseContext.promptOrigin==='current')prompt.responseContext.promptSourceMessageId=source.id;
      append(s,'script',prompt.text,at,{scriptKey:`${phase}Detail`,sourceMessageId:source.id,sources:prompt.sources,responseContext:prompt.responseContext,supportVersion:s.dialogueSupport.version});
      return;
    }
  }
  if(phase==='pre') {
    const prompt=!elicitation&&s.stage==='pre'&&s.dialogueSupport?.prediction?predictionPrompt(source.text,s.branchRules,s.dialogueSupport,history):null;
    if(prompt){
      s.stage='pre_detail';
      if(prompt.responseContext.promptOrigin==='current')prompt.responseContext.promptSourceMessageId=source.id;
      append(s,'script',prompt.text,at,{scriptKey:'preDetail',sourceMessageId:source.id,responseContext:prompt.responseContext,supportVersion:s.dialogueSupport.version});
      return;
    }
    s.stage='first';
    if(s.dialogueSupport)append(s,'script',`${s.dialogueSupport.prediction?predictionBridge(source.text,s.branchRules,s.dialogueSupport,history):reflectStage(source.text,'prediction')}\n\n${s.script.firstGuide}`,at,{scriptKey:'firstGuide',sourceMessageId:source.id});
    else bot(s,'firstGuide',at);
    bot(s,'first',at);
  }
  else if(s.stage==='first') {
    s.stage='branch';guide(s,source,at);
  }
  else if(phase==='branch') {
    const waitForCooling=s.schema>=11&&!!s.script.coolingCheck;
    s.stage=waitForCooling?'cooling':'cooled';
    if(waitForCooling)s.cooling={askedAt:at,waited:false,confirmedAt:null};
    if(s.dialogueSupport){
      const initial=s.messages.find(m=>m.id===s.branchDecision?.sourceMessageId)?.text||'';
      const reply=followUpBridge(source.text,initial,s.branchDecision,s.branchRules,s.dialogueSupport,history,waitForCooling?s.script.coolingGuide:undefined);
      append(s,'script',reply.text,at,{scriptKey:'cooledGuide',sourceMessageId:source.id,sources:reply.sources,responseContext:reply.responseContext,supportVersion:s.dialogueSupport.version});
    }else bot(s,waitForCooling?'coolingGuide':'cooledGuide',at);
    bot(s,waitForCooling?'coolingCheck':'cooled',at);
  }
  else if(phase==='cooled') {
    if(!s.dialogueSupport?.coolingExplanation){
      if(s.dialogueSupport)append(s,'script',`${s.dialogueSupport.tasting?tastingReflection(source.text,s.branchRules,s.dialogueSupport,history):reflectStage(source.text)}\n\n${s.script.explanation}`,at,{scriptKey:'explanation',sourceMessageId:source.id});
      else bot(s,'explanation',at);
    }
    if(s.menus[1]?.name?.trim()){s.stage='post';bot(s,'post',at);menu(s,1,at);}
    else{s.skippedStages.push({stage:'post',reason:'menu-not-configured',at});finish(s,at);}
  }
  else if(s.stage==='post')finish(s,at);
}

// Preserve old messages and finished records; release active rooms from the removed manual controls.
export function upgradeRoom(current,at=new Date().toISOString()) {
  if(current.schema>=4||current.mode==='ended'||current.archivedAt)return current;
  const s=structuredClone(current),pending=s.pendingReply;
  s.schema=4;s.branchRules=structuredClone(BRANCH_RULES);s.branchDecision=null;s.skippedStages=[];
  s.mode='bot';delete s.owner;delete s.pendingReply;delete s.branch;
  if(s.started&&s.stage==='branch'&&!s.messages.some(m=>m.stage==='branch'&&m.author==='admin')){
    const source=s.messages.findLast(m=>m.author==='participant'&&m.stage==='first');
    if(source)guide(s,source,at);
  }else if(s.started&&pending&&s.stage!=='branch'){
    const source=s.messages.findLast(m=>m.author==='participant'&&m.stage===s.stage);
    if(source)advance(s,at,source);
  }
  s.events.push({id:randomUUID(),type:'automatic-branch-enabled',actor:'system',at,fromStage:current.stage,toStage:s.stage,fromMode:current.mode,toMode:s.mode,branchDecision:s.branchDecision});
  s.revision++;s.updatedAt=at;return s;
}

export function applyCommand(current,command,actor,at=new Date().toISOString(),{classification}={}) {
  const {type}=command;
  fail(!!current.archivedAt,'초기화된 대화입니다. 참여 코드를 다시 선택해 주세요.',404);
  fail(actor.role==='admin'&&type!=='end','관리자 대화 개입은 지원하지 않습니다.',403);
  fail(actor.role==='participant'&&!['start','message','cooling','help'].includes(type),'접근할 수 없습니다.',403);
  if(current.requests.includes(command.requestId))return current;
  const s=structuredClone(current);
  fail(s.mode==='ended','종료된 대화입니다.',409);
  fail(s.messages.length>=500||s.events.length>=1000,'대화 기록 한도에 도달했습니다. 자료를 내려받고 새 대화를 시작해 주세요.',409);
  if(actor.role==='admin')fail(command.revision!==s.revision,'새로운 대화 내용이 있습니다. 확인 후 다시 눌러 주세요.',409);
  let decision;
  if(type==='start') {
    if(s.started)return current;
    s.started=true;
    append(s,'script',s.script.greeting.replace('{participant}',s.participant),at,{scriptKey:'greeting'});
    menu(s,0,at);bot(s,'pre',at);
  }else{
    fail(!s.started,'참여자가 아직 입장하지 않았습니다.',409);
    if(type==='message'){
      fail(s.stage==='cooling','커피가 식었는지 예 또는 아직이요로 선택해 주세요.',409);
      fail(!!s.elicitationHelp,'필요한 도움을 선택해 주세요.',409);
      const text=typeof command.text==='string'?command.text.trim():'';
      fail(!text||text.length>2000,'메시지를 1~2,000자로 입력해 주세요.');
      fail(command.stage!==s.stage,'다음 질문이 도착했습니다. 내용을 확인한 뒤 보내 주세요.',409);
      const progress=s.elicitationProgress?.[elicitationPhase(s.stage)];
      const source=append(s,'participant',text,at,progress?.round?{elicitationRound:progress.round,elicitationMethod:progress.lastMethod,elicitationPromptId:progress.promptId}:{});
      // The separate trusted argument is never taken from a participant command.
      if(needsClassification(s,command)&&classification?.sourceText===text)source.classification=structuredClone(classification);
      advance(s,at,source);
      if(s.branchDecision?.sourceMessageId===source.id)decision=s.branchDecision;
    }else if(type==='help'){
      const help=s.elicitationHelp;
      fail(!hasElicitation(s)||!help||s.stage!==`${help.phase}_help`||command.stage!==s.stage,'현재는 도움을 선택하는 단계가 아닙니다.',409);
      const selected=help.choices.find(c=>c.id===command.choice);
      fail(!selected,'화면에 있는 도움을 선택해 주세요.');
      const selection=append(s,'participant',selected.label,at,{kind:'help-choice',helpChoice:selected.id,sourceMessageId:help.sourceMessageId});
      delete s.elicitationHelp;
      if(selected.id==='skip')advance(s,at,selection,{skipElicitation:true});
      else{
        const source=s.messages.find(m=>m.id===help.sourceMessageId),progress=progressFor(s,help.phase);
        const context=expressionDetail(source.text,s.branchRules,s.dialogueSupport.prediction).context;
        const prompt=observationPrompt({source,phase:help.phase,round:progress.round+1,context,support:s.dialogueSupport,history:s.messages.filter(m=>m.id!==source.id).toReversed(),choice:selected.id,lastFocus:progress.lastFocus});
        queueElicitation(s,help.phase,source,prompt,at);
      }
    }else if(type==='cooling'){
      fail(s.stage!=='cooling'||command.stage!==s.stage,'현재는 커피가 식었는지 확인하는 단계가 아닙니다.',409);
      fail(typeof command.ready!=='boolean','예 또는 아직이요를 선택해 주세요.');
      // Repeated "not yet" clicks do not create duplicate waiting messages.
      if(!command.ready&&s.cooling.waited)return current;
      append(s,'participant',command.ready?'예':'아직이요',at,{kind:'cooling-choice',ready:command.ready});
      if(command.ready){
        s.cooling.confirmedAt=at;s.stage='cooled';
        bot(s,'cooledTaste',at);bot(s,'cooled',at);
      }else{
        s.cooling.waited=true;s.cooling.waitedAt=at;bot(s,'coolingWait',at);
      }
    }else if(type==='end')finish(s,at);
    else throw new ChatError('지원하지 않는 동작입니다.');
  }
  s.events.push({id:command.requestId,type,actor:actor.role,operatorId:actor.role==='admin'?actor.id:undefined,
    at,fromStage:current.stage,toStage:s.stage,fromMode:current.mode,toMode:s.mode,branchDecision:decision,...(type==='cooling'?{ready:command.ready}:type==='help'?{helpChoice:command.choice}:{})});
  s.requests.push(command.requestId);s.revision++;s.updatedAt=at;
  return s;
}
export function archiveRoom(current,{requestId,revision},actor,at=new Date().toISOString()){
  fail(actor.role!=='admin','접근할 수 없습니다.',403);
  if(current.archivedAt)return current;
  fail(revision!==current.revision,'새로운 대화 내용이 있습니다. 확인 후 다시 눌러 주세요.',409);
  const s=structuredClone(current);
  s.archivedAt=at;s.resetBy=actor.id;s.resetRequestId=requestId;s.updatedAt=at;s.revision++;
  s.events.push({id:requestId,type:'reset',actor:'admin',operatorId:actor.id,at,fromStage:s.stage,toStage:s.stage,fromMode:s.mode,toMode:s.mode});
  return s;
}
export function publicRoom(s,admin=false) {
  if(admin)return {id:s.id,code:s.participantCode||s.code,participant:s.participant,isTest:!!s.isTest,archivedAt:s.archivedAt||null,menus:s.menus,revision:s.revision,started:s.started,
    stage:s.stage,mode:s.mode,branchDecision:s.branchDecision,createdAt:s.createdAt,updatedAt:s.updatedAt,
    endedAt:s.endedAt,messages:s.messages,stages:s.script.stages};
  return {id:s.id,participant:s.participant,isTest:!!s.isTest,revision:s.revision,stage:s.stage,ended:s.mode==='ended',cooling:s.stage==='cooling'?{waited:s.cooling.waited}:undefined,help:!s.endedAt&&s.elicitationHelp?{choices:s.elicitationHelp.choices}:undefined,
    messages:s.messages.map(m=>({id:m.id,sequence:m.sequence,
      side:m.author==='participant'?'participant':'barista',text:m.text,at:m.at,kind:m.kind,menu:m.menu,sources:m.sources}))};
}
export function exportRoom(s) {
  return {schema:s.schema,id:s.id,participantCode:s.participantCode,participant:s.participant,isTest:!!s.isTest,archivedAt:s.archivedAt||null,menus:s.menus,scriptVersion:s.scriptVersion,
    script:s.script,branchRules:s.branchRules,dialogueSupport:s.dialogueSupport,cooling:s.cooling,elicitationProgress:s.elicitationProgress,elicitationHelp:s.elicitationHelp,skippedStages:s.skippedStages||[],createdAt:s.createdAt,endedAt:s.endedAt,stage:s.stage,messages:s.messages,events:s.events};
}
