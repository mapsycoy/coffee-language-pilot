// Only visual state is kept in this tab; no research or conversation records.
export function loadWheelView(storage) {
  let saved;try{saved=JSON.parse(storage?.getItem('coffee-wheel-view-v1')||'null');}catch{}
  return {
    wheelRotation:Number.isFinite(saved?.wheelRotation)?((saved.wheelRotation%360)+360)%360:-95,
    wheelOnboarded:saved?.wheelOnboarded===true,
    wheelLanguage:saved?.wheelLanguage==='ko'?'ko':'en',
    wheelSelection:Array.isArray(saved?.wheelSelection)?saved.wheelSelection.filter(id=>typeof id==='string'&&/^flavor-[a-z-]+$/.test(id)).slice(0,1).map(id=>id==='flavor-under-roasted'?'flavor-under-ripe':id):[]
  };
}
export function saveWheelView(storage,state) {
  try{storage?.setItem('coffee-wheel-view-v1',JSON.stringify({wheelRotation:state.wheelRotation,wheelOnboarded:state.wheelOnboarded,wheelSelection:state.wheelSelection,wheelLanguage:state.wheelLanguage}));}catch{}
}
export function paintWheelView(root,state,dataset) {
  const language=state.wheelLanguage==='ko'?'ko':'en';
  root.querySelectorAll('[data-wheel-language]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.wheelLanguage===language)));
  root.querySelector('.wheel-rotor').setAttribute('transform',`rotate(${state.wheelRotation})`);
  root.querySelectorAll('.wheel-segment').forEach(g=>{
    if(g.dataset.language!==language){
      const label=language==='ko'?g.dataset.labelKo:g.dataset.labelEn;
      const other=language==='ko'?g.dataset.labelEn:g.dataset.labelKo;
      const lines=!g.hasAttribute('data-selectable')&&Number(g.dataset.tier)<3&&(/[\/·]/.test(label)||label.length>12)?label.split(/[ /·]+/):[label];
      const text=g.querySelector('text');text.replaceChildren();
      lines.forEach((line,i)=>{const span=root.ownerDocument.createElementNS('http://www.w3.org/2000/svg','tspan');span.setAttribute('x','0');span.setAttribute('dy',String(i?15:-(lines.length-1)*7.5));span.textContent=line;text.append(span);});
      g.querySelector('title').textContent=label+' · '+other;
      if(g.getAttribute('role')==='button')g.setAttribute('aria-label',label+' ('+other+')');
      g.dataset.language=language;g.setAttribute('lang',language);
    }
    const angle=Number(g.dataset.mid),radius=Number(g.dataset.radius),absolute=((angle+state.wheelRotation)%360+360)%360;
    g.querySelector('text').setAttribute('transform',`rotate(${angle-90}) translate(${radius} 0) rotate(${absolute>180?180:0})`);
    if(g.getAttribute('role')==='button')g.setAttribute('aria-pressed',String(state.wheelSelection.includes(g.dataset.wheelId)));
  });
  root.querySelector('.wheel-onboarding').hidden=state.wheelOnboarded;
  const term=Array.from(root.querySelectorAll('[data-selectable]')).find(g=>g.dataset.wheelId===state.wheelSelection[0])?.dataset,inspect=root.querySelector('#wheel-inspect');
  inspect.replaceChildren();
  if(term)for(const [tag,text] of [['h2',language==='ko'?term.labelKo:term.labelEn],['p',language==='ko'?term.labelEn:term.labelKo],['small',language==='ko'?term.pathKo:term.pathEn]]){
    const node=inspect.ownerDocument.createElement(tag);node.textContent=text;inspect.append(node);
  }
}
