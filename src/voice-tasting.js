import { tastingTurns, wozTastingPayload } from './voice-model.js';
import { createVoiceOrb, voiceOrbMarkup } from './voice-orb.js';

export function createVoiceTasting({getSession,getPilot,shell,scale,radios,button,escapeHTML,render,finish,pauseClock,resumeClock}) {
  const orb = createVoiceOrb();
  const mic = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><rect x="8" y="2" width="8" height="13" rx="4"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8"/><path class="voice-mic-slash" d="M3 3l18 18"/></svg>';
  // This switch only controls the mock interface, never a microphone or speech service.
  function ensure(s) { s.wozSteps ||= {}; s.voiceTurn ??= 0; s.showQuestion ??= false; s.mockMicOn ??= true; }
  function turns(s) { return tastingTurns(getPilot(),s.coffeeId); }
  function active() { const s = getSession(); return s && s.phase === 'voice-conversation' && !s.record ? s : null; }
  function pause() { orb.update(null,'paused'); const s = getSession(); if(s && !s.record) pauseClock(s); }
  function sync() {
    const s=active(), root=document.querySelector('.voice-room');
    if(!s || !root || document.hidden) { orb.update(null,'paused'); return; }
    resumeClock(s);
    root.dataset.state=s.mockMicOn?'mock-listening':'mock-muted';
    root.querySelector('#voice-status').textContent=s.mockMicOn?'듣는 중':'마이크 꺼짐';
    const control=root.querySelector('[data-action="voice-mock-mic"]');
    control.setAttribute('aria-pressed',String(s.mockMicOn));
    control.title=s.mockMicOn?'마이크 끄기':'마이크 켜기';
    orb.update(root.querySelector('.voice-orb'),s.mockMicOn?'listening':'woz');
  }
  function next() {
    const s=active(); if(!s) return;
    const all=turns(s), turn=all[s.voiceTurn];
    // Advancing the reference script does not imply a recorded or recognized answer.
    s.wozSteps[turn.id]={advancedAt:new Date().toISOString()};
    s.touched=true; s.voiceTurn++;
    if(s.voiceTurn===all.length) s.phase='voice-summary';
    render(true);
  }
  function template(s) {
    ensure(s);
    if(s.phase==='intake') s.phase='voice-setup';
    const pilot=getPilot();
    if(s.phase==='voice-setup') {
      const d=s.drafts['voice-setup'] || {};
      return shell('시음 음성 대화',`<form class="form-panel voice-setup" data-form="voice-setup"><label class="select-field">시음할 커피<select name="coffeeId" required>${pilot.coffees.map(c=>`<option value="${c.id}" ${d.coffeeId===c.id?'selected':''}>${escapeHTML(c.name)}</option>`).join('')}</select></label>${scale('지금 내 커피 취향을 얼마나 설명할 수 있나요?','clarity',d.clarity)}<button class="primary-button voice-start" type="submit">대화 시작</button></form>`,s);
    }
    if(s.phase==='voice-summary') {
      const d=s.drafts['voice-summary'] || {};
      return shell('시음 돌아보기',`<form class="form-panel" data-form="voice-summary">${scale('지금 내 커피 취향을 얼마나 설명할 수 있나요?','clarity',d.clarity)}${radios('준비된 맛 설명은 내 경험과 어땠나요?','relation',['대체로 맞아요','다르게 느꼈어요','아직 모르겠어요'],d.relation)}<div class="form-actions">${button('대화로 돌아가기','voice-back')}<button class="primary-button" type="submit">결과 보기</button></div></form>`,s);
    }
    const all=turns(s),turn=all[s.voiceTurn];
    return `<main id="main" class="voice-page" tabindex="-1"><div class="voice-topline"><button class="text-back" data-action="home">나가기</button><span class="voice-session-note">${s.voiceTurn+1} / ${all.length}</span></div>
    <section class="voice-room" data-state="${s.mockMicOn?'mock-listening':'mock-muted'}" aria-labelledby="voice-topic"><h1 id="voice-topic">${escapeHTML(turn.label)}</h1><div class="voice-orb" aria-hidden="true">${voiceOrbMarkup()}</div><p id="voice-status" class="voice-status" role="status">${s.mockMicOn?'듣는 중':'마이크 꺼짐'}</p><div class="voice-caption" ${!s.showQuestion?'hidden':''}><p class="caption-role">참고 질문</p><p>${escapeHTML(turn.question)}</p></div><div class="voice-controls"><button type="button" class="voice-mic" data-action="voice-mock-mic" aria-label="마이크" aria-pressed="${s.mockMicOn}" title="${s.mockMicOn?'마이크 끄기':'마이크 켜기'}">${mic}</button></div><div class="voice-bottom"><details class="voice-options"><summary aria-label="더 보기"><span class="voice-more-dots" aria-hidden="true"><span></span><span></span><span></span></span></summary><div class="voice-utilities"><button data-action="voice-question" aria-pressed="${s.showQuestion}">질문 ${s.showQuestion?'닫기':'보기'}</button><button data-action="voice-back" ${s.voiceTurn===0?'disabled':''}>이전 단계</button><button data-action="voice-next">${s.voiceTurn+1===all.length?'대화 마치기':'다음 단계'}</button></div></details></div></section></main>`;
  }
  function submit(form) {
    const s=getSession(); if(!s) return false;
    const d=Object.fromEntries(new FormData(form));
    if(form.dataset.form==='voice-setup') {
      s.coffeeId=d.coffeeId; s.before={clarity:Number(d.clarity)};
      s.wozSteps={}; s.voiceTurn=0; s.mockMicOn=true; s.facilitation='wizard-of-oz';
      s.phase='voice-conversation'; s.touched=true; render(true); return true;
    }
    if(form.dataset.form==='voice-summary') {
      s.after={clarity:Number(d.clarity),relation:d.relation};
      pause(); finish(s,wozTastingPayload(s,getPilot())); return true;
    }
    return false;
  }
  function handle(action) {
    if(!action.startsWith('voice-')) return false;
    const s=getSession(); if(!s || s.record) return true;
    if(action==='voice-mock-mic') {
      if(!active()) return true;
      s.mockMicOn=!s.mockMicOn; sync();
    } else if(action==='voice-next') next();
    else if(action==='voice-back') {
      if(s.voiceTurn<=0) return true;
      s.voiceTurn--; s.phase='voice-conversation';
      for(const turn of turns(s).slice(s.voiceTurn)) delete s.wozSteps[turn.id];
      render(true);
    } else if(action==='voice-question') {
      s.showQuestion=!s.showQuestion;
      document.querySelector('.voice-caption').hidden=!s.showQuestion;
      const control=document.querySelector('[data-action="voice-question"]');
      control.textContent=s.showQuestion?'질문 닫기':'질문 보기';
      control.setAttribute('aria-pressed',String(s.showQuestion));
    }
    return true;
  }
  return {template,submit,handle,pause,sync};
}
