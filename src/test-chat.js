import { createRoom,applyCommand,publicRoom } from './chat-flow.js';
import {needsClassification} from './classifier-result.js';

// TEST stays in this closure. Optional classification sends only the current
// eligible answer, never a persisted room or conversation history.
export function createTestChat({menus,script},classify){
  const actor={role:'participant',id:crypto.randomUUID()};
  let state=createRoom({id:actor.id,code:'TEST',participant:'TEST',isTest:true,menus,script,at:new Date().toISOString()});
  state=applyCommand(state,{type:'start',requestId:crypto.randomUUID()},actor);
  return {
    snapshot:()=>publicRoom(state),
    send(text,stage,requestId=crypto.randomUUID()){
      state=applyCommand(state,{type:'message',text,stage,requestId},actor);
      return publicRoom(state);
    },
    async sendClassified(text,stage,requestId=crypto.randomUUID()){
      const current=state,command={type:'message',text,stage,requestId};
      const next=applyCommand(current,command,actor); // Validate before external work.
      if(next===current)return publicRoom(state);
      let classification;
      if(classify&&needsClassification(current,command)){
        try{classification=await classify(text.trim());}catch{/* Rule fallback keeps TEST usable. */}
      }
      if(state!==current)throw new Error('다음 질문이 도착했습니다. 내용을 확인한 뒤 보내 주세요.');
      state=classification?applyCommand(current,command,actor,undefined,{classification}):next;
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
