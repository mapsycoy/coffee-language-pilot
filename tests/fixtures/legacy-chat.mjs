import { PDF_BRANCH_RULES } from '../../src/branch-rules.js';
import { createRoom as createCurrentRoom } from '../../src/chat-flow.js';

// Retain the v11 one-probe protocol as a regression fixture. Existing saved
// rooms lack the new policy and must not gain help buttons or a second probe.
export function createLegacyRoom(options){
  const room=createCurrentRoom(options);room.schema=11;
  room.branchRules=structuredClone(PDF_BRANCH_RULES);
  delete room.dialogueSupport.elaboration.aliases;
  delete room.dialogueSupport.elaboration.referenceFocus;
  delete room.dialogueSupport.coolingExplanation;
  delete room.dialogueSupport.elicitation;
  delete room.dialogueSupport.wheelGuidance;
  delete room.dialogueSupport.coffeeGuidance;
  delete room.dialogueSupport.literalBranch;
  room.dialogueSupport.version='rp3-dialogue-2026-11-14-v6';
  return room;
}
