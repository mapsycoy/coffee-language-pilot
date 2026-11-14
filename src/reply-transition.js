export const REPLY_DELAY_MS=1800;

// Presentation only: request latency counts toward the pause, and saved data is unchanged.
export async function presentReply({load,onAccepted,onReply,isCurrent,wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))}){
  const pause=wait(REPLY_DELAY_MS);
  const next=await load();
  if(!isCurrent())return false;
  onAccepted(next);
  await pause;
  if(!isCurrent())return false;
  onReply(next);
  return true;
}
