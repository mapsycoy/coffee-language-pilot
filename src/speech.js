// Browser speech adapter. Every operation owns a token so cancelled callbacks cannot advance a lesson.
export function createSpeechController({ environment = globalThis, onState = () => {}, onFinal = () => {} } = {}) {
  const Recognition = environment.SpeechRecognition || environment.webkitSpeechRecognition;
  const synth = environment.speechSynthesis;
  const Utterance = environment.SpeechSynthesisUtterance;
  const capabilities = { recognition: !!Recognition, synthesis: !!(synth && Utterance) };
  let token = 0, recognition = null, utterance = null, timer = null;
  let snapshot = { status:'idle', message:'준비되면 대화를 시작해 주세요.', transcript:'', error:null };
  const emit = (status, message, extra = {}) => { snapshot = { ...snapshot,status,message,error:null,...extra }; onState({...snapshot}); };
  const clearTimer = () => { if (timer != null) environment.clearTimeout(timer); timer = null; };
  function cancel() {
    token++; clearTimer();
    if (recognition) {
      const old = recognition; recognition = null;
      old.onstart = old.onresult = old.onerror = old.onend = null;
      try { old.abort(); } catch { /* Already stopped. */ }
    }
    if (utterance) { utterance.onstart = utterance.onend = utterance.onerror = null; utterance = null; }
    synth?.cancel();
  }
  function stop(message = '잠시 멈췄어요. 준비되면 이어서 대화해 주세요.') { cancel(); emit('paused',message,{transcript:''}); }
  function fail(code) {
    const messages = {
      'not-allowed':'브라우저의 사이트 설정에서 마이크 권한을 허용한 뒤 ‘다시 말하기’를 눌러 주세요.',
      'service-not-allowed':'이 브라우저에서 음성 인식을 사용할 수 없어요. 음성 인식을 지원하는 브라우저로 열어 주세요.',
      'audio-capture':'마이크를 찾지 못했어요. 연결과 기기 설정을 확인해 주세요.',
      'network':'음성 인식 연결이 끊겼어요. 인터넷 연결을 확인하고 다시 말해 주세요.',
      'no-speech':'아직 목소리를 듣지 못했어요. 준비되면 다시 말해 주세요.',
      'language-not-supported':'이 브라우저는 한국어 음성 인식을 지원하지 않아요.',
      'speech-unavailable':'이 브라우저에서 음성 재생을 사용할 수 없어요.',
      'recognition-unavailable':'이 브라우저에서 음성 인식을 사용할 수 없어요.',
      'speech-failed':'질문 음성이 재생되지 않았어요. ‘다시 듣기’를 눌러 주세요.',
      'start-failed':'음성 인식을 시작하지 못했어요. ‘다시 말하기’를 눌러 주세요.',
      'timeout':'대화를 잠시 멈췄어요. 준비되면 다시 말해 주세요.',
    };
    cancel(); emit('error',messages[code] || '음성 연결에 문제가 생겼어요. 다시 시도해 주세요.',{error:code,transcript:''});
  }
  function listen() {
    cancel();
    if (!capabilities.recognition) { fail('recognition-unavailable'); return; }
    const current = token;
    let finalText = '', done = false;
    try { recognition = new Recognition(); } catch { fail('start-failed'); return; }
    const rec = recognition;
    rec.lang = 'ko-KR'; rec.continuous = false; rec.interimResults = true; rec.maxAlternatives = 1;
    emit('connecting','마이크를 연결하고 있어요.',{transcript:''});
    rec.onstart = () => { if (current === token) emit('listening','듣고 있어요. 편하게 말해 주세요.'); };
    rec.onresult = event => {
      if (current !== token) return;
      const final = [], interim = [];
      for (let i = 0; i < event.results.length; i++) {
        const result = event.results[i], text = result[0]?.transcript || '';
        (result.isFinal ? final : interim).push(text);
      }
      finalText = final.join(' ').trim().slice(0,1500);
      emit('listening','듣고 있어요. 말을 마치면 다음 질문으로 이어져요.',{transcript:[finalText,...interim].filter(Boolean).join(' ').slice(0,1500)});
    };
    rec.onerror = event => { if (current === token) fail(event.error); };
    rec.onend = () => {
      if (current !== token || done) return;
      done = true; recognition = null; clearTimer();
      if (!finalText) { fail('no-speech'); return; }
      emit('processing','말씀하신 내용을 남겼어요.',{transcript:finalText});
      onFinal(finalText);
    };
    try {
      rec.start();
      timer = environment.setTimeout(() => { if (current === token) { try { rec.stop(); } catch { fail('timeout'); } } },60000);
    } catch { fail('start-failed'); }
  }
  function speak(text, { autoListen = true, onDone } = {}) {
    cancel();
    if (!capabilities.synthesis) { fail('speech-unavailable'); return; }
    const current = token;
    const u = new Utterance(text); utterance = u;
    u.lang = 'ko-KR'; u.rate = .96; u.pitch = 1; u.volume = 1;
    const korean = synth.getVoices().find(voice => /^ko(?:-|_)/i.test(voice.lang));
    if (korean) u.voice = korean;
    emit('speaking','질문을 들려드리고 있어요.',{transcript:''});
    u.onend = () => {
      if (current !== token) return;
      utterance = null; clearTimer();
      emit('idle','질문을 모두 들었어요.');
      if (onDone) onDone();
      else if (autoListen) timer = environment.setTimeout(() => { if (current === token) listen(); },350);
    };
    u.onerror = () => { if (current === token) fail('speech-failed'); };
    try {
      synth.speak(u);
      timer = environment.setTimeout(() => { if (current === token) fail('speech-failed'); },Math.max(30000,text.length * 220));
    } catch { fail('speech-failed'); }
  }
  function finishListening() {
    if (!recognition) return;
    emit('processing','말씀하신 내용을 확인하고 있어요.');
    try { recognition.stop(); } catch { fail('start-failed'); }
  }
  return { capabilities, speak, listen, finishListening, stop, getState:() => ({...snapshot}) };
}
