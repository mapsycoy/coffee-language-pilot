import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
const base=process.env.FW_API_URL, key=process.env.FW_ADMIN_KEY;
if(!base || !key)throw new Error('FW_API_URL과 FW_ADMIN_KEY를 환경변수로 설정해 주세요.');
const url=new URL('/api/research?action=export',base);
if(url.protocol!=='https:' && !['127.0.0.1','localhost'].includes(url.hostname))throw new Error('HTTPS 주소를 사용해 주세요.');
async function get(body){
 const response=await fetch(url,{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
 if(!response.ok)throw new Error('로그 조회 실패: '+response.status);
 return response.json();
}
const {sessions}=await get({});
const records=[];
for(const session of sessions) records.push({...session,...await get({sessionId:session.sessionId})});
const directory=resolve('research-exports');
await mkdir(directory,{recursive:true});
const file=resolve(directory,'fw-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json');
await writeFile(file,JSON.stringify({exportedAt:new Date().toISOString(),sessions:records},null,2)+'\n',{flag:'wx'});
console.log('세션 '+records.length+'건 내보내기 완료: '+file);
