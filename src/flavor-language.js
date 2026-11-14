// Explicit bilingual aliases, snapshotted with the protocol. No semantic model.
export const FLAVOR_ALIASES = [
  ['다크초콜릿',['dark chocolate','dark chocolates','다크 초콜릿','다크초콜렛','다크 초콜렛','다크초코','다크 초코']],
  ['밀크초콜릿',['milk chocolate','milk chocolates','밀크 초콜릿','밀크초콜렛','밀크 초콜렛','밀크초코','밀크 초코','우유초콜릿']],
  ['레드커런트',['red currant','redcurrant','red currants','레드 커런트','레드커란트','레드 커란트','레드커런츠']],
  ['와인',['winey','winy','wine','red wine','wine like','와이니','와이니한']],
  ['과즙감',['juicy','juice','fruit juice','juice like','과일 주스','과일주스','과일 쥬스','쥬스','쥬시','주시']],
  ['체리',['cherry','cherries']], ['초콜릿',['chocolate','chocolates','chocolatey','chocolaty','cocoa','cacao','카카오','코코아','초콜렛','초코렛','초콜레트']],
  ['향긋',['fragrant']], ['꽃',['floral','flower','flowers','flowery','플로럴','플로랄']],
  ['자스민',['jasmine','자스 민','재스 민']], ['장미',['rose','roses']], ['캐모마일',['chamomile','camomile','캐모 마일','카모 마일']], ['홍차',['black tea']],
  ['과일',['fruity','fruit','fruits','프루티','후루티']], ['상큼',['tangy']], ['새콤',['sour']], ['베리',['berry','berries']], ['시트러스',['citrus']],
  ['블루베리',['blueberry','blueberries','블루 베리']], ['딸기',['strawberry','strawberries']],
  ['라즈베리',['raspberry','raspberries','라즈 베리']], ['블랙베리',['blackberry','blackberries','블랙 베리']],
  ['건포도',['raisin','raisins']], ['레몬',['lemon','lemons']], ['라임',['lime','limes']], ['오렌지',['orange','oranges']], ['자몽',['grapefruit','grapefruits']],
  ['사과',['apple','apples']], ['복숭아',['peach','peaches']], ['포도',['grape','grapes']], ['파인애플',['pineapple','pineapples','파인 애플']],
  ['구수',['roasty','roasted','toasty','로스티']], ['탄맛',['burnt','burned']], ['스모키',['smoky','smokey']],
  ['보리차',['barley tea']], ['누룽지',['scorched rice']], ['곡물',['grain','cereal']], ['맥아',['malt']],
  ['연기',['smoke']], ['장작',['firewood']], ['담배',['tobacco']],
  ['향신료',['spicy','spice','spices','spiciness']], ['알싸',['pungent']], ['계피',['cinnamon']],
  ['수정과',['sujeonggwa']], ['정향',['clove']], ['후추',['pepper']], ['넛맥',['nutmeg']], ['감초',['licorice','liquorice']],
  ['고소',['nutty','넛티']], ['견과',['nut','nuts']], ['땅콩',['peanut','peanuts']], ['아몬드',['almond','almonds']], ['헤이즐넛',['hazelnut','hazelnuts','헤이즐 넛','헤이즐너트']],
  ['달콤',['sweet','sweetness','스위트','달큰','달짝지근'],[
    // Bound complete inflections: do not consume 달고나, 달력, 달라고 or 달리다.
    '(?<![가-힣])달(?:고|지만|지|진|다|다고|게|네|더라|더라고|면|면서|기는|긴|아도|아서|았어|았다|았고|았네|아졌어|아졌다|아졌고|아졌네|아진|아질|아야|겠습니다)(?:요)?(?![가-힣])',
    '(?<![가-힣])단(?=\\s*(?:맛|향|느낌|인상))'
  ]], ['설탕',['sugar']], ['캐러멜',['caramel','caramelized','caramelised']], ['달고나',['dalgona']],
  ['꿀',['honey']], ['흑설탕',['brown sugar','흑 설탕']], ['메이플',['maple','maple syrup','메이플 시럽']], ['바닐라',['vanilla']],
  ['발효',['fermented','fermentation']], ['술향',['alcoholic','alcohol']], ['촉촉',['moist','mouth watering','mouthwatering']]
].map(([canonical,forms,patterns])=>({canonical,forms,...(patterns?{patterns}:{})}));

const escape=text=>text.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const cache=new WeakMap();
function matcher(aliases){
  if(cache.has(aliases))return cache.get(aliases);
  const forms=aliases.flatMap(({canonical,forms})=>forms.map(form=>({canonical,form}))).sort((a,b)=>b.form.length-a.form.length);
  const entries=[...forms,...aliases.flatMap(({canonical,patterns=[]})=>patterns.map(pattern=>({canonical,pattern})))];
  const expression=entries.map(({form,pattern},i)=>{
    if(pattern)return `(?<a${i}>${pattern})`;
    const body=escape(form).replace(/ /g,'[\\s-]+');
    return `(?<a${i}>${/^[a-z]/i.test(form)?'(?<![a-z])':''}${body}${/[a-z]$/i.test(form)?'(?![a-z])':''})`;
  }).join('|');
  const value={entries,expression};cache.set(aliases,value);return value;
}

// Keep an original-text offset map so exported keyword evidence refers to what
// the participant actually typed, even when a long English alias is shortened.
export function flavorInput(text,policy={}){
  const original=String(text??'').normalize('NFC');
  if(!policy.aliases?.length)return {original,input:original,offsets:Array.from({length:original.length},(_,i)=>({start:i,end:i+1}))};
  const {entries,expression}=matcher(policy.aliases),parts=[],offsets=[];
  let from=0;
  const literal=end=>{parts.push(original.slice(from,end));for(let i=from;i<end;i++)offsets.push({start:i,end:i+1});};
  for(const match of original.matchAll(new RegExp(expression,'giu'))){
    literal(match.index);
    const id=Object.keys(match.groups).find(key=>match.groups[key]!==undefined);
    const canonical=entries[Number(id.slice(1))].canonical;
    parts.push(canonical);for(let i=0;i<canonical.length;i++)offsets.push({start:match.index,end:match.index+match[0].length});
    from=match.index+match[0].length;
  }
  literal(original.length);return {original,input:parts.join(''),offsets};
}
export const normalizeFlavorText=(text,policy)=>flavorInput(text,policy).input;
