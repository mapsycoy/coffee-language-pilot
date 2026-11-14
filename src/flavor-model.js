import { WHEEL_REFERENCE } from './wheel-reference.js';

export function wheelNodes(dataset) {
  const terms=new Map(dataset.terms.map(t=>[t.id,t]));
  const size=node=>node.children?node.children.reduce((sum,child)=>sum+size(child),0):1;
  const total=WHEEL_REFERENCE.reduce((sum,node)=>sum+size(node),0),nodes=[];
  let cursor=0;
  function visit(def,tier,parent,major,minor){
    const terminal=!def.children,term=terminal?terms.get(def.id):null;
    if(terminal&&!term&&!def.label)throw new Error('향미휠 용어 누락: '+def.id);
    const label=def.label||term.expertOriginal,korean=def.korean||term?.expert||dataset.categoryLabels[label]||label;
    const id=terminal?def.id:tier===1?'major:'+label:'minor:'+major.label+':'+label;
    const node={id,label,korean,tier,parentId:parent?.id||null,selectable:terminal,start:cursor/total*360,end:(cursor+size(def))/total*360,color:def.color,
      category:major?.label||label,categoryKorean:major?.korean||korean,subcategory:minor?.label||null,subcategoryKorean:minor?.korean||null};
    nodes.push(node);
    if(terminal)cursor++;
    else for(const child of def.children)visit(child,tier+1,node,tier===1?node:major,tier===2?node:null);
  }
  for(const major of WHEEL_REFERENCE)visit(major,1,null,null,null);
  return nodes;
}
export function wheelAnswer(menu, ids, dataset) {
  const selected=[...new Set(ids)];
  if (!selected.length || selected.length>8 || selected.some(id=>!dataset.terms.some(t=>t.id===id))) throw new Error('키워드를 1–8개 선택해 주세요.');
  return {id:menu.id,menuName:menu.name,selectedIds:selected,selectedTerms:selected.map(id=>{const t=dataset.terms.find(t=>t.id===id);return {id,english:t.expertOriginal,korean:t.expert,category:t.category,subcategory:t.subcategory};}),answeredAt:new Date().toISOString()};
}
