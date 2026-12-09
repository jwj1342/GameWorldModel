// consolidate.mjs — 把同步循环里学到的结构改动写回场景源码。模型来改代码，对不对由执行来验。
//
//   NODE_USE_ENV_PROXY=1 node harness/consolidate.mjs --cand DIR --run DIR --model ID --out DIR
//
// --run 是 world_sync.mjs 的输出目录（reality.json、timeline_repair.json）。同步循环留下的是一串补丁，
// 世界 = 原来的 scene.js + 补丁。这一步让模型把补丁折进源码，折完以后 describe() 自己搭出来的就是修好的世界。
// 验四件事，全部是执行出来的，不问模型自己觉得对不对：
//   改动能逐条应用；新代码搭得起来；每个网格都还在原处（按几何逐个对回原来的部件）；
//   刚体的划分和固定/能动与修好的世界一致；拿新代码把同步循环重跑一遍，不该再学到任何结构改动。
// 验不过把原因发回去再要一次，最多两次。模型走 OpenRouter，所以换一家的模型只是换 --model。
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { initRapier } from '../kernel/physics.js';
import { buildBenchScene, makeContext } from '../kernel/bench_scene.js';
import { structureOf } from '../kernel/live_edit.js';
import { loadCandidate } from './bench_interact.mjs';
import { openWorld, replay, runSync } from './world_sync.mjs';
import { parseArgs } from './common.mjs';

const MAX_ATTEMPTS = 2;
const round = (v) => Math.round(v * 10000) / 10000;

/** 一个网格的几何指纹：世界坐标下包围盒的中心和尺寸，取到毫米。两份代码里指纹相同的网格算同一个部件。 */
function signature(mesh) {
  const box = new THREE.Box3().setFromObject(mesh);
  const mm = (v) => v.toArray().map(x => Math.round(x * 1000)).join(',');
  return `${mm(box.getCenter(new THREE.Vector3()))}/${mm(box.getSize(new THREE.Vector3()))}`;
}

function partsBySignature(candidate) {
  const { scene, registry } = buildBenchScene(candidate.module, makeContext({ materials: candidate.materials, mode: 'flat' }));
  scene.updateMatrixWorld(true);
  const names = new Map(), where = {};
  for (const entry of registry) {
    let i = 0;
    entry.group.traverse(n => {
      if (!n.isMesh) return;
      const s = signature(n), name = `${entry.id}#${i++}`;
      if (names.has(s)) throw new Error(`${name} 和 ${names.get(s)} 的几何指纹相同，没法按几何区分`);
      names.set(s, name); where[name] = s;
    });
  }
  return { names, where };
}

/** 把学到的改动说成关于现实房间的事实，给模型看。拆分带上每个部件的位置和尺寸，方便它在源码里找到对应的那几行。 */
function describeFindings(learned, where) {
  const geometry = (name) => { const [c, s] = where[name].split('/').map(t => t.split(',').map(v => (v / 1000).toFixed(3))); return `${name}: centre (${c.join(', ')}) m, size ${s.join(' x ')} m`; };
  return learned.map((e, i) => {
    if (e.op === 'to_movable') return `${i + 1}. \`${e.target}\` is declared static, but it moved when pushed. It is a movable body.`;
    if (e.op === 'to_static') return `${i + 1}. \`${e.target}\` is declared movable, but it did not move when pushed. It is fixed to the world.`;
    if (e.op === 'merge') return `${i + 1}. \`${e.target}\` moved rigidly together with \`${e.into}\` when it was lifted. It is part of the rigid body \`${e.into}\`.`;
    return `${i + 1}. These parts of \`${e.target}\` moved separately from the rest of it. They form a rigid body of their own:\n${e.parts.map(p => `   - ${geometry(p)}`).join('\n')}`;
  }).join('\n');
}

async function ask(model, messages, key) {
  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, messages, max_tokens: 64000, reasoning: { effort: 'high' }, stream: true, usage: { include: true } }),
  });
  if (!response.ok) throw new Error(`模型接口返回 ${response.status}：${(await response.text()).slice(0, 300)}`);
  const decoder = new TextDecoder();
  let pending = '', text = '', usage = null, finish = null;
  for await (const chunk of response.body) {      // 流式读：长请求不流式的话，等响应头就可能超时
    pending += decoder.decode(chunk, { stream: true });
    const lines = pending.split('\n');
    pending = lines.pop();
    for (const line of lines) {
      if (!line.startsWith('data: ') || line.startsWith('data: [DONE]')) continue;
      const event = JSON.parse(line.slice(6));
      if (event.error) throw new Error(`模型接口报错：${JSON.stringify(event.error).slice(0, 300)}`);
      text += event.choices?.[0]?.delta?.content ?? '';
      finish = event.choices?.[0]?.finish_reason ?? finish;
      usage = event.usage ?? usage;
    }
  }
  return { text, usage, finish };
}

function applyEdits(source, edits) {
  for (const [i, edit] of edits.entries()) {
    const count = source.split(edit.find).length - 1;
    if (count !== 1) throw new Error(`edit ${i + 1}: "find" occurs ${count} times in the file at the time it is applied (must be exactly once)`);
    source = source.replace(edit.find, () => edit.replace);
  }
  return source;
}

/** 返回 null 表示全部验过，否则是一句给模型看的失败原因。checks 里记下走到了哪一步。 */
async function verify(dir, base, target, recording, checks) {
  const candidate = await loadCandidate(dir);
  candidate.nameOf = (mesh) => {
    const name = base.names.get(signature(mesh));
    if (!name) throw new Error(`a mesh at ${signature(mesh)} (centre/size in mm) does not exist in the original file: meshes must not be moved, resized or added`);
    return name;
  };
  let world;
  try { world = openWorld(candidate); } catch (error) { return `the patched file does not build: ${error.message}`; }
  checks.builds = true;
  if (world.parts.size !== base.names.size) return `the patched file has ${world.parts.size} distinct meshes, the original has ${base.names.size}: meshes must not be removed or duplicated`;
  checks.geometry_preserved = true;
  const got = structureOf(world);
  const key = (b) => `${b.kind}:${b.parts.join(' ')}`;
  const wanted = new Set(target.map(key)), have = new Set(got.map(key));
  const wrong = got.filter(b => !wanted.has(key(b))), missing = target.filter(b => !have.has(key(b)));
  if (wrong.length || missing.length) {
    const show = (list) => list.slice(0, 4).map(b => `${b.kind} {${b.parts.slice(0, 6).join(', ')}${b.parts.length > 6 ? ', ...' : ''}}`).join('; ');
    return `the rigid bodies differ from the findings (parts named by the ORIGINAL file). Bodies you built that should not exist: ${show(wrong) || 'none'}. Bodies that should exist but do not: ${show(missing) || 'none'}`;
  }
  checks.structure_matches = true;
  const run = runSync(candidate, recording, { repair: true });
  const relearned = run.timeline.filter(i => i.edit?.layer === 'structure').map(i => i.edit);
  const heldout = run.log.filter(r => r.phase === 'heldout');
  checks.heldout_error_cm = round(heldout.reduce((s, r) => s + r.predicted_error_cm, 0) / heldout.length);
  checks.relearned = relearned.map(({ op, target: t, into }) => `${op}(${t}${into ? ` -> ${into}` : ''})`);
  if (relearned.length) return `replaying the robot's interactions against the patched file still finds structural differences: ${checks.relearned.join(', ')}`;
  checks.loop_learns_nothing = true;
  return null;
}

const args = parseArgs(process.argv.slice(2));
for (const k of ['cand', 'run', 'model', 'out']) if (!args[k]) throw new Error(`缺少 --${k}`);
await initRapier();
const key = fs.readFileSync(path.join(process.env.HOME, '.config/gwm-bench/openrouter_api_key_monthly'), 'utf8').trim();
const candidate = await loadCandidate(args.cand);
const recording = JSON.parse(fs.readFileSync(path.join(args.run, 'reality.json'), 'utf8'));
const timeline = JSON.parse(fs.readFileSync(path.join(args.run, 'timeline_repair.json'), 'utf8'));
const learned = timeline.filter(i => i.edit?.layer === 'structure').map(i => i.edit);
const base = partsBySignature(candidate);
const target = structureOf(replay(candidate, timeline));
const source = fs.readFileSync(path.join(args.cand, 'scene.js'), 'utf8');

const messages = [
  { role: 'system', content: fs.readFileSync('prompts/world_consolidator.md', 'utf8') },
  { role: 'user', content: `Findings:\n${describeFindings(learned, base.where)}\n\nCurrent scene.js:\n\`\`\`js\n${source}\n\`\`\`` },
];
const report = { model: args.model, findings: learned.length, attempts: [], passed: false, usage: { prompt_tokens: 0, completion_tokens: 0, cost: 0 } };
const started = Date.now();
for (let attempt = 1; attempt <= MAX_ATTEMPTS && !report.passed; attempt++) {
  const t = Date.now();
  const reply = await ask(args.model, messages, key);
  for (const k of Object.keys(report.usage)) report.usage[k] += reply.usage?.[k] ?? 0;
  const checks = { parses: false, applies: false, builds: false, geometry_preserved: false, structure_matches: false, loop_learns_nothing: false };
  const dir = path.join(args.out, `attempt_${attempt}`);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'reply.txt'), reply.text);
  let failure;
  try {
    const parsed = JSON.parse(reply.text.slice(reply.text.indexOf('{'), reply.text.lastIndexOf('}') + 1));
    checks.parses = true; checks.edits = parsed.edits.length; checks.notes = parsed.notes;
    fs.writeFileSync(path.join(dir, 'scene.js'), applyEdits(source, parsed.edits));
    checks.applies = true;
    for (const f of ['materials.json', 'package.json']) fs.copyFileSync(path.join(args.cand, f), path.join(dir, f));
    failure = await verify(dir, base, target, recording, checks);
  } catch (error) {
    failure = checks.parses ? error.message : `the reply is not one JSON object (finish reason: ${reply.finish})`;
  }
  report.attempts.push({ attempt, seconds: round((Date.now() - t) / 1000), finish: reply.finish, ...checks, failure });
  report.passed = failure === null;
  console.log(`${args.model} attempt ${attempt}: ${report.passed ? 'PASS' : `FAIL — ${failure}`}`);
  messages.push({ role: 'assistant', content: reply.text },
    { role: 'user', content: `That did not pass verification: ${failure}. Reply again with the full corrected JSON object. The edits must still be relative to the ORIGINAL file above.` });
}
report.seconds = round((Date.now() - started) / 1000);
fs.writeFileSync(path.join(args.out, 'report.json'), JSON.stringify(report, null, 1));
console.log(JSON.stringify({ model: report.model, passed: report.passed, attempts: report.attempts.length, ...report.usage, seconds: report.seconds }));
