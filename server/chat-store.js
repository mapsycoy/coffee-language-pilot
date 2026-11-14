import { mkdir, readFile, writeFile, rename, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';

const hash=v=>createHash('sha256').update(v).digest('hex');
const key=id=>'coffee-chat:room:'+id;
export function createChatStore(env=process.env) {
  const url=env.UPSTASH_REDIS_REST_URL||env.KV_REST_API_URL;
  const token=env.UPSTASH_REDIS_REST_TOKEN||env.KV_REST_API_TOKEN;
  if(url&&token) {
    const cmd=async(...args)=>{
      const r=await fetch(url,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(args),signal:AbortSignal.timeout(8000)});
      const data=await r.json();if(!r.ok||data.error)throw new Error('Storage unavailable');return data.result;
    };
    const codeMap='coffee-chat:participant-codes',codeCounter='coffee-chat:participant-counter',codePrefix='coffee-chat:participant-code:';
    const allocateCode="local code=redis.call('HGET',KEYS[1],ARGV[1]); if code then return code end local n=redis.call('INCR',KEYS[2]); code=string.format('P%02d',n); redis.call('HSET',KEYS[1],ARGV[1],code); redis.call('SET',ARGV[2]..code,ARGV[1]); return code";
    let codesReady;
    const ensureCodes=()=>codesReady ||= cmd('EVAL',"local ids=redis.call('ZRANGE',KEYS[3],0,-1); for _,id in ipairs(ids) do if not redis.call('HGET',KEYS[1],id) then local code=string.format('P%02d',redis.call('INCR',KEYS[2])); redis.call('HSET',KEYS[1],id,code); redis.call('SET',ARGV[1]..code,id); end end return 1",3,codeMap,codeCounter,'coffee-chat:rooms',codePrefix).catch(error=>{codesReady=null;throw error;});
    const participantCode=async id=>{await ensureCodes();return cmd('EVAL',allocateCode,2,codeMap,codeCounter,id,codePrefix);};
    return {
      kind:'redis',
      async create(s) {
        const lua="if redis.call('EXISTS',KEYS[1])==1 or redis.call('EXISTS',KEYS[2])==1 then return 0 end redis.call('SET',KEYS[1],ARGV[1]); redis.call('SET',KEYS[2],ARGV[2]); redis.call('ZADD',KEYS[3],ARGV[3],ARGV[2]); return 1";
        await ensureCodes();
        const created=!!await cmd('EVAL',lua,3,key(s.id),'coffee-chat:code:'+hash(s.code),'coffee-chat:rooms',JSON.stringify(s),s.id,Date.parse(s.createdAt));
        if(created)s.participantCode=await participantCode(s.id);
        return created;
      },
      async get(id){const raw=await cmd('GET',key(id));return raw?{...JSON.parse(raw),participantCode:await participantCode(id)}:null;},
      async byCode(code){await ensureCodes();return await cmd('GET',/^P\d{2,}$/.test(code)?codePrefix+code:'coffee-chat:code:'+hash(code));},
      async compareAndSet(id,revision,s){
        const lua="local v=redis.call('GET',KEYS[1]); if not v then return 0 end if cjson.decode(v).revision~=tonumber(ARGV[1]) then return 0 end redis.call('SET',KEYS[1],ARGV[2]); return 1";
        return !!await cmd('EVAL',lua,1,key(id),revision,JSON.stringify(s));
      },
      async list(){await ensureCodes();const ids=await cmd('ZREVRANGE','coffee-chat:rooms',0,199);if(!ids.length)return [];const [raw,codes]=await Promise.all([cmd('MGET',...ids.map(key)),cmd('HMGET',codeMap,...ids)]);return Promise.all(raw.map(async(value,i)=>value?{...JSON.parse(value),participantCode:codes[i]||await participantCode(ids[i])}:null)).then(rooms=>rooms.filter(Boolean));},
      async rate(bucket,limit){const lua="local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],60) end return n";return await cmd('EVAL',lua,1,'coffee-chat:rate:'+hash(bucket))<=limit;}
    };
  }
  if(env.CHAT_LOCAL_DIR&&!env.VERCEL) {
    const dir=env.CHAT_LOCAL_DIR,locks=new Map(),rates=new Map();
    const serial=async(id,fn)=>{const prev=locks.get(id)||Promise.resolve();const next=prev.catch(()=>{}).then(fn);locks.set(id,next);try{return await next;}finally{if(locks.get(id)===next)locks.delete(id);}};
    const getRaw=async id=>{try{return JSON.parse(await readFile(join(dir,id+'.json'),'utf8'));}catch(e){if(e.code==='ENOENT')return null;throw e;}};
    const listRaw=async()=>{await mkdir(dir,{recursive:true});return Promise.all((await readdir(dir)).filter(n=>/^[a-f0-9-]+\.json$/.test(n)).map(n=>getRaw(n.slice(0,-5))));};
    const codes=()=>serial('participant-codes',async()=>{
      await mkdir(dir,{recursive:true});const path=join(dir,'participant-codes.json');let registry;
      try{registry=JSON.parse(await readFile(path,'utf8'));}catch(error){if(error.code!=='ENOENT')throw error;registry={next:1,codes:{}};}
      let changed=false;
      for(const room of (await listRaw()).sort((a,b)=>a.createdAt.localeCompare(b.createdAt)||a.id.localeCompare(b.id))){if(!registry.codes[room.id]){registry.codes[room.id]='P'+String(registry.next++).padStart(2,'0');changed=true;}}
      if(changed){const temp=join(dir,'codes-'+randomUUID()+'.tmp');await writeFile(temp,JSON.stringify(registry));await rename(temp,path);}
      return registry.codes;
    });
    const get=async id=>{const room=await getRaw(id);return room?{...room,participantCode:(await codes())[id]}:null;};
    const list=async()=>{const rooms=await listRaw(),mapping=await codes();return rooms.map(room=>({...room,participantCode:mapping[room.id]}));};
    return {kind:'local',get,list,
      async create(s){return serial('create',async()=>{await mkdir(dir,{recursive:true});if((await listRaw()).some(r=>r.code===s.code||r.id===s.id))return false;await writeFile(join(dir,s.id+'.json'),JSON.stringify(s),{flag:'wx'});s.participantCode=(await codes())[s.id];return true;});},
      async byCode(code){return (await list()).find(s=>s.participantCode===code||s.code===code)?.id||null;},
      async compareAndSet(id,revision,s){return serial(id,async()=>{const old=await get(id);if(!old||old.revision!==revision)return false;const temp=join(dir,id+'.'+randomUUID()+'.tmp');await writeFile(temp,JSON.stringify(s));await rename(temp,join(dir,id+'.json'));return true;});},
      async rate(bucket,limit){const minute=Math.floor(Date.now()/60000),old=rates.get(bucket),n=old?.minute===minute?old.n+1:1;rates.set(bucket,{minute,n});return n<=limit;}
    };
  }
  return null;
}
