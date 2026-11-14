import {BRANCH_RULES, classifyFlavor} from './branch-rules.js';

export const CLASSIFIER_VERSION='rp3-gemini-classifier-v2';
export const CLASSIFIER_MODEL='gemini-decision-1';
export const CLASSIFIER_THRESHOLD=0.8;
const familyIds=BRANCH_RULES.categories.map(c=>c.id);

// Only the first-taste classification and its family-completion turns need AI.
// Archived protocol snapshots keep their original behavior.
export function needsClassification(room,command){
  return command.type==='message'&&room.schema>=23&&room.branchRules?.version===BRANCH_RULES.version&&
    !!room.dialogueSupport?.literalBranch&&/^(first|branch|branch_detail|branch_observe)$/.test(room.stage);
}

export function classificationFor(text,analysis,rules=BRANCH_RULES){
  const fallback=classifyFlavor(text,rules);
  if(!analysis||analysis.sourceText!==text||analysis.version!==CLASSIFIER_VERSION)return fallback;
  const audit={version:analysis.version,model:CLASSIFIER_MODEL,status:'fallback',reason:analysis.reason||'invalid-result'};
  if(analysis.status!=='applied')return {...fallback,classifier:audit};
  const families=analysis.families;
  if(!Number.isFinite(analysis.confidence)||analysis.confidence<CLASSIFIER_THRESHOLD||analysis.confidence>1||
    !Array.isArray(families)||families.length>6||new Set(families.map(f=>f?.id)).size!==families.length||
    families.some(f=>!familyIds.includes(f?.id)||!rules.categories.some(c=>c.id===f.id&&(f.term===null||c.super.includes(f.term))))||
    (families.length?!families.some(f=>f.id===analysis.firstFamily):analysis.firstFamily!==null))return {...fallback,classifier:audit};
  const ordered=[...families].sort((a,b)=>a.id===analysis.firstFamily?-1:b.id===analysis.firstFamily?1:familyIds.indexOf(a.id)-familyIds.indexOf(b.id));
  const categories=ordered.map(f=>f.id),category=categories[0]||null;
  const group=categories.length===1&&ordered[0].term!==null?'super':'poor';
  // Semantic findings are separate from literal matches: never invent a quote/span.
  const matches=fallback.matches.filter(m=>ordered.some(f=>f.id===m.category&&
    (f.term===null?m.group==='poor':(m.canonicalKeyword||m.keyword)===f.term)));
  return {version:rules.version,group,category,categories,matches,
    reason:!category?'no-keyword':categories.length>1?'multiple-categories':group==='super'?'specific-keyword':'broad-keyword',
    semanticMatches:ordered.map(f=>({category:f.id,canonicalKeyword:f.term,group:f.term?'super':'poor'})),
    classifier:{version:analysis.version,model:CLASSIFIER_MODEL,status:'applied',confidence:analysis.confidence}};
}
