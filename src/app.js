import { validateDataset, resultsToCSV } from './model.js';
import { validatePilot, scoreMenu, learningTotals, appendRecord, canSaveRecord, activityCSV } from './activities.js';
import { createWordbook } from './wordbook.js';
const $ = (s, root = document) => root.querySelector(s);
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon = (name, size = 18) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${({arrow:'<path d="M5 12h14m-6-6 6 6-6 6"/>',back:'<path d="M19 12H5m6-6-6 6 6 6"/>',flip:'<path d="M4 10a8 8 0 0 1 14-4l2 3m0-6v6h-6M20 14A8 8 0 0 1 6 18l-2-3m0 6v-6h6"/>',close:'<path d="m6 6 12 12M6 18 18 6"/>'})[name] || ''}</svg>`;
const KEY = 'coffee-in-words.activities.v2', LEGACY_KEY = 'coffee-in-words.pilot.v1';
const settings = { recording:false, participant:'' }, sessions = { tasting:null, learning:null };
let dataset, pilot, wordbook, view = 'home', returnFromCards = 'home', toastTimer;
function readStore(key) { try { const value = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(value) ? value : []; } catch { return []; } }
let records = readStore(KEY).filter(canSaveRecord);
const legacyRecords = readStore(LEGACY_KEY).filter(r => r?.schema === 1 && Array.isArray(r.items));
function say(message) { $('#toast').textContent = message; $('#toast').hidden = false; $('#announcer').textContent = message; clearTimeout(toastTimer); toastTimer = setTimeout(() => $('#toast').hidden = true, 4500); }
function pause(s) { if (s?.activeSince != null) { s.elapsed += performance.now() - s.activeSince; s.activeSince = null; } }
function resume(s) { if (s && !s.record && !document.hidden && s.activeSince == null) s.activeSince = performance.now(); }
function changeView(next) { pause(sessions[view]); view = next; resume(sessions[view]); render(true); }
document.addEventListener('visibilitychange', () => document.hidden ? pause(sessions[view]) : resume(sessions[view]));
const button = (label, action, primary = false) => `<button type="button" class="${primary ? 'primary' : 'secondary'}-button" data-action="${action}">${label}</button>`;
const draft = (s, name) => s.drafts[name] ||= {};
function header() { return '<header class="site-header"><button class="brand" data-action="home">커피 언어 실험</button><button class="text-button" data-action="records">실험 기록</button></header>'; }
function shell(title, description, body, s) {
  const status = s.recordingMode === 'experiment' ? `기록 모드 · ${escapeHTML(s.participant)}` : '연습 · 기록하지 않음';
  return `<main id="main" class="work-page activity-page" tabindex="-1"><div class="work-topline"><button class="text-back" data-action="home">${icon('back')}처음으로</button><span class="demo-note">${status} · 예시 콘텐츠</span></div><div class="work-heading"><h1>${title}</h1><p>${description}</p></div>${body}</main>`;
}
function field(label, name, value = '', placeholder = '', required = false) {
  return `<label class="text-field"><span>${label}${required ? '' : ' <small>선택</small>'}</span><textarea name="${name}" rows="3" maxlength="1500" placeholder="${escapeHTML(placeholder)}" ${required ? 'required' : ''}>${escapeHTML(value)}</textarea></label>`;
}
function radios(label, name, values, selected) {
  return `<fieldset class="choice-field"><legend>${label}</legend><div class="choice-options">${values.map(value => `<label class="choice-chip"><input type="radio" name="${name}" value="${escapeHTML(value)}" ${selected === value ? 'checked' : ''} required><span>${escapeHTML(value)}</span></label>`).join('')}</div></fieldset>`;
}
function scale(label, name, value, endpoints = ['전혀 모르겠어요','분명히 알겠어요']) {
  return `<fieldset class="choice-field scale-field"><legend>${label}</legend><div class="scale-options">${[1,2,3,4,5].map(n => `<label class="choice-chip"><input type="radio" name="${name}" value="${n}" ${String(value) === String(n) ? 'checked' : ''} required><span>${n}</span></label>`).join('')}</div><div class="scale-labels"><span>1 · ${endpoints[0]}</span><span>5 · ${endpoints[1]}</span></div></fieldset>`;
}
function progress(labels, current) { return `<div class="lesson-progress"><div class="progress-track" role="progressbar" aria-label="활동 진행" aria-valuemin="0" aria-valuemax="${labels.length}" aria-valuenow="${current}" aria-valuetext="${labels[current]}"><span style="width:${current / labels.length * 100}%"></span></div><span class="progress-count">${current+1} / ${labels.length}</span></div><ol class="step-list" aria-label="활동 단계">${labels.map((label,i) => `<li ${i === current ? 'aria-current="step"' : ''} class="${i === current ? 'active' : i < current ? 'passed' : ''}"><span>${i+1}</span>${escapeHTML(label)}</li>`).join('')}</ol>`; }
function homeTemplate() {
  return `<main id="main" class="home-page" tabindex="-1"><div class="home-heading"><p class="eyebrow">한 잔의 경험을 내 말로</p><h1>맛보고, 말하고, 기억해요.</h1><p>시음하며 취향을 정리하고,<br class="mobile-break"> 커피 메뉴로 표현을 연습해 보세요.</p></div>
  <section class="pilot-settings" aria-labelledby="settings-title"><h2 id="settings-title">실험 설정</h2><div class="settings-fields"><label>진행 방식<select id="recording-mode"><option value="practice" ${!settings.recording ? 'selected' : ''}>연습 — 저장하지 않음</option><option value="experiment" ${settings.recording ? 'selected' : ''}>실험 — 완료 후 직접 저장</option></select></label><label>참여 번호<input id="participant" maxlength="60" autocomplete="off" placeholder="예: 참여자 가" value="${escapeHTML(settings.participant)}" ${!settings.recording ? 'disabled' : ''}></label></div><p id="settings-hint" class="settings-hint">${settings.recording ? '이름 대신 참여 번호를 입력해 주세요. 완료 후 저장한 기록만 이 브라우저에 남습니다.' : '자유롭게 둘러볼 수 있어요. 연습 내용은 실험 기록에 남지 않습니다.'}</p></section>
  <div class="mode-grid">${[['tasting','시음 대화','향과 맛을 말로 풀고<br> 다음 선택의 기준을 정해요.'],['learning','메뉴 만들기','맛 표현으로 메뉴를 만들고<br> 새로운 커피의 맛을 예상해요.'],['cards','단어장','전문용어와 일상어를<br> 자유롭게 찾아봐요.']].map(([mode,title,description]) => `<button class="mode-card" data-action="start-${mode}"><span class="mode-number">${mode === 'cards' ? '자유롭게 보기' : sessions[mode]?.record ? '완료한 결과 보기' : sessions[mode] ? '이어서 하기' : mode === 'tasting' ? '먼저 맛보기' : '마신 뒤 연습하기'}</span><span class="mode-arrow">${icon('arrow')}</span><h2>${title}</h2><p>${description}</p></button>`).join('')}</div>
  <p class="home-note">현재 시음 대화는 준비된 대본으로 진행하는 목업입니다. 실시간 인공지능 응답은 제공하지 않습니다.</p><p class="home-note">${escapeHTML(pilot.notice)}</p></main>`;
}
function newSession(mode) {
  if (settings.recording && !settings.participant.trim()) { say('기록 모드에서는 참여 번호를 먼저 입력해 주세요.'); $('#participant')?.focus(); return null; }
  const s = { schema:2,id:crypto.randomUUID(),mode,participant:settings.participant.trim(),recordingMode:settings.recording ? 'experiment' : 'practice',contentVersion:pilot.version,vocabularyVersion:dataset.version,isDemo:true,startedAt:new Date().toISOString(),elapsed:0,activeSince:null,drafts:{},answers:[],step:0,phase:mode === 'tasting' ? 'intake' : 'assemble',saved:false,record:null };
  if (mode === 'learning') { s.questionIds = pilot.questions.map(q => q.id); const previous = sessions.tasting?.record; s.tastingId = previous && previous.participant === s.participant && previous.recordingMode === s.recordingMode ? previous.id : null; }
  return s;
}
function start(mode, fresh = false) {
  const old = sessions[mode];
  if (fresh && old?.recordingMode === 'experiment' && old.touched && !old.saved && !confirm('새로 시작하면 현재 활동의 응답은 사라집니다. 새로 시작할까요?')) return;
  if (!old || fresh) { const s = newSession(mode); if (!s) return; pause(old); sessions[mode] = s; }
  changeView(mode);
}
function tastingTemplate(s) {
  if (s.record) return tastingResult(s);
  const labels = ['시작',...pilot.steps.map(step => step.label),'설명 비교','내 취향'];
  const current = s.phase === 'intake' ? 0 : s.phase === 'questions' ? s.step+1 : s.phase === 'reference' ? labels.length-2 : labels.length-1;
  let body = progress(labels,current);
  if (s.phase === 'intake') {
    const d = draft(s,'intake');
    body += `<form class="form-panel" data-form="intake"><label class="select-field">시음할 커피<select name="coffeeId" required>${pilot.coffees.map(c => `<option value="${c.id}" ${d.coffeeId === c.id ? 'selected' : ''}>${escapeHTML(c.name)}</option>`).join('')}</select></label><p class="hint">예시 커피로 시음 대화의 흐름을 체험해 보세요.</p>${field('마시기 전, 내가 아는 커피 취향','experience',d.experience,'평소 좋아하는 맛이나 피하고 싶은 맛이 있다면 적어 주세요.') }${scale('지금 내 커피 취향을 얼마나 설명할 수 있나요?','clarity',d.clarity)}<div class="form-actions"><span class="hint">정답 없이, 느끼는 만큼만 말해 주세요.</span><button class="primary-button" type="submit">시음 시작하기 ${icon('arrow')}</button></div></form>`;
  } else if (s.phase === 'questions') {
    const step = pilot.steps[s.step], d = draft(s,step.id);
    body += `<form class="form-panel" data-form="${step.id}"><div class="question-bubble"><span class="eyebrow">시음 도우미 · 예시 대화</span><h2>${escapeHTML(step.question)}</h2><p>${escapeHTML(step.hint)}</p></div>${field('내가 느낀 것','answer',d.answer,'전문용어를 몰라도 괜찮아요. 떠오르는 말로 적어 주세요.',true)}<div class="quiet-actions">${button('잘 모르겠어요','taste-unsure')}${button('이 질문 건너뛰기','taste-skip')}</div><div class="form-actions">${button('이전','taste-back')}<button class="primary-button" type="submit">다음 ${icon('arrow')}</button></div></form>`;
  } else if (s.phase === 'reference') {
    const c = pilot.coffees.find(c => c.id === s.coffeeId), d = draft(s,'reference');
    body += `<form class="form-panel" data-form="reference"><div class="question-bubble"><span class="eyebrow">미리 준비된 커피 설명</span><h2>${escapeHTML(c.note)}</h2><p>${escapeHTML(c.explanation)}</p><p class="process-note">${escapeHTML(c.process)} · ${escapeHTML(c.processNote)}</p></div><details class="own-notes"><summary>내가 먼저 남긴 표현 보기</summary>${s.answers.map(a => `<p><strong>${escapeHTML(a.label)}</strong> ${escapeHTML(a.text || '건너뜀')}</p>`).join('')}</details>${radios('내가 느낀 맛과 이 설명은 어떤가요?','relation',['대체로 맞아요','다르게 느꼈어요','아직 모르겠어요'],d.relation)}${field('맞거나 다른 부분을 내 말로 바꾸면','text',d.text,'설명과 달라도 괜찮아요. 본인의 경험을 기준으로 적어 주세요.')}<div class="form-actions">${button('이전','taste-back')}<button class="primary-button" type="submit">내 취향 정리하기 ${icon('arrow')}</button></div></form>`;
  } else {
    const d = draft(s,'preference');
    body += `<form class="form-panel" data-form="preference"><p class="panel-intro">어떤 맛이었는지와 다음에 고르고 싶은지는 다를 수 있어요.</p><div class="two-fields">${field('좋았던 점','liked',d.liked,'다시 느끼고 싶은 향이나 맛')}${field('아쉬웠던 점','disliked',d.disliked,'내게 강하거나 낯설었던 점')}</div>${field('다음에 커피를 고를 때 찾거나 피할 것','next',d.next,'아직 기준을 정하기 어렵다면, 그 이유를 적어도 좋아요.',true)}${radios('이 커피를 다시 선택하고 싶나요?','choice',['다시 선택하고 싶어요','다른 커피를 고르고 싶어요','아직 모르겠어요'],d.choice)}${scale('지금 내 커피 취향을 얼마나 설명할 수 있나요?','clarity',d.clarity)}<div class="form-actions">${button('이전','taste-back')}<button class="primary-button" type="submit">정리 마치기</button></div></form>`;
  }
  return shell('시음하며 내 취향 알아보기','향 → 맛 → 뒷맛 → 온도 변화 순서로, 내 경험에서 시작해요.',body,s);
}
function finish(s,payload) {
  pause(s);
  s.record = structuredClone({schema:s.schema,id:s.id,mode:s.mode,participant:s.participant,recordingMode:s.recordingMode,contentVersion:s.contentVersion,vocabularyVersion:s.vocabularyVersion,isDemo:s.isDemo,startedAt:s.startedAt,endedAt:new Date().toISOString(),durationMs:Math.round(s.elapsed),completed:true,...payload});
  s.phase = 'result'; render(true);
}
function savePanel(s) {
  if (s.recordingMode === 'practice') return '<p class="save-note">연습으로 진행했어요. 실험 기록은 남지 않습니다.</p>';
  return `<div class="save-panel">${s.saved ? '<p>이 브라우저에 저장했어요. 상단 ‘실험 기록’에서 내려받을 수 있습니다.</p>' : `<p>아직 저장하지 않았어요. 이 결과를 남기려면 저장해 주세요.</p>${button('이 결과 저장하기','save-result',true)}`}</div>`;
}
function tastingResult(s) {
  const r = s.record, p = r.preference;
  return shell('내가 찾은 선택 기준','설명에 맞췄는지보다, 내가 무엇을 좋아하는지 살펴보세요.',`<section class="form-panel result-sheet"><span class="eyebrow">다음 커피를 고를 때</span><h2 class="personal-line">${escapeHTML(p.next)}</h2><dl class="summary-list"><div><dt>좋았던 점</dt><dd>${escapeHTML(p.liked || '작성하지 않음')}</dd></div><div><dt>아쉬웠던 점</dt><dd>${escapeHTML(p.disliked || '작성하지 않음')}</dd></div><div><dt>다시 선택</dt><dd>${escapeHTML(p.choice)}</dd></div><div><dt>취향 설명의 명료도</dt><dd>${r.before.clarity} → ${p.clarity} / 5</dd></div></dl><p class="hint">명료도는 스스로 매긴 점수예요. 변화만으로 학습 효과를 판단하지 않습니다.</p>${savePanel(s)}<div class="form-actions"><div class="button-row">${button('단어장 보기','start-cards')}${button('새로 시음하기','new-tasting')}</div>${button('메뉴 만들기로 이어가기','start-learning',true)}</div></section>`,s);
}
function questionFor(s) { return pilot.questions.find(q => q.id === s.questionIds[s.step]); }
function menuPreview(d) { return `${d.country || '나라'} ${d.region || '지역'} ${d.process || '공정'} · ${d.flavors?.length ? d.flavors.join(' · ') : '향미 두 개'}`; }
function answerSlots(d) {
  const slot = (key,label,value) => value ? `<button type="button" class="answer-tile" data-action="remove-word" data-key="${key}" data-value="${escapeHTML(value)}" aria-label="${escapeHTML(value)} 선택 취소">${escapeHTML(value)}<span aria-hidden="true">×</span></button>` : `<span class="answer-placeholder">${label}</span>`;
  return [['country','나라'],['region','지역'],['process','공정']].map(([key,label]) => slot(key,label,d[key])).join('') + '<span class="answer-divider" aria-hidden="true"></span>' + [0,1].map(i => slot('flavors','향미',d.flavors?.[i])).join('');
}
function updateAnswerSlots(form) {
  const d = draft(sessions.learning,form.dataset.form);
  $('#menu-preview').innerHTML = answerSlots(d);
  $('#menu-preview').setAttribute('aria-label',menuPreview(d));
  $('#flavor-count').textContent = `${d.flavors.length} / 2`;
  $('#form-error').textContent = '';
}
function learningTemplate(s) {
  if (s.record) return learningResult(s);
  const labels = [...s.questionIds.map((_,i) => `메뉴 ${i+1}`),'새 메뉴 예상'];
  let body = progress(labels,s.phase === 'transfer' ? s.questionIds.length : s.step);
  if (s.phase === 'transfer') {
    const d = draft(s,'transfer');
    body += `<form class="form-panel" data-form="transfer"><h2 class="panel-title">처음 보는 조합, 어떤 맛일까요?</h2><p class="hint">한 메뉴를 골라 예상한 맛과 선택 이유를 적어 주세요. 이 응답은 정답으로 채점하지 않아요.</p><fieldset class="choice-field"><legend>살펴볼 메뉴</legend><div class="transfer-options">${pilot.transferMenus.map(m => `<label class="transfer-card"><input type="radio" name="menuId" value="${m.id}" ${d.menuId === m.id ? 'checked' : ''} required><span><strong>${escapeHTML(m.name)}</strong><span>${m.notes.map(escapeHTML).join(' · ')}</span></span></label>`).join('')}</div></fieldset>${field('어떤 맛이 날 것 같나요?','prediction',d.prediction,'메뉴의 어떤 단어에서 그렇게 예상했는지도 적어 보세요.',true)}${radios('이 커피를 고르고 싶나요?','choice',['고르고 싶어요','고르고 싶지 않아요','아직 판단하기 어려워요'],d.choice)}${field('그렇게 선택한 이유','reason',d.reason,'방금 마신 경험이나 평소 취향과 연결해 주세요.',true)}${scale('예상한 맛에 얼마나 확신이 있나요?','confidence',d.confidence,['확신이 없어요','매우 확신해요'])}<div class="form-actions">${button('단어장 참고하기','start-cards')}<button class="primary-button" type="submit">활동 마치기</button></div></form>`;
  } else {
    const q = questionFor(s), d = draft(s,q.id), answer = s.answers[s.step];
    const facts = `<dl class="fact-list"><div><dt>나라</dt><dd>${escapeHTML(q.facts.country)}</dd></div><div><dt>지역</dt><dd>${escapeHTML(q.facts.region)}</dd></div><div><dt>공정</dt><dd>${escapeHTML(q.facts.process)}</dd></div></dl>`;
    const prompt = `<aside class="prompt-panel"><span class="eyebrow">일상어로 풀어 쓴 맛</span><h2>${escapeHTML(q.title)}</h2><p class="taste-description">${escapeHTML(q.description)}</p><h3>함께 제공된 원두 정보</h3>${facts}<p class="hint">위 정보를 담고, 맛 표현에 어울리는 향미를 골라요.</p></aside>`;
    if (s.phase === 'feedback') {
      body += `<div class="learning-layout">${prompt}<section class="form-panel"><span class="eyebrow">${answer.status === 'skipped' ? '건너뛴 문항' : '내가 만든 메뉴'}</span><h2 class="menu-ticket">${escapeHTML(answer.score?.menuName || '응답하지 않았어요.')}</h2>${answer.score ? `<div class="score-pair"><div><span>제공 정보 일치</span><strong>${answer.score.factsCorrect} / 3</strong></div><div><span>향미 연결 일치</span><strong>${answer.score.flavorsCorrect} / 2</strong></div></div>` : '<p class="hint">건너뛴 문항은 점수 계산에서 제외해요.</p>'}<div class="feedback-note"><h3>예시 표현과 비교해 보면</h3><p>${escapeHTML(`${q.facts.country} ${q.facts.region} ${q.facts.process} · ${q.expectedFlavors.join(' · ')}`)}</p><p>${escapeHTML(q.explanation)}</p></div><p class="hint">이 점수는 이번 예시 문장과의 연결 정도이며, 실제 맛을 구별하는 능력의 점수는 아닙니다.</p><div class="form-actions">${button('단어장 보기','start-cards')}${button(s.step+1 === s.questionIds.length ? '새 메뉴 예상하기' : '다음 메뉴','learning-next',true)}</div></section></div>`;
    } else {
      body += `<div class="learning-layout">${prompt}<form class="form-panel" data-form="${q.id}"><span class="eyebrow">단어를 골라 메뉴를 완성해 주세요</span><div id="menu-preview" class="answer-bank" role="group" aria-label="${escapeHTML(menuPreview(d))}">${answerSlots(d)}</div>${[['country','나라'],['region','지역'],['process','공정']].map(([key,label]) => radios(label,key,q.options[key],d[key])).join('')}<fieldset class="choice-field"><legend>맛 문장에 어울리는 향미 <small id="flavor-count">${d.flavors?.length || 0} / 2</small></legend><div class="choice-options">${q.flavors.map(f => `<label class="choice-chip"><input type="checkbox" name="flavors" value="${escapeHTML(f)}" ${d.flavors?.includes(f) ? 'checked' : ''}><span>${escapeHTML(f)}</span></label>`).join('')}</div></fieldset><p id="form-error" class="form-error" role="alert"></p><div class="form-actions">${button('이 문항 건너뛰기','learning-skip')}<button class="primary-button" type="submit">조합 확인하기</button></div></form></div>`;
    }
  }
  return shell('맛 표현으로 메뉴 만들기',`예시 ${s.questionIds.length}문항을 연습한 뒤, 새로운 메뉴의 맛을 예상해요.`,body,s);
}
function learningResult(s) {
  const r = s.record, total = learningTotals(r.answers);
  return shell('만든 메뉴에서 다음 선택으로','단어를 연결한 결과와, 새 메뉴에 대한 내 생각을 함께 살펴보세요.',`<section class="form-panel result-sheet"><div class="score-pair"><div><span>제공 정보 일치</span><strong>${total.factsCorrect} / ${total.factsTotal}</strong></div><div><span>향미 연결 일치</span><strong>${total.flavorsCorrect} / ${total.flavorsTotal}</strong></div></div><p class="hint">응답 ${total.answered}문항 · 건너뜀 ${total.skipped}문항. 건너뛴 문항은 채점에서 제외했어요.</p><div class="feedback-note"><span class="eyebrow">새 메뉴에서 내가 예상한 맛</span><h2>${escapeHTML(r.transfer.menuName)}</h2><p class="personal-line">${escapeHTML(r.transfer.prediction)}</p><p>${escapeHTML(r.transfer.choice)} · ${escapeHTML(r.transfer.reason)}</p><p class="hint">예상 확신 ${r.transfer.confidence} / 5 · 정답 채점 없음</p></div><p class="hint">제공 정보와 향미 연결은 따로 집계했어요. 새 메뉴 예상은 작성한 내용 그대로 기록합니다.</p>${savePanel(s)}<div class="form-actions">${button('단어장 보기','start-cards')}${button('새로 연습하기','new-learning')}</div></section>`,s);
}
function captureForm(form) {
  const s = sessions[view]; if (!s || s.record) return;
  s.touched = true;
  const data = new FormData(form), d = Object.fromEntries(data);
  if (view === 'learning' && s.phase === 'assemble') d.flavors = data.getAll('flavors');
  s.drafts[form.dataset.form] = d;
}
function tasteAnswer(status = 'answered') {
  const s = sessions.tasting, step = pilot.steps[s.step], d = draft(s,step.id);
  const text = status === 'skipped' ? '' : status === 'unsure' ? '잘 모르겠어요.' : (d.answer || '').trim();
  if (status === 'answered' && !text) { say('느낀 것을 적거나, 잘 모르겠어요를 선택해 주세요.'); return; }
  s.answers[s.step] = { id:step.id,label:step.label,question:step.question,text,status };
  if (s.step+1 < pilot.steps.length) s.step++; else s.phase = 'reference';
  render(true);
}
function submit(form) {
  captureForm(form);
  const s = sessions[view], d = draft(s,form.dataset.form);
  if (view === 'tasting') {
    if (s.phase === 'intake') { if (s.coffeeId && s.coffeeId !== d.coffeeId) { s.answers = []; for (const key of [...pilot.steps.map(step => step.id), 'reference', 'preference']) delete s.drafts[key]; s.comparison = null; } s.coffeeId = d.coffeeId; s.before = {experience:(d.experience || '').trim(),clarity:Number(d.clarity)}; s.phase = 'questions'; s.step = 0; }
    else if (s.phase === 'questions') { tasteAnswer(); return; }
    else if (s.phase === 'reference') { s.comparison = {relation:d.relation,text:(d.text || '').trim()}; s.phase = 'preference'; }
    else if (s.phase === 'preference') {
      if (!d.next.trim()) { say('다음 선택 기준이나 아직 어려운 이유를 적어 주세요.'); return; }
      const c = pilot.coffees.find(c => c.id === s.coffeeId);
      finish(s,{coffeeId:c.id,coffeeName:c.name,before:s.before,answers:s.answers,comparison:s.comparison,reference:{note:c.note,process:c.process,explanation:c.explanation,processNote:c.processNote},preference:{liked:d.liked.trim(),disliked:d.disliked.trim(),next:d.next.trim(),choice:d.choice,clarity:Number(d.clarity)}}); return;
    }
  } else if (view === 'learning') {
    if (s.phase === 'assemble') {
      const q = questionFor(s);
      try { const score = scoreMenu(q,d); s.answers[s.step] = {id:q.id,description:q.description,status:'answered',score,explanation:q.explanation}; s.phase = 'feedback'; }
      catch (error) { $('#form-error').textContent = error.message; return; }
    } else if (s.phase === 'transfer') {
      if (!d.prediction.trim() || !d.reason.trim()) { say('예상한 맛과 선택 이유를 적어 주세요.'); return; }
      const m = pilot.transferMenus.find(m => m.id === d.menuId);
      finish(s,{tastingId:s.tastingId,answers:s.answers,transfer:{menuId:m.id,menuName:`${m.name} · ${m.notes.join(' · ')}`,prediction:d.prediction.trim(),choice:d.choice,reason:d.reason.trim(),confidence:Number(d.confidence)}}); return;
    }
  }
  render(true);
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
  const dialog = $('#records-dialog');
  dialog.innerHTML = `<div class="dialog-heading"><h2 id="records-title">실험 기록</h2><button class="icon-button" data-action="close-records" aria-label="닫기">${icon('close')}</button></div><p class="dialog-description">완료 후 직접 저장한 결과만 이 브라우저에 보관됩니다. 다른 기기와 동기화되지 않으니 실험이 끝나면 내려받아 주세요.</p><div class="record-list">${records.length ? [...records].reverse().map(r => `<div class="record-row"><div><strong>${escapeHTML(r.participant)}</strong><span>${r.mode === 'tasting' ? '시음 대화' : '메뉴 만들기'} · 예시 콘텐츠</span></div><div><span>${escapeHTML(new Date(r.endedAt).toLocaleString('ko-KR'))}</span><span>완료</span></div></div>`).join('') : '<p class="empty-records">저장한 새 활동 기록이 없어요.</p>'}</div>${records.length ? `<div class="dialog-actions">${button('전체 자료 내려받기','export-json')}${button('분석용 표 내려받기','export-csv',true)}</div>` : ''}${legacyRecords.length ? `<div class="legacy-records"><p>이전 실험 기록 ${legacyRecords.length}건도 보관되어 있어요.</p>${button('이전 기록 내려받기','export-legacy')}</div>` : ''}`;
  dialog.showModal();
}
function render(focus = false) {
  if (!dataset || !pilot) return;
  if (focus) { clearTimeout(toastTimer); $('#toast').hidden = true; }
  $('#app').innerHTML = header() + (view === 'home' ? homeTemplate() : view === 'tasting' ? tastingTemplate(sessions.tasting) : view === 'learning' ? learningTemplate(sessions.learning) : wordbook.template());
  if (view === 'cards' && returnFromCards !== 'home') {
    const b = document.createElement('button'); b.className = 'secondary-button return-activity'; b.dataset.action = 'return-activity'; b.textContent = '진행하던 활동으로 돌아가기'; $('.work-heading').after(b);
  }
  if (focus) { $('#main')?.focus({preventScroll:true}); window.scrollTo({top:0}); }
}
document.addEventListener('input', event => {
  if (event.target.id === 'participant') settings.participant = event.target.value;
  const form = event.target.closest('form'); if (form) captureForm(form);
});
document.addEventListener('change', event => {
  if (event.target.id === 'recording-mode') {
    settings.recording = event.target.value === 'experiment'; $('#participant').disabled = !settings.recording;
    $('#settings-hint').textContent = settings.recording ? '이름 대신 참여 번호를 입력해 주세요. 완료 후 저장한 기록만 이 브라우저에 남습니다.' : '자유롭게 둘러볼 수 있어요. 연습 내용은 실험 기록에 남지 않습니다.';
  }
  const form = event.target.closest('form');
  if (form) {
    if (view === 'learning' && sessions.learning.phase === 'assemble' && event.target.name === 'flavors' && form.querySelectorAll('[name="flavors"]:checked').length > 2) { event.target.checked = false; say('향미는 두 개까지 선택할 수 있어요.'); }
    captureForm(form);
    if (view === 'learning' && sessions.learning.phase === 'assemble') updateAnswerSlots(form);
  }
});
document.addEventListener('submit', event => { event.preventDefault(); if (event.target.matches('form[data-form]')) submit(event.target); });
document.addEventListener('click', event => {
  const target = event.target.closest('[data-action]'); if (!target) return;
  const action = target.dataset.action, s = sessions[view];
  if (action === 'home') changeView('home');
  else if (action === 'start-tasting') start('tasting');
  else if (action === 'start-learning') start('learning',view === 'tasting' && !!sessions.learning && sessions.learning.tastingId !== s?.record?.id);
  else if (action === 'new-tasting') start('tasting',true);
  else if (action === 'new-learning') start('learning',true);
  else if (action === 'start-cards') { returnFromCards = view === 'tasting' || view === 'learning' ? view : 'home'; changeView('cards'); }
  else if (action === 'return-activity') changeView(returnFromCards);
  else if (action === 'remove-word') {
    const form = target.closest('form');
    const choice = [...form.elements].find(input => input.name === target.dataset.key && input.value === target.dataset.value);
    if (choice) { choice.checked = false; captureForm(form); updateAnswerSlots(form); choice.focus(); }
  }
  else if (action === 'flip') wordbook.flip(target);
  else if (action === 'filter-category' || action === 'filter-subcategory') wordbook.filter(target);
  else if (action === 'taste-unsure') tasteAnswer('unsure');
  else if (action === 'taste-skip') tasteAnswer('skipped');
  else if (action === 'taste-back') {
    if (s.phase === 'questions') { if (s.step > 0) s.step--; else s.phase = 'intake'; }
    else if (s.phase === 'reference') { s.phase = 'questions'; s.step = pilot.steps.length-1; }
    else if (s.phase === 'preference') s.phase = 'reference';
    render(true);
  } else if (action === 'learning-skip') { const q = questionFor(s); s.answers[s.step] = {id:q.id,description:q.description,status:'skipped',score:null,explanation:q.explanation}; s.phase = 'feedback'; render(true); }
  else if (action === 'learning-next') { if (s.step+1 < s.questionIds.length) { s.step++; s.phase = 'assemble'; } else s.phase = 'transfer'; render(true); }
  else if (action === 'save-result') saveResult();
  else if (action === 'records') showRecords();
  else if (action === 'close-records') $('#records-dialog').close();
  else if (action === 'export-json') download('커피-활동-기록.json',JSON.stringify({schema:2,records},null,2),'application/json');
  else if (action === 'export-csv') download('커피-활동-기록.csv',activityCSV(records),'text/csv;charset=utf-8');
  else if (action === 'export-legacy') download('커피-이전-실험.csv',resultsToCSV(legacyRecords),'text/csv;charset=utf-8');
});
window.addEventListener('beforeunload', event => { if (Object.values(sessions).some(s => s && s.recordingMode === 'experiment' && !s.saved && s.touched)) { event.preventDefault(); event.returnValue = ''; } });
try {
  const loaded = await Promise.all(['../data/terms.json','../data/pilot.json'].map(async path => { const response = await fetch(new URL(path,import.meta.url)); if (!response.ok) throw new Error('데이터를 불러오지 못했어요.'); return response.json(); }));
  dataset = loaded[0]; validateDataset(dataset); pilot = validatePilot(loaded[1]); wordbook = createWordbook(dataset,{$,escapeHTML,icon,say}); render();
} catch (error) { $('#app').innerHTML = `<main id="main" class="loading error"><h1>준비 중 문제가 생겼어요.</h1><p>${escapeHTML(error.message)}</p><button onclick="location.reload()">다시 불러오기</button></main>`; }
