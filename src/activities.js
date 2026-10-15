import { csvCell } from './model.js';

const factKeys = ['country', 'region', 'process'];
const text = value => typeof value === 'string' && value.trim().length > 0;
const unique = values => new Set(values).size === values.length;

export function validatePilot(data) {
  if (!data || !text(data.version) || data.isDemo !== true || !text(data.notice)) throw new Error('목업 콘텐츠의 버전과 예시 표시를 확인해 주세요.');
  for (const key of ['steps', 'coffees', 'questions', 'transferMenus', 'wheelMenus']) {
    if (!Array.isArray(data[key]) || !data[key].length || !unique(data[key].map(item => item?.id))) throw new Error('목업 콘텐츠 목록을 확인해 주세요.');
    if (data[key].some(item => !item || !/^[a-z0-9-]+$/.test(item.id))) throw new Error('목업 식별자를 확인해 주세요.');
  }
  for (const step of data.steps) if (![step.label, step.question, step.hint].every(text)) throw new Error('질문 대본을 확인해 주세요.');
  for (const key of ['experience','comparison','liked','disliked','next','choice','closing']) if (!text(data.voice?.[key])) throw new Error('음성 대화 대본을 확인해 주세요.');
  for (const coffee of data.coffees) if (![coffee.name, coffee.note, coffee.process, coffee.explanation, coffee.processNote, coffee.voiceDescription].every(text)) throw new Error('시음 설명을 확인해 주세요.');
  for (const q of data.questions) {
    if (![q.title, q.description, q.explanation].every(text)) throw new Error('학습 문항을 확인해 주세요.');
    for (const key of factKeys) if (!text(q.facts?.[key]) || !Array.isArray(q.options?.[key]) || !unique(q.options[key]) || !q.options[key].every(text) || !q.options[key].includes(q.facts[key])) throw new Error('메뉴의 제공 정보와 선택지를 확인해 주세요.');
    if (!Array.isArray(q.flavors) || !q.flavors.every(text) || !unique(q.flavors) || !Array.isArray(q.expectedFlavors) || q.expectedFlavors.length !== 2 || !unique(q.expectedFlavors) || !q.expectedFlavors.every(f => q.flavors.includes(f))) throw new Error('향미 문항은 서로 다른 연결 표현 두 개가 필요합니다.');
  }
  for(const menu of data.wheelMenus) if(!text(menu.name)||!text(menu.description)) throw new Error('향미 휠 메뉴를 확인해 주세요.');
  for (const menu of data.transferMenus) if (!text(menu.name) || !Array.isArray(menu.notes) || !menu.notes.length || !menu.notes.every(text)) throw new Error('새 메뉴를 확인해 주세요.');
  return data;
}

export function scoreMenu(question, answer) {
  if (!answer || factKeys.some(key => !question.options[key].includes(answer[key])) || !Array.isArray(answer.flavors) || answer.flavors.length !== 2 || !unique(answer.flavors) || !answer.flavors.every(f => question.flavors.includes(f))) throw new Error('나라·지역·공정과 향미 두 개를 선택해 주세요.');
  const facts = factKeys.map(key => ({ key, chosen: answer[key], expected: question.facts[key], matches: answer[key] === question.facts[key] }));
  return {
    facts, factsCorrect: facts.filter(f => f.matches).length,
    flavorsCorrect: answer.flavors.filter(f => question.expectedFlavors.includes(f)).length,
    selectedFlavors: [...answer.flavors], expectedFlavors: [...question.expectedFlavors],
    menuName: `${answer.country} ${answer.region} ${answer.process} · ${answer.flavors.join(' · ')}`,
  };
}

export function learningTotals(answers) {
  const scored = answers.filter(a => a.status === 'answered');
  return { answered: scored.length, skipped: answers.length - scored.length,
    factsCorrect: scored.reduce((sum, a) => sum + a.score.factsCorrect, 0), factsTotal: scored.length * 3,
    flavorsCorrect: scored.reduce((sum, a) => sum + a.score.flavorsCorrect, 0), flavorsTotal: scored.length * 2 };
}

export function canSaveRecord(record) {
  return record?.schema === 2 && ['tasting', 'learning'].includes(record.mode) && record.recordingMode === 'experiment' && text(record.id) && text(record.participant) && record.completed === true;
}

export function appendRecord(records, record) {
  if (!canSaveRecord(record)) throw new Error('기록 모드에서 완료한 활동만 저장할 수 있어요.');
  if (records.some(saved => saved.id === record.id)) return [...records];
  return [...records, record];
}

export function activityCSV(records) {
  const headers = ['기록 번호', '참여 번호', '활동', '콘텐츠 버전', '예시 콘텐츠', '시작 시각', '종료 시각', '소요 시간(밀리초)', '연결된 시음 번호', '입력 방식', '단계', '질문·문항', '응답', '제공 정보 일치 수', '향미 연결 일치 수', '비고'];
  const rows = [];
  for (const r of records) {
    const base = [r.id, r.participant, r.mode === 'tasting' ? '시음 대화' : r.task==='flavor-wheel' ? '향미 휠' : '메뉴 만들기', r.contentVersion, r.isDemo ? '예' : '아니요', r.startedAt, r.endedAt, r.durationMs, r.tastingId || '', r.inputMode === 'voice' ? '음성' : '텍스트·선택'];
    const add = (phase, prompt, answer, facts = '', flavors = '', note = '') => rows.push([...base, phase, prompt, answer, facts, flavors, note]);
    if (r.mode === 'tasting' && r.inputMode === 'wizard-of-oz') {
      base[9]='WoZ · 수동 진행';
      add('시음 전',r.coffeeName,r.before.clarity,'','','취향 명료도 · 직접 입력');
      for(const step of r.steps) add('수동 진행',step.question,'','','','음성·응답 미수집 / 단계 이동: '+step.advancedAt);
      if(!r.steps.length) add('시음 대화','','','','','음성·응답 미수집');
      add('시음 후','취향 설명의 명료도',r.after.clarity,'','','직접 입력');
      add('설명 비교','준비된 맛 설명과 내 경험',r.after.relation,'','','직접 선택');
    } else if (r.mode === 'tasting') {
      add('시음 전', r.coffeeName, r.before.experience, '', '', `취향 명료도: ${r.before.clarity || '응답 없음'}`);
      for (const a of r.answers) add('시음 중', a.question, a.text, '', '', a.status === 'skipped' ? '건너뜀' : a.status === 'unsure' ? '모르겠음' : '자유 응답');
      add('설명 비교', r.reference.note, r.comparison.text, '', '', r.comparison.relation);
      add('시음 후', '좋았던 점', r.preference.liked);
      for(const event of r.fwEvents || []) for(const match of event.matches) add('FW 용어',event.turnId,match.english+' ('+match.korean+')','','',event.transcript+' / '+match.observedAt+' / '+match.timingSource);
      add('시음 후', '아쉬웠던 점', r.preference.disliked);
      add('시음 후', '다음 선택 기준', r.preference.next, '', '', `취향 명료도: ${r.preference.clarity || '응답 없음'} / 다시 선택: ${r.preference.choice}`);
    } else if(r.task==='flavor-wheel') {
      for(const a of r.answers) add('향미 휠',a.menuName,a.selectedTerms.map(t=>t.english+' ('+t.korean+')').join(' · '),'','','선택 기록 · 정답 채점 없음');
    } else {
      for (const a of r.answers) add('메뉴 조합', a.description, a.status === 'skipped' ? '건너뜀' : a.score.menuName, a.score?.factsCorrect ?? '', a.score?.flavorsCorrect ?? '', a.status === 'skipped' ? '미응답, 채점 제외' : a.explanation);
      add('새 메뉴', r.transfer.menuName, r.transfer.prediction, '', '', `예상 확신: ${r.transfer.confidence}`);
      add('새 메뉴', '선택 의사와 이유', r.transfer.reason, '', '', r.transfer.choice);
    }
  }
  return '\uFEFF' + [headers, ...rows].map(row => row.map(csvCell).join(',')).join('\r\n');
}
