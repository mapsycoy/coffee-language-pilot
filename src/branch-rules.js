import { FLAVOR_ALIASES, flavorInput } from './flavor-language.js';
// Original RP3 rules remain available for historical snapshots and PDF provenance.
export const PDF_BRANCH_RULES = {
  version: 'rp3-keywords-2026-11-14-v1',
  multipleCategories: 'first-mentioned',
  followUp: 'one-answer-then-cooled',
  common: '꽃, 과일, 견과류나 초콜릿, 단맛, 구운 곡물, 향신료 중 어떤 느낌에 가까웠나요?',
  categories: [
    {
      id: 'floral', label: 'Floral',
      poor: ['향긋','꽃'],
      super: ['자스민','재스민','장미','캐모마일','카모마일','홍차'],
      responses: {
        poor: '말씀하신 향미는 Floral 계열이에요. 생화에서 나는 달고 가벼운 향이에요. 자스민차, 로즈티, 캐모마일, 홍차 중 어디에 가까운가요?',
        super: '꽃향은 리날로올 같은 성분에서 와요. 휘발성이 커서 약배전·워시드 커피에 잘 남고 강배전에서는 사라져요.'
      }
    },
    {
      id: 'fruity', label: 'Fruity',
      poor: ['과일','상큼','새콤','베리','시트러스'],
      super: ['블루베리','딸기','라즈베리','블랙베리','건포도','레몬','라임','오렌지','자몽','사과','복숭아','포도','체리','파인애플'],
      responses: {
        poor: '말씀하신 향미는 Fruity 계열이에요. 익은 과일의 달고 향긋한 향이에요. 베리류, 말린 과일, 귤·레몬류 중 어디에 가까운가요?',
        super: '과일 향은 에스터류가 만들어요. 내추럴 가공처럼 과육과 함께 발효·건조할수록 늘고, 약배전일수록 잘 유지돼요.'
      }
    },
    {
      id: 'roasted', label: 'Roasted',
      poor: ['구수','탄 맛','탄맛','스모키','불향'],
      super: ['보리차','누룽지','곡물','맥아','엿기름','연기','장작','담배'],
      responses: {
        poor: '말씀하신 향미는 Roasted 계열이에요. 볶는 과정에서 생기는 구수하고 그을린 향이에요. 보리차처럼 구수한가요, 장작불처럼 그을렸나요?',
        super: '로스팅이 깊어질수록 클로로겐산이 분해돼 스모키한 향이 생겨요. 보리차 같은 곡물 향은 로스팅이 덜 진행됐을 때 도드라져요.'
      }
    },
    {
      id: 'spices', label: 'Spices',
      poor: ['향신료','알싸'],
      super: ['계피','시나몬','수정과','정향','후추','넛맥','감초'],
      responses: {
        poor: '말씀하신 향미는 Spices 계열이에요. 달큰하고 따뜻한 향신료 향이에요. 수정과처럼 달큰한가요, 후추처럼 톡 쏘나요?',
        super: '향신료 같은 인상은 로스팅 중 생기는 페놀류가 단 향·나무 향과 겹쳐 만들어져요. 중~중강배전에서 자주 나타나요.'
      }
    },
    {
      id: 'nutty_cocoa', label: 'Nutty/Cocoa',
      poor: ['고소','견과','초콜릿','초코'],
      super: ['땅콩','아몬드','헤이즐넛','다크초콜릿','밀크초콜릿'],
      responses: {
        poor: '말씀하신 향미는 Nutty/Cocoa 계열이에요. 볶은 견과와 카카오에서 나는 달큰하고 기름진 향이에요. 볶은 땅콩, 구운 아몬드, 헤이즐넛, 초콜릿 중 어디에 가까운가요?',
        super: '견과 향은 로스팅 중 아미노산과 당이 반응(마이야르)해 생기는 피라진류에서 와요. 배전이 깊어지면 초콜릿, 다크초콜릿 쪽으로 가요.'
      }
    },
    {
      id: 'sweet', label: 'Sweet',
      poor: ['달아','달달','달콤','단맛','설탕'],
      super: ['캐러멜','카라멜','달고나','꿀','흑설탕','메이플','바닐라'],
      responses: {
        poor: '말씀하신 향미는 Sweet 계열이에요. 설탕을 가열했을 때 나는 달콤한 향이에요. 꿀, 캐러멜, 바닐라 중 어디에 가까운가요?',
        super: '생두의 설탕 성분은 로스팅 중 대부분 분해돼요. 커피의 단맛은 캐러멜화로 생긴 단 향을 코로 느끼는 비중이 커요.'
      }
    }
  ]
};

// Authorized pilot additions. Winey is a wheel category outside the PDF's six;
// Juicy is a product descriptor, not an invented SCA wheel category.
export const LEGACY_NOTE_BRANCH_RULES={...structuredClone(PDF_BRANCH_RULES),version:'rp3-keywords-2026-11-14-v2',aliases:FLAVOR_ALIASES,
  categories:[...structuredClone(PDF_BRANCH_RULES.categories).map(c=>c.id==='fruity'?{...c,super:[...c.super,'레드커런트']}:c),
    {id:'winey',label:'Winey',basis:'pilot-note-extension',poor:['발효','술향'],super:['와인'],responses:{
      poor:'와인 같은 향은 과일 향과 발효를 떠올리게 하는 향이 겹치는 느낌이에요. 잔의 향을 다시 맡고 어떤 점이 와인과 닮았는지 살펴보세요.',
      super:'발효 중 미생물이 만든 알코올과 산의 반응으로 에스터류가 생길 수 있고, 이런 향 성분이 과일과 발효를 함께 떠올리게 할 수 있어요.'}},
    {id:'juicy',label:'Juicy',basis:'pilot-note-extension',poor:['촉촉','수분감'],super:['과즙감','과즙','주스'],responses:{
      poor:'과즙감은 과일즙을 마시는 듯한 새콤달콤한 인상을 살펴보는 표현이에요. 한 모금 마시고 과일 향과 입안의 느낌을 나누어 보세요.',
      super:'과일을 떠올리는 향과 산미가 함께 느껴지면 과일즙 같은 인상으로 연결될 수 있어요. 하나의 특정 성분이 아니라 향과 맛을 함께 살펴보는 설명이에요.'}}
  ]};

// The current protocol has exactly the PDF's six families. Keep the previously
// requested bilingual/red-currant vocabulary, but no Winey/Juicy branch rows.
// Old rooms carry their own v2 snapshot and are never reclassified.
export const BRANCH_RULES={...structuredClone(PDF_BRANCH_RULES),version:'rp3-keywords-2026-11-14-v4',aliases:FLAVOR_ALIASES,
  categories:structuredClone(PDF_BRANCH_RULES.categories).map(c=>c.id==='fruity'?{...c,super:[...c.super,'레드커런트']}:c)};

export function classifyFlavor(text,rules=BRANCH_RULES) {
  const {input,original,offsets}=flavorInput(text,rules),matches=[];
  for(const category of rules.categories)for(const group of ['poor','super'])for(const keyword of category[group]){
    const index=input.indexOf(keyword);
    if(index>=0){
      const start=offsets[index].start,end=offsets[index+keyword.length-1].end,typed=original.slice(start,end);
      matches.push({keyword:typed,group,category:category.id,index:start,...(typed!==keyword?{canonicalKeyword:keyword}:{})});
    }
  }
  matches.sort((a,b)=>a.index-b.index||b.keyword.length-a.keyword.length);
  const categories=[...new Set(matches.map(m=>m.category))];
  const group=categories.length===1&&matches.some(m=>m.group==='super')?'super':'poor';
  const category=categories[0]||null;
  return {version:rules.version,group,category,categories,matches,
    reason:!matches.length?'no-keyword':categories.length>1?'multiple-categories':group==='super'?'specific-keyword':'broad-keyword'};
}

export function branchResponse(decision,rules=BRANCH_RULES) {
  return decision.category?rules.categories.find(c=>c.id===decision.category).responses[decision.group]:rules.common;
}
