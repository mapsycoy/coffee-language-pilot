// v17 family guidance remains a saved protocol, not the current PDF-literal one.
export function asV17(room){
  room.schema=21;delete room.dialogueSupport.literalBranch;
  room.dialogueSupport.version='rp3-dialogue-2026-11-14-v17';
  return room;
}
