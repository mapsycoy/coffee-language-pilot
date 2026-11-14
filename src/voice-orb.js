// Decorative motion follows conversation state; this is not an audio-volume meter.
export function voiceOrbMarkup() {
  return '<svg class="voice-orb-art" viewBox="0 0 400 400" fill="none" aria-hidden="true">' +
    '<defs>' +
      '<linearGradient id="orb-body" x1="70" y1="58" x2="315" y2="356" gradientUnits="userSpaceOnUse"><stop stop-color="#EDC78E"/><stop offset=".23" stop-color="#B9804F"/><stop offset=".49" stop-color="#784B38"/><stop offset=".74" stop-color="#34232A"/><stop offset="1" stop-color="#997351"/></linearGradient>' +
      '<radialGradient id="orb-silk"><stop stop-color="#FFE6B6" stop-opacity=".95"/><stop offset=".45" stop-color="#D99E64" stop-opacity=".45"/><stop offset="1" stop-color="#B37346" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="orb-depth"><stop stop-color="#100D14" stop-opacity=".95"/><stop offset=".7" stop-color="#22151C" stop-opacity=".5"/><stop offset="1" stop-color="#291F24" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="orb-bloom"><stop stop-color="#FFE0A4" stop-opacity=".86"/><stop offset=".3" stop-color="#BF8C5B" stop-opacity=".5"/><stop offset="1" stop-color="#B47E50" stop-opacity="0"/></radialGradient>' +
      '<linearGradient id="orb-edge" x1="68" y1="48" x2="345" y2="356" gradientUnits="userSpaceOnUse"><stop stop-color="#FFE8BD"/><stop offset=".35" stop-color="#B0875E" stop-opacity=".18"/><stop offset=".65" stop-color="#F7D3A2" stop-opacity=".65"/><stop offset="1" stop-color="#976951" stop-opacity=".1"/></linearGradient>' +
      '<filter id="orb-soft"><feGaussianBlur stdDeviation="4"/></filter><clipPath id="orb-clip"><path class="orb-mask"/></clipPath>' +
    '</defs>' +
    '<path class="orb-aura" stroke="url(#orb-edge)" stroke-width="3" filter="url(#orb-soft)"/>' +
    '<path class="orb-contour orb-contour-outer" stroke="url(#orb-edge)" stroke-width=".65"/>' +
    '<path class="orb-contour orb-contour-inner" stroke="url(#orb-edge)" stroke-width=".9"/>' +
    '<path class="orb-surface" fill="url(#orb-body)"/>' +
    '<g clip-path="url(#orb-clip)"><g class="orb-flow"><ellipse cx="124" cy="82" rx="210" ry="155" fill="url(#orb-silk)" transform="rotate(-32 124 82)"/><ellipse cx="274" cy="205" rx="170" ry="176" fill="url(#orb-depth)"/><ellipse cx="154" cy="323" rx="173" ry="104" fill="url(#orb-bloom)" transform="rotate(-30 154 323)"/></g><path class="orb-shimmer" stroke="url(#orb-edge)" stroke-width="1.2" opacity=".4"/></g>' +
    '<path class="orb-rim" stroke="url(#orb-edge)" stroke-width="1.1"/>' +
  '</svg>';
}

export function createVoiceOrb() {
  let element = null, status = 'paused', frame = 0, start = 0, previous = 0, pulse = 0, lastTranscript = '';
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const active = () => ['woz','speaking','listening','connecting','processing'].includes(status);
  function contour(radius, amplitude, time, phase = 0) {
    const points = [];
    for (let i = 0; i < 128; i++) {
      const angle = i / 128 * Math.PI * 2;
      const wave = Math.sin(angle * 3 + time * 1.4 + phase) * .46 +
        Math.sin(angle * 5 - time * 2.2 + phase) * .3 +
        Math.sin(angle * 8 + time * 2.8) * .14 +
        Math.sin(angle * 2 - time) * .1;
      const r = radius + wave * amplitude;
      points.push((i ? 'L' : 'M') + (200 + Math.cos(angle)*r).toFixed(2) + ',' + (200 + Math.sin(angle)*r).toFixed(2));
    }
    return points.join(' ') + 'Z';
  }
  function draw(time, animated = true) {
    if (!element?.isConnected) return;
    const speaking = status === 'speaking', listening = status === 'listening', thinking = status === 'processing';
    // Thinking gathers inward with a slow circulating sheen; speech opens into larger swells.
    const energy = !animated ? (thinking?7:0) : speaking ? 22 + Math.sin(time*3.3)*8 + Math.sin(time*6)*4 : thinking ? 12 + Math.sin(time*2.2)*4 : listening ? 3 + pulse*6 : 1.6;
    const breath = !animated ? 0 : speaking ? Math.sin(time*3.3)*7 + Math.sin(time*6)*3 : thinking ? Math.sin(time*2.2)*3.5 : Math.sin(time*1.3)*1.2;
    const motionTime = speaking ? time*1.35 : thinking ? time*.65 : time;
    const radius = thinking ? 142 : 153;
    const shape = contour(radius + breath,energy,motionTime);
    for (const selector of ['.orb-mask','.orb-surface','.orb-rim']) element.querySelector(selector).setAttribute('d',shape);
    element.querySelector('.orb-shimmer').setAttribute('d',contour(radius-4 + breath,energy*.9,motionTime+.2));
    element.querySelector('.orb-aura').setAttribute('d',contour(160 + breath,energy*1.25,motionTime,-.25));
    element.querySelector('.orb-contour-inner').setAttribute('d',contour(163 + breath,energy*1.15,motionTime,-.4));
    element.querySelector('.orb-contour-outer').setAttribute('d',contour(174 + breath,energy*.9,motionTime,thinking?-time*.9:-.9));
    element.querySelector('.orb-flow').setAttribute('transform','rotate('+(animated ? thinking ? time*42 : speaking ? Math.sin(time*.8)*14 : Math.sin(time*.45)*7 : 0)+' 200 200)');
    element.style.setProperty('--orb-energy',String(animated ? (speaking ? .9 : thinking ? .65 + Math.sin(time*2.2)*.2 : .4 + pulse*.5) : .15));
    pulse *= .96;
  }
  function animate(timestamp) {
    frame = 0;
    if (!element?.isConnected || !active() || motion.matches || document.hidden) return;
    if (!start) start = timestamp;
    if (timestamp - previous >= 30) { draw((timestamp-start)/1000); previous = timestamp; }
    frame = requestAnimationFrame(animate);
  }
  function syncMotion() {
    cancelAnimationFrame(frame); frame = 0;
    draw(0,false);
    if (element?.isConnected && active() && !motion.matches && !document.hidden) frame = requestAnimationFrame(animate);
  }
  motion.addEventListener('change',syncMotion);
  return {
    update(nextElement,nextStatus,transcript = '') {
      const changed = element !== nextElement || status !== nextStatus;
      element = nextElement; status = nextStatus;
      if(element){element.dataset.state=status;element.setAttribute('role','img');element.setAttribute('aria-label',status==='processing'?'답변을 준비하는 중':status==='speaking'?'답변하는 중':status==='listening'?'입력하는 중':'시음 대화');}
      if(changed){start=0;previous=0;}
      if (transcript && transcript !== lastTranscript) pulse = 1;
      lastTranscript = transcript;
      if (changed || (!frame && active())) syncMotion();
    },
  };
}
