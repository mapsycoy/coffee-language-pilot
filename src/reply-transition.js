export const REPLY_DELAY_MS=1800;

// A presentation estimate, not a measured reading speed. Count the bubble already shown.
export function readingDelayMs(message={}){
  const text=String(message.kind==='menu'?message.menu?.name||'':message.text||'').normalize('NFC');
  const characters=Array.from(text.replace(/\s/gu,'')).length;
  const sentencePauses=(text.match(/[.!?。！？]+/gu)||[]).length;
  const minimum=message.kind==='menu'?3000:1600;
  return Math.min(10000,Math.max(minimum,800+characters*65+sentencePauses*200));
}

export function needsOpening(room){
  return !room.ended&&room.messages.length>0&&room.messages.every(message=>message.side==='barista');
}

// Reveal the existing greeting, menu, and question without altering their saved records.
export async function presentOpening({room,onMessage,onWaiting=()=>{},isCurrent,wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))}){
  for(const [index,message] of room.messages.entries()){
    if(!isCurrent())return false;
    onWaiting();
    await wait(index===0?REPLY_DELAY_MS:readingDelayMs(room.messages[index-1]));
    if(!isCurrent())return false;
    onMessage(message);
  }
  return true;
}

// Presentation only: request latency counts toward the pause, and saved data is unchanged.
export async function presentReply({load,knownIds=new Set(),onAccepted,onMessage,onComplete,onWaiting=()=>{},isCurrent,wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))}){
  if(!isCurrent())return false;
  onWaiting();
  const pause=wait(REPLY_DELAY_MS);
  const next=await load();
  if(!isCurrent())return false;
  onAccepted(next);
  await pause;
  if(!isCurrent())return false;
  const replies=next.messages.filter(message=>message.side==='barista'&&!knownIds.has(message.id));
  for(const [index,message] of replies.entries()){
    if(!isCurrent())return false;
    if(index>0){onWaiting();await wait(readingDelayMs(replies[index-1]));}
    if(!isCurrent())return false;
    onMessage(message);
  }
  if(!isCurrent())return false;
  onComplete(next);
  return true;
}
