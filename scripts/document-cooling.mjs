import {readFile,writeFile} from 'node:fs/promises';
import {COOLING_LANGUAGE} from '../src/cooling-language.js';
import {DIALOGUE_SUPPORT,expressionDetail} from '../src/dialogue-support.js';
import {BRANCH_RULES} from '../src/branch-rules.js';
import {explainCooling} from '../src/cooling-explanation.js';

const examples=[
  '베리 향이 나요','베리 향이 더 강해요','베리 향이 약해요','이제 체리 향이 나요','베리 향이 사라졌어요',
  '초콜릿 느낌은 그대로예요','베리 느낌이 삼킨 뒤에도 남아요','베리는 아니고 레몬 같아요',
  '단맛은 약해지고 베리 향은 더 강해요','더 쓰고 베리 향이 나요','더 쓰지는 않아요','단맛이 약해진 건 아니에요',
  '베리인지 모르겠어요','뜨거울 때는 초콜릿이었는데 지금은 베리가 나요','초콜릿에서 베리로 바뀌었어요',
  '체리와 다크 초콜릿 같아요','베리 향이 강해요. 베리 향이 약해요','입안이 더 묵직해요','더 부드러워요','떫은 느낌이 남아요',
  '끝맛은 깔끔해요','맛은 아까와 똑같아요','인절미 향 같아요','한참 두니 구운 향이 사라졌어요',
  '레드커런트 같아요','체리 같아요','와인 같아요','초콜릿 같아요','과즙감이 있어요',
  '홍차 향이 약해요','허브 향이 새로 나요','판지 느낌이 나요','약 같은 향이 나요','위스키 같아요',
  '짜요','밍밍해요','잘 모르겠어요','무슨 뜻인지 모르겠어요','넘어갈게요'
];
const answer=(text,group)=>explainCooling({source:{id:'example',text},decision:{group},support:DIALOGUE_SUPPORT,
  context:expressionDetail(text,BRANCH_RULES,DIALOGUE_SUPPORT.prediction).context});
const safe=s=>s.replaceAll('|','／').replaceAll('\n',' ');
const rows=examples.map(text=>`| ${safe(text)} | ${['poor','super'].map(g=>safe(answer(text,g)?.text||'설명을 추가하지 않고 다음 단계로 진행합니다.')).join(' | ')} |`);
const exampleSection='## 부록 1 실제 응답 예시\n\n하단 근거 링크는 표에서 생략했습니다. 첫 시음의 상품 노트 안내 전체가 아니라 **식힌 후 설명 말풍선**의 예시입니다.\n\n| 사용자 입력 | 최초 Poor일 때 | 최초 Super일 때 |\n| --- | --- | --- |\n'+rows.join('\n');
const entries=COOLING_LANGUAGE.entries;
const groups=[...new Set(entries.filter(e=>e.wheel).map(e=>e.family))];
const vocabSection='## 부록 2 향미휠의 전체 대응 항목\n\n영어 원문과 한국어 표시를 모두 인식합니다. 아래 85개 항목은 기존 향미휠과 일치합니다. 괄호 속 한국어 별칭도 처리합니다.\n\n'+groups.map(f=>{
  const items=entries.filter(e=>e.wheel&&e.family===f);
  return `### ${f} · ${items.length}개\n\n| 영어 원문 | 한국어 표시 |\n| --- | --- |\n`+items.map(e=>`| ${e.english} | ${e.korean} |`).join('\n');
}).join('\n\n')+'\n\n### 보충 표현\n\n'+entries.filter(e=>!e.wheel).map(e=>e.label).join(' · ')+'\n\n보충 표현은 독립된 SCA 휠 항목으로 추가한 것이 아닙니다. 범주어·상품 노트·기본 맛·질감·마무리를 받아 주기 위한 별도 어휘입니다.\n';
const path=new URL('../docs/cooling-response-guide.md',import.meta.url);
let doc=await readFile(path,'utf8');
doc=doc.replace(/<!-- GENERATED EXAMPLES -->[\s\S]*?(?=<!-- GENERATED VOCABULARY -->)/u,'<!-- GENERATED EXAMPLES -->\n\n'+exampleSection+'\n\n');
doc=doc.replace(/<!-- GENERATED VOCABULARY -->[\s\S]*/u,'<!-- GENERATED VOCABULARY -->\n\n'+vocabSection);
await writeFile(path,doc);
console.log(`문서 갱신: 응답 예시 ${examples.length}개 × 두 그룹, 휠 항목 ${entries.filter(e=>e.wheel).length}개`);
