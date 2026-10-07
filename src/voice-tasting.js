import { createFlavorDetector, finalizeMentionEvent } from './flavor-detection.js';
import { createSpeechController } from './speech.js';
import { tastingTurns, voiceTastingPayload } from './voice-model.js';
import { createVoiceOrb, voiceOrbMarkup } from './voice-orb.js';

export function createVoiceTasting({getSession,getPilot,getDataset,research,getResearchCode,shell,scale,radios,button,escapeHTML,render,finish,pauseClock,resumeClock}) {
  let advanceTimer = null;
  const orb = createVoiceOrb();
  const detect = createFlavorDetector(getDataset());
  const mic = '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><rect x="8" y="2" width="8" height="13" rx="4"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8"/></svg>';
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
    if(status==='answered' && s.recordingMode==='experiment'){
      const event=finalizeMentionEvent({session:s,turn,text,attempt:s.recognitionAttempt,detect});
      (s.fwEvents ||= []).push(event);
      research.enqueue(s,event);
    }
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
    if(s.recordingMode==='experiment'){
      if(state.status==='connecting') s.recognitionAttempt={id:crypto.randomUUID(),firstSeen:{}};
      if(state.status==='listening' && state.transcript && s.recognitionAttempt){
        const counts=new Map(), now=Date.now();
        for(const match of detect(state.transcript)){
          const n=counts.get(match.id)||0;counts.set(match.id,n+1);
          const observations=s.recognitionAttempt.firstSeen[match.id] ||= [];
          observations[n] ||= {at:new Date(now).toISOString(),elapsedMs:Math.max(0,now-Date.parse(s.startedAt))};
        }
      }
    }
    root.dataset.state = state.status;
    orb.update(root.querySelector('.voice-orb'),state.status,state.transcript);
    const stateText = root.querySelector('#voice-status');
    stateText.textContent = state.status==='error'?state.message:({speaking:'질문을 듣는 중',listening:'듣고 있어요',paused:'잠시 멈춤',processing:'답변 확인 중',connecting:'마이크 연결 중',idle:''}[state.status]||'');
    const currentButton = root.querySelector('[data-action="voice-main"]');
    currentButton.disabled = ['connecting','processing'].includes(state.status);
    currentButton.setAttribute('aria-label',mainLabel(state));
    currentButton.setAttribute('aria-pressed',String(state.status === 'listening'));
    root.querySelector('#voice-main-label').textContent = mainLabel(state);
    const live = root.querySelector('#voice-transcript');
    const previous = turns(s)[s.voiceTurn-1];
    live.textContent = state.transcript || (previous ? s.voiceAnswers[previous.id]?.text || '이전 질문은 건너뛰었어요.' : '말씀하신 내용이 여기에 표시됩니다.');
    root.querySelector('#voice-speaker-label').textContent = state.transcript ? '지금 하는 말' : '방금 한 말';
    root.querySelector('[data-action="voice-pause"]').hidden = state.status === 'paused';
  }
  function template(s) {
    ensure(s);
    if (s.phase === 'intake') s.phase = 'voice-setup';
    const pilot = getPilot();
    if (s.phase === 'voice-setup') {
      const d = s.drafts['voice-setup'] || {};
      const available = engine.capabilities.recognition && engine.capabilities.synthesis;
      return shell('시음 음성 대화',`<form class="form-panel voice-setup" data-form="voice-setup"><label class="select-field">시음할 커피<select name="coffeeId" required>${pilot.coffees.map(c => `<option value="${c.id}" ${d.coffeeId === c.id ? 'selected' : ''}>${escapeHTML(c.name)}</option>`).join('')}</select></label>${scale('지금 내 커피 취향을 얼마나 설명할 수 있나요?','clarity',d.clarity)}${!available ? '<p class="voice-support" role="status">이 브라우저는 음성 대화를 지원하지 않아요. 음성 인식이 지원되는 Chrome 등의 브라우저로 열어 주세요.</p>' : ''}<button class="primary-button voice-start" type="submit" ${!available ? 'disabled' : ''}>음성 대화 시작</button><p class="voice-privacy">질문이 끝나면 마이크가 켜집니다. 음성은 브라우저 인식 서비스로 전달될 수 있습니다. 실험 모드에서는 용어와 발화 문장이 서버에 기록되며 원본 녹음은 저장하지 않습니다.</p><p class="voice-demo-label">예시 대본으로 진행하는 음성 목업</p></form>`,s);
    }
    if (s.phase === 'voice-summary') {
      const d = s.drafts['voice-summary'] || {};
      return shell('시음 돌아보기',`<form class="form-panel" data-form="voice-summary">${scale('지금 내 커피 취향을 얼마나 설명할 수 있나요?','clarity',d.clarity)}${radios('준비된 맛 설명은 내 경험과 어땠나요?','relation',['대체로 맞아요','다르게 느꼈어요','아직 모르겠어요'],d.relation)}<details class="voice-review"><summary>내가 말한 내용 확인하기</summary>${turns(s).map(turn => `<div><strong>${escapeHTML(turn.label)}</strong><p>${escapeHTML(s.voiceAnswers[turn.id]?.text || '건너뜀')}</p></div>`).join('')}</details><p class="hint">수정하려면 ‘다시 답하기’를 눌러 주세요.</p><div class="form-actions">${button('다시 답하기','voice-back')}<button class="primary-button" type="submit">내 취향 정리 보기</button></div></form>`,s);
    }
    const all = turns(s), turn = all[s.voiceTurn], state = engine.getState();
    return `<main id="main" class="voice-page" tabindex="-1"><div class="voice-topline"><button class="text-back" data-action="home" aria-label="대화를 멈추고 처음으로">나가기</button><span class="voice-session-note">${s.voiceTurn+1} / ${all.length}</span></div>
    <section class="voice-room" data-state="${state.status}" aria-labelledby="voice-topic"><h1 id="voice-topic">${escapeHTML(turn.label)}</h1><div class="voice-orb" aria-hidden="true">${voiceOrbMarkup()}</div><p id="voice-status" class="voice-status" role="status"></p><div class="voice-caption" ${!s.voiceCaptions ? 'hidden' : ''}><p class="caption-role">질문</p><p>${escapeHTML(turn.question)}</p><p id="voice-speaker-label" class="caption-role">방금 한 말</p><p id="voice-transcript"></p></div><div class="voice-controls"><div class="voice-mic-wrap"><button class="voice-mic" data-action="voice-main" aria-label="${mainLabel(state)}" aria-pressed="false">${mic}</button><span id="voice-main-label">${mainLabel(state)}</span></div></div><div class="voice-bottom"><button class="text-button" data-action="voice-pause">잠시 멈춤</button><details class="voice-options"><summary>더 보기</summary><div class="voice-utilities"><button data-action="voice-repeat">다시 듣기</button><button data-action="voice-captions" aria-pressed="${s.voiceCaptions}">자막 ${s.voiceCaptions ? '끄기' : '켜기'}</button><button data-action="voice-back" ${s.voiceTurn===0?'disabled':''}>이전 답변 다시</button><button data-action="voice-skip">질문 건너뛰기</button></div></details></div></section></main>`;
  }
  function submit(form) {
    const s = getSession(); if (!s) return false;
    const d = Object.fromEntries(new FormData(form));
    if (form.dataset.form === 'voice-setup') {
      if (!engine.capabilities.recognition || !engine.capabilities.synthesis) return true;
      s.coffeeId = d.coffeeId; s.before = {clarity:Number(d.clarity)};
      s.voiceAnswers = {}; s.voiceTurn = 0; s.fwEvents=[];
      if(s.recordingMode==='experiment') research.connect(s,getResearchCode()); s.phase = 'voice-conversation'; s.touched = true;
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
