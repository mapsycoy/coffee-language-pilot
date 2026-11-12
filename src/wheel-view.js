// Only visual state is kept in this tab; no research or conversation records.
export function loadWheelView(storage) {
  let saved;try{saved=JSON.parse(storage?.getItem('coffee-wheel-view-v1')||'null');}catch{}
  return {
    wheelRotation:Number.isFinite(saved?.wheelRotation)?((saved.wheelRotation%360)+360)%360:-95,
    wheelOnboarded:saved?.wheelOnboarded===true,
    wheelSelection:Array.isArray(saved?.wheelSelection)?saved.wheelSelection.filter(id=>typeof id==='string'&&/^flavor-[a-z-]+$/.test(id)).slice(0,1):[]
  };
}
export function saveWheelView(storage,state) {
  try{storage?.setItem('coffee-wheel-view-v1',JSON.stringify({wheelRotation:state.wheelRotation,wheelOnboarded:state.wheelOnboarded,wheelSelection:state.wheelSelection}));}catch{}
}
export function paintWheelView(root,state,dataset) {
  root.querySelector('.wheel-rotor').setAttribute('transform',`rotate(${state.wheelRotation})`);
  root.querySelectorAll('.wheel-segment').forEach(g=>{
    const angle=Number(g.dataset.mid),radius=Number(g.dataset.radius),absolute=((angle+state.wheelRotation)%360+360)%360;
    g.querySelector('text').setAttribute('transform',`rotate(${angle-90}) translate(${radius} 0) rotate(${absolute>180?180:0})`);
    if(g.getAttribute('role')==='button')g.setAttribute('aria-pressed',String(state.wheelSelection.includes(g.dataset.wheelId)));
  });
  root.querySelector('.wheel-onboarding').hidden=state.wheelOnboarded;
  const term=dataset.terms.find(t=>t.id===state.wheelSelection[0]),inspect=root.querySelector('#wheel-inspect');
  inspect.replaceChildren();
  if(term)for(const [tag,text] of [['h2',term.expertOriginal],['p',term.expert],['small',term.category+' · '+term.subcategory]]){
    const node=inspect.ownerDocument.createElement(tag);node.textContent=text;inspect.append(node);
  }
}
