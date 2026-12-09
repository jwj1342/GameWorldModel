// world_changes.mjs — 每一次被收下的修改到底把世界改了什么，其中哪些落在居民这一轮根本没提到的东西上。
//
//   node harness/world_changes.mjs --run DIR      （DIR 是 resident_loop.mjs 的输出目录）
//
// 对每一轮被收下的修改，把改之前和改之后的代码各搭一个世界（停在代码写的位置上），逐个刚体比：
//   added / removed   多了、少了一个刚体（按 id）
//   kind              固定和能动换了
//   interaction       约束（铰链、滑轨）变了
//   mass              质量变了
//   geometry          部件多了、少了、挪了或改了大小（按几何指纹比，挪和改大小都表现为少一个多一个）
// 再看非几何的那一半：initialState() 多了哪些键，有没有新导出 use()。
// 「居民提到的东西」是被动手的那一样，加上它的意图和检查里出现过 id 的那些。改动落在别的刚体上记成 off_target。
// 这是「改了没人要求改的东西」的一个机械的下界：落在提到的东西上的改动对不对、是不是照片里有的，还得人读。
//
// 写出 changes.json，并打一张表。
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { initRapier } from '../kernel/physics.js';
import { loadCandidate } from './bench_interact.mjs';
import { parseArgs } from './common.mjs';
import { buildLive } from './hot_reload.mjs';

async function profile(dir) {
  const candidate = await loadCandidate(dir);
  const bodies = {};
  for (const e of buildLive(candidate).registry) {
    bodies[e.id] = { kind: e.kind, mass: e.spec.motion?.mass ?? null, interaction: JSON.stringify(e.spec.interaction ?? null), parts: e.parts.map(p => p.signature) };
  }
  return { bodies, state: Object.keys(candidate.module.initialState?.() ?? {}), use: typeof candidate.module.use === 'function' };
}

const args = parseArgs(process.argv.slice(2));
if (!args.run) throw new Error('缺少 --run');
await initRapier();
const records = fs.readFileSync(path.join(args.run, 'rounds.jsonl'), 'utf8').trim().split('\n').map(line => JSON.parse(line));
const edits = [];
for (const r of records.filter(r => r.code_after !== r.code)) {
  const [was, now] = [await profile(path.join(args.run, 'code', r.code)), await profile(path.join(args.run, 'code', r.code_after))];
  const changed = [];
  for (const id of new Set([...Object.keys(was.bodies), ...Object.keys(now.bodies)])) {
    const a = was.bodies[id], b = now.bodies[id];
    if (!a || !b) { changed.push({ id, what: [a ? 'removed' : 'added'] }); continue; }
    const what = [];
    if (a.kind !== b.kind) what.push('kind');
    else if (a.interaction !== b.interaction) what.push('interaction');
    if (a.mass !== b.mass) what.push('mass');
    const gone = a.parts.filter(s => !b.parts.includes(s)).length, come = b.parts.filter(s => !a.parts.includes(s)).length;
    if (gone || come) what.push(`geometry -${gone} +${come}`);
    if (what.length) changed.push({ id, what });
  }
  const said = `${r.intent ?? ''} ${r.check ?? ''} ${r.missing ?? ''}`.toLowerCase();
  // 居民说「缺一样东西」时不知道造物者会给它起什么 id（它说 remote control，造物者起名 tv_remote），
  // 所以除了 id 原样出现，id 换成空格的写法出现、或者 id 的中心词（最后一个词，left 和 right 不算）出现，也算提到了
  const head = (id) => id.split('_').filter(t => !['left', 'right'].includes(t)).at(-1);
  const named = (id) => id === r.action?.target || new RegExp(`\\b${id}\\b`).test(said) || said.includes(id.replaceAll('_', ' ')) || said.includes(head(id));
  const mentioned = [...new Set([...Object.keys(was.bodies), ...Object.keys(now.bodies)])].filter(named);
  const diff = spawnSync('diff', [path.join(args.run, 'code', r.code, 'scene.js'), path.join(args.run, 'code', r.code_after, 'scene.js')], { encoding: 'utf8' }).stdout.split('\n');
  edits.push({
    round: r.round, code: r.code, code_after: r.code_after, intent: r.intent, mentioned,
    on_target: changed.filter(c => mentioned.includes(c.id)), off_target: changed.filter(c => !mentioned.includes(c.id)),
    state_keys_added: now.state.filter(k => !was.state.includes(k)), state_off_target: now.state.filter(k => !was.state.includes(k) && !named(k)), use_added: now.use && !was.use,
    lines_removed: diff.filter(line => line.startsWith('<')).length, lines_added: diff.filter(line => line.startsWith('>')).length,
    notes: r.notes ?? null,
  });
}
fs.writeFileSync(path.join(args.run, 'changes.json'), JSON.stringify(edits, null, 1));
const show = (list) => list.map(c => `${c.id}(${c.what.join(',')})`).join(' ') || '-';
console.log(`${edits.length} 次被收下的修改`);
console.log('轮\t减行\t加行\t提到的东西上的改动\t没提到的东西上的改动\t新状态\t新 use');
for (const e of edits) console.log([e.round, e.lines_removed, e.lines_added, show(e.on_target), show(e.off_target), e.state_keys_added.join(',') || '-', e.use_added ? '是' : '-'].join('\t'));
const touched = edits.reduce((n, e) => n + e.on_target.length + e.off_target.length, 0), off = edits.reduce((n, e) => n + e.off_target.length, 0);
console.log(`被改动的刚体共 ${touched} 个次，其中 ${off} 个次落在居民那一轮没提到的东西上；${edits.filter(e => e.off_target.length).length}/${edits.length} 次修改碰了没提到的东西`);

// 烂摊子：一样东西最后一次被挪动，如果是在预期落空又没修好的那一轮（造物者拒绝，或者改了两次没成立），
// 它就一直停在一个没人认可的位置上。逐轮比居民看到的清单（每轮开始时的 look），所以最后一轮里的挪动看不到。
const last = {};
for (let i = 0; i + 1 < records.length; i++) {
  const a = records[i].listing.things, b = records[i + 1].listing.things;
  for (const id of Object.keys(b)) {
    if (a[id] && Math.hypot(...b[id].centre.map((v, k) => v - a[id].centre[k])) > 0.01) last[id] = { id, round: records[i].round, outcome: records[i].outcome, on: b[id].on };
  }
}
const leftovers = Object.values(last).filter(x => ['unresolved', 'declined'].includes(x.outcome));
fs.writeFileSync(path.join(args.run, 'leftovers.json'), JSON.stringify(leftovers, null, 1));
const extra = edits.filter(e => e.state_off_target.length).map(e => `第 ${e.round} 轮 ${e.state_off_target.join(',')}`);
console.log(`居民没提到却多出来的状态：${extra.join('；') || '无'}`);
console.log(`停在落空那一轮留下的位置上的东西 ${leftovers.length} 样（共 ${Object.keys(records.at(-1).listing.things).length} 样）：${leftovers.map(x => `${x.id}（第 ${x.round} 轮，现在在 ${x.on ?? '空中'} 上）`).join('、') || '无'}`);
