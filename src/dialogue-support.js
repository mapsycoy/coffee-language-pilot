// Prepared, source-checked text only. No model, semantic inference, or runtime source requests.
// RP3 classification stays in branch-rules.js; these rules only shape the conversation around it.
import { ELABORATION_PROMPTS, selectElaborationQuestion } from './elaboration-prompts.js';
import { ACKNOWLEDGMENT_POLICY, contextualAcknowledgment } from './acknowledgments.js';
import { ELICITATION_POLICY, sensoryInformation, observationPrompt } from './elicitation.js';
import { WHEEL_GUIDANCE, wheelInformation, tastingEvidence, informationAlreadyGiven } from './wheel-guidance.js';
import { BRANCH_RULES, LEGACY_NOTE_BRANCH_RULES, branchResponse } from './branch-rules.js';
import { normalizeFlavorText } from './flavor-language.js';
import { COOLING_EXPLANATION } from './cooling-explanation.js';
export const DIALOGUE_SUPPORT = {
  version:'rp3-dialogue-2026-11-14-v19',
  literalBranch:{version:'rp3-pdf-verbatim-v1',source:'RP3_AI 분기 개입.docx.pdf',pages:'1-2',
    followUpFamily:{version:'rp3-family-completion-v1',maxFamilyGuides:2}},
  coolingExplanation:COOLING_EXPLANATION,
  wheelGuidance:WHEEL_GUIDANCE,
  elaboration:ELABORATION_PROMPTS,
  acknowledgmentPolicy:ACKNOWLEDGMENT_POLICY,
  elicitation:ELICITATION_POLICY,
  acknowledgments:{
    prediction:'한 가지 더 여쭤볼게요.',
    branchPrompt:'그 느낌을 조금 더 살펴볼게요.',
    cooledPrompt:'조금 더 비교해 볼게요.',
    uncertain:'정확한 이름이 아니어도 괜찮아요.',
    rejected:'안내와 다르게 느껴져도 괜찮아요.',
    prior:'아까의 느낌과 비교해 볼게요.',
    poor:'그 느낌을 구분하는 데 참고해 보세요.',
    super:'왜 그런 향이 나는지 살펴볼게요.',
    mixed:'느낌을 하나씩 살펴볼게요.',
    unmatched:'느낌을 조금씩 좁혀볼게요.',
    negative:'직접 느낀 것과 비교하면서 참고해 주세요.',
    first:'좋아요.',
    firstUncertain:'괜찮아요. 직접 마셔보면서 느껴볼게요.',
    firstSkip:'좋아요. 바로 시음해 볼게요.',
    cooled:'좋아요.',
    cooledSkip:'좋아요. 여기까지 살펴볼게요.',
    follow:{
      described:'좋아요. 그 느낌을 기억해 주세요.',
      correction:'네, 바뀐 느낌으로 이어가 볼게요.',
      agree:'좋아요. 그 느낌을 두고 비교해 볼게요.',
      uncertain:'괜찮아요. 지금은 이름을 붙이지 않아도 돼요.',
      reject:'안내와 달라도 괜찮아요.',
      skip:'좋아요. 다음 시음으로 넘어갈게요.',
      question:'그 질문에 대한 설명은 아직 준비되어 있지 않아요.',
      unrecognized:'네, 지금 느낀 인상을 기억해 주세요.'
    }
  },
  prediction:{
    // This is a bounded prompting rule, not the PDF's Poor/Super classification.
    references:['초콜릿','초코','요거트','요구르트','우유','두유','사탕','잼','크림','버터','식빵','토스트','쿠키','비스킷','누룽지','옥수수','호두','망고','귤','살구','자두','바나나','수박'],
    aspects:[['단맛','달콤','달달','달아','달 것','달거','달 거'],['산미','신맛','상큼','새콤','시큼'],['쓴맛','쌉쌀','쌉싸','씁쓸','써요','쓸 것'],['고소','견과','구수'],['향긋','꽃'],['과일','베리','시트러스'],['향신료','알싸'],['탄 맛','탄맛','스모키','불향'],['부드러','묵직','가벼','가볍','매끈','거칠','텁텁']],
    detailCues:['은은','진하','진할','진한','연하','연할','연한','강하','강할','강한','약하','약할','약한','끝맛','뒷맛','처음에는','처음엔','뒤에','나중','오래','여운','잔향'],
    requireConcreteDetail:true,
    sensoryContext:['끝맛','뒷맛','삼키','삼킨','입안','혀에','혀끝','목넘김','잔향','여운','마신 뒤','마신 후'],
    questions:{sweet:'어떤 단맛을 떠올리셨나요?',fruity:'어떤 과일 같은 느낌을 떠올리셨나요?',nutty_cocoa:'어떤 고소함을 떠올리셨나요?',floral:'어떤 꽃향을 떠올리셨나요?',roasted:'어떤 구운 향을 떠올리셨나요?',spices:'어떤 향신료 느낌을 떠올리셨나요?'},
    genericQuestion:'어떤 향이나 맛을 떠올리셨나요?',
    invitation:'전에 먹거나 마셨던 것에 빗대어 조금 더 이야기해 주세요. 떠오르지 않으면 넘어가도 괜찮아요.'
  },
  tasting:{
    branchQuestion:'방금 느낀 맛과 닮은 음식이나 음료가 떠오르나요? 이름이 어렵다면 입안의 느낌이나 삼킨 뒤 남는 맛을 이야기해 주세요.',
    cooledQuestion:'식기 전과 비교해 어떤 느낌이 달라졌나요? 닮은 음식이나 음료, 입안의 느낌 또는 삼킨 뒤 남는 맛으로 이야기해 주세요.',
    invitation:'떠오르지 않으면 넘어가도 괜찮아요.'
  },
  sources:{
    acidity:{id:'batali-2021-acidity',label:'커피 산미 연구',url:'https://doi.org/10.1021/acsfoodscitech.0c00078',title:'Batali et al. (2021), Titratable Acidity, Perceived Sourness, and Liking of Acidity in Drip Brewed Coffee',detail:'Acidity and perceived sourness in brewed coffee; not a measurement of this product.'},
    character:{id:'williams-2023-character',label:'커피 감각 표현 연구',url:'https://onlinelibrary.wiley.com/doi/10.1111/joss.12886',title:'Williams et al. (2023), Coffee is more than flavor, the creation of a coffee character wheel',detail:'Tables 2–3: Juicy is used for acidity and mouthfeel. Terminology study, not a causal test of this product.'},
    lexicon:{id:'wcr-2017',label:'WCR 감각 사전',url:'https://worldcoffeeresearch.org/resources/sensory-lexicon',title:'World Coffee Research Sensory Lexicon 2.0 (2017)'},
    roasting:{id:'zakidou-2021',label:'향미·로스팅 연구',url:'https://www.mdpi.com/1420-3049/26/15/4609',title:'Zakidou et al. (2021), Single Origin Coffee Aroma',detail:'§2.1–2.2, Table 1. Aroma compounds and pathways; not a chemical analysis of the pilot coffee.'},
    fermentation:{id:'vale-2023',label:'커피 발효 연구',url:'https://www.mdpi.com/2304-8158/12/1/37',title:'Vale et al. (2023), Understanding the Effects of Self-Induced Anaerobic Fermentation on Coffee Beans Quality',detail:'§3.3–3.4. One fermentation experiment; not a universal processing-to-flavor rule.'}
  },
  categories:{
    winey:{poor:LEGACY_NOTE_BRANCH_RULES.categories.find(c=>c.id==='winey').responses.poor,
      super:LEGACY_NOTE_BRANCH_RULES.categories.find(c=>c.id==='winey').responses.super,
      plain:'커피 발효에서 생긴 향 성분이 와인을 떠올리게 할 수 있어요. 와인을 넣었다는 뜻은 아니에요.',superSources:['fermentation']},
    juicy:{poor:LEGACY_NOTE_BRANCH_RULES.categories.find(c=>c.id==='juicy').responses.poor,
      super:LEGACY_NOTE_BRANCH_RULES.categories.find(c=>c.id==='juicy').responses.super,
      plain:'새콤한 맛과 과일 향, 입안의 느낌을 함께 살펴보세요. 과즙감은 하나의 성분으로 정해지는 맛이 아니에요.',superSources:['acidity','fermentation','character']},
    floral:{
      poor:'WCR 감각 사전에서 Floral은 생화를 떠올리게 하는 가볍고 달콤한 향으로 설명해요.',
      question:'자스민차, 로즈티, 캐모마일, 홍차 중 어디에 가까운가요?',
      super:'꽃을 넣지 않아도 꽃향이 날 수 있는 것은 커피에도 꽃향을 떠올리게 하는 향 성분이 있기 때문이에요. 리날로올 같은 성분이 한 예이며, 발효 과정에서 효소가 결합된 향 성분을 풀어내는 과정도 관여할 수 있어요.',
      plain:'커피 속 향 성분 중에는 꽃에서 맡는 향과 닮은 것이 있어요. 발효 과정도 그 향 성분이 드러나는 데 영향을 줄 수 있어요.',
      poorSection:'Floral, pp. 48–49',superSources:['roasting','fermentation']
    },
    fruity:{
      poor:'WCR 감각 사전은 Fruity 안에서 베리류, 말린 과일, 감귤류 등의 향을 구분해요. 신맛과 과일을 떠올리게 하는 향은 따로 살펴볼 수 있어요.',
      question:'베리류, 말린 과일, 귤·레몬류 중 어디에 가까운가요?',
      super:'과일을 넣지 않아도 과일 향이 나는 데에는 에스터류 같은 향 성분이 기여할 수 있어요. 발효 중에는 미생물의 활동으로 생긴 알코올과 산이 반응해 에스터가 만들어질 수 있고, 발효 조건에 따라 그 구성이 달라져요.',
      plain:'발효 과정에서 미생물이 만든 물질들이 서로 반응하면 과일 향을 떠올리게 하는 성분이 생길 수 있어요.',
      poorSection:'Taste Basics / Fruity, pp. 14–22',superSources:['fermentation']
    },
    roasted:{
      poor:'WCR 감각 사전은 곡물 향, 볶은 향, 연기 같은 향을 구분해요. 볶은 향이 반드시 쓰거나 탄 느낌을 뜻하는 것은 아니에요.',
      question:'보리차처럼 구수한가요, 장작불처럼 그을렸나요?',
      super:'구수한 향과 그을린 향이 달라지는 것은 로스팅 중 생기는 향 성분의 조합이 달라지기 때문이에요. 피라진류는 볶은 향에, 클로로겐산 등 원두 성분의 열분해로 생길 수 있는 구아이아콜은 연기 같은 향에 기여해요.',
      plain:'열을 가하면 원두 속 물질이 반응하거나 분해돼 새로운 향이 생겨요. 어떤 향 성분이 얼마나 생기는지에 따라 구수하거나 그을린 느낌이 달라져요.',
      poorSection:'Roasted / Cereal, pp. 36–39',superSources:['roasting']
    },
    spices:{
      poor:'WCR 감각 사전은 계피·정향 같은 달큰한 향신료 향과, 후추의 톡 쏘고 나무를 떠올리게 하는 향을 구분해요.',
      question:'수정과처럼 달큰한가요, 후추처럼 톡 쏘나요?',
      super:'향신료 같은 인상에는 로스팅 중 생기는 페놀류 등의 향 성분이 관여할 수 있어요. 원두 속 성분이 열에 의해 분해되면서 이런 물질이 만들어지며, 그중 4-비닐구아이아콜은 정향을 떠올리게 하는 향을 지녀요.',
      plain:'원두가 열을 받으면 향신료 향과 닮은 성분이 생길 수 있어요. 실제 향신료를 넣었다는 뜻은 아니에요.',
      poorSection:'Spices, pp. 40–41',superSources:['roasting']
    },
    nutty_cocoa:{
      poor:'WCR 감각 사전에서 Nutty/Cocoa와 관련된 견과 향은 고소함에 나무·기름 같은 느낌이 겹칠 수 있고, 카카오 향은 달거나 쌉쌀한 인상을 포함해요.',
      question:'볶은 땅콩, 구운 아몬드, 헤이즐넛, 초콜릿 중 어디에 가까운가요?',
      super:'견과나 카카오를 넣지 않아도 비슷한 향이 날 수 있는 것은 로스팅 중 당과 아미노산이 반응하는 마이야르 반응 등이 향 성분을 만들기 때문이에요. 이 과정과 연결된 피라진류는 견과·카카오·볶은 향에 기여할 수 있어요.',
      plain:'원두 속 당과 아미노산이 열을 받으며 반응하면 견과나 카카오를 떠올리게 하는 향 성분이 생길 수 있어요.',
      poorSection:'Nutty / Cocoa, pp. 42–44',superSources:['roasting']
    },
    sweet:{
      poor:'WCR 감각 사전은 혀로 느끼는 단맛과 꿀·캐러멜·바닐라를 떠올리게 하는 달콤한 향을 구분해요.',
      question:'꿀, 캐러멜, 바닐라 중 어디에 가까운가요?',
      super:'설탕을 넣지 않아도 달콤한 향이 날 수 있는 것은 로스팅 중 설탕 성분 등이 반응하며 새로운 향 성분을 만들기 때문이에요. 마이야르 반응과 캐러멜화 등으로 생기는 성분에는 캐러멜 같은 향을 내는 것이 있어요. 향에서 느끼는 달콤함은 혀의 단맛과 구분해 볼 수 있어요.',
      plain:'로스팅 중 원두 속 당 등이 변하면서 캐러멜을 떠올리게 하는 향이 생길 수 있어요. 달콤한 향이 난다고 혀에서도 반드시 단 것은 아니에요.',
      poorSection:'Taste Basics / Sweet, pp. 14, 45–47',superSources:['roasting','lexicon']
    }
  }
};

const normalize=text=>String(text??'').normalize('NFC').trim();
const quote=text=>`‘${Array.from(normalize(text).replace(/\s+/gu,' ')).slice(0,90).join('')}${Array.from(normalize(text).replace(/\s+/gu,' ')).length>90?'…':''}’`;
const asQuote=text=>{const last=normalize(text).replace(/[\s.!?。！？]+$/u,'').at(-1)?.codePointAt(0);return quote(text)+(last>=0xac00&&last<=0xd7a3&&(last-0xac00)%28?'이라고':'라고');};
const displayTerm=term=>({고소:'고소한 느낌',구수:'구수한 느낌',향긋:'향긋한 느낌',상큼:'상큼한 느낌',새콤:'새콤한 느낌',달아:'단맛',달달:'단맛',달콤:'달콤한 느낌',알싸:'알싸한 느낌',견과:'견과류',초코:'초콜릿'}[term]||term);

// Literal, bounded response cues. They never alter the PDF's keyword/group decision.
export function replyContext(text,rules){
  const input=normalizeFlavorText(text,rules).trim(),candidates=[];
  for(const category of rules.categories)for(const keyword of new Set([...category.poor,...category.super])){
    let from=0,index;
    while((index=input.indexOf(keyword,from))>=0){candidates.push({keyword,index,end:index+keyword.length});from=index+keyword.length;}
  }
  candidates.sort((a,b)=>a.index-b.index||b.keyword.length-a.keyword.length);
  const terms=candidates.filter((m,i)=>!candidates.slice(0,i).some(other=>other.index<=m.index&&other.end>=m.end));
  const positive=[],negative=[];
  for(const [i,term] of terms.entries()){
    const following=input.slice(term.end,terms[i+1]?.index??input.length).split(/[.!?。！？,;\n]/u)[0];
    const before=input.slice(Math.max(0,term.index-8),term.index);
    const excluded=/^(?:[은는이가을를도랑의]|\s|맛|향|느낌|처럼|같은|쪽|하고|한|하지|이)?(?:\s|맛|향|느낌|은|는|이|가|을|를|도|처럼|같은|쪽|하|지|진|거의)*?(?:아니|아닌|안\s*(?:나|느껴|느끼)|없|않|못\s*느끼|보다는|보단|보다(?![가-힣]))/u.test(following)||/안\s*$/u.test(before)||/(?:\bno|\bnot|\bwithout|(?:don't|do not|can't|cannot) (?:taste|smell))(?:\s+like)?\s*$/iu.test(input.slice(0,term.index));
    (excluded?negative:positive).push(displayTerm(term.keyword));
  }
  const unique=list=>[...new Set(list)].slice(0,4);
  let intent='unrecognized';
  if(/넘어가|넘어갈|건너뛰|다음으로|다음\s*시음|그만|그냥\s*(?:둘|두|남길|남겨)/u.test(input))intent='skip';
  else if(/무슨\s*(?:말|뜻)|이해.*(?:안|못)|쉽게|설명.*다시/u.test(input))intent='clarify';
  else if(/모르|어렵|헷갈|애매|확신.*(?:없|안|서지)|잘\s*안\s*(?:나|느껴|떠올)/u.test(input))intent='uncertain';
  else if(/왜|뭐예|뭔가요|무엇|어떻게|인가요/u.test(input)||/[?？]/u.test(input))intent='question';
  else if(positive.length&&(/아니|보다|오히려|정정|다시\s*생각/u.test(input)||negative.length))intent='correction';
  else if(negative.length||/아니|안\s*맞|다른\s*것|다르|그렇(?:지|진)\s*않/u.test(input))intent='reject';
  else if(positive.length)intent='described';
  else if(/^(?:네|네네|예|응|맞아|맞아요|맞는\s*것\s*같아요|그런\s*것\s*같아요|그렇네요|알겠어요|좋아요)[.!\s]*$/u.test(input))intent='agree';
  return {intent,positive:unique(positive),negative:unique(negative)};
}

export function supportedBranch(text,decision,rules,support=DIALOGUE_SUPPORT,history=[],ending){
  const context=replyContext(text,rules),content=support.categories[decision.category];
  if(support.literalBranch){
    const family=support.wheelGuidance.families[decision.category];
    const sources=!decision.category?[]:decision.group==='poor'
      ?[{...support.wheelGuidance.source,detail:family.path},{...support.sources.lexicon,detail:family.section}]
      :content.superSources.map(id=>support.sources[id]);
    return {text:branchResponse(decision,rules),sources,responseContext:{...context,
      type:!decision.category?'common-question':decision.group==='poor'?'source-information':'why-principle',
      informationTopic:decision.category||'generic',guidanceCategory:decision.category,
      protocolSource:support.literalBranch.source,protocolTextVersion:support.literalBranch.version,
      protocolVerbatim:true,protocolFamily:decision.category,elicitationRound:1,elicitationMethod:'protocol',
      promptTargets:decision.category?[family.label]:[],promptTargetIds:decision.category?[decision.category]:[],
      promptOrigin:decision.category?'current':'generic',promptSourceMessageId:null}};
  }
  let intro=context.intent==='uncertain'?`${asQuote(text)} 말씀하셨네요. 아직 뚜렷하게 정하기 어려워도 괜찮아요.`
    :context.negative.length?`${quote(text)}라는 말씀이군요. 언급하신 표현을 구분하는 참고 정보로 안내할게요.`
    :`${asQuote(text)} 표현하셨네요.`;
  const ack=support.acknowledgments;
  if(ack)intro=context.intent==='uncertain'?ack.uncertain:context.negative.length?ack.negative:!content?ack.unmatched:decision.categories.length>1?ack.mixed:ack[decision.group];
  intro=contextualAcknowledgment(text,context,content?decision.group:'unmatched',support,history)??intro;
  if(support.wheelGuidance){
    const info=wheelInformation(text,support,[],decision.category);
    if(support.wheelGuidance.familyFirst&&!info.category)return {text:ending??support.wheelGuidance.common,sources:[],
      responseContext:{...info.metadata,...context,type:'common-question',informationTopic:'generic',guidanceCategory:null}};
    const focusedContent=info.reference?support.categories[info.category]:content;
    const mechanism=decision.group==='super'&&focusedContent?(info.mechanism||focusedContent.super):null;
    const mechanismSources=info.mechanismSourceKeys||focusedContent?.superSources||[];
    const sources=[...info.sources,...(mechanism?mechanismSources.map(id=>support.sources[id]):[])];
    const question=context.negative.length&&!context.positive.length?support.wheelGuidance.common:
      mechanism?(info.superQuestion||support.wheelGuidance.families[decision.category].superQuestion):info.question;
    const invitation=support.coffeeGuidance?.invitation||support.wheelGuidance.invitation;
    return {text:[intro,info.lead,info.text,mechanism,ending??`${question}\n\n${invitation}`].filter(Boolean).join('\n\n'),
      sources:[...new Map(sources.map(source=>[source.id,source])).values()],
      responseContext:{...info.metadata,...context,type:mechanism?'why-principle':'source-information',informationTopic:info.topic,guidanceCategory:info.category,
        ...(support.wheelGuidance.familyFirst?{invitationShown:true}:{})}};
  }
  if(decision.group==='poor'&&support.elicitation?.mode==='direct'){
    const info=sensoryInformation(text,support,[],context.negative.length?null:decision.category);
    return {text:[intro,info.text,ending??info.question].filter(Boolean).join('\n\n'),sources:[info.source],responseContext:{...context,type:'source-information',informationTopic:info.topic}};
  }
  if(!content){
    const general=support.elicitation?.generalPoor;
    return {text:[intro,general,ending??rules.common].filter(Boolean).join('\n\n'),sources:general?[support.sources.lexicon]:[],responseContext:{...context,type:general?'source-information':'common-question'}};
  }
  const mixed=!ack&&decision.categories.length>1?` 여러 계열을 함께 언급하셔서 먼저 나온 ${rules.categories.find(c=>c.id===decision.category).label}부터 살펴볼게요.`:'';
  const question=ending??(decision.group==='poor'?`${content.question} 가까운 게 없어도 괜찮아요.`:'이 설명과 닮은 점이나 다른 점이 있나요? 아직 모르겠다면 그대로 말씀해 주세요.');
  const sources=decision.group==='poor'?[{...support.sources.lexicon,detail:content.poorSection}]:content.superSources.map(id=>support.sources[id]);
  return {text:`${intro}${mixed}\n\n${content[decision.group]}\n\n${question}`,sources,responseContext:{...context,type:decision.group==='poor'?'source-information':'why-principle'}};
}

export function followUpBridge(text,initialText,decision,rules,support=DIALOGUE_SUPPORT,history=[],nextGuide){
  const context=replyContext(text,rules),earlier=replyContext(initialText,rules);
  let content=support.categories[decision?.category];
  let wheelInfo;
  if(support.wheelGuidance){
    wheelInfo=wheelInformation(text,support,history);
    if(decision?.group==='poor')content={poor:wheelInfo.text,poorSection:wheelInfo.sources.at(-1)?.detail};
    else if(support.coffeeGuidance&&content)content={...content,plain:wheelInfo.plain,superSources:wheelInfo.mechanismSourceKeys};
  }else if(decision?.group==='poor'&&support.elicitation?.mode==='direct'){
    const info=sensoryInformation(text,support,history,earlier.negative.length?null:decision.category);
    content={poor:info.text,poorSection:info.detail};
  }
  let acknowledgment,comparison=false,sources=[];
  const picked=context.positive.map(term=>quote(term)).join(' · ');
  if(context.intent==='skip')acknowledgment='좋아요. 여기서는 더 좁히지 않고 다음 시음으로 넘어갈게요.';
  else if(context.intent==='uncertain')acknowledgment='아직 구체적인 이름을 정하기 어려우시군요. 지금은 이름을 붙이지 않고 느낀 인상을 그대로 두어도 괜찮아요.';
  else if(context.intent==='clarify'&&content){
    acknowledgment=`설명이 어렵게 느껴지셨군요. 쉽게 말하면, ${decision.group==='super'?content.plain:content.poor.replace('WCR 감각 사전에서 ','').replace('WCR 감각 사전은 ','')}`;
    sources=decision.group==='super'?content.superSources.map(id=>support.sources[id]):[{...support.sources.lexicon,detail:content.poorSection}];
  }
  else if(context.intent==='question'||context.intent==='clarify')acknowledgment='더 궁금한 점이 있으시군요. 그 질문에 바로 답할 수 있는 설명은 아직 준비되어 있지 않아, 질문을 남겨둘게요.';
  else if(context.intent==='correction'&&picked){acknowledgment=`이번에는 ${picked} 쪽으로 표현을 바꿔 주셨네요.`;comparison=true;}
  else if(context.intent==='reject')acknowledgment='안내한 표현과는 다르게 느끼셨군요. 그 설명에 맞추어 이름을 정하지 않아도 괜찮아요.';
  else if(context.intent==='described'&&picked){acknowledgment=`${picked} 쪽으로 느낌을 표현해 주셨네요.`;comparison=true;}
  else if(context.intent==='agree'){
    const previous=earlier.positive.map(term=>quote(term)).join(' · ');
    acknowledgment=previous?`네, 앞서 말씀하신 ${previous} 느낌을 두고 비교해 볼게요.`:'네, 지금 떠오른 인상을 두고 비교해 볼게요.';
    comparison=true;
  }
  else acknowledgment=`${asQuote(text)} 답변해 주셨네요. 그 표현을 그대로 남겨둘게요.`;
  if(support.acknowledgments){
    acknowledgment=context.intent==='clarify'&&content
      ?`쉽게 말하면, ${decision.group==='super'?content.plain:content.poor.replace('WCR 감각 사전에서 ','').replace('WCR 감각 사전은 ','')}`
      :support.acknowledgments.follow[context.intent]||support.acknowledgments.follow[context.intent==='clarify'?'question':'unrecognized'];
  }
  acknowledgment=contextualAcknowledgment(text,context,'follow',support,history)??acknowledgment;
  // A newly supplied concrete flavor can receive Poor information without
  // turning this guided answer into a new Super classification.
  const newWheelInformation=!support.literalBranch&&wheelInfo&&decision?.group==='poor'&&wheelInfo.category&&(context.positive.length||support.wheelGuidance.familyFirst)&&
    !['skip','uncertain','clarify','question'].includes(context.intent)&&
    !informationAlreadyGiven(wheelInfo,support,history);
  if(newWheelInformation){acknowledgment+="\n\n"+wheelInfo.text;sources=wheelInfo.sources;}
  if(wheelInfo&&context.intent==='clarify')sources=decision?.group==='super'&&support.coffeeGuidance
    ?[...wheelInfo.sources,...(wheelInfo.mechanismSourceKeys||[]).map(id=>support.sources[id])]:decision?.group==='poor'?wheelInfo.sources:sources;
  const next=nextGuide??(support.acknowledgments
    ?comparison?'조금 식힌 커피도 드셔 보세요. 같은 느낌이 남아 있는지 살펴볼게요.':'커피를 조금 식힌 후 다시 드셔 보세요.'
    :comparison?'조금 식힌 뒤 다시 마시면서, 방금 표현한 느낌이 유지되는지 살펴보세요.':'이제 커피를 조금 식힌 후 다시 드셔 보세요. 새로운 느낌이 생기는지 살펴볼게요.');
  return {text:`${acknowledgment}\n\n${next}`,sources,responseContext:{...context,type:'follow-up',initialGroup:decision?.group||null,
    ...(newWheelInformation?{...wheelInfo.metadata,informationTopic:wheelInfo.topic,guidanceCategory:wheelInfo.category}:{})}};
}

export function reflectStage(text,kind){
  return kind==='prediction'?`${asQuote(text)} 예상하셨군요.`:`이번에는 ${asQuote(text)} 말씀해 주셨네요.`;
}

function predictionContext(text,rules){
  const context=replyContext(text,rules);
  if(context.intent!=='skip'&&/안\s*(?:떠올|떠오|생각나)|떠오르지\s*않|생각(?:이|은)?\s*안\s*나|어려워|어려운/u.test(normalize(text)))context.intent='uncertain';
  return context;
}

export function predictionPrompt(text,rules,support=DIALOGUE_SUPPORT,history=[]){
  const policy=support?.prediction;
  if(!policy)return null; // A room created before this rule keeps its original protocol.
  const {context,concrete,hasSensoryTerms}=expressionDetail(text,rules,policy);
  if(context.intent==='skip'||(context.intent==='uncertain'&&(!policy.requireConcreteDetail||!hasSensoryTerms)))return null;
  if(concrete)return null;
  const category=rules.categories.find(c=>c.poor.some(word=>context.positive.includes(displayTerm(word))));
  const selected=selectElaborationQuestion(text,'pre',support.elaboration);
  const question=selected?.question||(selected?policy.genericQuestion:policy.questions[category?.id]||policy.genericQuestion);
  const invitation=selected?.question?support.elaboration.invitation:policy.invitation;
  const intro=contextualAcknowledgment(text,context,'prediction',support,history)??(support.acknowledgments?(context.intent==='uncertain'?support.acknowledgments.uncertain:support.acknowledgments.prediction):reflectStage(text,'prediction'));
  return {text:`${intro}\n\n${question} ${invitation}`,
    responseContext:{...context,type:'prediction-elaboration',reason:'broad-or-unspecified-prediction',...selected?.metadata}};
}

export function expressionDetail(text,rules,policy){
  const input=normalizeFlavorText(text,rules).trim(),context=predictionContext(text,{...rules,categories:[...rules.categories,{poor:[],super:policy.references}]});
  const specific=new Set([...rules.categories.flatMap(c=>c.super),...policy.references].map(displayTerm));
  const reference=context.positive.some(term=>specific.has(term));
  const aspects=policy.aspects.filter(words=>words.some(word=>input.includes(word)));
  const described=policy.requireConcreteDetail
    ?aspects.length>0&&policy.sensoryContext.some(word=>input.includes(word))
    :aspects.length>=2||(aspects.length>0&&policy.detailCues.some(word=>input.includes(word)));
  return {context,concrete:reference||described,hasSensoryTerms:aspects.length>0||context.positive.length>0};
}

// The original first-taste reply is still classified exactly once. This only
// decides whether to ask for one more description after its guide or cooled tasting.
export function tastingPrompt(text,stage,decision,rules,support=DIALOGUE_SUPPORT,history=[]){
  if(!support?.tasting||!support.prediction)return null;
  const {context,concrete}=expressionDetail(text,rules,support.prediction);
  const asksForInformation=context.intent==='question'&&/왜|뭐예|뭔가요|무엇|어떻게|인가요/u.test(normalize(text));
  if(context.intent==='skip'||asksForInformation||concrete||stage==='branch'&&context.intent!=='clarify'&&tastingEvidence(text,support).sufficient)return null;
  const unchanged=/^(?:맛(?:은|이)?\s*)?(?:(?:아까|이전|식기\s*전)(?:와|과|랑)?\s*)?(?:그대로(?:예요|에요|야)?|똑같(?:아요|네요|아|은\s*것\s*같아요)|같아요|변화(?:가|는)?\s*없(?:어요|네요)|차이(?:가|는)?\s*없(?:어요|네요)|달라진\s*(?:게|것이)\s*없어요)[.!\s]*$/u.test(normalize(text));
  if(stage==='cooled'&&unchanged)return null;
  if(support.wheelGuidance){
    const prompt=observationPrompt({source:{text},phase:stage,round:1,context,support,history,includeInformation:decision?.group==='poor'});
    if(context.intent==='clarify'){
      const content=support.categories[decision?.category],info=wheelInformation(text,support,history);
      const explanation=decision?.group==='super'&&content?(info.plain||content.plain):info.text;
      const observation=observationPrompt({source:{text},phase:stage,round:1,context,support,history,acknowledge:false});
      return {...observation,text:`쉽게 말하면, ${explanation}\n\n${observation.text}`,
        sources:decision?.group==='super'&&content?[...(support.coffeeGuidance?[support.coffeeGuidance.source]:[]),...(info.mechanismSourceKeys||content.superSources).map(id=>support.sources[id])]:info.sources,
        responseContext:{...observation.responseContext,...context,type:'tasting-elaboration',initialGroup:decision?.group||null}};
    }
    return prompt;
  }
  const ack=support.acknowledgments;
  let intro=ack?ack[stage==='cooled'?'cooledPrompt':'branchPrompt']:reflectStage(text),sources=[];
  if(context.intent==='uncertain')intro=ack?.uncertain||'정확한 맛 이름이 아니어도 괜찮아요.';
  else if(context.intent==='agree')intro=ack?.branchPrompt||'그 느낌을 조금 더 들려주세요.';
  else if(context.intent==='reject')intro=ack?.rejected||'안내한 표현과 다르게 느끼셨군요. 직접 느낀 인상을 들려주세요.';
  else if(context.intent==='clarify'){
    let content=support.categories[decision?.category];
    if(decision?.group==='poor'&&support.elicitation?.mode==='direct'){
      const info=sensoryInformation(text,support,history);
      content={poor:info.text,poorSection:info.detail};
    }
    if(stage==='branch'&&content){
      intro=`쉽게 말하면, ${decision.group==='super'?content.plain:content.poor}`;
      sources=decision.group==='super'?content.superSources.map(id=>support.sources[id]):[{...support.sources.lexicon,detail:content.poorSection}];
    }else intro='느낌을 정확한 용어로 맞힐 필요는 없어요. 직접 느낀 인상을 들려주세요.';
  }
  const selected=selectElaborationQuestion(text,stage,support.elaboration,history);
  if(selected?.priorLabel){
    if(ack&&context.intent!=='clarify')intro=ack.prior;
    else if(!ack)intro+=` 앞서 말씀하신 ${selected.priorLabel}에 대해 여쭤볼게요.`;
  }
  intro=contextualAcknowledgment(text,context,stage==='cooled'?'cooledPrompt':'branchPrompt',support,history)??intro;
  const question=selected?.question||(stage==='cooled'?support.tasting.cooledQuestion:support.tasting.branchQuestion);
  return {text:`${intro}\n\n${question} ${support.tasting.invitation}`,sources,
    responseContext:{...context,type:'tasting-elaboration',phase:stage,reason:'broad-or-unspecified-tasting',initialGroup:decision?.group||null,...selected?.metadata}};
}

export function tastingReflection(text,rules,support=DIALOGUE_SUPPORT,history=[]){
  const context=predictionContext(text,rules);
  const varied=contextualAcknowledgment(text,context,'reflection',support,history);
  if(varied)return varied;
  if(support.acknowledgments)return context.intent==='skip'?support.acknowledgments.cooledSkip:['uncertain','clarify'].includes(context.intent)?support.acknowledgments.uncertain:support.acknowledgments.cooled;
  if(context.intent==='skip')return '지금 느낀 인상은 여기까지 남겨둘게요.';
  if(context.intent==='uncertain'||context.intent==='clarify')return '아직 이름을 붙이기 어려워도 괜찮아요. 지금의 인상을 그대로 남겨둘게요.';
  return reflectStage(text);
}

export function predictionBridge(text,rules,support=DIALOGUE_SUPPORT,history=[]){
  const context=predictionContext(text,rules);
  const varied=contextualAcknowledgment(text,context,'first',support,history);
  if(varied)return varied;
  if(support.acknowledgments)return context.intent==='skip'?support.acknowledgments.firstSkip:['uncertain','clarify'].includes(context.intent)?support.acknowledgments.firstUncertain:support.acknowledgments.first;
  if(context.intent==='skip')return '예상은 여기까지 하고, 직접 마셔볼게요.';
  if(context.intent==='uncertain'||context.intent==='clarify')return '아직 구체적으로 떠오르지 않아도 괜찮아요. 직접 마시면서 느껴볼게요.';
  if(context.intent==='agree')return '좋아요. 지금 떠올린 예상을 두고 직접 마셔볼게요.';
  return reflectStage(text,'prediction');
}
