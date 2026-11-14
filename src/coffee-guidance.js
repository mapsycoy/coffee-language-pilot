import { coffeeMenu, CHAMPAGNE_SPECTRUM } from './coffee-menu.js';
import { PDF_BRANCH_RULES } from './branch-rules.js';
import { flavorCues } from './elaboration-prompts.js';
import { COFFEE_NOTE_GUIDANCE } from './coffee-note-guidance.js';

// The roaster supplies this coffee's notes; RP3 supplies the six branch rows.
// Mechanisms explain possible origins of those impressions, not measurements
// of this product. Never infer a processing method from "Winey" or "Juicy".
const CHAMPAGNE_GUIDANCE={
  id:'lowkey-champagne',version:'lowkey-champagne-guidance-2026-11-14-v2',name:'Lowkey Champagne Blend',verifiedAt:'2026-11-14',
  source:{id:'lowkey-champagne-official',label:'로우키 샴페인 블렌드',url:'https://lowkeycoffee.com/shop/4829014102',title:'로우키 공식 샴페인 블렌드 상품 설명',
    detail:'Cupping Note / Description / Details. RED CURRANT, CHERRY, WINEY, CHOCOLATE, JUICY; Ethiopian blend; lightest roast among Lowkey blends. Checked 2026-11-14.',
    imageUrl:'https://lowkeycoffee.com/data/editor/2607/19befcb2813ce16b4663fb857425db5d_1783226393_2406.webp'},
  notes:[
    {id:'red_currant',name:'Red Currant',ko:'레드커런트',pattern:'레드\\s*커(?:런|란)트|\\bred\\s*currant\\b',wheelPath:'Fruity → Berry (approximate family; Red Currant is not a terminal label)'},
    {id:'cherry',name:'Cherry',ko:'체리',pattern:'체리|\\bcherry\\b',wheelPath:'Fruity → Other Fruit → Cherry'},
    {id:'winey',name:'Winey',ko:'와인 같은 향',pattern:'와인|와이니(?:함|한)?|\\bwiney?\\b',wheelPath:'Sour/Fermented → Alcohol/Fermented → Winey (outside RP3 six-family classifier)'},
    {id:'chocolate',name:'Chocolate',ko:'초콜릿',pattern:'다크\\s*초콜릿|밀크\\s*초콜릿|초콜릿|초코|\\bchocolate\\b',wheelPath:'Nutty/Cocoa → Cocoa → Chocolate'},
    {id:'juicy',name:'Juicy',ko:'과즙감',pattern:'과즙감?|쥬시|주시|\\bjuicy\\b',wheelPath:null}
  ],
  facts:{origin:'Ethiopia',roasting:'Lightest roast among Lowkey blends',processing:null,blendRatio:null},
  // Keep the supplied PDF wording alongside the adapted participant wording.
  pdf:{file:'RP3_AI 분기 개입.docx.pdf',pages:'1–3',rulesVersion:PDF_BRANCH_RULES.version,rows:PDF_BRANCH_RULES.categories.map(({id,responses})=>({id,...responses}))},
  noteGuidance:COFFEE_NOTE_GUIDANCE,
  noteCategories:{red_currant:'fruity',cherry:'fruity',winey:'winey',chocolate:'nutty_cocoa',juicy:'juicy'},
  lead:'지금 마신 샴페인 블렌드의 공식 커핑 노트는 레드커런트·체리·와인 같은 향·초콜릿·과즙감이에요.',
  invitation:'공식 설명과 다르게 느껴져도 괜찮아요. 직접 느낀 맛을 기준으로 이야기해 주세요.',
  families:{
    fruity:{noteIds:['red_currant','cherry','winey','juicy'],
      text:'이 커피의 레드커런트·체리는 과일 계열을 살펴볼 기준이에요. 익은 과일의 달고 향긋한 느낌을 베리류·말린 과일·감귤류처럼 나누어 표현할 수 있어요. 로우키는 이 커피를 새콤달콤한 여운과 은은한 과일 향으로 소개해요.',
      mechanism:'이 커피의 과일 향을 이해하는 원리 중 하나는 에스터류예요. 커피의 가공·발효 중 알코올과 산이 반응해 만들어질 수 있고, 과일 같은 향에 기여해요. 과육과 함께 진행하는 내추럴 가공은 이런 향을 살펴보는 한 예지만, 이 제품의 가공 방식이 내추럴이라고 확인된 것은 아니에요.',
      plain:'과일을 넣지 않아도 커피 속 향 성분이 과일을 떠올리게 할 수 있어요. 이 커피의 레드커런트·체리 노트를 이해하는 데 참고할 원리예요.',mechanismSources:['roasting','fermentation'],
      questions:['한 모금 더 마셔보세요. 레드커런트나 체리 같은 붉은 과일을 떠올리게 하는 느낌이 있나요?','새콤함과 함께 느껴지는 과일 향에 집중해 보세요. 무엇과 닮았는지 자기 말로 이야기해 주세요.'],
      superQuestion:'떠올린 과일의 어떤 특징이 지금 커피와 닮았나요? 향과 새콤달콤한 느낌을 나누어 이야기해 주세요.'},
    nutty_cocoa:{noteIds:['chocolate'],
      text:'이 커피의 공식 노트 중에는 초콜릿이 있어요. 견과·카카오 계열은 볶은 견과나 카카오에서 떠올리는 달큰하고 기름진 향을 말해요. 볶은 땅콩·구운 아몬드·헤이즐넛·초콜릿을 비교 기준으로 삼아 고소함을 더 구체적으로 표현할 수 있어요.',
      mechanism:'공식 노트의 초콜릿과 연결해 보면, 견과·카카오 향에는 로스팅 중 아미노산과 당이 반응하는 마이야르 반응이 관여해요. 이 과정에서 생기는 피라진류가 견과·카카오·볶은 향에 기여할 수 있어요. 배전 정도에 따라 향 성분의 조합도 달라지지만, 초콜릿 향이 난다는 이유만으로 강배전이라고 볼 수는 없어요. 로우키는 이 커피를 자사 블렌드 중 가장 라이트한 로스팅으로 소개해요.',
      plain:'원두 속 당과 아미노산이 열을 받으며 반응하면 견과나 카카오를 닮은 향이 생길 수 있어요. 이 커피의 초콜릿 노트를 이해하는 데 연결되는 원리예요.',mechanismSources:['roasting'],
      questions:['잔의 향을 다시 맡아보세요. 고소함이 초콜릿이나 볶은 견과의 어떤 향과 닮았나요?','한 모금 더 마셔보세요. 초콜릿을 먹었을 때와 닮은 점이나 다른 점을 이야기해 주세요.'],
      superQuestion:'지금 떠올린 견과나 초콜릿의 어떤 특징이 이 커피와 닮았나요?'},
    sweet:{noteIds:['red_currant','cherry','chocolate'],
      text:'이 커피의 과일·초콜릿 노트를 지금 느낀 달콤함과 함께 살펴볼 수 있어요. 단맛 계열의 비교 예는 설탕을 가열했을 때의 향, 꿀·캐러멜·바닐라 같은 달콤한 향이에요. 이 예시가 모두 이 커피의 공식 노트라는 뜻은 아니에요.',
      mechanism:'과일·초콜릿을 떠올리며 느끼는 달콤함에는 혀의 단맛뿐 아니라 향도 함께 작용할 수 있어요. 원두의 당 성분은 로스팅 중 분해·반응하고, 캐러멜화와 마이야르 반응에서 생긴 성분은 달콤한 향에 기여해요. 이 향을 코로 느끼는 경험과 혀에서 느끼는 단맛을 나누어 살펴볼 수 있어요.',
      plain:'볶는 동안 생긴 달콤한 향도 커피를 달게 느끼는 데 관여할 수 있어요. 이 커피의 과일·초콜릿 향과 혀의 단맛을 따로 살펴보면 돼요.',mechanismSources:['roasting','lexicon'],
      questions:['한 모금 더 마셔보세요. 달콤한 느낌이 어떤 음식의 향이나 맛과 닮았나요?','과일·초콜릿을 떠올리는 향과 혀의 단맛을 나눠 보세요. 지금 어떤 느낌이 더 잘 구분되나요?'],
      superQuestion:'떠올린 달콤한 음식과 어떤 점이 닮았나요? 향에서 느낀 달콤함도 함께 이야기해 주세요.'},
    floral:{noteIds:[],
      text:'이 커피의 공식 노트에는 꽃향이 따로 적혀 있지는 않아요. 직접 꽃향을 느꼈다면 생화에서 나는 달고 가벼운 향으로 살펴볼 수 있어요. 자스민차·로즈티·캐모마일·홍차는 그 느낌을 구체화하는 비교 예예요.',
      mechanism:'꽃향을 느꼈다면 리날로올 같은 향 성분을 참고할 수 있어요. 이런 휘발성 성분은 커피에서도 꽃을 떠올리게 하며, 가공·발효와 로스팅 조건에 따라 조합이 달라질 수 있어요. 이 커피는 라이트 로스팅으로 소개되지만, 그것만으로 특정 꽃향이나 워시드 가공을 확인할 수는 없어요.',
      plain:'꽃을 넣지 않아도 커피 속 향 성분이 꽃을 떠올리게 할 수 있어요. 이 커피에서 직접 느낀 꽃향을 이해할 때 참고하는 일반적인 원리예요.',mechanismSources:['roasting','fermentation'],
      questions:['잔의 향을 다시 맡아보세요. 꽃이나 차를 떠올리게 하는 특징이 무엇인가요?','전에 맡았던 꽃이나 차의 향과 지금 커피의 닮은 점을 이야기해 주세요.'],
      superQuestion:'떠올린 꽃이나 차와 어떤 향이 닮았나요? 공식 노트와 달라도 직접 느낀 것을 이야기해 주세요.'},
    roasted:{noteIds:[],
      text:'로우키는 이 커피를 자사 블렌드 중 가장 라이트한 로스팅으로 소개해요. 구운 향은 볶는 과정에서 생기는 구수하고 그을린 향을 살펴보는 계열이에요. 보리차 같은 구수함이나 장작불 같은 그을린 냄새가 비교 예이며, 이 둘이 이 커피의 공식 노트로 적힌 것은 아니에요.',
      mechanism:'커피를 볶으면 원두 속 성분이 반응하거나 분해되며 향이 생겨요. 클로로겐산 등의 열분해로 생길 수 있는 구아이아콜은 연기 같은 향에, 피라진류는 볶은 향에 기여해요. 이 커피는 라이트 로스팅이므로, 구수하다는 답변만으로 강배전이나 탄 향을 단정하지 않고 직접 느낀 향과 비교해 볼게요.',
      plain:'볶는 열로 원두 속 물질이 변하면서 구수하거나 그을린 향이 생길 수 있어요. 라이트 로스팅인 이 커피에서 어떤 쪽을 느꼈는지는 직접 마신 경험으로 구분해 보면 돼요.',mechanismSources:['roasting'],
      questions:['잔의 향을 다시 맡아보세요. 구수하거나 그을린 느낌이 어떤 익숙한 냄새와 닮았나요?','보리차나 구운 음식을 떠올려 보세요. 지금 커피와 닮은 향의 특징이 있나요?'],
      superQuestion:'떠올린 구수하거나 그을린 냄새와 이 커피의 어떤 향이 닮았나요?'},
    spices:{noteIds:[],
      text:'이 커피의 공식 노트에는 향신료가 따로 적혀 있지는 않아요. 향신료 계열은 달큰하고 따뜻한 향을 살펴보는 기준이에요. 수정과 같은 달큰함과 후추 같은 톡 쏘는 향을 비교해 직접 느낀 알싸함을 표현할 수 있어요.',
      mechanism:'향신료 같은 인상에는 로스팅 중 생기는 페놀류 등의 향 성분이 관여할 수 있어요. 단 향·나무 향과 겹치기도 하며, 4-비닐구아이아콜은 정향 같은 향을 지녀요. 이 커피는 라이트 로스팅으로 소개되므로, 향신료 인상만으로 중강배전이라고 해석하지는 않아요.',
      plain:'볶는 과정에서 향신료를 닮은 향 성분이 생길 수 있어요. 이 커피에서 직접 느낀 알싸함을 이해하는 데 참고할 원리예요.',mechanismSources:['roasting'],
      questions:['잔의 향을 다시 맡아보세요. 알싸함이 어떤 음식이나 향신료의 향과 닮았나요?','수정과나 향신료를 넣은 음식을 떠올려 보세요. 지금 향과 닮은 특징이 있나요?'],
      superQuestion:'떠올린 향신료의 어떤 향이 이 커피와 닮았나요?'}
  },
  extra:{
    red_currant:{noteIds:['red_currant'],text:'레드커런트는 붉은 커런트 열매를 뜻하며, 이 커피의 공식 과일 노트 중 하나예요. 로우키는 새콤달콤한 여운이 포도나 체리를 연상시킨다고 설명해요.',question:'붉은 과일을 떠올리게 하는 향이나 새콤달콤한 느낌이 있나요?'},
    cherry:{noteIds:['cherry'],text:'체리는 이 커피의 공식 과일 노트예요. 로우키는 이 커피의 새콤달콤한 여운이 체리나 포도를 연상시킨다고 설명해요.',question:'체리와 닮았다고 느낀 향이나 새콤달콤한 느낌을 조금 더 이야기해 주실래요?'},
    winey:{noteIds:['winey'],text:'와인 같은 향은 이 커피의 공식 노트인 Winey에 해당해요. 향미휠에서는 와인을 떠올리게 하는 향을 발효 계열에서 살펴봐요. 와인을 실제로 넣었다는 뜻은 아니에요.',question:'와인을 떠올리게 하는 향의 특징이 무엇인가요? 직접 느낀 점을 이야기해 주세요.'},
    chocolate:{noteIds:['chocolate'],text:'초콜릿은 이 커피의 공식 노트예요. 볶은 견과·카카오에서 나는 달큰하고 기름진 향을 비교 기준으로 삼아, 지금 느낀 고소함을 살펴볼 수 있어요.',question:'한 모금 더 마셔보세요. 초콜릿의 어떤 향이나 맛과 닮았나요?'},
    juicy:{noteIds:['juicy'],text:'과즙감은 이 커피의 공식 노트인 Juicy예요. 로우키는 고압 추출에서는 과즙 같은 느낌, 핸드드립에서는 은은한 과일 향을 특징으로 소개해요. 향미휠의 단일 칸에 해당하는 말은 아니에요.',question:'과즙을 떠올리게 하는 향이나 새콤달콤한 느낌이 있나요? 지금 마신 커피에서 느낀 점을 이야기해 주세요.'}
  },
  general:'로우키는 에티오피아 커피를 블렌딩한 이 커피를 새콤달콤한 여운과 은은한 과일 향으로 소개해요. 이 설명을 지금 느낀 맛과 비교해 보세요.'
};

export function coffeeGuidanceFor(menu){
  return menu?.name&&coffeeMenu(menu.name).spectrum===CHAMPAGNE_SPECTRUM?structuredClone(CHAMPAGNE_GUIDANCE):null;
}

export function coffeeInformation({text,support,wheel,category,familyOnly=false}){
  const profile=support.coffeeGuidance;
  if(!profile)return wheel;
  const cues=flavorCues(String(text).toLowerCase(),{aliases:support.wheelGuidance.aliases,topics:profile.notes.map(note=>({id:note.id,pattern:note.pattern}))});
  const allowed=profile.noteCategories?profile.notes.filter(n=>!category||profile.noteCategories[n.id]===category).map(n=>n.id):
    category==='fruity'?['red_currant','cherry','winey','juicy']:category==='nutty_cocoa'?['chocolate']:category?[]:profile.notes.map(n=>n.id);
  const note=cues.positive.find(c=>allowed.includes(c.topic.id))?.topic.id||
    (allowed.includes(wheel.metadata.coffeePromptNote)?wheel.metadata.coffeePromptNote:undefined)||
    (profile.noteGuidance&&['winey','juicy'].includes(category)?category:undefined);
  const specific=!familyOnly&&profile.noteGuidance?.[note];
  if(specific){
    const sources=note==='juicy'?[profile.source,support.sources.character]:[profile.source,...wheel.sources];
    return {...wheel,...specific,lead:profile.lead,topic:note,question:specific.questions[0],mechanismSourceKeys:specific.mechanismSources,
      sources,metadata:{...wheel.metadata,coffeeId:profile.id,coffeeVersion:profile.version,coffeeNotes:specific.noteIds,
        pdfCategory:specific.extension?null:category,pdfBasis:specific.pdfBasis,noteExtension:!!specific.extension}};
  }
  const family=profile.families[category],extra=!familyOnly&&profile.extra[note];
  const body=family?.text||extra?.text||profile.general;
  const questions=family?.questions||[extra?.question||support.wheelGuidance.common,support.wheelGuidance.generalObservation];
  const sources=[profile.source,...wheel.sources];
  if(note==='winey')sources.splice(1,sources.length-1,{...support.wheelGuidance.source,detail:profile.notes.find(n=>n.id==='winey').wheelPath});
  // Juicy is roaster wording, not an invented terminal wheel attribute.
  if(note==='juicy')sources.splice(1,sources.length-1);
  return {...wheel,text:body,lead:profile.lead,topic:category||note||'generic',questions,question:questions[0],
    superQuestion:family?.superQuestion,mechanism:family?.mechanism,plain:family?.plain||body,mechanismSourceKeys:family?.mechanismSources||[],
    sources,metadata:{...wheel.metadata,coffeeId:profile.id,coffeeVersion:profile.version,coffeeNotes:family?.noteIds||extra?.noteIds||profile.notes.map(n=>n.id),pdfCategory:category||null}};
}
