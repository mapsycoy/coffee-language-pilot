import { COOLING_WHEEL_TERMS } from './cooling-vocabulary.js';
import { FLAVOR_ALIASES, normalizeFlavorText } from './flavor-language.js';
import { referenceFocus } from './elaboration-prompts.js';

const escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const extras={
  prune:['건자두','푸룬'],jasmine:['자스민'],winey:['와인','와이니'],fermented:['발효'],overripe:['과숙'],
  raw:['날것'],fresh:['신선'], 'hay-like':['건초'],'herb-like':['허브'],beany:['콩향'],stale:['군내'],
  papery:['종이'],woody:['나무'],'moldy-damp':['곰팡이','축축한'], 'musty-dusty':['먼지'], 'musty-earthy':['흙내','흙냄새'],
  'meaty-brothy':['육수','고기향'],medicinal:['약품','약향'],skunky:['스컹크'],acrid:['매캐'],ashy:['재향'],
  smoky:['스모키','연기','훈연'], 'brown-roast':['로스팅','볶은','구운'],grain:['곡물'],pungent:['톡 쏘는','알싸'],
  nutmeg:['넛맥'],'dark-chocolate':['다크초콜릿'], 'maple-syrup':['메이플'],caramelized:['캐러멜','카라멜'],
  'overall-sweet':['단맛'], 'sweet-aromatics':['달콤한 향'],
  bitter:['쓴맛'],salty:['짠맛']
};
const shortLabel={winey:'와인',fermented:'발효향',overripe:'과숙한 과일',raw:'날것',fresh:'신선한 풀',
  'under-ripe':'덜 익은 과일','dark-green':'짙은 녹색 채소',vegetative:'식물성 향', 'hay-like':'건초','herb-like':'허브',beany:'콩',
  stale:'군내',papery:'종이',woody:'나무','moldy-damp':'곰팡이·습한 냄새','musty-dusty':'먼지 냄새','musty-earthy':'흙내',
  'meaty-brothy':'육수','medicinal':'약품',skunky:'스컹크',acrid:'매캐한 향',ashy:'재',smoky:'훈연',
  'brown-roast':'볶은 향',pungent:'알싸한 느낌',caramelized:'캐러멜', 'overall-sweet':'단맛'};
function wheelEntry(t){
  const labels=[t.english,t.korean,...t.korean.split(/[()\/·,]/u).map(s=>s.trim()).filter(s=>s.length>1),...(extras[t.id]||[])];
  const canonical=new Set(labels.map(x=>normalizeFlavorText(x,{aliases:FLAVOR_ALIASES})));
  for(const a of FLAVOR_ALIASES)if(canonical.has(a.canonical))labels.push(a.canonical,...a.forms);
  return {...t,label:shortLabel[t.id]||t.korean.replace(/\s*\(.*\)$/u,''),forms:[...new Set(labels)],rank:2,
    channel:['bitter','salty','overall-sweet'].includes(t.id)?'taste':['pungent'].includes(t.id)?'mouthfeel':'aroma',wheel:true};
}
const extra=(id,label,channel,forms,rank=1)=>({id,label,english:forms.find(x=>/[a-z]/iu.test(x))||label,family:null,channel,forms:[label,...forms],rank,wheel:false});
export const COOLING_LANGUAGE={
  version:'cooling-language-2026-11-14-v1',
  entries:[...COOLING_WHEEL_TERMS.map(wheelEntry),
    extra('red-currant','레드커런트','aroma',['red currant','redcurrant','red currants','레드 커런트','레드커런츠'],2),
    extra('juicy','과즙감','mouthfeel',['juicy','과즙','쥬시'],2),
    extra('berry','베리','aroma',['berry','berries']),extra('citrus','시트러스','aroma',['citrus','감귤']),
    extra('fruit','과일향','aroma',['fruity','fruit','과일']),extra('floral','꽃향','aroma',['floral','flower','꽃','향긋']),
    extra('nutty','고소한 향','aroma',['nutty','nuts','견과','고소']),extra('spice','향신료','aroma',['spice','spicy']),
    extra('roasty','구수한 향','aroma',['roasty','구수','탄 향','탄맛','불향']),
    extra('sour','신맛','taste',['sour','sourness','acidity','acidic','산미','새콤','상큼','시큼']),
    extra('sweet','단맛','taste',['sweet','sweetness','달콤','달달','달큰']),
    extra('bitterness','쓴맛','taste',['bitterness','쌉쌀','씁쓸','쌉싸름']),
    extra('body','입안의 질감','mouthfeel',['body','mouthfeel','바디','질감']),
    extra('heavy','묵직한 질감','mouthfeel',['heavy','heavier','묵직','무겁']),
    extra('light','가벼운 질감','mouthfeel',['light-bodied','lighter','가벼','가볍']),
    extra('smooth','부드러운 질감','mouthfeel',['smooth','smoother','부드러','매끈']),
    extra('rough','거친 질감','mouthfeel',['rough','rougher','거칠']),
    extra('astringent','떫은 느낌','mouthfeel',['astringent','astringency','떫','떨떠름','텁텁','까끌']),
    extra('umami','감칠맛','taste',['umami']),
    extra('bland','옅은 맛','taste',['bland','watery','밍밍','밋밋']),
    extra('finish','뒷맛','finish',['aftertaste','finish','여운','끝맛','뒷맛']),
    extra('aroma','향','aroma',['aroma','fragrance','향','냄새'],0)
  ],
  // Verb forms are independent of the experiment's frozen Poor/Super rules.
  verbs:[
    {id:'bitter',pattern:'(?<![가-힣])(?:쓰(?:다|다고|네|고|긴|지만|지|진|더|겠)|써(?:요|서|도|졌|진|요|$)|쓴(?=\\s|데|것|거))'},
    {id:'sweet',pattern:'(?<![가-힣])달(?:아요|아|고|지만|지|진|다|게|네|더|겠|다고)'},
    {id:'sour',pattern:'(?<![가-힣])(?:셔요|시(?:다|다고|고|지만|지|네))'},
    {id:'salty',pattern:'(?<![가-힣])짜(?:요|다|고|지만|네|진|지)'}
  ],
  wording:{
    present:'{label}{subject} 느껴지는군요', more:'{label}{subject} 더 도드라지는군요', less:'{label}{subject} 한결 옅게 느껴지시는군요',
    appeared:'이제 {label}{subject} 새롭게 느껴지는군요',gone:'이제 {label}{subject} 잘 느껴지지 않는군요',
    unchanged:'{label}{subject} 식기 전과 비슷하게 남아 있군요',lingering:'{label}{subject} 삼킨 뒤에도 남는군요',
    negated:'{label} 쪽은 아니군요', uncertain:'{label}인지 아직 헷갈리시는군요',
    notMore:'{label}{subject} 더 강해진 느낌은 아니군요',notLess:'{label}{subject} 더 약해진 느낌은 아니군요',
    conflict:'{label}의 변화는 한 모금 더 비교해 보면 좋겠어요',clean:'뒷맛은 깔끔하게 마무리되는군요',
    unchangedAll:'식어도 맛의 차이가 크지 않을 때가 있어요.',unknown:'지금은 뚜렷한 차이를 잡기 어려우신가 봐요.',
    uncertainAll:'바로 구분되지 않아도 괜찮아요.',plain:'같은 커피도 식으면 다르게 느껴질 수 있다는 뜻이에요.',
    poor:'식으면서 향과 맛의 균형이 다르게 느껴질 수 있어요.',
    aroma:'식으면서 향이 올라오는 정도가 달라져, 맛의 인상도 달라질 수 있거든요.',
    aromaLoss:'온도가 내려가면 공기 중으로 나오는 향 성분이 줄어 향이 잔잔해질 수 있어요.',
    aromaShift:'향 성분마다 온도에 따른 방출 정도가 달라, 식은 뒤에는 다른 향이 도드라질 수 있어요.',
    taste:'온도가 달라지면 맛을 느끼는 강도와 향의 균형도 달라질 수 있거든요.',
    mouthfeel:'맛과 향이 달라지면서 입안에 남는 느낌도 다르게 다가올 수 있어요.',
    mixed:'온도에 따라 향이 올라오는 정도와 맛을 느끼는 강도가 함께 달라질 수 있거든요.',
    unchangedMechanism:'향이 올라오는 정도가 달라져도 전체적인 인상은 비슷할 수 있어요.',
    plainMechanism:'온도가 달라지면 코로 올라오는 향의 양도 달라질 수 있거든요.',
    storage:'시간이 지나면 일부 향 성분이 날아가거나 커피 속 다른 성분과 결합해 향이 약해질 수도 있어요.'
  }
};

const englishBoundary=form=>`${/^[a-z]/iu.test(form)?'(?<![a-z])':form.length===1?'(?<![가-힣])':''}${escape(form).replace(/[-\s]+/gu,'[\\s-]*')}${/[a-z]$/iu.test(form)?'(?![a-z])':form.length===1?'(?=향|맛|이|가|은|는|도|처럼|같|보다|\\s|[,.!?]|$)':''}`;
const localBoundary=/[,.!?;\n]|(?:지만|는데|하고|이고|으며|면서|그리고|반면|대신)|\b(?:but|and|while|whereas|instead)\b/iu;
function statusOf(before,after){
  const joined=before+' '+after;
  if(/인지.*모르|인지.*헷갈|잘\s*모르|확실.*않|\b(?:maybe|perhaps|unsure|not sure)\b/iu.test(joined))return 'uncertain';
  if(/없(?:지|진|지는)\s*않|안\s*사라|not (?:gone|absent|disappearing)/iu.test(after))return 'present';
  const notDirection=/(?:않|아니|(?<![가-힣])안\s|\bnot\b)/iu.test(joined);
  const more=/(?:더|훨씬|한층|more|stronger|increased?)\s*$/iu.test(before)||/(?:강해|강하|진해|진하|늘|세졌|세진|세요|세네|또렷|뚜렷|도드라|stronger|increased?|more intense)/iu.test(after);
  const less=/(?:덜|less|weaker)\s*$/iu.test(before)||/(?:줄|약해|약하|옅|덜|연해|weaker|decreased?|less intense|fainter)/iu.test(after);
  if(notDirection&&more)return 'notMore';if(notDirection&&less)return 'notLess';
  if(/(?:아니|아닌|보다는|보단)/u.test(after)||/\b(?:not|rather than)\s*$/iu.test(before))return 'negated';
  if(/사라|없어졌|안\s*나|안\s*느껴|못\s*느끼|없|disappear|gone|faded away/iu.test(after)||/\b(?:no longer|no|without)\s*$/iu.test(before))return 'gone';
  if(/안\s*$/u.test(before)||/(?:지|진|지는)\s*않/u.test(after))return 'negated';
  if(/그대로|비슷|똑같|변화.*없|차이.*없|unchanged|same|similar/iu.test(joined))return 'unchanged';
  if(less)return 'less';if(more)return 'more';
  if(/새로|이제(?:는|야)?\s*$|지금은\s*$|new(?:ly)?|now\s*$/iu.test(before)||/새로|new(?:ly)?|emerg|appear|(?:으로|로)\s*바뀌/iu.test(after))return 'appeared';
  if(/삼킨\s*뒤|마신\s*뒤|오래|계속|여운|남아|남네|남아요|남는|linger|persist|after swallowing/iu.test(joined))return 'lingering';
  if(/(?:뜨거울|뜨거웠을|따뜻할|아까|처음)(?:\s|때|는)/u.test(before)&&/(?:였|이었|었|났|났는데|났어요)/u.test(after)||/에서\s*$/u.test(after)||/\b(?:was|used to)\s*$/iu.test(before))return 'past';
  return 'present';
}

// Offsets refer to the original reply. A named cue owns only its adjacent
// modifier span; one flavor must not inherit another flavor's change.
export function coolingMentions(text,policy){
  const input=String(text).normalize('NFC'),candidates=[];
  for(const e of policy.entries){
    for(const form of e.forms)for(const m of input.matchAll(new RegExp(englishBoundary(form),'giu')))
      candidates.push({...e,index:m.index,end:m.index+m[0].length,keyword:m[0]});
  }
  for(const v of policy.verbs)for(const m of input.matchAll(new RegExp(v.pattern,'gu'))){
    const e=policy.entries.find(e=>e.id===v.id);candidates.push({...e,index:m.index,end:m.index+m[0].length,keyword:m[0]});
  }
  candidates.sort((a,b)=>a.index-b.index||b.end-a.end||b.rank-a.rank);
  const tokens=candidates.filter((m,i)=>!candidates.slice(0,i).some(p=>p.index<=m.index&&p.end>=m.end));
  // Generic '향' immediately after a named cue belongs to that cue.
  const cues=tokens.filter((m,i)=>!(m.id==='aroma'&&tokens[i-1]&&/^\s*(?:같은|의)?\s*$/u.test(input.slice(tokens[i-1].end,m.index))));
  return cues.map((c,i)=>{
    const before=input.slice(cues[i-1]?.end||0,c.index).split(localBoundary).at(-1);
    const after=input.slice(c.end,cues[i+1]?.index??input.length).split(localBoundary)[0];
    // Only a trailing modifier belongs to the next cue; prose about the
    // previous cue cannot become a global no-change/uncertainty statement.
    const lead=i===0?before:before.match(/(?:더|덜|훨씬|이제는?|지금은|새로|more|less|no longer|not|maybe|newly|now)\s*$/iu)?.[0]||'';
    let state=statusOf(lead,after);
    if(c.id==='finish'&&/깔끔|\bclean\b/iu.test(after)&&state==='present')state='clean';
    return {...c,state};
  });
}

const subject=label=>{const n=label.codePointAt(label.length-1);return n>=0xac00&&n<=0xd7a3?(n-0xac00)%28?'이':'가':'이';};
function named(c){return c.channel==='aroma'&&c.rank>0?`‘${c.label}’ 같은 느낌`:c.label;}
function fragment(c,p){const label=named(c);return p.wording[c.state].replaceAll('{label}',label).replaceAll('{subject}',subject(label));}

export function expandedCooling({source,decision,support,history,context}){
  const p=support.coolingExplanation,language=p.language,superGroup=decision?.group==='super';
  const mentions=coolingMentions(source.text,language);
  if(!mentions.some(c=>c.rank===2)&&!['uncertain','clarify'].includes(context.intent)){
    const r=referenceFocus(source.text,support.elaboration,[],'cooled');
    if(r&&!mentions.some(c=>c.id!=='aroma'&&(r.label.includes(c.keyword)||c.keyword.includes(r.label)))){
      const index=source.text.indexOf(r.label),end=index+r.label.length;
      mentions.splice(0,mentions.length,...mentions.filter(c=>c.id!=='aroma'&&(c.index<index||c.index>=end)));
      mentions.push({id:'user-comparison',label:r.label,keyword:r.label,rank:2,channel:'aroma',family:null,wheel:false,index,end,state:statusOf(source.text.slice(0,index),source.text.slice(end))});
      mentions.sort((a,b)=>a.index-b.index);
    }
  }
  const current=mentions.filter(c=>c.state!=='past');
  const unique=[...new Map(current.map(c=>[c.channel+':'+c.label,c])).values()];
  for(const c of unique){const states=new Set(current.filter(x=>x.channel===c.channel&&x.label===c.label).map(x=>x.state));if(states.has('more')&&states.has('less'))c.state='conflict';}
  // Explicitly rejected/past cues are never presented as a tasted flavor.
  const positive=unique.filter(c=>c.state!=='negated');
  const priority=c=>c.channel==='aroma'&&c.rank>0?10+c.rank:c.channel==='taste'?5:c.channel==='mouthfeel'?4:c.channel==='finish'?1:0;
  const selected=(positive.length?positive:unique).sort((a,b)=>priority(b)-priority(a)||a.index-b.index).slice(0,2).sort((a,b)=>a.index-b.index);
  const rephrase=context.intent==='clarify';
  const noChange=!mentions.length&&/그대로|똑같|변화.{0,4}없|차이.{0,4}없|달라진.{0,6}없|\bsame\b|\bunchanged\b|no (?:change|difference)/iu.test(source.text);
  let first=rephrase?language.wording.plain:noChange?language.wording.unchangedAll:
    selected.length?selected.map((c,i)=>i<selected.length-1?fragment(c,language).replace(/는군요$/u,'고').replace(/군요$/u,'고'):fragment(c,language)).join(', ')+'.':
    context.intent==='uncertain'?language.wording.uncertainAll:language.wording.unknown;
  const channels=new Set(selected.filter(c=>!['negated','uncertain','conflict'].includes(c.state)).map(c=>c.channel));
  let mechanism=channels.size>1?'mixed':channels.has('taste')?'taste':channels.has('mouthfeel')||channels.has('finish')?'mouthfeel':'aroma';
  if(mechanism==='aroma'&&selected.some(c=>['less','gone'].includes(c.state)))mechanism='aromaLoss';
  else if(mechanism==='aroma'&&selected.some(c=>['more','appeared'].includes(c.state)))mechanism='aromaShift';
  const timeLoss=/오래|한참|시간이\s*지|방치|한\s*시간|30\s*분|hour|left sitting/iu.test(source.text)&&selected.some(c=>c.channel==='aroma'&&['less','gone'].includes(c.state));
  if(timeLoss)mechanism='storage';
  const second=superGroup?language.wording[rephrase?'plainMechanism':noChange?'unchangedMechanism':mechanism]:
    noChange||rephrase||context.intent==='uncertain'?null:language.wording.poor;
  const basic=mentions.find(c=>c.channel==='taste'&&!['negated','past'].includes(c.state));
  const reference=selected.find(c=>c.channel==='aroma'&&c.rank>0&&!['negated','gone','uncertain','conflict'].includes(c.state));
  return {text:[first,second].filter(Boolean).join(' '),
    sources:[noChange?p.sources.range:p.sources.sensory,...(superGroup?[mechanism==='storage'?p.sources.storage:p.sources.release]:[]),
      ...(superGroup&&channels.has('taste')&&mentions.some(c=>['bitter','bitterness'].includes(c.id))?[p.sources.bitter]:[])],
    responseContext:{type:'cooling-explanation',phase:'cooled',initialGroup:decision?.group||null,temperatureFocus:noChange?'unchanged':reference?(basic?'referenceTaste':'reference'):basic?({bitter:'bitter',bitterness:'bitter',sweet:'sweet','overall-sweet':'sweet',sour:'sour'}[basic.id]||'taste'):channels.has('mouthfeel')?'texture':context.intent==='uncertain'?'uncertain':'generic',
      temperatureMechanism:superGroup,temperatureRephrased:rephrase,temperaturePolicyVersion:p.version,temperaturePresentation:'brief',
      reportedTasteDirection:['more','less'].includes(basic?.state)?basic.state:null,
      ...(reference?{promptReference:reference.label,promptTargets:selected.map(c=>c.label),promptSourceMessageId:source.id}:{}),
      temperatureMentions:mentions.map(c=>({id:c.id,label:c.label,keyword:c.keyword,state:c.state,channel:c.channel,family:c.family,wheel:c.wheel,index:c.index,end:c.end})),
      temperatureSelected:selected.map(c=>c.id),temperatureExplanation:superGroup?mechanism:'observation',
      informationTopic:'serving-temperature',causalAttribution:'not-established',intent:context.intent}}
}
