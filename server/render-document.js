import { createFlavorWheel } from '../src/flavor-wheel.js';
import { loadWheelView, paintWheelView } from '../src/wheel-view.js';
import { pageMarkup, homeMarkup, wheelFrameMarkup, participantPendingMarkup } from '../src/screen-markup.js';

const escapeHTML=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const inlineJSON=value=>JSON.stringify(value).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
export function renderDocument(template,dataset){
  const publicDataset={...dataset};delete publicDataset.source;
  const wheel=createFlavorWheel(publicDataset,{escapeHTML});
  const views={
    home:pageMarkup(homeMarkup()),
    wheel:pageMarkup(wheelFrameMarkup(wheel.markup(loadWheelView(),'')),'work-page wheel-page wheel-explore'),
    chat:pageMarkup(participantPendingMarkup(),'chat-page'),
    admin:pageMarkup('<p class="loading">대화를 불러오고 있어요.</p>','admin-page',true)
  };
  // Choose the real first frame before paint, without waiting for modules or the chat API.
  const boot=`<script id="wheel-data" type="application/json">${inlineJSON(publicDataset)}</script><script>(()=>{const views=${inlineJSON(views)};const app=document.getElementById('app');const view=/^\\/admin\\/?$/.test(location.pathname)?'admin':location.hash==='#wheel'?'wheel':location.hash==='#chat'?'chat':'home';app.innerHTML=views[view];app.dataset.view=view;if(view==='wheel'){let storage;try{storage=sessionStorage;}catch{}const state=(${loadWheelView.toString()})(storage);(${paintWheelView.toString()})(document.getElementById('wheel-root'),state,JSON.parse(document.getElementById('wheel-data').textContent));}})();</script>`;
  return template.replace('<!-- initial-screen -->',boot);
}
