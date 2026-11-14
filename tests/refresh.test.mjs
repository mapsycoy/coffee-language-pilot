import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';
import { loadWheelView, saveWheelView } from '../src/wheel-view.js';
import { renderDocument } from '../server/render-document.js';

test('wheel position, selection and language survive reload, but gesture guidance returns',()=>{
  const values=new Map(),storage={getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value)};
  saveWheelView(storage,{wheelRotation:778,wheelSelection:['flavor-grape'],wheelOnboarded:true,wheelLanguage:'ko',privateTranscript:'never persist'});
  assert.deepEqual(loadWheelView(storage),{wheelRotation:58,wheelSelection:['flavor-grape'],wheelOnboarded:false,wheelLanguage:'ko'});
  assert.ok(![...values.values()][0].includes('wheelOnboarded'));
  assert.equal(loadWheelView({getItem:()=>'{"wheelOnboarded":true}'}).wheelOnboarded,false);
  assert.ok(![...values.values()][0].includes('privateTranscript'));
});

test('blocked or damaged tab storage cannot prevent the first screen from rendering',()=>{
  const defaults={wheelRotation:-95,wheelSelection:[],wheelOnboarded:false,wheelLanguage:'en'};
  assert.deepEqual(loadWheelView({getItem(){throw new Error('denied');}}),defaults);
  assert.deepEqual(loadWheelView({getItem:()=>'{broken'}),defaults);
  assert.deepEqual(loadWheelView({getItem:()=>'{"wheelRotation":"wrong","wheelSelection":["<script>",null],"wheelOnboarded":"true"}'}),defaults);
  assert.doesNotThrow(()=>saveWheelView({setItem(){throw new Error('full');}},defaults));
});

test('initial HTML embeds only public vocabulary and safely encodes inline content',async()=>{
  const template=await readFile(new URL('../index.html',import.meta.url),'utf8');
  const dataset=JSON.parse(await readFile(new URL('../data/terms.json',import.meta.url),'utf8'));
  dataset.source={privateSource:'PRIVATE_SOURCE_SENTINEL'};
  dataset.terms[0].expert='</script><script>UNTRUSTED_SENTINEL()</script>';
  const html=renderDocument(template,dataset);
  assert.ok(!html.includes('PRIVATE_SOURCE_SENTINEL'));
  assert.ok(!html.includes('<script>UNTRUSTED_SENTINEL()'));
  const scripts=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
  assert.equal(scripts.length,3);
  for(const [,attributes,source] of scripts)if(!attributes.includes('application/json')&&source)new Script(source);
  const data=JSON.parse(scripts.find(([,attributes])=>attributes.includes('application/json'))[2]);
  assert.equal(data.terms[0].expert,dataset.terms[0].expert);
  assert.ok(html.includes('wheel-rotor'));
});
