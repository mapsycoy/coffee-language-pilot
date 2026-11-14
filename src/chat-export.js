const cell=v=>'"'+String(v??'').replace(/^[=+@\-\t\r]/,"'$&").replaceAll('"','""')+'"';
const branchColumns=d=>d?[d.group,d.category||'',d.categories.join(' · '),d.matches.map(m=>m.keyword).join(' · '),d.reason,d.version]:['','','','','',''];
const supportColumns=m=>[m?.responseContext?.type||'',m?.responseContext?.intent||'',m?.responseContext?.positive?.join(' · ')||'',m?.responseContext?.negative?.join(' · ')||'',m?.sources?.map(s=>`${s.title} ${s.url}`).join(' · ')||'',m?.supportVersion||'',m?.responseContext?.promptTargets?.join(' · ')||'',m?.responseContext?.promptOrigin||'',m?.responseContext?.promptSourceMessageId||'',m?.responseContext?.elicitationRound??m?.elicitationRound??'',m?.responseContext?.elicitationMethod||m?.elicitationMethod||'',m?.responseContext?.observationFocus||'',m?.responseContext?.helpChoice||m?.helpChoice||'',m?.elicitationPromptId||'',m?.responseContext?.informationTopic||''];
export function conversationCsv(data){
  const rows=[['참여 번호','유형','시각','단계','작성 주체','메시지','안내 종류','이전 상태','다음 상태','분기 그룹','선택 계열','감지한 모든 계열','감지 키워드','판정 이유','규칙 버전','대화 ID','구분','초기화 시각','응답 유형','답변 처리','반영 표현','부정·비교 제외 표현','설명 근거','응답 버전','추가 질문 초점','질문 참조','참조 답변 ID','유도 차수','유도 방식','관찰 초점','선택한 도움','응답 대상 안내 ID','제공한 감각 정보']];
  const stages=data.script.stages,branches=data.script.branches||{};
  const authors={script:'기본 대본',admin:'관리자',participant:'참여자',system:'시스템'};
  const items=[
    ...data.messages.map(m=>({at:m.at,support:supportColumns(m),row:[data.participant,m.kind==='cooling-choice'?'준비 확인':m.kind==='help-choice'?'도움 선택':'메시지',m.at,stages[m.stage],m.scriptKey==='branch'?'자동 분기':m.scriptKey==='branchFamily'?'분기 보충 안내':authors[m.author],m.kind==='menu'?m.menu.name:m.text,branches[m.branch]||'','','',...branchColumns(m.branchDecision||m.guidanceDecision)]})),
    ...data.events.map(v=>({at:v.at,row:[data.participant,v.type,v.at,stages[v.toStage],authors[v.actor]||v.actor,'',branches[v.branch]||'',v.fromMode,v.toMode,...branchColumns(v.branchDecision)]})),
    ...(data.skippedStages||[]).map(v=>({at:v.at,row:[data.participant,'단계 건너뜀',v.at,stages[v.stage],'시스템',v.reason,'','','','','','','',v.reason,'']}))
  ];
  items.sort((a,b)=>a.at.localeCompare(b.at));rows.push(...items.map(i=>[...i.row,data.id||'',data.isTest?'테스트':'실험',data.archivedAt||'',...(i.support||supportColumns())]));
  return '\uFEFF'+rows.map(r=>r.map(cell).join(',')).join('\r\n');
}
