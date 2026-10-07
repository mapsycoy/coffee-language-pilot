import { wheelNodes } from './flavor-model.js';
import { wheelOnboarding } from './wheel-onboarding.js';
const point=(r,a)=>[r*Math.sin(a*Math.PI/180),-r*Math.cos(a*Math.PI/180)];
export function arcPath(inner,outer,start,end) {
  const [a,b,c,d]=[point(outer,start),point(outer,end),point(inner,end),point(inner,start)];
  const large=end-start>180?1:0;
  return `M${a}A${outer},${outer} 0 ${large} 1 ${b}L${c}A${inner},${inner} 0 ${large} 0 ${d}Z`;
}
function ink(color) {
  const rgb=color.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4);
  return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722>.3?'#201610':'#fffaf2';
}
export function createFlavorWheel(dataset,{escapeHTML:e,onChange}) {
  const nodes=wheelNodes(dataset), leaves=nodes.filter(n=>n.tier===3);
  let root=null, state=null, drag=null, cancelClick=false, cleanup=()=>{};
  function markup(s,menuMarkup) {
    const selected=s.wheelSelection ||= [];
    s.wheelRotation ??= -95;
    return `<div class="wheel-layout">${menuMarkup}<div class="wheel-column">
      <div class="wheel-viewport" aria-label="회전 가능한 향미 휠"><svg class="flavor-wheel" viewBox="-500 -500 1000 1000" role="group" aria-label="대분류, 중분류, 소분류 향미 휠" aria-describedby="wheel-gesture-hint"><g class="wheel-rotor">${nodes.map(n=>{
        const [r0,r1]=n.tier===1?[105,228]:n.tier===2?[230,331]:[333,480];
        const mid=(n.start+n.end)/2, radius=(r0+r1)/2;
        const lines=n.tier<3 && (n.label.includes('/')||n.label.length>12)?n.label.split(/[ /]+/):[n.label];
        return `<g class="wheel-segment tier-${n.tier}" data-wheel-id="${e(n.id)}" data-mid="${mid}" data-radius="${radius}" ${n.tier===3?`role="button" tabindex="${n===leaves[0]?'0':'-1'}" aria-pressed="${selected.includes(n.id)}" aria-label="${e(n.label+' ('+n.korean+')')}"`:'aria-hidden="true"'}><path d="${arcPath(r0,r1,n.start+.1,n.end-.1)}" fill="${n.color}"/><text fill="${ink(n.color)}">${lines.map((line,i)=>`<tspan x="0" dy="${i?15:-(lines.length-1)*7.5}">${e(line)}</tspan>`).join('')}</text><title>${e(n.label+' · '+n.korean)}</title></g>`;
      }).join('')}</g><circle r="100" class="wheel-hub"/><text class="wheel-hub-label" text-anchor="middle" y="-2">향미 휠</text><text class="wheel-hub-small" text-anchor="middle" y="23">키워드 선택</text></svg>${wheelOnboarding(arcPath,s.wheelOnboarded)}</div>
      <p class="sr-only" id="wheel-gesture-hint">마우스 또는 손가락으로 휠을 드래그하여 회전하고, 키워드를 눌러 선택하세요. 키보드 방향키로 이동하고 Enter 또는 스페이스 키로 선택할 수 있습니다.</p>
      <p class="wheel-credit"><a href="https://sca.coffee/store/p/the-coffee-tasters-flavor-wheel-poster-english-dkx89" target="_blank" rel="noopener">SCA·WCR 색상·분류 참고</a> · 팀 단어 82개</p>
    </div><aside class="wheel-selection"><p class="eyebrow">선택한 키워드 <span id="wheel-count">${selected.length} / 8</span></p><div id="wheel-chosen"></div><p class="wheel-error" role="status"></p><button class="primary-button" data-action="wheel-submit" ${!selected.length?'disabled':''}>선택 완료</button></aside></div>`;
  }
  function paint() {
    if (!root || !state) return;
    root.querySelector('.wheel-rotor').setAttribute('transform',`rotate(${state.wheelRotation})`);
    root.querySelectorAll('.wheel-segment').forEach(g=>{
      const angle=Number(g.dataset.mid), radius=Number(g.dataset.radius), absolute=((angle+state.wheelRotation)%360+360)%360;
      g.querySelector('text').setAttribute('transform',`rotate(${angle-90}) translate(${radius} 0) rotate(${absolute>180?180:0})`);
      if(g.getAttribute('role')==='button')g.setAttribute('aria-pressed',String(state.wheelSelection.includes(g.dataset.wheelId)));
    });
    root.querySelector('#wheel-count').textContent=`${state.wheelSelection.length} / 8`;
    root.querySelector('#wheel-chosen').innerHTML=state.wheelSelection.map(id=>{const t=dataset.terms.find(t=>t.id===id);return `<button class="chosen-flavor" data-wheel-remove="${id}" aria-label="${e(t.expertOriginal)} 선택 취소"><span>${e(t.expertOriginal)}<small>${e(t.expert)}</small></span><span aria-hidden="true">×</span></button>`;}).join('') || '<p class="hint">휠에서 키워드를 선택해 주세요.</p>';
    root.querySelector('[data-action="wheel-submit"]').disabled=!state.wheelSelection.length;
  }
  function toggle(id) {
    if(!leaves.some(n=>n.id===id))return;
    const i=state.wheelSelection.indexOf(id);
    if(i>=0)state.wheelSelection.splice(i,1);
    else if(state.wheelSelection.length<8)state.wheelSelection.push(id);
    else {root.querySelector('.wheel-error').textContent='최대 8개까지 선택할 수 있어요.';return;}
    root.querySelector('.wheel-error').textContent='';state.touched=true;paint();onChange?.();
  }
  function mount(element,s) {
    cleanup();root=element;state=s;
    const viewport=root.querySelector('.wheel-viewport'),svg=root.querySelector('svg'), abort=new AbortController(), opts={signal:abort.signal};
    function dismissOnboarding() {state.wheelOnboarded=true;root.querySelector('.wheel-onboarding').hidden=true;}
    const focusAngle=()=>Number(getComputedStyle(viewport).getPropertyValue('--wheel-focus-angle')) || 0;
    function reveal(node) {state.wheelRotation=focusAngle()-(node.start+node.end)/2;paint();viewport.scrollLeft=0;viewport.scrollTop=0;}
    function angle(event){const b=svg.getBoundingClientRect();return Math.atan2(event.clientY-b.top-b.height/2,event.clientX-b.left-b.width/2)*180/Math.PI;}
    root.addEventListener('click',event=>{
      if(cancelClick){cancelClick=false;return;}
      const remove=event.target.closest('[data-wheel-remove]');
      const segment=event.target.closest('.tier-3');
      if(remove||segment)toggle(remove?.dataset.wheelRemove || segment.dataset.wheelId);
    },opts);
    viewport.addEventListener('pointerdown',event=>{if(event.button!==0)return;dismissOnboarding();cancelClick=false;drag={id:event.pointerId,angle:angle(event),x:event.clientX,y:event.clientY,moved:false};},opts);
    viewport.addEventListener('pointermove',event=>{
      if(!drag||drag.id!==event.pointerId)return;
      if(!drag.moved && Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<7)return;
      drag.moved=true;viewport.setPointerCapture(event.pointerId);
      const next=angle(event), delta=((next-drag.angle+540)%360)-180;
      state.wheelRotation+=delta;drag.angle=next;paint();
    },opts);
    const end=event=>{if(drag?.id===event.pointerId){cancelClick=drag.moved;drag=null;}};
    viewport.addEventListener('pointerup',end,opts);viewport.addEventListener('pointercancel',end,opts);
    viewport.addEventListener('focusin',event=>{
      const g=event.target.closest('.tier-3');
      if(g?.matches(':focus-visible')){dismissOnboarding();reveal(leaves.find(n=>n.id===g.dataset.wheelId));}
    },opts);
    viewport.addEventListener('keydown',event=>{
      const g=event.target.closest('.tier-3');if(!g)return;
      dismissOnboarding();
      if(['Enter',' '].includes(event.key)){event.preventDefault();toggle(g.dataset.wheelId);}
      else if(['ArrowLeft','ArrowRight','Home','End'].includes(event.key)){
        event.preventDefault();
        const index=leaves.findIndex(n=>n.id===g.dataset.wheelId),next=event.key==='Home'?0:event.key==='End'?leaves.length-1:(index+(event.key==='ArrowRight'?1:-1)+leaves.length)%leaves.length;
        const node=leaves[next],target=root.querySelector(`[data-wheel-id="${node.id}"]`);
        g.tabIndex=-1;target.tabIndex=0;reveal(node);target.focus({preventScroll:true});
      }
    },opts);
    cleanup=()=>{abort.abort();root=null;state=null;drag=null;};paint();
  }
  return {markup,mount,destroy:()=>cleanup()};
}
