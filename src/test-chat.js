import { createRoom,applyCommand,publicRoom } from './chat-flow.js';

// A TEST conversation lives only in this closure. No storage, cookies, or message requests.
export function createTestChat({menus,script}){
  const actor={role:'participant',id:crypto.randomUUID()};
  let state=createRoom({id:actor.id,code:'TEST',participant:'TEST',isTest:true,menus,script,at:new Date().toISOString()});
  state=applyCommand(state,{type:'start',requestId:crypto.randomUUID()},actor);
  return {
    snapshot:()=>publicRoom(state),
    send(text,stage,requestId=crypto.randomUUID()){
      state=applyCommand(state,{type:'message',text,stage,requestId},actor);
      return publicRoom(state);
    },
    chooseCooling(ready,stage,requestId=crypto.randomUUID()){
      state=applyCommand(state,{type:'cooling',ready,stage,requestId},actor);
      return publicRoom(state);
    },
    chooseHelp(choice,stage,requestId=crypto.randomUUID()){
      state=applyCommand(state,{type:'help',choice,stage,requestId},actor);
      return publicRoom(state);
    }
  };
}
