import { validateDataset, resultsToCSV } from './model.js';
import { validatePilot, appendRecord, canSaveRecord, activityCSV } from './activities.js';
import { createWordbook } from './wordbook.js';
import { createFlavorWheel } from './flavor-wheel.js';
import { wheelAnswer } from './flavor-model.js';
import { createResearchLogger } from './research-client.js';
import { createVoiceTasting } from './voice-tasting.js';
const $ = (s, root = document) => root.querySelector(s);
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const KEY = 'coffee-in-words.activities.v2', LEGACY_KEY = 'coffee-in-words.pilot.v1';
const settings = { recording:false, participant:'', researchCode:'' }, sessions = { tasting:null, learning:null };
const research = createResearchLogger();
let dataset, pilot, wordbook, tastingVoice, wheel, view = 'home', returnFromCards = 'home', toastTimer;
function readStore(key) { try { const value = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(value) ? value : []; } catch { return []; } }
let records = readStore(KEY).filter(canSaveRecord);
const legacyRecords = readStore(LEGACY_KEY).filter(r => r?.schema === 1 && Array.isArray(r.items));
function say(message, showToast = true) { $('#announcer').textContent = message; clearTimeout(toastTimer); $('#toast').hidden = !showToast; if (showToast) { $('#toast').textContent = message; toastTimer = setTimeout(() => $('#toast').hidden = true, 4500); } }
function pause(s) { if (s?.activeSince != null) { s.elapsed += performance.now() - s.activeSince; s.activeSince = null; } }
function resume(s) { if (s && !s.record && !document.hidden && s.activeSince == null) s.activeSince = performance.now(); }
function changeView(next) { if (view === 'tasting') tastingVoice?.pause(); pause(sessions[view]); view = next; resume(sessions[view]); render(true); }
document.addEventListener('visibilitychange', () => { if (document.hidden) { tastingVoice?.pause(); pause(sessions[view]); } else if (view !== 'tasting') resume(sessions[view]); });
window.addEventListener('pagehide', () => tastingVoice?.pause());
const button = (label, action, primary = false) => `<button type="button" class="${primary ? 'primary' : 'secondary'}-button" data-action="${action}">${label}</button>`;
const draft = (s, name) => s.drafts[name] ||= {};
function header() { return `<header class="site-header"><button class="brand" data-action="home">커피 언어 실험</button><button class="text-button" data-action="records">실험 기록</button></header>`; }
function shell(title, body, s) {
  const status = s.recordingMode === 'experiment' ? `기록 모드 · ${escapeHTML(s.participant)}` : '연습 · 기록하지 않음';
  return `<main id="main" class="work-page activity-page" tabindex="-1"><div class="work-topline"><button class="text-back" data-action="home">처음으로</button><span class="demo-note">${status} · 예시 콘텐츠</span></div><div class="work-heading"><h1>${title}</h1></div>${body}</main>`;
}
function radios(label, name, values, selected) {
  return `<fieldset class="choice-field"><legend>${label}</legend><div class="choice-options">${values.map(value => `<label class="choice-chip"><input type="radio" name="${name}" value="${escapeHTML(value)}" ${selected === value ? 'checked' : ''} required><span>${escapeHTML(value)}</span></label>`).join('')}</div></fieldset>`;
}
function scale(label, name, value, endpoints = ['전혀 모르겠어요','분명히 알겠어요']) {
  return `<fieldset class="choice-field scale-field"><legend>${label}</legend><div class="scale-options">${[1,2,3,4,5].map(n => `<label class="choice-chip"><input type="radio" name="${name}" value="${n}" ${String(value) === String(n) ? 'checked' : ''} required><span>${n}</span></label>`).join('')}</div><div class="scale-labels"><span>1 · ${endpoints[0]}</span><span>5 · ${endpoints[1]}</span></div></fieldset>`;
}
function homeTemplate() {
  return `<main id="main" class="home-page" tabindex="-1">
    <div class="home-heading"><h1>한 잔의 감각을,<br><span>나만의 언어로.</span></h1></div>
    <div class="mode-grid" role="group" aria-label="활동 선택">${[['tasting','시음 음성 대화'],['learning','향미 휠 학습'],['cards','단어장']].map(([mode,title]) => `<button class="mode-card" data-action="start-${mode}"><h2>${title}</h2>${sessions[mode] ? `<span class="mode-status">${sessions[mode].record ? '결과 보기' : '이어서 하기'}</span>` : ''}</button>`).join('')}</div>
    <section class="pilot-settings" aria-labelledby="settings-title"><div class="settings-heading"><h2 id="settings-title">실험 설정</h2></div><div class="settings-body"><div class="settings-fields"><label>진행 방식<select id="recording-mode"><option value="practice" ${!settings.recording ? 'selected' : ''}>연습 — 저장하지 않음</option><option value="experiment" ${settings.recording ? 'selected' : ''}>실험 — 음성 로그 자동 기록</option></select></label><label>참여 번호<input id="participant" maxlength="60" autocomplete="off" placeholder="예: 참여자 가" value="${escapeHTML(settings.participant)}" ${!settings.recording ? 'disabled' : ''}></label></div><p id="settings-hint" class="settings-hint" ${!settings.recording ? 'hidden' : ''}>이름 대신 참여 번호를 입력해 주세요.</p><div class="research-setup" ${!settings.recording?'hidden':''}><label>서버 기록 코드<input id="research-code" type="password" autocomplete="off" value="${escapeHTML(settings.researchCode)}"></label><p class="research-status">음성 용어 로그는 대화 중 자동 전송됩니다. 서버 미연결 시 이 기기에 보관됩니다.</p></div></div></section>
  </main>`;
}
function newSession(mode) {
  if (settings.recording && !settings.participant.trim()) { say('기록 모드에서는 참여 번호를 먼저 입력해 주세요.'); $('#participant')?.focus(); return null; }
  const s = { schema:2,id:crypto.randomUUID(),mode,participant:settings.participant.trim(),recordingMode:settings.recording ? 'experiment' : 'practice',contentVersion:pilot.version,vocabularyVersion:dataset.version,isDemo:true,startedAt:new Date().toISOString(),elapsed:0,activeSince:null,drafts:{},answers:[],step:0,phase:mode === 'tasting' ? 'intake' : 'wheel',saved:false,record:null };
  if (mode === 'learning') { s.questionIds = pilot.wheelMenus.map(q => q.id); const previous = sessions.tasting?.record; s.tastingId = previous && previous.participant === s.participant && previous.recordingMode === s.recordingMode ? previous.id : null; }
  return s;
}
function start(mode, fresh = false) {
  const old = sessions[mode];
  if (fresh && old?.recordingMode === 'experiment' && old.touched && !old.saved && !confirm('새로 시작하면 현재 활동의 응답은 사라집니다. 새로 시작할까요?')) return;
  if (!old || fresh) { const s = newSession(mode); if (!s) return; pause(old); sessions[mode] = s; }
  changeView(mode);
}
function tastingTemplate(s) { return s.record ? tastingResult(s) : tastingVoice.template(s); }
function finish(s,payload) {
  pause(s);
  s.record = structuredClone({schema:s.schema,id:s.id,mode:s.mode,participant:s.participant,recordingMode:s.recordingMode,contentVersion:s.contentVersion,vocabularyVersion:s.vocabularyVersion,isDemo:s.isDemo,startedAt:s.startedAt,endedAt:new Date().toISOString(),durationMs:Math.round(s.elapsed),completed:true,...payload});
  s.phase = 'result'; render(true);
}
function savePanel(s) {
  if (s.recordingMode === 'practice') return '<p class="save-note">연습 · 기록하지 않음</p>';
  return `<div class="save-panel">${s.saved ? '<p>저장 완료 · 실험 기록에서 내려받기</p>' : `<p>저장 전</p>${button('이 결과 저장하기','save-result',true)}`}</div>`;
}
function tastingResult(s) {
  const r = s.record, p = r.preference;
  return shell('내가 찾은 선택 기준',`<section class="form-panel result-sheet"><span class="eyebrow">다음 커피를 고를 때</span><h2 class="personal-line">${escapeHTML(p.next)}</h2><dl class="summary-list"><div><dt>좋았던 점</dt><dd>${escapeHTML(p.liked || '작성하지 않음')}</dd></div><div><dt>아쉬웠던 점</dt><dd>${escapeHTML(p.disliked || '작성하지 않음')}</dd></div><div><dt>다시 선택</dt><dd>${escapeHTML(p.choice)}</dd></div><div><dt>취향 설명의 명료도</dt><dd>${r.before.clarity} → ${p.clarity} / 5</dd></div></dl><p class="hint">명료도는 스스로 매긴 점수예요. 변화만으로 학습 효과를 판단하지 않습니다.</p>${savePanel(s)}<div class="form-actions"><div class="button-row">${button('단어장 보기','start-cards')}${button('새로 시음하기','new-tasting')}</div>${button('향미 휠 학습하기','start-learning',true)}</div></section>`,s);
}
function questionFor(s) { return pilot.wheelMenus.find(q => q.id === s.questionIds[s.step]); }
function learningTemplate(s) {
  if(s.record) return learningResult(s);
  const menu=questionFor(s);
  const menuMarkup=`<div class="wheel-menu"><div><p class="eyebrow">메뉴에서 떠오르는 향미를 선택하세요</p><h1>${escapeHTML(menu.name)}</h1><p>${escapeHTML(menu.description)}</p></div><span class="wheel-step">${s.step+1} / ${s.questionIds.length}</span></div>`;
  return `<main id="main" class="work-page wheel-page" tabindex="-1"><div class="work-topline"><button class="text-back" data-action="home">처음으로</button><span class="demo-note">${s.recordingMode==='experiment'?'기록 모드 · '+escapeHTML(s.participant):'연습 · 기록하지 않음'}</span></div>${wheel.markup(s,menuMarkup)}</main>`;
}
function learningResult(s) {
  return shell('선택한 향미',`<section class="form-panel result-sheet">${s.record.answers.map(a=>`<div class="wheel-result-item"><h2 class="panel-title">${escapeHTML(a.menuName)}</h2><div class="wheel-result-terms">${a.selectedTerms.map(t=>`<span>${escapeHTML(t.english)} <small>(${escapeHTML(t.korean)})</small></span>`).join('')}</div></div>`).join('')}${savePanel(s)}<div class="form-actions">${button('단어장','start-cards')}${button('새로 학습하기','new-learning')}</div></section>`,s);
}
function submitWheel() {
  const s=sessions.learning;
  try {s.answers[s.step]=wheelAnswer(questionFor(s),s.wheelSelection,dataset);}
  catch(error){say(error.message);return;}
  s.touched=true;
  if(s.step+1<s.questionIds.length){s.step++;s.wheelSelection=[];render(true);}
  else finish(s,{task:'flavor-wheel',tastingId:s.tastingId,answers:s.answers});
}
function captureForm(form) {
  const s = sessions[view]; if (!s || s.record) return;
  s.touched = true;
  const data = new FormData(form), d = Object.fromEntries(data);
  s.drafts[form.dataset.form] = d;
}
function submit(form) {
  captureForm(form);
  if(view==='tasting') tastingVoice.submit(form);
}
function saveResult() {
  const s = sessions[view]; if (!s?.record || s.saved) return;
  try {
    const latest = readStore(KEY).filter(canSaveRecord);
    records = appendRecord([...latest,...records.filter(r => !latest.some(other => other.id === r.id))],s.record);
    localStorage.setItem(KEY,JSON.stringify(records)); s.saved = true; render(); say('결과 한 건을 저장했어요.');
  } catch { say('브라우저에 저장하지 못했어요. 실험 기록에서 파일을 내려받아 보관해 주세요.'); }
}
function download(name, content, type) {
  const url = URL.createObjectURL(new Blob([content],{type})), a = document.createElement('a');
  a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url),1000);
}
function showRecords() {
  if (view === 'tasting') tastingVoice?.pause();
  const dialog = $('#records-dialog');
  dialog.innerHTML = `<div class="dialog-heading"><h2 id="records-title">실험 기록</h2><button class="text-button" data-action="close-records">닫기</button></div><p class="dialog-description">활동 결과는 직접 저장합니다. 음성 용어 로그는 별도로 자동 전송됩니다.</p><div class="record-list">${records.length ? [...records].reverse().map(r => `<div class="record-row"><div><strong>${escapeHTML(r.participant)}</strong><span>${r.mode === 'tasting' ? '시음 대화' : r.task==='flavor-wheel' ? '향미 휠' : '메뉴 만들기'} · 예시 콘텐츠</span></div><div><span>${escapeHTML(new Date(r.endedAt).toLocaleString('ko-KR'))}</span><span>완료</span></div></div>`).join('') : '<p class="empty-records">저장한 새 활동 기록이 없어요.</p>'}</div>${records.length ? `<div class="dialog-actions">${button('전체 자료 내려받기','export-json')}${button('분석용 표 내려받기','export-csv',true)}</div>` : ''}${legacyRecords.length ? `<div class="legacy-records"><p>이전 실험 기록 ${legacyRecords.length}건도 보관되어 있어요.</p>${button('이전 기록 내려받기','export-legacy')}</div>` : ''}`;
  if(research.pendingCount()){
    const pending=document.createElement('section');pending.className='legacy-records';
    pending.innerHTML=`<p>서버 전송 대기 중인 음성 로그 ${research.pendingCount()}건</p><div class="button-row">${button('다시 전송','retry-research')}${button('대기 로그 내려받기','export-pending')}</div>`;
    dialog.append(pending);
  }
  if(!dialog.open)dialog.showModal();
}
function render(focus = false) {
  if (!dataset || !pilot) return;
  const immersive = view === 'tasting' && sessions.tasting?.phase === 'voice-conversation';
  document.documentElement.classList.toggle('voice-immersive',immersive);
  if (focus) { clearTimeout(toastTimer); $('#toast').hidden = true; }
  wheel?.destroy();
  $('#app').innerHTML = header() + (view === 'home' ? homeTemplate() : view === 'tasting' ? tastingTemplate(sessions.tasting) : view === 'learning' ? learningTemplate(sessions.learning) : wordbook.template());
  if (view === 'cards' && returnFromCards !== 'home') {
    const b = document.createElement('button'); b.className = 'secondary-button return-activity'; b.dataset.action = 'return-activity'; b.textContent = '진행하던 활동으로 돌아가기'; $('.work-heading').after(b);
  }
  if (view === 'tasting') tastingVoice?.sync();
  if (view === 'learning' && !sessions.learning.record) wheel.mount($('#main'),sessions.learning);
  if (focus) { $('#main')?.focus({preventScroll:true}); window.scrollTo({top:0}); }
}
document.addEventListener('input', event => {
  if (event.target.id === 'research-code') settings.researchCode = event.target.value;
  if (event.target.id === 'participant') settings.participant = event.target.value;
  const form = event.target.closest('form'); if (form) captureForm(form);
});
document.addEventListener('change', event => {
  if (event.target.id === 'recording-mode') {
    settings.recording = event.target.value === 'experiment'; $('#participant').disabled = !settings.recording;
    $('#settings-hint').hidden = !settings.recording;
    $('.research-setup').hidden = !settings.recording;
  }
  const form = event.target.closest('form');
  if (form) {
    captureForm(form);
  }
});
document.addEventListener('submit', event => { event.preventDefault(); if (event.target.matches('form[data-form]')) submit(event.target); });
document.addEventListener('click', event => {
  const target = event.target.closest('[data-action]'); if (!target) return;
  const action = target.dataset.action, s = sessions[view];
  if (tastingVoice?.handle(action)) return;
  if (action === 'home') changeView('home');
  else if (action === 'start-tasting') start('tasting');
  else if (action === 'start-learning') start('learning',view === 'tasting' && !!sessions.learning && sessions.learning.tastingId !== s?.record?.id);
  else if (action === 'new-tasting') start('tasting',true);
  else if (action === 'new-learning') start('learning',true);
  else if (action === 'start-cards') { returnFromCards = view === 'tasting' || view === 'learning' ? view : 'home'; changeView('cards'); }
  else if (action === 'return-activity') changeView(returnFromCards);
  else if (action === 'wheel-submit') submitWheel();
  else if (action === 'flip') wordbook.flip(target);
  else if (action === 'filter-category' || action === 'filter-subcategory') wordbook.filter(target);
  else if (action === 'save-result') saveResult();
  else if (action === 'records') showRecords();
  else if (action === 'export-pending') download('커피-용어-대기로그.json',JSON.stringify(research.pending(),null,2),'application/json');
  else if (action === 'retry-research') {
    if(!settings.researchCode){say('홈의 실험 설정에 서버 기록 코드를 입력해 주세요.');return;}
    target.disabled=true;
    research.retry(settings.researchCode).then(count=>{showRecords();say(count?`${count}건이 아직 전송 대기 중입니다.`:'서버에 전송했어요.');}).finally(()=>target.disabled=false);
  }
  else if (action === 'close-records') $('#records-dialog').close();
  else if (action === 'export-json') download('커피-활동-기록.json',JSON.stringify({schema:2,records},null,2),'application/json');
  else if (action === 'export-csv') download('커피-활동-기록.csv',activityCSV(records),'text/csv;charset=utf-8');
  else if (action === 'export-legacy') download('커피-이전-실험.csv',resultsToCSV(legacyRecords),'text/csv;charset=utf-8');
});
window.addEventListener('beforeunload', event => { if (Object.values(sessions).some(s => s && s.recordingMode === 'experiment' && !s.saved && s.touched)) { event.preventDefault(); event.returnValue = ''; } });
try {
  const loaded = await Promise.all(['../data/terms.json','../data/pilot.json'].map(async path => { const response = await fetch(new URL(path,import.meta.url)); if (!response.ok) throw new Error('데이터를 불러오지 못했어요.'); return response.json(); }));
  dataset = loaded[0]; validateDataset(dataset); pilot = validatePilot(loaded[1]); wordbook = createWordbook(dataset,{$,escapeHTML,say});
  wheel = createFlavorWheel(dataset,{escapeHTML});
  tastingVoice = createVoiceTasting({getSession:() => view === 'tasting' ? sessions.tasting : null,getPilot:() => pilot,getDataset:()=>dataset,research,getResearchCode:()=>settings.researchCode,shell,scale,radios,button,escapeHTML,render,finish,pauseClock:pause,resumeClock:resume}); render();
} catch (error) { $('#app').innerHTML = `<main id="main" class="loading error"><h1>준비 중 문제가 생겼어요.</h1><p>${escapeHTML(error.message)}</p><button onclick="location.reload()">다시 불러오기</button></main>`; }
