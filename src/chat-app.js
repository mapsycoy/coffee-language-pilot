import { createFlavorWheel } from './flavor-wheel.js';
import { createVoiceOrb } from './voice-orb.js';
import { loadWheelView, saveWheelView } from './wheel-view.js';
import { pageMarkup, homeMarkup, wheelFrameMarkup, participantMarkup, backLinkMarkup } from './screen-markup.js';
import { enterParticipant } from './participant-entry.js';
import { FIRST_COFFEE_NAME, coffeeMenuMarkup } from './coffee-menu.js';
const $=(s,r=document)=>r.querySelector(s);
const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const admin=/^\/admin\/?$/.test(location.pathname),orb=createVoiceOrb();
let room=null,rooms=[],loggedIn=false,generation=0,busy=false,ready=null,wheel=null,pollTimer,orbTimer,listKey='',pending=null;
let viewStorage;try{viewStorage=sessionStorage;}catch{}
const wheelState=loadWheelView(viewStorage);
function notice(message){$('#notice').textContent=message;}
async function api(action,body){
  const r=await fetch('/api/chat?action='+action,{method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(12000)});
  let data;try{data=await r.json();}catch{throw new Error('서버에 연결하지 못했습니다. 다시 시도해 주세요.');}
  if(!r.ok){const error=new Error(data.error||'다시 시도해 주세요.');error.status=r.status;throw error;}return data;
}
function page(content,cls=''){$('#app').innerHTML=pageMarkup(content,cls,admin);$('#app').dataset.view='';}
function setOrb(mode='woz'){orb.update($('.voice-orb'),document.hidden?'paused':mode,$('#message-input')?.value||'');}
function speak(){clearTimeout(orbTimer);setOrb('speaking');orbTimer=setTimeout(()=>setOrb(room?.ended?'paused':$('#message-input')?.value?'listening':'woz'),2200);}
function messagesMarkup(messages,forAdmin=false){return messages.map(m=>{
  const own=forAdmin?m.author==='participant':m.side==='participant';
  const label=forAdmin?({script:'기본 대본',admin:'관리자',participant:'참여자'}[m.author]):own?'나':'바리스타';
  return `<article class="message ${own?'from-participant':'from-barista'} ${m.kind==='menu'?'menu-message':''}" data-message="${e(m.id)}"><span class="message-author">${label}${forAdmin?` · ${e(new Date(m.at).toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit',second:'2-digit'}))}`:''}</span>${m.kind==='menu'?coffeeMenuMarkup(m.menu,e):`<p class="bubble">${e(m.text)}</p>`}</article>`;
}).join('');}
function renderMessages(next,forAdmin=false){
  const log=$('#messages');if(!log)return;const hadMessages=!!log.children.length,nearEnd=log.scrollHeight-log.scrollTop-log.clientHeight<110;
  const ids=new Set(Array.from(log.children).map(n=>n.dataset.message)),fresh=next.messages.filter(m=>!ids.has(m.id));
  if(fresh.length)log.insertAdjacentHTML('beforeend',messagesMarkup(fresh,forAdmin));
  if(nearEnd||fresh.some(m=>forAdmin?m.author==='admin':m.side==='participant'))log.scrollTop=log.scrollHeight;
  if(!forAdmin&&hadMessages&&fresh.some(m=>m.side==='barista'))speak();
}
function participantShell(){if(!$('#message-form'))page(participantMarkup(),'chat-page');setOrb();}
function updateParticipant(next){
  room=next;renderMessages(next);
  $('#message-input').disabled=next.ended;$('.send-button').disabled=next.ended||busy;
  $('#chat-status').textContent=!next.ended&&next.waiting?'다음 안내를 준비하고 있어요.':'';
  if(next.ended){
    const log=$('#messages');
    if(!$('#chat-ended',log)){
      const nearEnd=log.scrollHeight-log.scrollTop-log.clientHeight<110;
      log.insertAdjacentHTML('beforeend','<p id="chat-ended" class="chat-end-note" data-message="conversation-ended">대화가 종료되었습니다.</p>');
      if(nearEnd)log.scrollTop=log.scrollHeight;
    }
    setOrb('paused');
  }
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
      select.innerHTML='<option value="" disabled>참여 코드를 선택하세요</option>'+data.codes.map(item=>`<option value="${e(item.code)}" ${item.ended?'disabled':''}>${e(item.code)}${item.ended?' · 완료':''}</option>`).join('');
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
  room=null;
  page(`<div class="chat-heading">${backLinkMarkup()}</div><section class="join-panel"><h1>시음 대화</h1><form id="join-form"><label for="join-code">참여 코드</label><select id="join-code" name="code" aria-describedby="join-help" required disabled><option value="">참여 코드를 불러오는 중</option></select><p id="join-help" class="join-help" role="status"></p><button id="join-retry" class="text-button" type="button" data-action="retry-codes" hidden>다시 불러오기</button></form></section>`,'chat-page');
  void refreshJoinCodes();startPolling();
}
function home(){if(!$('.home-panel'))page(homeMarkup());if(ready===false)notice('채팅 서버를 준비 중입니다. 향미휠은 바로 살펴볼 수 있어요.');}
function loginPage(){page(`<section class="join-panel"><h1>관리자 로그인</h1><form id="login-form"><label for="admin-password">관리자 암호</label><input id="admin-password" name="password" type="password" autocomplete="current-password" required><button type="submit" class="primary-button" ${ready===false?'disabled':''}>로그인</button></form></section>`);if(ready===false)notice('채팅 저장소와 관리자 암호 설정이 필요합니다.');}
function dashboard(){page(`<div class="admin-layout"><aside class="session-sidebar"><div class="sidebar-title"><h1>대화 목록</h1><button class="text-button" data-action="settings">공통 메뉴</button></div><div id="room-list"></div></aside><section id="admin-detail" class="admin-detail"><div class="admin-empty"><h2>참여자 입장을 기다리고 있습니다.</h2><button class="secondary-button" data-action="settings">공통 메뉴 설정</button></div></section></div>`,'admin-page');listKey='';renderList();}
function renderList(){const node=$('#room-list');if(!node)return;const key=JSON.stringify(rooms)+room?.id;if(key===listKey)return;listKey=key;node.innerHTML=rooms.length?rooms.map(s=>`<button class="room-item ${room?.id===s.id?'active':''}" data-room="${e(s.id)}"><strong>${e(s.participant)}</strong><span>${e(s.started?s.stageLabel:'입장 대기')} · ${e(s.mode==='manual'?'관리자 개입':s.mode==='waiting'?'안내 대기':s.mode==='ended'?'종료':'기본 진행')}</span><small>${e(new Date(s.createdAt).toLocaleDateString('ko-KR'))} · ${e(s.code)}</small></button>`).join(''):'<p class="empty-list">아직 시작된 대화가 없습니다.</p>';}
async function settingsForm(){const ticket=++generation;room=null;pending=null;startPolling();renderList();const data=await api('admin-settings');if(ticket!==generation)return;$('#admin-detail').innerHTML=`<form id="settings-form" class="create-panel"><h2>공통 메뉴</h2><p class="join-help">저장 후 새로 시작하는 대화에 적용됩니다.</p><label>시음할 커피 메뉴<input name="firstMenu" maxlength="160" value="${e(data.settings.firstMenu||FIRST_COFFEE_NAME)}" required></label><label>사후 테스트 메뉴<input name="postMenu" maxlength="160" value="${e(data.settings.postMenu)}" required></label><button type="submit" class="primary-button">저장</button></form>`;}
function adminRoomShell(){$('#admin-detail').innerHTML=`<div class="admin-chat-head"><div><h2 id="participant-name"></h2><p>참여 코드 <strong id="room-code"></strong></p></div><div class="export-actions"><button class="text-button" data-action="export-json">기록 내려받기</button><button class="text-button" data-action="export-csv">표로 내려받기</button></div></div><div id="admin-state" class="admin-state" role="status"></div><div id="messages" class="messages admin-messages" role="log" aria-label="실시간 대화 기록" aria-live="polite" aria-relevant="additions"></div><div class="admin-controls"><div class="control-actions"><button class="primary-button" data-action="takeover">개입하기</button><button class="secondary-button" data-action="resume">기본 진행으로 넘기기</button><button class="text-button" data-action="end">대화 종료</button></div><form id="admin-message-form"><label class="sr-only" for="branch">안내 종류</label><select id="branch" name="branch"><option value="custom">직접 안내</option><option value="source">맛 정보 안내</option><option value="why">이유·원리 안내</option></select><div class="composer"><label class="sr-only" for="admin-input">관리자 답변</label><textarea id="admin-input" name="text" rows="2" maxlength="2000" placeholder="개입 후 보낼 안내를 입력하세요." required></textarea><button class="send-button" type="submit">보내기</button></div></form><label id="resume-option" class="resume-option"><input id="advance-after" type="checkbox" checked> 받은 답변부터 다음 기본 질문으로 진행</label></div>`;}
function updateAdmin(next){room=next;renderList();$('#participant-name').textContent=next.participant;$('#room-code').textContent=next.code;renderMessages(next,true);
  const manual=next.mode==='manual'&&next.canControl,ended=next.mode==='ended';
  $('#admin-state').textContent=!next.started?'참여자 입장을 기다리고 있습니다.':`${next.stages[next.stage]} · ${ended?'종료':manual?'관리자가 응답하고 있습니다.':next.mode==='manual'?'다른 관리자가 개입 중입니다.':next.mode==='waiting'?'맞춤 안내가 필요합니다. 개입하기를 눌러 주세요.':'기본 대본으로 진행 중입니다.'}`;
  $('[data-action="takeover"]').disabled=busy||!next.started||ended||manual;$('[data-action="takeover"]').textContent=next.mode==='manual'&&!next.canControl?'개입 넘겨받기':'개입하기';
  $('[data-action="resume"]').disabled=busy||!manual;$('[data-action="end"]').disabled=busy||!next.started||ended||!next.canControl;
  $('#admin-input').disabled=busy||!manual;$('#admin-message-form .send-button').disabled=busy||!manual;$('#branch').disabled=busy||!manual;
  $('#resume-option').hidden=!manual||!next.pendingReply||next.stage==='branch';
}
async function refreshList(){const data=await api('admin-list');rooms=data.rooms;renderList();}
async function selectRoom(id){pending=null;const ticket=++generation;const data=await api('admin-room&id='+encodeURIComponent(id));if(ticket!==generation)return;adminRoomShell();updateAdmin(data.room);startPolling();}
function startPolling(){clearTimeout(pollTimer);const ticket=generation;let ticks=0;const poll=async()=>{
  if(ticket!==generation)return;
  if(!document.hidden&&!busy){try{
    if(++ticks%3===0){if(admin&&loggedIn)await refreshList();else if($('#join-form'))await refreshJoinCodes();}
    if(room){const id=room.id,revision=room.revision;const data=await api((admin?'admin-room&id='+id:'room')+'&revision='+revision);if(ticket!==generation)return;if(data.room&&room?.id===id&&data.room.revision>=(room?.revision??0)){admin?updateAdmin(data.room):updateParticipant(data.room);}if($('#notice').textContent.startsWith('연결을 확인'))notice('');}
  }catch(error){if(ticket!==generation)return;notice(error.status===401?'로그인이 만료되었습니다. 새로고침 후 다시 입장해 주세요.':'연결을 확인하고 있어요. 입력 내용은 유지됩니다.');}}
  if(ticket===generation)pollTimer=setTimeout(poll,1500);
};pollTimer=setTimeout(poll,1500);}
async function command(type,extra={}){const signature=JSON.stringify({id:room.id,type,...extra});if(pending?.signature!==signature)pending={signature,requestId:crypto.randomUUID()};const data=await api(admin?'admin-command':'command',{id:room.id,type,requestId:pending.requestId,revision:room.revision,stage:room.stage,...extra});pending=null;admin?updateAdmin(data.room):updateParticipant(data.room);}
function download(name,content,type){const url=URL.createObjectURL(new Blob([content],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);}
const csvCell=v=>'"'+String(v??'').replace(/^[=+@\-\t\r]/,"'$&").replaceAll('"','""')+'"';
async function exportData(csv){const data=await api('admin-export&id='+room.id),name='시음-'+room.participant.replace(/[^\p{L}\p{N}_-]/gu,'_');if(!csv){download(name+'.json',JSON.stringify(data,null,2),'application/json');return;}
  const rows=[['참여 번호','유형','시각','단계','작성 주체','메시지','안내 종류','이전 상태','다음 상태']];
  const items=[...data.messages.map(m=>({at:m.at,row:[data.participant,'메시지',m.at,data.script.stages[m.stage],{script:'기본 대본',admin:'관리자',participant:'참여자'}[m.author],m.kind==='menu'?m.menu.name:m.text,data.script.branches[m.branch]||'','','']})),...data.events.map(v=>({at:v.at,row:[data.participant,v.type,v.at,data.script.stages[v.toStage],v.actor==='admin'?'관리자':'참여자','',data.script.branches[v.branch]||'',v.fromMode,v.toMode]}))];
  items.sort((a,b)=>a.at.localeCompare(b.at));rows.push(...items.map(i=>i.row));download(name+'.csv','\uFEFF'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n'),'text/csv;charset=utf-8');
}
async function route(){const ticket=++generation;clearTimeout(pollTimer);clearTimeout(orbTimer);orb.update(null,'paused');wheel?.destroy();room=null;pending=null;
  if(admin){try{await refreshList();if(ticket!==generation)return;loggedIn=true;dashboard();startPolling();}catch{if(ticket===generation)loginPage();}return;}
  if(location.hash==='#chat'){
    await enterParticipant({load:()=>api('room'),isCurrent:()=>ticket===generation,
      showRoom:next=>{participantShell();updateParticipant(next);window.scrollTo(0,0);startPolling();},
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
  event.preventDefault();if(busy)return;const form=event.target,values=Object.fromEntries(new FormData(form));busy=true;
  const submit=$('button[type="submit"]',form);if(submit)submit.disabled=true;
  try{notice('');
    if(form.id==='login-form'){await api('admin-login',values);loggedIn=true;form.reset();await refreshList();dashboard();startPolling();}
    if(form.id==='join-form'){updateJoinButton();$('#join-help').textContent='대화를 시작하고 있습니다.';const data=await api('join',values);if(form.isConnected){participantShell();updateParticipant(data.room);startPolling();}}
    if(form.id==='settings-form'){await api('admin-settings',values);notice('공통 메뉴를 저장했습니다.');}
    if(form.id==='message-form'||form.id==='admin-message-form'){await command('message',{text:values.text,...(admin?{branch:values.branch}:{})});const input=$(admin?'#admin-input':'#message-input');input.value='';input.style.height='';if(!admin&&room.messages.at(-1)?.side==='participant')setOrb('woz');input.focus();}
  }catch(error){notice(error.message);if(form.id==='join-form'&&form.isConnected){$('#join-code').value='';await refreshJoinCodes();}if(error.status===409&&room){try{const data=await api(admin?'admin-room&id='+room.id:'room');admin?updateAdmin(data.room):updateParticipant(data.room);}catch{}}}
  finally{busy=false;if(submit?.isConnected)submit.disabled=false;updateJoinButton();if(room){admin?updateAdmin(room):updateParticipant(room);}}
});
document.addEventListener('click',async event=>{
  if(busy&&event.target.closest('a'))event.preventDefault();const target=event.target.closest('[data-action],[data-room]');if(!target||busy)return;const action=target.dataset.action;
  try{notice('');
    if(target.dataset.room){if($('#admin-input')?.value&&!confirm('작성 중인 메시지를 남겨두고 다른 대화로 이동할까요?'))return;await selectRoom(target.dataset.room);return;}
    if(action==='settings'){await settingsForm();return;}
    if(action==='retry-codes'){await refreshJoinCodes();return;}
    if(action==='retry-chat'){target.hidden=true;$('.chat-entry').setAttribute('aria-busy','true');await route();return;}
    if(action==='logout'){if(room?.mode==='manual'&&room.canControl){notice('기본 진행으로 넘긴 뒤 로그아웃해 주세요.');return;}await api('admin-logout',{});loggedIn=false;++generation;clearTimeout(pollTimer);room=null;loginPage();return;}
    if(action==='export-json'||action==='export-csv'){await exportData(action==='export-csv');return;}
    if(action==='end'&&!confirm('이 대화를 종료할까요? 기록은 보관됩니다.'))return;
    if(action==='takeover'&&room.mode==='manual'&&!room.canControl&&!confirm('다른 관리자의 개입을 넘겨받을까요?'))return;
    if(['takeover','resume','end'].includes(action)){busy=true;await command(action,action==='resume'?{advance:$('#advance-after').checked}:action==='takeover'?{force:room.mode==='manual'&&!room.canControl}:{});}
  }catch(error){notice(error.message);}finally{busy=false;if(admin&&room&&$('#admin-input'))updateAdmin(room);}
});
document.addEventListener('input',event=>{if(event.target.id==='message-input'){event.target.style.height='auto';event.target.style.height=Math.min(event.target.scrollHeight,140)+'px';setOrb(event.target.value?'listening':'woz');}});
document.addEventListener('change',event=>{if(event.target.id==='join-code'&&event.target.value&&!busy&&!event.target.selectedOptions[0]?.disabled)event.target.form.requestSubmit();});
document.addEventListener('keydown',event=>{if(event.target.id==='message-input'&&event.key==='Enter'&&!event.shiftKey&&!event.isComposing){event.preventDefault();if(event.target.value.trim()&&!busy)event.target.form.requestSubmit();}});
document.addEventListener('visibilitychange',()=>{setOrb(document.hidden?'paused':room?.ended?'paused':$('#message-input')?.value?'listening':'woz');if(!document.hidden&&$('#join-form'))void refreshJoinCodes();});
window.addEventListener('hashchange',()=>route().catch(error=>notice(error.message)));
window.addEventListener('pagehide',()=>{++generation;orb.update(null,'paused');clearTimeout(pollTimer);});
window.addEventListener('pageshow',event=>{if(event.persisted){if(room||(admin&&loggedIn)||$('#join-form'))startPolling();if($('#join-form'))void refreshJoinCodes();setOrb(room?.ended?'paused':'woz');}});
// Server readiness must never hold up the first screen or redraw a mounted view.
void api('status').then(data=>{ready=data.ready;for(const button of document.querySelectorAll('#login-form button[type="submit"]'))button.disabled=busy||!ready;updateJoinButton();}).catch(()=>{});
await route().catch(error=>{page('<p class="loading">화면을 불러오지 못했습니다.</p>');notice(error.message);});
