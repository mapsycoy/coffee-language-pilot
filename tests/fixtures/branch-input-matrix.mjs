import {BRANCH_RULES,classifyFlavor} from '../../src/branch-rules.js';
// Deterministic test corpus. These are prepared inputs, not participant data.
export function branchInputMatrix(){
  const cases=[];
  const add=(kind,input,category,group)=>cases.push({kind,input,category,group});
  for(const c of BRANCH_RULES.categories){
    const words=[...new Set([...c.poor,...c.super])];
    for(const word of words){
      const group=c.super.some(s=>word.includes(s))?'super':'poor';
      for(const input of [word,`${word} 같아요.`,`음, ${word} 느낌이 나는데 잘 모르겠어요.`,`${word}는 아니에요.`,`(${word})`,`${word}! ${word}?`])add('keyword-context',input,c.id,group);
    }
    for(const {canonical,forms} of BRANCH_RULES.aliases){
      const d=classifyFlavor(canonical);if(d.category!==c.id)continue;
      for(const form of forms){
        const variants=new Set([form,form.toUpperCase(),form.replaceAll(' ','-'),form.replaceAll(' ','   ')]);
        for(const v of variants)for(const input of [v,`${v} 같아요.`,`not ${v}`])add('alias-context',input,c.id,d.group);
      }
    }
    for(const other of BRANCH_RULES.categories){
      for(const a of [...new Set([...c.poor,...c.super])])for(const b of [...new Set([...other.poor,...other.super])]){
        const group=c.id!==other.id?'poor':c.super.some(w=>a.includes(w)||b.includes(w))?'super':'poor';
        add('keyword-pair',`${a}하고 ${b} 느낌이에요`,c.id,group);
      }
    }
  }
  for(const input of ['맛있어요','모르겠어요','써요','질감이 매끈해요','네','아니요','🙂','123','ㅋㅋㅋ','winey','juicy','twine','sweetheart','nutcracker','arose','cherrywood'])add('no-keyword',input,null,'poor');
  return cases;
}
