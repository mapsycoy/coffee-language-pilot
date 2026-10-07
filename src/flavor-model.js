import { groupTermsByCategory } from './model.js';

// Color families follow the SCA/WCR reference; geometry uses the team's 82-term vocabulary.
export const WHEEL_PALETTE = {
  Sweet:{color:'#ef7732', sub:['#e997ae','#d994ad'], leaf:['#f28d8e','#f5a096','#ef7791','#70403a','#b46031','#e9ac44','#ef853a']},
  Floral:{color:'#df2185',sub:['#c63774','#ec5b95'],leaf:['#c83778','#f4b938','#ed74ae','#f3ecd0']},
  Fruity:{color:'#ed2637',sub:['#e63759','#bc516f','#f16b4c','#f7bf12'],leaf:['#33233d','#cf328c','#7763a5','#ee5258','#a34286','#a681a6','#eab256','#da4564','#e35c80','#f9b734','#9fbc4a','#75bc69','#ef9670','#bdba4b','#ee6e75','#f9a631','#f0e533','#83b94a']},
  'Sour/Fermented':{color:'#eadb22',sub:['#e0df32','#b0a22b'],leaf:['#c5ca2b','#b6c984','#d4db46','#73b47b','#ece644','#cddc5f','#a2357c','#b86381','#c2af55','#8e8739']},
  'Green/Vegetative':{color:'#258342',sub:['#929b41','#76a446','#28a257','#77a795'],leaf:['#909941','#8daf52','#b2cf5c','#40ab69','#41b798','#197b58','#55a874','#cbc46b','#7db568','#76a78d']},
  Other:{color:'#08a3c5',sub:['#91b6c9','#5bc3d1'],leaf:['#839a89','#d3c066','#dddccf','#8c7948','#a3b475','#b6a96c','#c0b681','#a6a990','#d4d5cc','#dbe6df','#efcecb','#87cdd0','#718f9d','#264557']},
  Roasted:{color:'#d13b2d',sub:['#a69566','#c2a96c','#b6884e','#e4c339'],leaf:['#aa9669','#beab73','#a9a27c','#8eaaa0','#b4a358','#895c2d','#dea77d','#eeac78']},
  Spices:{color:'#ad1739',sub:['#765d6b','#c3233d','#b54858'],leaf:['#765d6b','#c3233d','#c6ae36','#9b263e','#e4a637','#a67278']},
  'Nutty/Cocoa':{color:'#997b77',sub:['#b29c8a','#b58b36'],leaf:['#e5c749','#b99b67','#e2b3a8','#825246','#5b392e']}
};
export function wheelNodes(dataset) {
  const groups=groupTermsByCategory(dataset.terms), total=dataset.terms.length;
  let cursor=0;
  const nodes=[];
  for (const group of groups) {
    const palette=WHEEL_PALETTE[group.name], count=group.subgroups.reduce((n,g)=>n+g.terms.length,0), start=cursor/total*360;
    let leafIndex=0;
    const id='major:'+group.name;
    nodes.push({id,label:group.name,korean:dataset.categoryLabels[group.name],tier:1,start,end:(cursor+count)/total*360,color:palette.color});
    group.subgroups.forEach((sub,j)=>{
      const subStart=cursor/total*360;
      nodes.push({id:'minor:'+group.name+':'+sub.name,label:sub.name,korean:dataset.categoryLabels[sub.name],tier:2,start:subStart,end:(cursor+sub.terms.length)/total*360,color:palette.sub[j] || palette.color});
      for (const term of sub.terms) {
        nodes.push({id:term.id,label:term.expertOriginal,korean:term.expert,tier:3,start:cursor/total*360,end:++cursor/total*360,color:palette.leaf[leafIndex++] || palette.color,category:group.name,subcategory:sub.name});
      }
    });
  }
  return nodes;
}
export function wheelAnswer(menu, ids, dataset) {
  const selected=[...new Set(ids)];
  if (!selected.length || selected.length>8 || selected.some(id=>!dataset.terms.some(t=>t.id===id))) throw new Error('키워드를 1–8개 선택해 주세요.');
  return {id:menu.id,menuName:menu.name,selectedIds:selected,selectedTerms:selected.map(id=>{const t=dataset.terms.find(t=>t.id===id);return {id,english:t.expertOriginal,korean:t.expert,category:t.category,subcategory:t.subcategory};}),answeredAt:new Date().toISOString()};
}
