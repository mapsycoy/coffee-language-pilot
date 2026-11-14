import { createFlavorWheel } from './flavor-wheel.js';
import { createVoiceOrb } from './voice-orb.js';
import { loadWheelView, saveWheelView } from './wheel-view.js';
import { pageMarkup, homeMarkup, wheelFrameMarkup, participantMarkup, backLinkMarkup, sourceLinksMarkup } from './screen-markup.js';
import { enterParticipant } from './participant-entry.js';
import { FIRST_COFFEE_NAME, coffeeMenuMarkup } from './coffee-menu.js';
import { conversationCsv } from './chat-export.js';
import { createTestChat } from './test-chat.js';
import { presentReply, needsOpening, presentOpening, readingDelayMs } from './reply-transition.js';
const $=(s,r=document)=>r.querySelector(s);
const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const admin=/^\/admin\/?$/.test(location.pathname),orb=createVoiceOrb();
let room=null,rooms=[],loggedIn=false,generation=0,busy=false,ready=null,wheel=null,pollTimer,orbTimer,listKey='',pending=null;
let showArchived=false,testChat=null;
let replyPending=false,openingPending=false,orbMode='woz';
let viewStorage;try{viewStorage=sessionStorage;}catch{}
const wheelState=loadWheelView(viewStorage);
function notice(message){$('#notice').textContent=message;}
async function api(action,body){
  const r=await fetch('/api/chat?action='+action,{method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(12000)});
  let data;try{data=await r.json();}catch{throw new Error('서버에 연결하지 못했습니다. 다시 시도해 주세요.');}
  if(!r.ok){const error=new Error(data.error||'다시 시도해 주세요.');error.status=r.status;throw error;}return data;
}
function page(content,cls=''){$('#app').innerHTML=pageMarkup(content,cls,admin);$('#app').dataset.view='';}
function setOrb(mode='woz'){orbMode=replyPending&&mode!=='speaking'?'processing':mode;orb.update($('.voice-orb'),document.hidden?'paused':orbMode,$('#message-input')?.value||'');}
function speak(message){clearTimeout(orbTimer);setOrb('speaking');orbTimer=setTimeout(()=>setOrb(room?.ended?'paused':$('#message-input')?.value?'listening':'woz'),readingDelayMs(message));}
function messagesMarkup(messages,forAdmin=false){return messages.map(m=>{
  const own=forAdmin?m.author==='participant':m.side==='participant';
  const label=forAdmin?(m.scriptKey==='branch'?'자동 분기':{script:'기본 대본',admin:'관리자',participant:'참여자'}[m.author]):own?'나':'바리스타';
  const decision=m.branchDecision,details=forAdmin&&decision?`<p class="branch-details">${decision.group==='super'?'Super':'Poor'} · ${e(decision.group==='super'?'왜·원리 안내':decision.category||m.responseContext?.type==='source-information'?'출처 기반 정보':'공통 질문')} · ${e(decision.category||'공통 감각 안내')}${decision.matches.length?' · '+e(decision.matches.map(m=>m.keyword).join(', ')):''}</p>`:'';
  return `<article class="message ${own?'from-participant':'from-barista'} ${m.kind==='menu'?'menu-message':''} ${(openingPending||replyPending)&&!forAdmin&&!own?'message-arriving':''}" data-message="${e(m.id)}"><span class="message-author">${label}${forAdmin?` · ${e(new Date(m.at).toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit',second:'2-digit'}))}`:''}</span>${m.kind==='menu'?coffeeMenuMarkup(m.menu,e):`<p class="bubble">${e(m.text)}</p>`}${sourceLinksMarkup(m.sources,e)}${details}</article>`;
}).join('');}
const messageScrollFrames=new WeakMap();
function scrollMessagesToEnd(log,animate=true){
  cancelAnimationFrame(messageScrollFrames.get(log));
  messageScrollFrames.delete(log);
  if(!animate||matchMedia('(prefers-reduced-motion: reduce)').matches){log.scrollTop=log.scrollHeight;return;}
  // Read the final height once per frame, including a same-turn completion note.
  messageScrollFrames.set(log,requestAnimationFrame(()=>{
    messageScrollFrames.delete(log);
    if(log.isConnected)log.scrollTo({top:log.scrollHeight,behavior:'smooth'});
  }));
}
function renderMessages(next,forAdmin=false){
  const log=$('#messages');if(!log)return;const hadMessages=!!$('[data-message]',log),nearEnd=log.scrollHeight-log.scrollTop-log.clientHeight<110;
  const ids=new Set(Array.from(log.children).map(n=>n.dataset.message)),fresh=next.messages.filter(m=>!ids.has(m.id));
  if(fresh.length){
    const typing=$('#chat-typing',log);
    // Replace the placeholder after inserting content, so the scroll height never briefly collapses.
    if(typing){typing.insertAdjacentHTML('beforebegin',messagesMarkup(fresh,forAdmin));if(fresh.some(m=>m.side==='barista'))typing.remove();}
    else log.insertAdjacentHTML('beforeend',messagesMarkup(fresh,forAdmin));
    if(nearEnd||fresh.some(m=>forAdmin?m.author==='admin':m.side==='participant'))scrollMessagesToEnd(log,hadMessages&&!forAdmin);
  }
  if(!forAdmin&&(hadMessages||openingPending)&&fresh.some(m=>m.side==='barista'))speak(fresh.findLast(m=>m.side==='barista'));
}
function showTyping(){
  const log=$('#messages');if(!log||$('#chat-typing',log))return;
  const nearEnd=log.scrollHeight-log.scrollTop-log.clientHeight<110;
  log.insertAdjacentHTML('beforeend','<div id="chat-typing" class="message from-barista typing-message" role="status" aria-label="바리스타가 입력 중입니다."><span class="message-author" aria-hidden="true">바리스타</span><div class="bubble" aria-hidden="true"><span class="typing-dots"><span></span><span></span><span></span></span></div></div>');
  clearTimeout(orbTimer);setOrb('processing');
  if(nearEnd)scrollMessagesToEnd(log);
}
function participantShell(){if(!$('#message-form'))page(participantMarkup(),'chat-page');setOrb();}
function updateParticipant(next){
  room=next;renderMessages(next);
  const cooling=next.stage==='cooling'&&!next.ended,help=!!next.help&&!next.ended,blocked=next.ended||busy||replyPending||openingPending;
  $('#message-form').hidden=cooling||help;$('#cooling-controls').hidden=!cooling;
  $('#message-input').disabled=blocked||cooling||help;$('.send-button').disabled=blocked||cooling||help;
  for(const button of $('#cooling-controls').querySelectorAll('button'))button.disabled=blocked||(button.dataset.ready==='false'&&!!next.cooling?.waited);
  const helpControls=$('#help-controls');helpControls.hidden=!help;
  if(help){
    const key=JSON.stringify(next.help.choices);
    if(helpControls.dataset.choices!==key){helpControls.innerHTML=next.help.choices.map(choice=>`<button type="button" class="${choice.id==='skip'?'text-button':'secondary-button'}" data-action="help" data-choice="${e(choice.id)}">${e(choice.label)}</button>`).join('');helpControls.dataset.choices=key;}
    for(const button of helpControls.querySelectorAll('button'))button.disabled=blocked;
  }
  $('.participant-chat').setAttribute('aria-busy',String(replyPending||openingPending));
  $('#chat-status').innerHTML=openingPending?'<span class="sr-only">대화를 시작하는 중</span>':replyPending?'<span class="sr-only">답변을 준비하는 중</span>':'';
  $('#message-input').placeholder=next.stage==='branch'?'떠오르는 느낌을 말해 주세요.':'느낀 맛을 이야기해 주세요.';
  if(next.ended){
    const log=$('#messages');
    if(!$('#chat-ended',log)){
      const nearEnd=log.scrollHeight-log.scrollTop-log.clientHeight<110;
      log.insertAdjacentHTML('beforeend','<p id="chat-ended" class="chat-end-note" data-message="conversation-ended">대화가 종료되었습니다.</p>');
      if(nearEnd)scrollMessagesToEnd(log);
    }
    if(orbMode!=='speaking')setOrb('paused');
  }
}
async function openParticipant(next){
  const ticket=generation;
  clearTimeout(orbTimer);participantShell();window.scrollTo(0,0);
  if(!needsOpening(next)){updateParticipant(next);startPolling();return;}
  openingPending=true;replyPending=false;
  $('#messages').replaceChildren();
  updateParticipant({...next,messages:[]});setOrb('processing');
  const isCurrent=()=>ticket===generation&&room?.id===next.id&&!!$('#message-form');
  const completed=await presentOpening({room:next,isCurrent,onWaiting:showTyping,onMessage:message=>updateParticipant({...room,messages:[...room.messages,message]})});
  if(!completed)return;
  openingPending=false;updateParticipant(next);startPolling();
}
function updateJoinButton(){
  const form=$('#join-form');if(!form)return;
  const select=$('#join-code',form);
  select.disabled=busy||ready===false||select.dataset.available!=='true';
  form.setAttribute('aria-busy',String(busy));
}
async function refreshJoinCodes(){
  const select=$('#join-code');if(!select)return;
  const ticket=generation;
  try{
    const data=await api('join-options');
    if(ticket!==generation||select!==$('#join-code'))return;
    const key=JSON.stringify(data.codes),value=select.value;
    if(select.dataset.codes!==key){
      select.innerHTML='<option value="" disabled>참여 코드를 선택하세요</option>'+data.codes.map(item=>`<option value="${e(item.code)}" ${item.ended?'disabled':''}>${e(item.code)}${item.isTest?' · 반복 테스트':item.ended?' · 완료':''}</option>`).join('');
      select.value=data.codes.some(item=>item.code===value&&!item.ended)?value:'';
      select.dataset.codes=key;
    }
    select.dataset.available=String(data.codes.some(item=>!item.ended));
    $('#join-help').textContent=select.dataset.available==='false'?'모든 참여 코드가 완료되었습니다.':'';
    $('#join-retry').hidden=true;
  }catch{
    if(ticket!==generation||select!==$('#join-code'))return;
    select.dataset.available='false';
    $('#join-help').textContent='참여 코드를 불러오지 못했습니다.';
    $('#join-retry').hidden=false;
  }
  updateJoinButton();
}
function joinPage(){
  room=null;replyPending=false;openingPending=false;
  page(`<div class="chat-heading">${backLinkMarkup()}</div><section class="join-panel"><h1>시음 대화</h1><form id="join-form"><label for="join-code">참여 코드</label><select id="join-code" name="code" aria-describedby="join-help" required disabled><option value="">참여 코드를 불러오는 중</option></select><p id="join-help" class="join-help" role="status"></p><button id="join-retry" class="text-button" type="button" data-action="retry-codes" hidden>다시 불러오기</button></form></section>`,'chat-page');
  void refreshJoinCodes();startPolling();
}
function home(){if(!$('.home-panel'))page(homeMarkup());if(ready===false)notice('채팅 서버를 준비 중입니다. 향미휠은 바로 살펴볼 수 있어요.');}
function loginPage(){page(`<section class="join-panel"><h1>관리자 로그인</h1><form id="login-form"><label for="admin-password">관리자 암호</label><input id="admin-password" name="password" type="password" autocomplete="current-password" required><button type="submit" class="primary-button" ${ready===false?'disabled':''}>로그인</button></form></section>`);if(ready===false)notice('채팅 저장소와 관리자 암호 설정이 필요합니다.');}
function dashboard(){page(`<div class="admin-layout"><aside class="session-sidebar"><div class="sidebar-title"><h1>대화 목록</h1><button class="text-button" data-action="settings">공통 메뉴</button></div><button class="text-button archive-toggle" data-action="toggle-archived" aria-pressed="${showArchived}">${showArchived?'현재 대화 보기':'초기화 기록 보기'}</button><div id="room-list"></div></aside><section id="admin-detail" class="admin-detail"><div class="admin-empty"><h2>참여자 입장을 기다리고 있습니다.</h2></div></section></div>`,'admin-page');listKey='';renderList();}
function renderList(){const node=$('#room-list');if(!node)return;const key=JSON.stringify(rooms)+room?.id;if(key===listKey)return;listKey=key;node.innerHTML=rooms.length?rooms.map(s=>`<button class="room-item ${room?.id===s.id?'active':''}" data-room="${e(s.id)}"><strong>${e(s.isTest?'TEST · 테스트':s.participant)}</strong><span>${e(s.archivedAt?'초기화한 대화':s.started?s.stageLabel:'입장 대기')} · ${e(s.mode==='ended'?'종료':'자동 진행')}</span><small>${e(new Date(s.createdAt).toLocaleString('ko-KR',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit'}))} · ${e(s.code)}</small></button>`).join(''):'<p class="empty-list">아직 시작된 대화가 없습니다.</p>';}
async function settingsForm(){const ticket=++generation;room=null;pending=null;startPolling();renderList();const data=await api('admin-settings');if(ticket!==generation)return;$('#admin-detail').innerHTML=`<form id="settings-form" class="create-panel"><h2>공통 메뉴</h2><p class="join-help">저장 후 새로 시작하는 대화에 적용됩니다.</p><label>시음할 커피 메뉴<input name="firstMenu" maxlength="160" value="${e(data.settings.firstMenu||FIRST_COFFEE_NAME)}" required></label><label>사후 테스트 메뉴 (선택)<input name="postMenu" maxlength="160" value="${e(data.settings.postMenu)}" placeholder="비워두면 사후 테스트를 건너뜁니다."></label><button type="submit" class="primary-button">저장</button></form>`;}
function adminRoomShell(){$('#admin-detail').innerHTML=`<div class="admin-chat-head"><div><h2 id="participant-name"></h2><p>참여 코드 <strong id="room-code"></strong></p></div><div class="export-actions"><button class="text-button" data-action="export-json">기록 내려받기</button><button class="text-button" data-action="export-csv">표로 내려받기</button></div></div><div id="admin-state" class="admin-state" role="status"></div><div id="messages" class="messages admin-messages" role="log" aria-label="실시간 대화 기록" aria-live="polite" aria-relevant="additions"></div><div class="admin-controls"><div class="control-actions"><button class="secondary-button" data-action="reset">대화 초기화</button><button class="text-button" data-action="end">대화 종료</button></div><div id="reset-confirmation" class="reset-confirmation" hidden><p id="reset-description"></p><button class="secondary-button" data-action="reset-confirm">초기화하기</button><button class="text-button" data-action="reset-cancel">취소</button></div></div>`;}
function updateAdmin(next){room=next;renderList();$('#participant-name').textContent=next.isTest?'TEST · 테스트':next.participant;$('#room-code').textContent=next.code;renderMessages(next,true);
  const ended=next.mode==='ended';
  $('#admin-state').textContent=next.archivedAt?'초기화 기록 · 읽기 전용':!next.started?'참여자 입장을 기다리고 있습니다.':`${next.stages[next.stage]} · ${ended?'종료':'자동 진행 중'}`;
  $('[data-action="end"]').disabled=busy||!next.started||ended||!!next.archivedAt;
  $('[data-action="reset"]').disabled=busy||!!next.archivedAt;
  $('[data-action="reset-confirm"]').disabled=busy||!!next.archivedAt;
}
async function refreshList(){const archived=showArchived,data=await api('admin-list'+(archived?'&archived=1':''));if(archived!==showArchived)return;rooms=data.rooms;renderList();}
async function selectRoom(id){pending=null;const ticket=++generation;const data=await api('admin-room&id='+encodeURIComponent(id));if(ticket!==generation)return;adminRoomShell();updateAdmin(data.room);startPolling();}
function startPolling(){clearTimeout(pollTimer);if(room?.isTest)return;const ticket=generation;let ticks=0;const poll=async()=>{
  if(ticket!==generation)return;
  if(!document.hidden&&!busy&&!openingPending){try{
    if(++ticks%3===0){if(admin&&loggedIn)await refreshList();else if($('#join-form'))await refreshJoinCodes();}
    if(room){const id=room.id,revision=room.revision;const data=await api((admin?'admin-room&id='+id:'room')+'&revision='+revision);if(ticket!==generation)return;if(!busy&&data.room&&room?.id===id&&data.room.revision>=(room?.revision??0)){admin?updateAdmin(data.room):updateParticipant(data.room);}if(!busy&&$('#notice').textContent.startsWith('연결을 확인'))notice('');}
  }catch(error){if(ticket!==generation)return;if(!admin&&room&&error.status===404){++generation;pending=null;orb.update(null,'paused');joinPage();notice(error.message);return;}notice(error.status===401?'로그인이 만료되었습니다. 새로고침 후 다시 입장해 주세요.':'연결을 확인하고 있어요. 입력 내용은 유지됩니다.');}}
  if(ticket===generation)pollTimer=setTimeout(poll,1500);
};pollTimer=setTimeout(poll,1500);}
async function beginTest(){const data=await api('test-config');const classify=data.classification?.token?async text=>(await api('test-classify',{text,token:data.classification.token})).classification:null;testChat=createTestChat(data.config,classify);return {room:testChat.snapshot()};}
async function loadCommand(type,extra={}){if(testChat&&room?.isTest)return type==='cooling'?testChat.chooseCooling(extra.ready,room.stage):type==='help'?testChat.chooseHelp(extra.choice,room.stage):testChat.sendClassified(extra.text,room.stage);const signature=JSON.stringify({id:room.id,type,...extra});if(pending?.signature!==signature)pending={signature,requestId:crypto.randomUUID()};const request=pending,data=await api(admin?'admin-command':'command',{id:room.id,type,requestId:request.requestId,revision:room.revision,stage:room.stage,...extra});if(pending===request)pending=null;return data.room;}
async function command(type,extra={}){const next=await loadCommand(type,extra);admin?updateAdmin(next):updateParticipant(next);}
async function sendParticipantMessage(text){return sendParticipantResponse('message',{text},text);}
async function sendParticipantResponse(type,extra,text){
  if(!text.trim())return;
  const ticket=generation,id=room.id,input=$('#message-input'),known=new Set(room.messages.map(m=>m.id)),draftId='sending-'+crypto.randomUUID();
  const isCurrent=()=>ticket===generation&&room?.id===id&&input.isConnected;
  clearTimeout(orbTimer);replyPending=true;setOrb('processing');updateParticipant(room);
  renderMessages({...room,messages:[...room.messages,{id:draftId,side:'participant',text:text.trim()}]});
  input.value='';input.style.height='';
  try{
    await presentReply({load:()=>loadCommand(type,extra),knownIds:known,isCurrent,onWaiting:showTyping,
      onAccepted:next=>{
        const accepted=next.messages.find(m=>m.side==='participant'&&!known.has(m.id)),draft=$(`[data-message="${draftId}"]`);
        if(accepted&&draft)draft.dataset.message=accepted.id;else draft?.remove();
        updateParticipant({...room,messages:next.messages.filter(m=>m.side==='participant'||known.has(m.id))});
      },
      onMessage:message=>updateParticipant({...room,messages:[...room.messages,message]}),
      onComplete:next=>{replyPending=false;updateParticipant(next);}
    });
  }catch(error){if(isCurrent()){$(`[data-message="${draftId}"]`)?.remove();if(type==='message')input.value=text;setOrb(type==='message'?'listening':'woz');}throw error;}
  finally{if(isCurrent()){$('#chat-typing')?.remove();replyPending=false;if(orbMode==='processing')setOrb(input.value?'listening':'woz');}}
}
function download(name,content,type){const url=URL.createObjectURL(new Blob([content],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);}
async function exportData(csv){const data=await api('admin-export&id='+room.id),name='시음-'+room.participant.replace(/[^\p{L}\p{N}_-]/gu,'_');if(!csv){download(name+'.json',JSON.stringify(data,null,2),'application/json');return;}
  download(name+'.csv',conversationCsv(data),'text/csv;charset=utf-8');
}
async function route(){const ticket=++generation;busy=false;replyPending=false;openingPending=false;clearTimeout(pollTimer);clearTimeout(orbTimer);orb.update(null,'paused');wheel?.destroy();room=null;pending=null;testChat=null;
  if(admin){try{await refreshList();if(ticket!==generation)return;loggedIn=true;dashboard();startPolling();}catch{if(ticket===generation)loginPage();}return;}
  if(location.hash==='#chat'){
    await enterParticipant({load:()=>api('room'),isCurrent:()=>ticket===generation,
      showRoom:openParticipant,
      showJoin:()=>{joinPage();window.scrollTo(0,0);},
      showError:error=>{notice(error.message);if($('.chat-entry')){$('.chat-entry').setAttribute('aria-busy','false');$('#chat-entry-retry').hidden=false;}else{history.replaceState(null,'',$('#wheel-root')?'#wheel':location.pathname);if(wheel&&$('#wheel-root'))wheel.mount($('#wheel-root'),wheelState);}}
    });
  }else if(location.hash==='#wheel'){
    let dataset;const embedded=$('#wheel-data');if(embedded)dataset=JSON.parse(embedded.textContent);else{const response=await fetch('/data/terms.json');if(!response.ok)throw new Error('향미휠을 불러오지 못했습니다.');dataset=await response.json();}if(ticket!==generation)return;
    wheel=createFlavorWheel(dataset,{escapeHTML:e,onChange:()=>saveWheelView(viewStorage,wheelState)});
    if(!$('#wheel-root .wheel-layout'))page(wheelFrameMarkup(wheel.markup(wheelState,'')),'work-page wheel-page wheel-explore');
    wheel.mount($('#wheel-root'),wheelState);
  }else home();
}
document.addEventListener('submit',async event=>{
  event.preventDefault();if(busy||openingPending)return;const ticket=generation,form=event.target,values=Object.fromEntries(new FormData(form));busy=true;
  const submit=$('button[type="submit"]',form);if(submit)submit.disabled=true;
  try{notice('');
    if(form.id==='login-form'){await api('admin-login',values);loggedIn=true;form.reset();await refreshList();dashboard();startPolling();}
    if(form.id==='join-form'){if(form.dataset.joinCode!==values.code){form.dataset.joinCode=values.code;form.dataset.requestId=crypto.randomUUID();}updateJoinButton();$('#join-help').textContent='대화를 시작하고 있습니다.';const data=values.code==='TEST'?await beginTest():await api('join',{...values,requestId:form.dataset.requestId});if(form.isConnected)await openParticipant(data.room);}
    if(form.id==='settings-form'){await api('admin-settings',values);notice('공통 메뉴를 저장했습니다.');}
    if(form.id==='message-form')await sendParticipantMessage(values.text);
  }catch(error){if(ticket!==generation)return;notice(error.message);if(form.id==='join-form'&&form.isConnected){$('#join-code').value='';if(error.status===409)delete form.dataset.joinCode;await refreshJoinCodes();}if(!admin&&room&&error.status===404){pending=null;orb.update(null,'paused');joinPage();notice(error.message);}if(error.status===409&&room){try{const data=await api(admin?'admin-room&id='+room.id:'room');if(ticket===generation){admin?updateAdmin(data.room):updateParticipant(data.room);}}catch{}}}
  finally{if(ticket===generation){busy=false;if(submit?.isConnected)submit.disabled=false;updateJoinButton();if(room){admin?updateAdmin(room):updateParticipant(room);}if(form.id==='message-form'&&form.isConnected&&!$('#message-input').disabled)$('#message-input').focus({preventScroll:true});}}
});
document.addEventListener('click',async event=>{
  if(busy&&event.target.closest('a'))event.preventDefault();const target=event.target.closest('[data-action],[data-room]');if(!target||target.disabled||busy)return;const action=target.dataset.action,ticket=generation;
  try{notice('');
    if(action==='help'){
      if(admin||!room?.help||replyPending||openingPending)return;
      const choice=room.help.choices.find(c=>c.id===target.dataset.choice);if(!choice)return;
      busy=true;await sendParticipantResponse('help',{choice:choice.id},choice.label);return;
    }
    if(action==='cooling'){
      if(admin||room?.stage!=='cooling'||replyPending||openingPending)return;
      busy=true;const ready=target.dataset.ready==='true';
      await sendParticipantResponse('cooling',{ready},ready?'예':'아직이요');
      return;
    }
    if(target.dataset.room){await selectRoom(target.dataset.room);return;}
    if(action==='toggle-archived'){++generation;room=null;pending=null;showArchived=!showArchived;await refreshList();dashboard();startPolling();return;}
    if(action==='settings'){await settingsForm();return;}
    if(action==='retry-codes'){await refreshJoinCodes();return;}
    if(action==='retry-chat'){target.hidden=true;$('.chat-entry').setAttribute('aria-busy','true');await route();return;}
    if(action==='logout'){await api('admin-logout',{});loggedIn=false;++generation;clearTimeout(pollTimer);room=null;loginPage();return;}
    if(action==='export-json'||action==='export-csv'){await exportData(action==='export-csv');return;}
    if(action==='reset'){$('#reset-description').textContent=room.isTest?'이 대화는 초기화 기록에 보관됩니다. TEST 코드는 계속 사용할 수 있습니다.':/^P(0[1-9]|10)$/.test(room.code)?`이 대화는 초기화 기록에 보관되고 ${room.code} 코드를 다시 사용할 수 있습니다.`:'이 대화는 초기화 기록에 보관됩니다.';$('#reset-confirmation').hidden=false;return;}
    if(action==='reset-cancel'){$('#reset-confirmation').hidden=true;return;}
    if(action==='reset-confirm'){busy=true;updateAdmin(room);const data=await api('admin-reset',{id:room.id,revision:room.revision,requestId:crypto.randomUUID()});++generation;room=null;pending=null;await refreshList();dashboard();startPolling();notice(`${data.code} 대화를 초기화했습니다.`);return;}
    if(action==='end'&&!confirm('이 대화를 종료할까요? 기록은 보관됩니다.'))return;
    if(action==='end'){busy=true;await command('end');}
  }catch(error){if(['cooling','help'].includes(action)&&ticket!==generation)return;notice(error.message);if(room&&error.status===409&&!room.isTest){const data=await api(admin?'admin-room&id='+room.id:'room');if(ticket===generation)admin?updateAdmin(data.room):updateParticipant(data.room);}}finally{if(!['cooling','help'].includes(action)||ticket===generation){busy=false;if(admin&&room&&$('#admin-state'))updateAdmin(room);else if(!admin&&room&&$('#message-form')){updateParticipant(room);if(['cooling','help'].includes(action)&&!replyPending){const focus=room.stage==='cooling'?$('[data-action="cooling"][data-ready="true"]'):room.help?$('#help-controls button'):$('#message-input');if(focus&&!focus.disabled)focus.focus({preventScroll:true});}}}}
});
document.addEventListener('input',event=>{if(event.target.id==='message-input'){event.target.style.height='auto';event.target.style.height=Math.min(event.target.scrollHeight,140)+'px';setOrb(event.target.value?'listening':'woz');}});
document.addEventListener('change',event=>{if(event.target.id==='join-code'&&event.target.value&&!busy&&!event.target.selectedOptions[0]?.disabled)event.target.form.requestSubmit();});
document.addEventListener('keydown',event=>{if(event.target.id==='message-input'&&event.key==='Enter'&&!event.shiftKey&&!event.isComposing){event.preventDefault();if(event.target.value.trim()&&!busy)event.target.form.requestSubmit();}});
document.addEventListener('visibilitychange',()=>{setOrb(orbMode);if(!document.hidden&&$('#join-form'))void refreshJoinCodes();});
window.addEventListener('hashchange',()=>route().catch(error=>notice(error.message)));
window.addEventListener('pagehide',()=>{++generation;orb.update(null,'paused');clearTimeout(pollTimer);});
window.addEventListener('pageshow',event=>{if(event.persisted){if(room?.isTest||replyPending||openingPending){void route().catch(error=>notice(error.message));return;}if(room||(admin&&loggedIn)||$('#join-form'))startPolling();if($('#join-form'))void refreshJoinCodes();setOrb(room?.ended?'paused':'woz');}});
// Server readiness must never hold up the first screen or redraw a mounted view.
void api('status').then(data=>{ready=data.ready;for(const button of document.querySelectorAll('#login-form button[type="submit"]'))button.disabled=busy||!ready;updateJoinButton();}).catch(()=>{});
await route().catch(error=>{page('<p class="loading">화면을 불러오지 못했습니다.</p>');notice(error.message);});
