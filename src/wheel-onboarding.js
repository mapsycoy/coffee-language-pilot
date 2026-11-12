export function wheelOnboarding(arcPath, complete) {
  const rings = [[46,70,'#907962'],[72,104,'#bd9871'],[106,137,'#e1bd91']];
  const segments = rings.flatMap(([inner,outer,color]) => Array.from({length:6},(_,i) =>
    `<path d="${arcPath(inner,outer,52+i*12.7,63.7+i*12.7)}" fill="${color}" opacity="${i%2?.65:1}"/>`
  )).join('');
  return `<div class="wheel-onboarding" ${complete?'hidden':''} aria-hidden="true">
    <svg class="wheel-demo" viewBox="0 0 260 232" focusable="false">
      <g class="wheel-demo-turn"><g transform="translate(24 116)">${segments}</g></g>
      <path class="wheel-demo-trail" d="M194 27 Q238 116 194 205 M193 191 L194 205 L208 201"/>
      <g class="wheel-demo-motion">
        <circle class="wheel-demo-contact" cx="164" cy="99" r="19"/>
        <g class="wheel-demo-mouse" transform="translate(146 88)">
          <g class="wheel-demo-mouse-shape">
          <rect width="36" height="54" rx="18" fill="#191613" stroke="#fff3e1" stroke-width="2"/>
          <path class="wheel-demo-press" d="M18 2C8 2 2 9 2 19V23H18Z" fill="#e1bd91"/>
          <path d="M18 2V23M2 24H34" fill="none" stroke="#fff3e1" stroke-width="1.5"/>
          <rect x="16" y="9" width="4" height="9" rx="2" fill="#fff3e1"/>
          </g>
        </g>
        <g class="wheel-demo-touch" transform="translate(153 96) scale(.72)">
          <g class="wheel-demo-hand">
          <path d="M12 35V8C12 1 22 1 22 8V25V21C22 15 31 15 31 22V26C31 19 40 19 40 26V29C40 23 49 24 49 31V44C49 57 44 65 35 72H22C18 66 16 59 10 53L1 39C-2 33 6 29 10 35L12 38Z" fill="#191613" stroke="#fff3e1" stroke-width="2.5" stroke-linejoin="round"/>
          <circle class="wheel-demo-press" cx="17" cy="9" r="3" fill="#e1bd91"/>
          </g>
        </g>
      </g>
    </svg>
  </div>`;
}
