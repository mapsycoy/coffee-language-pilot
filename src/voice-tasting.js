import { wozTastingPayload } from './voice-model.js';
import { createVoiceOrb, voiceOrbMarkup } from './voice-orb.js';

export function createVoiceTasting({getSession,getPilot,shell,scale,radios,button,escapeHTML,render,finish,pauseClock,resumeClock}) {
  const orb = createVoiceOrb();
  const mic = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><rect x="8" y="2" width="8" height="13" rx="4"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8"/></svg>';
  // This switch only controls the mock interface, never a microphone or speech service.
  function ensure(s) { s.mockMicOn ??= false; s.voicePaused ??= false; }
  const statusText = s => s.voicePaused?'일시정지 중':s.mockMicOn?'듣고 있어요':'AI가 말하는 중이에요';
  const roomState = s => s.voicePaused?'paused':s.mockMicOn?'mock-listening':'mock-speaking';
  function active() { const s = getSession(); return s && s.phase === 'voice-conversation' && !s.record ? s : null; }
  function pause() { orb.update(null,'paused'); const s = getSession(); if(s && !s.record) pauseClock(s); }
  function sync() {
    const s=active(), root=document.querySelector('.voice-room');
    if(!s || !root || document.hidden) { orb.update(null,'paused'); return; }
    if(s.voicePaused) pauseClock(s); else resumeClock(s);
    root.dataset.state=roomState(s);
    root.querySelector('#voice-status').textContent=statusText(s);
    const control=root.querySelector('[data-action="voice-mock-mic"]');
    control.disabled=s.voicePaused;
    control.setAttribute('aria-pressed',String(s.mockMicOn && !s.voicePaused));
    control.title=s.voicePaused?'일시정지 중':s.mockMicOn?'말하기 마치기':'말하기 시작';
    root.querySelector('[data-action="voice-pause-toggle"]').textContent=s.voicePaused?'대화 계속하기':'일시정지';
    orb.update(root.querySelector('.voice-orb'),s.voicePaused?'paused':s.mockMicOn?'listening':'speaking');
  }
  function endConversation() {
    const s=active(); if(!s) return;
    if(s.voicePaused) { s.voicePaused=false; resumeClock(s); }
    s.touched=true; s.mockMicOn=false;
    s.phase='voice-summary';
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
      return shell('시음 돌아보기',`<form class="form-panel" data-form="voice-summary">${scale('지금 내 커피 취향을 얼마나 설명할 수 있나요?','clarity',d.clarity)}${radios('준비된 맛 설명은 내 경험과 어땠나요?','relation',['대체로 맞아요','다르게 느꼈어요','아직 모르겠어요'],d.relation)}<div class="form-actions">${button('대화로 돌아가기','voice-return')}<button class="primary-button" type="submit">결과 보기</button></div></form>`,s);
    }
    return `<main id="main" class="voice-page" tabindex="-1"><div class="voice-topline"><button class="text-back" data-action="home">나가기</button></div>
    <section class="voice-room" data-state="${roomState(s)}" aria-label="시음 음성 대화"><div class="voice-orb" aria-hidden="true">${voiceOrbMarkup()}</div><p id="voice-status" class="voice-status" role="status">${statusText(s)}</p><div class="voice-controls"><button type="button" class="voice-mic" data-action="voice-mock-mic" aria-label="마이크" aria-pressed="${s.mockMicOn && !s.voicePaused}" ${s.voicePaused?'disabled':''} title="${s.voicePaused?'일시정지 중':s.mockMicOn?'말하기 마치기':'말하기 시작'}">${mic}</button></div><div class="voice-bottom"><details class="voice-options"><summary aria-label="더 보기"><span class="voice-more-dots" aria-hidden="true"><span></span><span></span><span></span></span></summary><div class="voice-utilities"><button data-action="voice-pause-toggle">${s.voicePaused?'대화 계속하기':'일시정지'}</button><button data-action="voice-end">대화 마치기</button></div></details></div></section></main>`;
  }
  function submit(form) {
    const s=getSession(); if(!s) return false;
    const d=Object.fromEntries(new FormData(form));
    if(form.dataset.form==='voice-setup') {
      s.coffeeId=d.coffeeId; s.before={clarity:Number(d.clarity)};
      s.mockMicOn=false; s.voicePaused=false; s.facilitation='wizard-of-oz';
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
      if(!active() || s.voicePaused) return true;
      s.mockMicOn=!s.mockMicOn; sync();
    } else if(action==='voice-pause-toggle') {
      if(!active()) return true;
      s.voicePaused=!s.voicePaused;
      sync();
      const options=document.querySelector('.voice-options');
      if(options) { options.open=false; options.querySelector('summary').focus(); }
    } else if(action==='voice-end') endConversation();
    else if(action==='voice-return') {
      if(s.phase!=='voice-summary') return true;
      s.phase='voice-conversation'; s.mockMicOn=false; s.voicePaused=false;
      render(true);
    }
    return true;
  }
  return {template,submit,handle,pause,sync};
}
