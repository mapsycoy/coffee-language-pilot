import {LEGACY_NOTE_BRANCH_RULES} from '../../src/branch-rules.js';
// Reconstruct the fields changed in v17 to exercise already-created v16 rooms.
// Production never calls this helper; real records contain these snapshots.
export function asV16(room){
  room.schema=20;room.branchRules=structuredClone(LEGACY_NOTE_BRANCH_RULES);
  const support=room.dialogueSupport;support.version='rp3-dialogue-2026-11-14-v16';
  delete support.literalBranch;
  delete support.wheelGuidance.familyFirst;
  support.wheelGuidance.version='rp3-wheel-guidance-2026-11-14-v2';
  support.wheelGuidance.generalObservation='잔의 향을 다시 맡아보세요. 여섯 계열 중 떠오르는 느낌이 있다면, 무엇과 닮았는지 자기 말로 이야기해 주세요.';
  support.wheelGuidance.keywords=room.branchRules.categories.map(c=>({id:c.id,label:c.label,words:[...new Set([...c.poor,...c.super])]}));
  support.elaboration.referenceFocus.entries.push(...room.branchRules.categories.filter(c=>['winey','juicy'].includes(c.id)).flatMap(c=>c.super.map(label=>({label,pattern:label,category:c.id,rank:2}))));
  return room;
}
