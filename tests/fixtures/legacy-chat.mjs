import { createRoom as createCurrentRoom } from '../../src/chat-flow.js';

// Retain the v11 one-probe protocol as a regression fixture. Existing saved
// rooms lack the new policy and must not gain help buttons or a second probe.
export function createLegacyRoom(options){
  const room=createCurrentRoom(options);room.schema=11;
  delete room.dialogueSupport.elicitation;
  delete room.dialogueSupport.wheelGuidance;
  delete room.dialogueSupport.coffeeGuidance;
  room.dialogueSupport.version='rp3-dialogue-2026-11-14-v6';
  return room;
}
