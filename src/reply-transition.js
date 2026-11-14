export const REPLY_DELAY_MS=1800;
export const MESSAGE_GAP_MS=1600;
export const OPENING_STEP_DELAY_MS=MESSAGE_GAP_MS;

export function needsOpening(room){
  return !room.ended&&room.messages.length>0&&room.messages.every(message=>message.side==='barista');
}

// Reveal the existing greeting, menu, and question without altering their saved records.
export async function presentOpening({room,onMessage,isCurrent,wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))}){
  for(const [index,message] of room.messages.entries()){
    if(!isCurrent())return false;
    await wait(index===0?REPLY_DELAY_MS:OPENING_STEP_DELAY_MS);
    if(!isCurrent())return false;
    onMessage(message);
  }
  return true;
}

// Presentation only: request latency counts toward the pause, and saved data is unchanged.
export async function presentReply({load,knownIds=new Set(),onAccepted,onMessage,onComplete,isCurrent,wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))}){
  const pause=wait(REPLY_DELAY_MS);
  const next=await load();
  if(!isCurrent())return false;
  onAccepted(next);
  await pause;
  if(!isCurrent())return false;
  const replies=next.messages.filter(message=>message.side==='barista'&&!knownIds.has(message.id));
  for(const [index,message] of replies.entries()){
    if(index>0)await wait(MESSAGE_GAP_MS);
    if(!isCurrent())return false;
    onMessage(message);
  }
  if(!isCurrent())return false;
  onComplete(next);
  return true;
}
