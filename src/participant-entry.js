// Keep the current screen until the session check resolves; commit one destination.
export async function enterParticipant({load,isCurrent,showRoom,showJoin,showError}){
  let data;
  try{data=await load();}catch(error){
    if(!isCurrent())return;
    if(error.status===401||error.status===404)showJoin();else showError(error);
    return;
  }
  if(isCurrent()){
    if(data.room.ended)showJoin();else await showRoom(data.room);
  }
}
