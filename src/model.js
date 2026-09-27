export function validateDataset(data) {
  if (!data || typeof data.version !== 'string' || typeof data.isDemo !== 'boolean' || !Array.isArray(data.terms)) {
    throw new Error('문항 데이터의 버전, 예시 여부, 용어 목록을 확인해 주세요.');
  }
  if (data.terms.length < 2 || data.terms.length > 100) throw new Error('문항은 2–100쌍이어야 합니다.');
  const ids = new Set();
  for (const term of data.terms) {
    if (!term || typeof term.id !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(term.id) || ['__proto__','constructor','prototype'].includes(term.id) || ids.has(term.id)) {
      throw new Error('문항 식별자가 중복되거나 사용할 수 없는 형식입니다.');
    }
    if (![term.expert, term.everyday].every(value => typeof value === 'string' && value.trim() && value.length <= 300)) {
      throw new Error('전문용어와 일상어는 비어 있지 않은 300자 이내 문장이어야 합니다.');
    }
    if (term.conversational !== undefined && (typeof term.conversational !== 'string' || !term.conversational.trim() || term.conversational.length > 300)) {
      throw new Error('구어체는 비어 있지 않은 300자 이내 문장이어야 합니다.');
    }
    for (const field of ['category', 'subcategory']) {
      if (term[field] !== undefined && (typeof term[field] !== 'string' || !term[field].trim())) throw new Error('분류 이름을 확인해 주세요.');
    }
    ids.add(term.id);
  }
  return data;
}

export function groupTermsByCategory(terms) {
  const categories = new Map();
  for (const term of terms) {
    const category = term.category || '미분류';
    const subcategory = term.subcategory || '미분류';
    if (!categories.has(category)) categories.set(category, new Map());
    const subgroups = categories.get(category);
    if (!subgroups.has(subcategory)) subgroups.set(subcategory, []);
    subgroups.get(subcategory).push(term);
  }
  return [...categories].map(([name, subgroups]) => ({ name, subgroups: [...subgroups].map(([name, terms]) => ({ name, terms })) }));
}

export function shuffle(items, random = Math.random) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

// Every endpoint belongs to at most one connection. Reconnecting releases its old partner.
export function connectPair(current, leftId, rightId, allowedIds) {
  const valid = new Set(allowedIds);
  if (!valid.has(leftId) || !valid.has(rightId)) throw new Error('알 수 없는 연결입니다.');
  const next = { ...current };
  for (const [left, right] of Object.entries(next)) {
    if (left === leftId || right === rightId) delete next[left];
  }
  next[leftId] = rightId;
  return next;
}

export function evaluate(terms, connections) {
  const ids = terms.map(term => term.id);
  const values = Object.values(connections);
  if (Object.keys(connections).length !== ids.length || new Set(values).size !== ids.length ||
      !ids.every(id => Object.hasOwn(connections, id) && ids.includes(connections[id]))) {
    throw new Error('모든 문항을 하나씩 연결해 주세요.');
  }
  const answers = terms.map(term => ({
    termId: term.id, expert: term.expert,
    chosenId: connections[term.id],
    chosenEveryday: terms.find(candidate => candidate.id === connections[term.id]).everyday,
    expectedEveryday: term.everyday,
    correct: term.id === connections[term.id],
  }));
  const correct = answers.filter(answer => answer.correct).length;
  return { answers, correct, total: terms.length, accuracy: Math.round(correct / terms.length * 100) };
}

export function csvCell(value) {
  let text = value == null ? '' : String(value);
  if (/^[\s]*[=+\-@]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

export function resultsToCSV(records) {
  const headers = ['기록 번호', '참여 번호', '실험 종류', '문항 버전', '예시 여부', '시작 시각', '종료 시각',
    '소요 시간(밀리초)', '정답 수', '전체 문항 수', '정답률(%)', '연결 횟수', '수정 횟수',
    '사전에 본 카드', '왼쪽 배치 순서', '오른쪽 배치 순서', '문항 식별자', '전문용어', '선택한 문항', '선택한 일상어',
    '정답 일상어', '정답 여부', '카드 확인 여부', '완료 여부'];
  const rows = records.flatMap(record => record.items.map(item => [
    record.id, record.participant, record.mode === 'matching' ? '연결하기' : '단어장', record.datasetVersion, record.isDemo ? '예' : '아니요',
    record.startedAt, record.endedAt, record.durationMs, record.correct ?? '', record.total,
    record.accuracy ?? '', record.connectionCount ?? '', record.revisionCount ?? '',
    record.flashcardsSeenBefore?.join('|') ?? '', record.leftOrder?.join('|') ?? '', record.rightOrder?.join('|') ?? '',
    item.termId, item.expert, item.chosenId ?? '', item.chosenEveryday ?? '', item.expectedEveryday,
    item.correct == null ? '' : item.correct ? '정답' : '오답', item.seen == null ? '' : item.seen ? '확인' : '미확인', record.completed ? '완료' : '미완료',
  ]));
  return '\uFEFF' + [headers, ...rows].map(row => row.map(csvCell).join(',')).join('\r\n');
}
