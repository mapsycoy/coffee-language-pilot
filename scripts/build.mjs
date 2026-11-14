import { cp, lstat, mkdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateDataset } from '../src/model.js';
import { wheelNodes } from '../src/flavor-model.js';
import { validatePilot } from '../src/activities.js';
import { renderDocument } from '../server/render-document.js';

const root = await realpath(fileURLToPath(new URL('../', import.meta.url)));
const output = resolve(root, 'dist');
const dataset = validateDataset(JSON.parse(await readFile(resolve(root, 'data/terms.json'), 'utf8')));
validatePilot(JSON.parse(await readFile(resolve(root, 'data/pilot.json'), 'utf8')));

// Only replace the project's own build directory; never follow a linked output folder.
if (dirname(output) !== root) throw new Error('빌드 출력 경로를 확인해 주세요.');
const existing = await lstat(output).catch(error => {
  if (error.code !== 'ENOENT') throw error;
  return null;
});
if (existing && (!existing.isDirectory() || existing.isSymbolicLink())) {
  throw new Error('dist 경로가 일반 폴더가 아닙니다. 빌드를 중단합니다.');
}
await rm(output, { recursive: true, force: true });
await mkdir(output);
await Promise.all(['public'].map(entry =>
  cp(resolve(root, entry), resolve(output, entry), { recursive: true })
));
await mkdir(resolve(output,'src'));
await mkdir(resolve(output,'data'));
await cp(resolve(root,'src/classifier-result.js'),resolve(output,'src/classifier-result.js'));
await Promise.all(['chat-app.js','chat-export.js','test-chat.js','chat-flow.js','branch-rules.js','dialogue-support.js','elaboration-prompts.js','acknowledgments.js','elicitation.js','wheel-guidance.js','cooling-explanation.js','cooling-language.js','cooling-vocabulary.js','chat.css','coffee-menu.js','coffee-guidance.js','coffee-note-guidance.js','flavor-language.js','voice-orb.js','reply-transition.js','flavor-wheel.js','flavor-model.js','wheel-reference.js','wheel-onboarding.js','wheel-view.js','screen-markup.js','participant-entry.js','wheel.css','model.js'].map(entry=>cp(resolve(root,'src',entry),resolve(output,'src',entry))));
// The browser needs the vocabulary, not the private source sheet's metadata.
const publicDataset = { ...dataset };
delete publicDataset.source;
await writeFile(resolve(output,'index.html'),renderDocument(await readFile(resolve(root,'index.html'),'utf8'),publicDataset));
await writeFile(resolve(output, 'data/terms.json'), JSON.stringify(publicDataset, null, 2) + '\n');
console.log(`빌드 완료: ${output}\n대본형 채팅 · 관리자 · 향미휠 ${wheelNodes(dataset).filter(n=>n.selectable).length}개`);
