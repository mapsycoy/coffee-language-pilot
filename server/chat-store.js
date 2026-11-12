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
    return {
      kind:'redis',
      async create(s) {
        const lua="if redis.call('EXISTS',KEYS[1])==1 or redis.call('EXISTS',KEYS[2])==1 then return 0 end redis.call('SET',KEYS[1],ARGV[1]); redis.call('SET',KEYS[2],ARGV[2]); redis.call('ZADD',KEYS[3],ARGV[3],ARGV[2]); return 1";
        return !!await cmd('EVAL',lua,3,key(s.id),'coffee-chat:code:'+hash(s.code),'coffee-chat:rooms',JSON.stringify(s),s.id,Date.parse(s.createdAt));
      },
      async get(id){const raw=await cmd('GET',key(id));return raw?JSON.parse(raw):null;},
      async byCode(code){return await cmd('GET','coffee-chat:code:'+hash(code));},
      async compareAndSet(id,revision,s){
        const lua="local v=redis.call('GET',KEYS[1]); if not v then return 0 end if cjson.decode(v).revision~=tonumber(ARGV[1]) then return 0 end redis.call('SET',KEYS[1],ARGV[2]); return 1";
        return !!await cmd('EVAL',lua,1,key(id),revision,JSON.stringify(s));
      },
      async list(){const ids=await cmd('ZREVRANGE','coffee-chat:rooms',0,199);if(!ids.length)return [];return (await cmd('MGET',...ids.map(key))).filter(Boolean).map(JSON.parse);},
      async rate(bucket,limit){const lua="local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],60) end return n";return await cmd('EVAL',lua,1,'coffee-chat:rate:'+hash(bucket))<=limit;}
    };
  }
  if(env.CHAT_LOCAL_DIR&&!env.VERCEL) {
    const dir=env.CHAT_LOCAL_DIR,locks=new Map(),rates=new Map();
    const serial=async(id,fn)=>{const prev=locks.get(id)||Promise.resolve();const next=prev.catch(()=>{}).then(fn);locks.set(id,next);try{return await next;}finally{if(locks.get(id)===next)locks.delete(id);}};
    const get=async id=>{try{return JSON.parse(await readFile(join(dir,id+'.json'),'utf8'));}catch(e){if(e.code==='ENOENT')return null;throw e;}};
    const list=async()=>{await mkdir(dir,{recursive:true});return Promise.all((await readdir(dir)).filter(n=>/^[a-f0-9-]+\.json$/.test(n)).map(n=>get(n.slice(0,-5))));};
    return {kind:'local',get,list,
      async create(s){return serial('create',async()=>{await mkdir(dir,{recursive:true});if((await list()).some(r=>r.code===s.code||r.id===s.id))return false;await writeFile(join(dir,s.id+'.json'),JSON.stringify(s),{flag:'wx'});return true;});},
      async byCode(code){return (await list()).find(s=>s.code===code)?.id||null;},
      async compareAndSet(id,revision,s){return serial(id,async()=>{const old=await get(id);if(!old||old.revision!==revision)return false;const temp=join(dir,id+'.'+randomUUID()+'.tmp');await writeFile(temp,JSON.stringify(s));await rename(temp,join(dir,id+'.json'));return true;});},
      async rate(bucket,limit){const minute=Math.floor(Date.now()/60000),old=rates.get(bucket),n=old?.minute===minute?old.n+1:1;rates.set(bucket,{minute,n});return n<=limit;}
    };
  }
  return null;
}
