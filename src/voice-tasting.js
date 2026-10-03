import { createSpeechController } from './speech.js';
import { tastingTurns, voiceTastingPayload } from './voice-model.js';
import { createVoiceOrb, voiceOrbMarkup } from './voice-orb.js';

export function createVoiceTasting({getSession,getPilot,shell,scale,radios,button,escapeHTML,render,finish,pauseClock,resumeClock}) {
  let advanceTimer = null;
  const orb = createVoiceOrb();
  const mic = '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><rect x="8" y="2" width="8" height="13" rx="4"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8"/></svg>';
  const pauseIcon = '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>';
  const engine = createSpeechController({onState:update,onFinal:text => accept(text,'answered')});
  function ensure(s) { s.voiceAnswers ||= {}; s.voiceTurn ??= 0; s.voiceCaptions ??= false; }
  function turns(s) { return tastingTurns(getPilot(),s.coffeeId); }
  function active() { const s = getSession(); return s && s.phase === 'voice-conversation' && !s.record ? s : null; }
  function clearAdvance() { clearTimeout(advanceTimer); advanceTimer = null; }
  function pause() { clearAdvance(); engine.stop(); const s = getSession(); if (s && !s.record) pauseClock(s); }
  function play() {
    clearAdvance(); const s = active(); if (!s) return;
    resumeClock(s); engine.speak(turns(s)[s.voiceTurn].question);
  }
  function listen() { clearAdvance(); const s = active(); if (s) { resumeClock(s); engine.listen(); } }
  function accept(text,status) {
    const s = active(); if (!s) return;
    clearAdvance();
    const all = turns(s), turn = all[s.voiceTurn];
    s.touched = true;
    s.voiceAnswers[turn.id] = {text:text.trim(),status,inputMode:status === 'answered' ? 'voice' : 'button',answeredAt:new Date().toISOString()};
    s.voiceTurn++;
    if (s.voiceTurn === all.length) {
      engine.stop(); s.phase = 'voice-summary'; render(true);
      engine.speak(getPilot().voice.closing,{autoListen:false});
    } else {
      render();
      // Give the recognized response a short visible confirmation before the next question.
      advanceTimer = setTimeout(() => { if (active() === s) play(); },700);
    }
  }
  function mainLabel(state) {
    if (state.status === 'listening') return '답변 마치기';
    if (state.status === 'connecting') return '마이크 연결 중';
    if (state.status === 'speaking') return '말로 답하기';
    if (state.status === 'paused') return '이어서 대화';
    if (state.status === 'error') return state.error?.startsWith('speech-') ? '다시 듣기' : '다시 말하기';
    return '말로 답하기';
  }
  function update(state = engine.getState()) {
    const s = active(), root = document.querySelector('.voice-room');
    if (!s || !root) return;
    root.dataset.state = state.status;
    orb.update(root.querySelector('.voice-orb'),state.status,state.transcript);
    const stateText = root.querySelector('#voice-status');
    stateText.textContent = state.message;
    const currentButton = root.querySelector('[data-action="voice-main"]');
    currentButton.disabled = ['connecting','processing'].includes(state.status);
    currentButton.setAttribute('aria-label',mainLabel(state));
    currentButton.setAttribute('aria-pressed',String(state.status === 'listening'));
    root.querySelector('#voice-main-label').textContent = mainLabel(state);
    const live = root.querySelector('#voice-transcript');
    const previous = turns(s)[s.voiceTurn-1];
    live.textContent = state.transcript || (previous ? s.voiceAnswers[previous.id]?.text || '이전 질문은 건너뛰었어요.' : '말씀하신 내용이 여기에 표시됩니다.');
    root.querySelector('#voice-speaker-label').textContent = state.transcript ? '지금 하는 말' : '방금 한 말';
    root.querySelector('[data-action="voice-pause"]').disabled = state.status === 'paused';
  }
  function template(s) {
    ensure(s);
    if (s.phase === 'intake') s.phase = 'voice-setup';
    const pilot = getPilot();
    if (s.phase === 'voice-setup') {
      const d = s.drafts['voice-setup'] || {};
      const available = engine.capabilities.recognition && engine.capabilities.synthesis;
      return shell('커피 한 잔, 말로 나눠요.','질문을 듣고, 떠오르는 향과 맛을 편하게 이야기해 주세요.',`<form class="form-panel voice-setup" data-form="voice-setup"><div class="voice-intro-icon" aria-hidden="true">${mic}</div><p class="voice-intro">마이크로 대화하는 시음 목업</p><p class="hint voice-intro-copy">향을 맡고, 한 모금 마시고, 내 취향을 이야기해요.<br>질문이 끝나면 마이크가 켜지고 답변을 기다립니다.</p><label class="select-field">시음할 커피<select name="coffeeId" required>${pilot.coffees.map(c => `<option value="${c.id}" ${d.coffeeId === c.id ? 'selected' : ''}>${escapeHTML(c.name)}</option>`).join('')}</select></label>${scale('지금 내 커피 취향을 얼마나 설명할 수 있나요?','clarity',d.clarity)}${!available ? '<p class="voice-support" role="status">이 브라우저는 음성 대화를 지원하지 않아요. 음성 인식이 지원되는 Chrome 등의 브라우저로 열어 주세요.</p>' : ''}<button class="primary-button voice-start" type="submit" ${!available ? 'disabled' : ''}>${mic} 음성 대화 시작</button><p class="voice-privacy">마이크 접근을 허용해 주세요. 음성은 브라우저의 인식 서비스로 전달될 수 있습니다. 이 사이트는 원본 녹음을 저장하지 않으며, 실험 기록에는 인식된 문장만 남깁니다.</p><p class="voice-demo-label">준비된 대본으로 진행하는 음성 목업입니다.</p></form>`,s);
    }
    if (s.phase === 'voice-summary') {
      const d = s.drafts['voice-summary'] || {};
      return shell('오늘의 대화를 마쳤어요.','느낀 점과 다음에 고르고 싶은 커피를 말로 정리했어요.',`<form class="form-panel" data-form="voice-summary">${scale('지금 내 커피 취향을 얼마나 설명할 수 있나요?','clarity',d.clarity)}${radios('준비된 맛 설명은 내 경험과 어땠나요?','relation',['대체로 맞아요','다르게 느꼈어요','아직 모르겠어요'],d.relation)}<details class="voice-review"><summary>내가 말한 내용 확인하기</summary>${turns(s).map(turn => `<div><strong>${escapeHTML(turn.label)}</strong><p>${escapeHTML(s.voiceAnswers[turn.id]?.text || '건너뜀')}</p></div>`).join('')}</details><p class="hint">말한 내용은 음성 인식으로 옮겨졌어요. 수정하고 싶다면 ‘다시 답하기’를 눌러 주세요.</p><div class="form-actions">${button('다시 답하기','voice-back')}<button class="primary-button" type="submit">내 취향 정리 보기</button></div></form>`,s);
    }
    const all = turns(s), turn = all[s.voiceTurn], state = engine.getState();
    return `<main id="main" class="voice-page" tabindex="-1"><div class="voice-topline"><button class="text-back" data-action="home" aria-label="대화를 멈추고 처음으로">← 처음으로</button><span class="voice-session-note">${s.recordingMode === 'experiment' ? '기록 모드 · '+escapeHTML(s.participant) : '연습 · 기록하지 않음'}</span></div><div class="voice-stage"><span>시음 음성 대화</span><span>${s.voiceTurn+1} / ${all.length}</span></div><div class="voice-track" role="progressbar" aria-label="시음 대화 진행" aria-valuenow="${s.voiceTurn}" aria-valuemin="0" aria-valuemax="${all.length}"><span style="width:${s.voiceTurn/all.length*100}%"></span></div>
    <section class="voice-room" data-state="${state.status}" aria-labelledby="voice-topic"><p class="voice-topic-label">지금 나눌 이야기</p><h1 id="voice-topic">${escapeHTML(turn.label)}</h1><div class="voice-orb" aria-hidden="true">${voiceOrbMarkup()}</div><p id="voice-status" class="voice-status" role="status">${escapeHTML(state.message)}</p><div class="voice-caption" ${!s.voiceCaptions ? 'hidden' : ''}><p class="caption-role">시음 도우미</p><p>${escapeHTML(turn.question)}</p><p id="voice-speaker-label" class="caption-role">방금 한 말</p><p id="voice-transcript">말씀하신 내용이 여기에 표시됩니다.</p></div><div class="voice-controls"><button class="voice-small-control" data-action="voice-repeat" aria-label="현재 질문 다시 듣기"><span aria-hidden="true">↻</span>다시 듣기</button><div class="voice-mic-wrap"><button class="voice-mic" data-action="voice-main" aria-label="${mainLabel(state)}" aria-pressed="false">${mic}</button><span id="voice-main-label">${mainLabel(state)}</span></div><button class="voice-small-control" data-action="voice-pause" aria-label="대화와 마이크 잠시 멈추기">${pauseIcon}잠시 멈춤</button></div><div class="voice-utilities"><button data-action="voice-captions" aria-pressed="${s.voiceCaptions}">자막 ${s.voiceCaptions ? '끄기' : '켜기'}</button><button data-action="voice-back" ${s.voiceTurn === 0 ? 'disabled' : ''}>이전 답변 다시</button><button data-action="voice-skip">질문 건너뛰기</button></div><p class="voice-demo-label">예시 대본 · 원본 음성 저장 없음</p></section></main>`;
  }
  function submit(form) {
    const s = getSession(); if (!s) return false;
    const d = Object.fromEntries(new FormData(form));
    if (form.dataset.form === 'voice-setup') {
      if (!engine.capabilities.recognition || !engine.capabilities.synthesis) return true;
      s.coffeeId = d.coffeeId; s.before = {clarity:Number(d.clarity)};
      s.voiceAnswers = {}; s.voiceTurn = 0; s.phase = 'voice-conversation'; s.touched = true;
      render(true); play(); return true;
    }
    if (form.dataset.form === 'voice-summary') {
      s.after = {clarity:Number(d.clarity),relation:d.relation};
      pause(); finish(s,voiceTastingPayload(s,getPilot())); return true;
    }
    return false;
  }
  function handle(action) {
    if (!action.startsWith('voice-')) return false;
    const s = getSession(); if (!s || s.record) return true;
    if (action === 'voice-repeat') play();
    else if (action === 'voice-main') {
      const state = engine.getState();
      if (state.status === 'listening') engine.finishListening();
      else if (state.status === 'paused' || state.error?.startsWith('speech-')) play();
      else if (!['connecting','processing'].includes(state.status)) listen();
    } else if (action === 'voice-pause') pause();
    else if (action === 'voice-skip') { engine.stop(); accept('','skipped'); }
    else if (action === 'voice-back') {
      if (s.voiceTurn <= 0) return true;
      pause(); s.voiceTurn--; s.phase = 'voice-conversation';
      for (const turn of turns(s).slice(s.voiceTurn)) delete s.voiceAnswers[turn.id];
      render(true); play();
    } else if (action === 'voice-captions') {
      s.voiceCaptions = !s.voiceCaptions;
      document.querySelector('.voice-caption').hidden = !s.voiceCaptions;
      const control = document.querySelector('[data-action="voice-captions"]');
      control.textContent = s.voiceCaptions ? '자막 끄기' : '자막 켜기'; control.setAttribute('aria-pressed',String(s.voiceCaptions));
      update();
    }
    return true;
  }
  return {template,submit,handle,pause,sync:update};
}
