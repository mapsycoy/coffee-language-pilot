import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export function createResearchStore(env=process.env) {
 const url=env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL;
 const token=env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN;
 if(url && token){
   const command=async args=>{
     const response=await fetch(url,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(args),signal:AbortSignal.timeout(8000)});
     const data=await response.json();
     if(!response.ok||data.error)throw new Error('Storage unavailable');
     return data.result;
   };
   return {
     kind:'redis',
     async session(s){await command(['HSETNX','coffee-fw:sessions',s.sessionId,JSON.stringify(s)]);return JSON.parse(await command(['HGET','coffee-fw:sessions',s.sessionId]));},
     async put(sid,event){
       if(await command(['HLEN','coffee-fw:events:'+sid])>=500)throw new Error('Session event limit');
       return await command(['HSETNX','coffee-fw:events:'+sid,event.id,JSON.stringify(event)])===1;
     },
     async list(){return (await command(['HVALS','coffee-fw:sessions'])).map(JSON.parse);},
     async events(sid){return (await command(['HVALS','coffee-fw:events:'+sid])).map(JSON.parse);}
   };
 }
 // Explicit local development only. Vercel's filesystem is never treated as durable storage.
 if(env.FW_LOCAL_DIR && !env.VERCEL){
   const dir=env.FW_LOCAL_DIR;
   const load=async path=>JSON.parse(await readFile(path,'utf8'));
   const put=async(path,value)=>{try{await writeFile(path,JSON.stringify(value)+'\n',{flag:'wx'});return true;}catch(e){if(e.code==='EEXIST')return false;throw e;}};
   return {
     kind:'local',
     async session(s){await mkdir(join(dir,s.sessionId),{recursive:true});await put(join(dir,s.sessionId,'session.json'),s);return load(join(dir,s.sessionId,'session.json'));},
     async put(sid,event){const {readdir}=await import('node:fs/promises');if((await readdir(join(dir,sid))).length>500)throw new Error('Session event limit');return put(join(dir,sid,event.id+'.json'),event);},
     async list(){const {readdir}=await import('node:fs/promises');return Promise.all((await readdir(dir)).map(sid=>load(join(dir,sid,'session.json'))));},
     async events(sid){const {readdir}=await import('node:fs/promises');return Promise.all((await readdir(join(dir,sid))).filter(n=>n!=='session.json').map(n=>load(join(dir,sid,n))));}
   };
 }
 return null;
}
