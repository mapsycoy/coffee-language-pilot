import { validateDataset, shuffle, connectPair, evaluate, resultsToCSV, groupTermsByCategory } from './model.js';

const $ = (selector, root = document) => root.querySelector(selector);
const escapeHTML = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const icon = (name, size = 20) => {
  const paths = {
    arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
    back: '<path d="M20 12H5m6-6-6 6 6 6"/>',
    flip: '<path d="M19 8a8 8 0 1 0 1 8M19 3v5h-5"/>',
    shuffle: '<path d="m3 5 4 0 10 14h4m-4-4 4 4-4 4M3 19h4L17 5h4m-4-4 4 4-4 4"/>',
    download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
    close: '<path d="m6 6 12 12M6 18 18 6"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    records: '<path d="M8 4h12v17H4V4h4m0-2h8v5H8zM8 12h8M8 16h5"/>',
  };
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.arrow}</svg>`;
};
const STORAGE_KEY = 'coffee-in-words.pilot.v1';
let records = [];
try {
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
  if (Array.isArray(saved)) records = saved.filter(record => record?.schema === 1 && Array.isArray(record.items));
} catch { /* A corrupt or unavailable browser store should not stop the pilot. */ }
let dataset;
let view = 'home';
let participant = '';
let recording = false;
let count = 8;
let match;
let cards;
let drag = null;
let suppressClick = false;
let toastTimeout;
let resizeObserver;
const supportedScreen = window.matchMedia('(min-width: 1024px)');

function syncDeviceSupport() {
  const blocked = !supportedScreen.matches;
  $('.skip-link').href = blocked ? '#device-main' : '#main';
  if (view === 'match' && !match.result) {
    if (blocked && match.pausedAt === null) match.pausedAt = performance.now();
    else if (!blocked && match.pausedAt !== null) {
      match.started += performance.now() - match.pausedAt;
      match.pausedAt = null;
    }
  }
  $('#device-pause-note').hidden = !(blocked && view === 'match' && !match.result);
  if (blocked) {
    drag = null;
    suppressClick = false;
    $('#records-dialog').close();
    $('#toast').hidden = true;
    if (document.activeElement !== document.body && !$('#device-gate').contains(document.activeElement)) $('#device-main').focus({ preventScroll: true });
  } else if (view === 'match') requestAnimationFrame(drawLines);
}
supportedScreen.addEventListener('change', syncDeviceSupport);
syncDeviceSupport();

function say(text) { $('#announcer').textContent = text; }
function toast(text) {
  const box = $('#toast'); box.textContent = text; box.hidden = false;
  clearTimeout(toastTimeout); toastTimeout = setTimeout(() => { box.hidden = true; }, 3600);
}
function duration(ms) {
  const seconds = Math.floor(ms / 1000);
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}
function saveRecord(record) {
  if (!record || record.mode !== 'matching' || record.recordingMode !== 'experiment' || !record.participant?.trim()) return false;
  if (records.some(saved => saved.id === record.id)) return true;
  records.push({ schema: 1, ...record });
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(records)); }
  catch { toast('브라우저에 저장하지 못했어요. 창을 닫기 전에 기록을 내려받아 주세요.'); }
  return true;
}
function sessionBase(mode, startedAt, started) {
  return { id: crypto.randomUUID(), participant, mode, recordingMode: recording ? 'experiment' : 'practice', datasetVersion: dataset.version, isDemo: dataset.isDemo,
    startedAt, endedAt: new Date().toISOString(), durationMs: Math.round(performance.now() - started) };
}
function header() {
  return '<header class="site-header"><button class="brand" data-action="home">커피 언어 실험</button><button class="text-button records-link" data-action="records">실험 기록</button></header>';
}
function footer() { return ''; }
function demoNote() {
  if (view === 'cards') return dataset.isDemo ? '<span class="demo-note">예시 문항</span>' : '';
  return `<span class="demo-note">${recording ? `기록 모드 · ${escapeHTML(participant)}` : '연습 · 저장 안 함'}${dataset.isDemo ? ' · 예시' : ''}</span>`;
}
function homeTemplate() {
  return `<main id="main" class="home-page">
    <div class="home-heading"><h1>어떻게 살펴볼까요?</h1><p>두 가지 방식 중 하나를 선택해 주세요.</p><p class="device-support-note">컴퓨터·태블릿의 넓은 화면에서 참여해 주세요. 휴대폰은 지원하지 않아요.</p></div>
    <section class="pilot-settings" aria-labelledby="settings-title"><h2 id="settings-title">연결하기 설정</h2><div class="settings-fields">
      <label>연결하기 모드<select id="recording-mode" aria-describedby="recording-hint"><option value="practice" ${!recording?'selected':''}>연습</option><option value="experiment" ${recording?'selected':''}>기록 모드</option></select></label>
      <label>참여 번호<input id="participant" maxlength="40" value="${escapeHTML(participant)}" placeholder="예: 01" autocomplete="off" ${recording?'required':'disabled'} aria-describedby="recording-hint"></label>
      <label>문항 수<select id="term-count">${[8,10,12].filter(n=>n<=dataset.terms.length).concat(dataset.terms.length<8?[dataset.terms.length]:[]).map(n=>`<option value="${n}" ${n===count?'selected':''}>${n}쌍</option>`).join('')}</select></label>
    </div><p id="recording-hint" class="settings-hint">${recording?'연결하기는 참여 번호를 입력해야 기록할 수 있어요.':'연결하기는 기록을 남기지 않는 연습 모드예요.'}</p></section>
    <section class="mode-grid" aria-label="실험 선택">
      <button class="mode-card" data-action="start-match"><span class="mode-number" aria-hidden="true">01</span><h2>연결하기</h2><p>전문용어와 대사를<br>선으로 연결해요.</p><span class="mode-arrow">${icon('arrow')}</span></button>
      <button class="mode-card" data-action="start-cards"><span class="mode-number" aria-hidden="true">02</span><h2>단어장</h2><p>전체 카드를 뒤집어<br>일상어를 확인해요.</p><span class="mode-arrow">${icon('arrow')}</span></button>
    </section>
    ${dataset.isDemo?'<p class="home-note">현재 문항은 동작 확인용 예시입니다.</p>':''}
  </main>`;
}
function nodeTemplate(term, side, index) {
  const selected = match.selected?.side === side && match.selected.id === term.id;
  const pairedId = side === 'left' ? match.connections[term.id] : Object.keys(match.connections).find(id => match.connections[id] === term.id);
  const linked = Boolean(pairedId);
  const correct = pairedId === term.id;
  const status = match.result && linked ? (correct ? ' correct' : ' incorrect') : '';
  const text = side === 'left' ? `${term.expertOriginal} (${term.expert})` : term.conversational;
  const label = side === 'left'
    ? `<span lang="en">${escapeHTML(term.expertOriginal)}</span> <span class="node-translation">(${escapeHTML(term.expert)})</span>`
    : escapeHTML(text);
  const badge = String(index + 1).padStart(2, '0');
  return `<div class="node-wrap ${side}-slot" style="grid-row:${index+1}"><button class="node ${side}${selected?' selected':''}${linked?' connected':''}${status}" data-side="${side}" data-id="${term.id}" aria-pressed="${selected}" aria-label="${side==='left'?'전문용어':'대사'} ${badge}, ${escapeHTML(text)}${linked?', 연결됨':''}" ${match.result?'disabled':''}><span class="node-label">${label}</span><span class="node-pin" aria-hidden="true"></span>${match.result?`<span class="answer-mark">${icon(correct?'check':'close',16)}</span>`:''}</button>${linked&&!match.result&&side==='left'?`<button class="unlink" data-action="disconnect" data-id="${term.id}" aria-label="전문용어 ${badge} 연결 해제">${icon('close',13)}</button>`:''}</div>`;
}
function matchTemplate() {
  const linked = Object.keys(match.connections).length;
  const n = match.terms.length;
  const done = Boolean(match.result);
  return `<main id="main" class="work-page match-page">
    <div class="work-topline"><button class="text-back" data-action="home">${icon('back',17)}처음으로</button>${demoNote()}</div>
    <div class="work-heading"><h1>연결하기</h1><p>${done ? '연결한 결과를 확인해 주세요.' : '블록을 끌어 연결하거나, 양쪽을 차례로 눌러 주세요.'}</p></div>
    <section class="board-panel" aria-label="전문용어와 대사 연결하기">
      <div class="board-column-labels"><span>전문용어</span><span>대사</span></div>
      <div id="match-board" class="match-board"><svg id="connections" aria-hidden="true"></svg>
        ${match.terms.map((t,i)=>nodeTemplate(t,'left',i)).join('')}
        ${match.right.map((t,i)=>nodeTemplate(t,'right',i)).join('')}
      </div>
      <div class="board-bottom"><span>${done?'채점 완료':`${linked} / ${n}쌍 연결`}</span><button class="text-button" data-action="${done?'toggle-solutions':'reset-connections'}" ${!linked&&!done?'disabled':''}>${done?(match.showSolutions?'정답선 숨기기':'정답선 보기'):'초기화'}</button></div>
    </section>
    ${done?`<section class="result-panel" aria-label="연결 결과"><div class="result-summary"><div><h2>정답률 <strong>${match.result.accuracy}%</strong></h2><p>${n}쌍 중 ${match.result.correct}쌍 정답 · ${duration(match.durationMs)}</p></div><div class="result-actions">${recording?`<button class="primary-button" data-action="save-match" ${match.saved?'disabled':''}>${match.saved?'저장됨':'결과 저장'}</button>`:''}<button class="${recording?'text-button':'primary-button'}" data-action="start-match">다시 하기</button></div></div><p class="save-note">${recording?(match.saved?'이 결과를 실험 기록에 저장했어요.':'결과 저장을 눌러야 기록에 남아요.'):'연습 결과는 저장하지 않아요.'}</p><p class="result-note">${dataset.isDemo?'예시 문항의 정답률로, 실제 이해도를 나타내지 않습니다.':'등록된 정답 쌍을 기준으로 채점했습니다.'}</p></section>`:
      `<div class="match-actions"><span class="timer">진행 시간 <span id="timer">${duration(performance.now()-match.started)}</span></span><button class="primary-button" data-action="submit" ${linked!==n?'disabled':''}>결과 확인</button></div>`}
  </main>`;
}
function cardBackText(term) {
  return [term.everyday, term.conversational].filter(Boolean).join(', ');
}
function categoryName(name) {
  return dataset.categoryLabels?.[name] || name || '미분류';
}
function categoryLabel(name) {
  return `<span class="category-label"><span lang="en">${escapeHTML(name)}</span><span class="category-translation">(${escapeHTML(categoryName(name))})</span></span>`;
}
function cardLabel(term, flipped) {
  return `${categoryName(term.category)}, ${categoryName(term.subcategory)}, ${term.expertOriginal} (${term.expert}), ${flipped?`${cardBackText(term)}, 전문용어 보기`:'일상어와 구어체 보기'}`;
}
function cardTemplate(term) {
  const flipped = cards.flipped.has(term.id);
  return `<button class="flash-card ${flipped?'is-flipped':''}" data-action="flip" data-id="${term.id}" aria-label="${escapeHTML(cardLabel(term,flipped))}" aria-pressed="${flipped}">
    <span class="flash-inner">
      <span class="flash-face flash-front" aria-hidden="${flipped}"><span class="card-term"><span class="card-word" lang="en">${escapeHTML(term.expertOriginal)}</span><span class="card-translation">(${escapeHTML(term.expert)})</span></span><span class="card-hint">${icon('flip',14)}뒤집기</span></span>
      <span class="flash-face flash-back" aria-hidden="${!flipped}"><span class="card-side"><span lang="en">${escapeHTML(term.expertOriginal)}</span> <span class="card-translation">(${escapeHTML(term.expert)})</span></span><span class="card-copy"><span class="card-word">${escapeHTML(term.everyday)}</span>${term.conversational?`<span class="card-conversational">${escapeHTML(term.conversational)}</span>`:''}</span><span class="card-hint">${icon('flip',14)}뒤집기</span></span>
    </span>
  </button>`;
}
function visibleCardTerms() {
  return cards.order.filter(term => (!cards.category || term.category === cards.category) && (!cards.subcategory || term.subcategory === cards.subcategory));
}
function subcategoryOptionsTemplate() {
  const selectedGroup = groupTermsByCategory(cards.order).find(group => group.name === cards.category);
  return `<button class="category-filter" data-action="filter-subcategory" data-subcategory="" aria-pressed="${!cards.subcategory}" ${selectedGroup?'':'disabled'}>전체</button>
    ${selectedGroup?selectedGroup.subgroups.map(group=>`<button class="category-filter" data-action="filter-subcategory" data-subcategory="${escapeHTML(group.name)}" aria-pressed="${cards.subcategory===group.name}">${categoryLabel(group.name)}</button>`).join(''):'<span class="filter-placeholder">대분류를 선택해 주세요.</span>'}`;
}
function filterCards(button) {
  const major = button.dataset.action === 'filter-category';
  const value = (major ? button.dataset.category : button.dataset.subcategory) || null;
  if (value === (major ? cards.category : cards.subcategory)) return;
  const scroll = { left: window.scrollX, top: window.scrollY, behavior: 'instant' };
  const groups = $('.wordbook-groups');
  // Keep enough space below the controls to prevent short results clamping the scroll.
  groups.style.minHeight = `${Math.max(0, window.innerHeight - groups.getBoundingClientRect().top)}px`;
  if (major) {
    cards.category = value;
    cards.subcategory = null;
    $('#subcategory-options').innerHTML = subcategoryOptionsTemplate();
  } else cards.subcategory = value;
  document.querySelectorAll('[data-action="filter-category"]').forEach(option=>option.setAttribute('aria-pressed',String((option.dataset.category||null)===cards.category)));
  document.querySelectorAll('[data-action="filter-subcategory"]').forEach(option=>option.setAttribute('aria-pressed',String((option.dataset.subcategory||null)===cards.subcategory)));
  document.querySelectorAll('.wordbook-group').forEach(group=>{
    group.hidden = Boolean(cards.category && group.dataset.category !== cards.category);
    group.querySelectorAll('.wordbook-subgroup').forEach(subgroup=>{
      subgroup.hidden = Boolean(cards.subcategory && subgroup.dataset.subcategory !== cards.subcategory);
    });
  });
  const count = visibleCardTerms().length;
  groups.setAttribute('aria-label',`단어 카드 ${count}장`);
  window.scrollTo(scroll);
  say(`${value?categoryName(value):major?'전체':'중분류 전체'}, 단어 카드 ${count}장`);
}
function cardsTemplate() {
  const allGroups = groupTermsByCategory(cards.order);
  const visibleTerms = visibleCardTerms();
  return `<main id="main" class="work-page cards-page">
    <div class="work-topline"><button class="text-back" data-action="home">${icon('back',17)}처음으로</button>${demoNote()}</div>
    <div class="work-heading"><h1>단어장</h1><p>궁금한 카드를 눌러 일상어와 구어체 표현을 확인해 보세요.</p></div>
    <div class="wordbook-filters">
      <div class="category-filter-row"><span class="filter-label" id="major-filter-label">대분류</span><div class="category-options" role="group" aria-labelledby="major-filter-label">
        <button class="category-filter" data-action="filter-category" data-category="" aria-pressed="${!cards.category}">전체</button>
        ${allGroups.map(group=>`<button class="category-filter" data-action="filter-category" data-category="${escapeHTML(group.name)}" aria-pressed="${cards.category===group.name}">${categoryLabel(group.name)}</button>`).join('')}
      </div></div>
      <div class="category-filter-row"><span class="filter-label" id="minor-filter-label">중분류</span><div id="subcategory-options" class="category-options" role="group" aria-labelledby="minor-filter-label">${subcategoryOptionsTemplate()}</div></div>
    </div>
    <div class="wordbook-groups" aria-label="단어 카드 ${visibleTerms.length}장">${allGroups.map((group,i)=>`
      <section class="wordbook-group" data-category="${escapeHTML(group.name)}" aria-labelledby="category-${i}" ${cards.category&&cards.category!==group.name?'hidden':''}>
        <h2 class="wordbook-group-title" id="category-${i}"><span class="classification-level">대분류</span>${categoryLabel(group.name)}</h2>
        ${group.subgroups.map((subgroup,j)=>`<section class="wordbook-subgroup" data-subcategory="${escapeHTML(subgroup.name)}" aria-labelledby="subcategory-${i}-${j}" ${cards.subcategory&&cards.subcategory!==subgroup.name?'hidden':''}>
          <h3 class="wordbook-subgroup-title" id="subcategory-${i}-${j}"><span class="classification-level">중분류</span>${categoryLabel(subgroup.name)}</h3>
          <div class="flash-grid">${subgroup.terms.map(cardTemplate).join('')}</div>
        </section>`).join('')}
      </section>`).join('')}</div>
  </main>`;
}
function render(focus = false) {
  resizeObserver?.disconnect();
  $('#app').innerHTML = header() + (view === 'home' ? homeTemplate() : view === 'match' ? matchTemplate() : cardsTemplate()) + footer();
  if (view === 'match') { resizeObserver = new ResizeObserver(drawLines); resizeObserver.observe($('#match-board')); document.querySelectorAll('.node-wrap').forEach(node=>resizeObserver.observe(node)); requestAnimationFrame(drawLines); }
  if (focus) { const main = $('#main'); main.tabIndex = -1; main.focus({ preventScroll: true }); window.scrollTo(0,0); }
}
function readSettings(requireParticipant = false) {
  if (view !== 'home') return true;
  const next = $('#participant').value.trim();
  participant = next;
  recording = $('#recording-mode').value === 'experiment';
  count = Number($('#term-count').value);
  if (requireParticipant && recording && !participant) {
    $('#participant').setCustomValidity('기록 모드에서는 참여 번호가 필요합니다.');
    $('#participant').reportValidity();
    $('#participant').focus();
    return false;
  }
  return true;
}
function startMatch() {
  if (!supportedScreen.matches) return;
  if (!readSettings(true)) return;
  const terms = shuffle(dataset.terms).slice(0,count);
  match = { terms, right: shuffle(terms), connections: {}, selected: null, result: null, showSolutions: false,
    started: performance.now(), startedAt: new Date().toISOString(), pausedAt: null, connectionCount: 0, revisionCount: 0, saved: false, record: null };
  view = 'match'; render(true);
}
function startCards() {
  if (!supportedScreen.matches) return;
  readSettings();
  cards = { order: [...dataset.terms], flipped: new Set(), category: null, subcategory: null };
  view = 'cards'; render(true);
}
function link(left, right) {
  if (match.result) return;
  if (match.connections[left] !== right) {
    if (match.connections[left] || Object.values(match.connections).includes(right)) match.revisionCount++;
    match.connections = connectPair(match.connections, left, right, match.terms.map(t=>t.id)); match.connectionCount++;
  }
  match.selected = null; render();
  $(`.node.left[data-id="${left}"]`)?.focus({ preventScroll: true });
  say(`${Object.keys(match.connections).length}쌍 연결되었습니다.`);
}
function chooseNode(side,id) {
  if (match.result) return;
  const selected = match.selected;
  if (selected && selected.side !== side) { link(side==='left'?id:selected.id, side==='right'?id:selected.id); return; }
  match.selected = selected?.id===id && selected.side===side ? null : { side,id };
  render(); $(`.node.${side}[data-id="${id}"]`)?.focus({ preventScroll: true });
  say(match.selected ? '반대편에서 연결할 블록을 선택해 주세요.' : '선택을 취소했습니다.');
}
function submit() {
  if (match.result) return;
  try { match.result = evaluate(match.terms,match.connections); } catch(error) { toast(error.message); return; }
  const base = sessionBase('matching',match.startedAt,match.started); match.durationMs = base.durationMs;
  match.record = { ...base, responseType: 'conversational', total: match.result.total, correct: match.result.correct, accuracy: match.result.accuracy,
    completed: true, connectionCount: match.connectionCount, revisionCount: match.revisionCount,
    leftOrder: match.terms.map(t=>t.id), rightOrder: match.right.map(t=>t.id), items: match.result.answers };
  render(); $('.result-panel').tabIndex=-1; $('.result-panel').focus({ preventScroll: true });
  say(`${match.result.total}쌍 중 ${match.result.correct}쌍 정답, 정답률 ${match.result.accuracy}퍼센트입니다.`);
}
function anchor(side,id) {
  const node = $(`.node.${side}[data-id="${id}"]`);
  const box = $('#match-board').getBoundingClientRect(); const pin = $('.node-pin',node).getBoundingClientRect();
  return {x:pin.x+pin.width/2-box.x,y:pin.y+pin.height/2-box.y};
}
function curve(a,b,cls='') { const d=Math.max(30,Math.abs(b.x-a.x)*.52); return `<path class="${cls}" d="M${a.x},${a.y} C${a.x+d},${a.y} ${b.x-d},${b.y} ${b.x},${b.y}"/>`; }
function drawLines() {
  if(!supportedScreen.matches || view!=='match' || !$('#connections')) return;
  const board=$('#match-board'), svg=$('#connections'); svg.setAttribute('viewBox',`0 0 ${board.clientWidth} ${board.clientHeight}`);
  let paths=Object.entries(match.connections).map(([l,r])=>curve(anchor('left',l),anchor('right',r),match.result?(l===r?'correct-line':'incorrect-line'):'')).join('');
  if(match.result&&match.showSolutions) paths+=match.terms.filter(t=>match.connections[t.id]!==t.id).map(t=>curve(anchor('left',t.id),anchor('right',t.id),'solution-line')).join('');
  if(drag?.moving) {
    const rect=board.getBoundingClientRect(),point={x:drag.x-rect.x,y:drag.y-rect.y},start=anchor(drag.side,drag.id);
    paths+=curve(drag.side==='left'?start:point,drag.side==='left'?point:start,'preview-line');
  }
  svg.innerHTML=paths;
}
function download(contents,type,name) {
  const url=URL.createObjectURL(new Blob([contents],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function showRecords() {
  const dialog=$('#records-dialog');
  dialog.innerHTML=`<div class="dialog-heading"><div><h2 id="records-title">실험 기록</h2></div><button class="icon-button" data-action="close-records" aria-label="기록 닫기">${icon('close')}</button></div><p class="dialog-description">저장한 결과를 모아볼 수 있어요. 이 브라우저에만 보관되며, 이전에 자동 저장된 기록도 유지됩니다.</p>${records.length?`<div class="record-list">${[...records].reverse().map(r=>`<article class="record-row"><div><strong>${r.mode==='matching'?'연결하기':'이전 단어장 기록'}</strong><span>${escapeHTML(r.participant||'참여 번호 없음')} · ${new Date(r.endedAt).toLocaleString('ko-KR')}</span></div><div><strong>${r.mode==='matching'?`${r.accuracy}%`:`${r.items.filter(i=>i.seen).length}/${r.total}장`}</strong><span>${duration(r.durationMs)}${r.isDemo?' · 예시':''}</span></div></article>`).join('')}</div>`:'<div class="empty-records">아직 저장된 기록이 없어요.<br>기록 모드에서 실험한 뒤 저장해 주세요.</div>'}<div class="dialog-actions"><button class="secondary-button" data-action="export-json" ${!records.length?'disabled':''}>원본 기록 내려받기</button><button class="primary-button" data-action="export-csv" ${!records.length?'disabled':''}>${icon('download',18)}표로 내려받기</button></div>`;
  dialog.showModal();
}

document.addEventListener('change',event=>{
  if (event.target.id !== 'recording-mode') return;
  recording = event.target.value === 'experiment';
  const input = $('#participant');
  input.disabled = !recording;
  input.required = recording;
  input.setCustomValidity('');
  $('#recording-hint').textContent = recording ? '연결하기는 참여 번호를 입력해야 기록할 수 있어요.' : '연결하기는 기록을 남기지 않는 연습 모드예요.';
});
document.addEventListener('input',event=>{
  if (event.target.id === 'participant') event.target.setCustomValidity('');
});
document.addEventListener('click',event=>{
  if(!supportedScreen.matches||suppressClick)return;
  const button=event.target.closest('button');if(!button||button.disabled)return;
  if(button.matches('.node')){chooseNode(button.dataset.side,button.dataset.id);return;}
  switch(button.dataset.action){
    case 'home': readSettings();view='home';render(true);break;
    case 'start-match':startMatch();break;
    case 'start-cards':startCards();break;
    case 'records':showRecords();break;
    case 'close-records':$('#records-dialog').close();break;
    case 'submit':submit();break;
    case 'save-match':if(match.result&&!match.saved&&recording){match.saved=saveRecord(match.record);render();say(match.saved?'결과를 저장했습니다.':'결과를 저장하지 못했습니다.');}break;
    case 'disconnect':delete match.connections[button.dataset.id];match.revisionCount++;match.selected=null;render();say('연결을 해제했습니다.');break;
    case 'reset-connections':match.revisionCount+=Object.keys(match.connections).length;match.connections={};match.selected=null;render();say('연결을 초기화했습니다.');break;
    case 'toggle-solutions':match.showSolutions=!match.showSolutions;render();break;
    case 'flip':flipCard(button);break;
    case 'filter-category':
    case 'filter-subcategory':filterCards(button);break;
    case 'export-csv':download(resultsToCSV(records),'text/csv;charset=utf-8',`coffee-pilot-${new Date().toISOString().slice(0,10)}.csv`);break;
    case 'export-json':download(JSON.stringify(records,null,2),'application/json',`coffee-pilot-${new Date().toISOString().slice(0,10)}.json`);break;
  }
});
function flipCard(card) {
  const index = cards.order.findIndex(term => term.id === card.dataset.id);
  if (index < 0) return;
  const term = cards.order[index];
  const flipped = !cards.flipped.has(term.id);
  if (flipped) cards.flipped.add(term.id);
  else cards.flipped.delete(term.id);
  card.classList.toggle('is-flipped', flipped);
  card.setAttribute('aria-pressed', String(flipped));
  card.setAttribute('aria-label', cardLabel(term,flipped));
  $('.flash-front',card).setAttribute('aria-hidden',String(flipped));
  $('.flash-back',card).setAttribute('aria-hidden',String(!flipped));
  say(`${term.expertOriginal} (${term.expert}), ${flipped?cardBackText(term):'전문용어'}`);
}
document.addEventListener('keydown',event=>{
  if(!supportedScreen.matches)return;
  if($('#records-dialog').open||event.target.matches('input,textarea,select'))return;
  if(view==='match'&&event.key==='Escape'&&match.selected){match.selected=null;render();say('선택을 취소했습니다.');}
});
document.addEventListener('pointerdown',event=>{
  if(!supportedScreen.matches)return;
  const node=event.target.closest('.node');if(!node||view!=='match'||match.result||event.button!==0)return;
  drag={side:node.dataset.side,id:node.dataset.id,startX:event.clientX,startY:event.clientY,x:event.clientX,y:event.clientY,moving:false,pointerId:event.pointerId};
  node.setPointerCapture(event.pointerId);
});
document.addEventListener('pointermove',event=>{
  if(!drag||event.pointerId!==drag.pointerId)return;
  drag.x=event.clientX;drag.y=event.clientY;
  if(Math.hypot(drag.x-drag.startX,drag.y-drag.startY)>6)drag.moving=true;
  if(drag.moving){event.preventDefault();drawLines();}
});
document.addEventListener('pointerup',event=>{
  if(!drag||event.pointerId!==drag.pointerId)return;
  const current=drag;drag=null;
  if(current.moving){suppressClick=true;setTimeout(()=>{suppressClick=false;},0);const target=document.elementFromPoint(event.clientX,event.clientY)?.closest('.node');
    if(target&&target.dataset.side!==current.side)link(current.side==='left'?current.id:target.dataset.id,current.side==='right'?current.id:target.dataset.id);else drawLines();}
});
document.addEventListener('pointercancel',()=>{drag=null;drawLines();});
setInterval(()=>{if(supportedScreen.matches&&view==='match'&&!match.result&&$('#timer'))$('#timer').textContent=duration(performance.now()-match.started);},1000);

try {
  const response=await fetch(new URL('../data/terms.json',import.meta.url));
  if(!response.ok)throw new Error('문항 데이터를 불러오지 못했습니다.');
  dataset=validateDataset(await response.json());count=Math.min(8,dataset.terms.length);render();
} catch(error) {
  $('#app').innerHTML=`<main class="loading error"><h1>잠시, 문항을 확인해 주세요.</h1><p>${escapeHTML(error.message)}</p><p>로컬 서버를 실행한 뒤 다시 열어 주세요.</p><button onclick="location.reload()">다시 불러오기</button></main>`;
}
