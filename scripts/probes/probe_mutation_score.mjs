// probe_mutation_score.mjs — 评测自己的检出力：往场景程序里注入已知缺陷，看每套检查能查出多少。
//
//   node scripts/probes/probe_mutation_score.mjs --cand DIR --out DIR [--shard i/n]
//
// 三套检查：单步清单（configs/bench/room.checklist.json）、连续序列（room.sequence.json，lazy 和 settled 各一遍）、
// 蜕变关系（relations.mjs）。「查出」的意思是：原场景上通过的某一条，在带缺陷的场景上不通过了。
import fs from 'node:fs';
import path from 'node:path';
import { initRapier } from '../../kernel/physics.js';
import { loadCandidate } from '../../harness/bench_interact.mjs';
import { below } from '../../harness/bench_sequence.mjs';
import { parseArgs } from '../../harness/common.mjs';
import { buildWorld, fmt, settle, withFaults } from './room_faults.mjs';
import { suites } from './room_suites.mjs';

const args = parseArgs(process.argv.slice(2));
const [shard, shards] = (args.shard ?? '0/1').split('/').map(Number);
await initRapier();
const candidate = await loadCandidate(args.cand);
function mutants() {
  const world = buildWorld(candidate);
  settle(world);
  const movable = world.registry.filter(e => e.kind === 'object');
  const free = movable.filter(e => e.spec.interaction?.grab !== 'hinge');
  const fixed = world.registry.filter(e => e.kind === 'static' && e.id !== 'floor');
  const out = [];
  for (const e of movable) out.push({ op: 'to_static', target: e.id });
  for (const e of fixed) out.push({ op: 'to_movable', target: e.id });
  for (const e of free) out.push({ op: 'merge', target: e.id, into: below(world, e).under });
  for (const e of movable.filter(e => e.colliders.length > 1)) out.push({ op: 'split', target: e.id });
  for (const e of free) out.push({ op: 'shift', target: e.id, by: [0, 0.15, 0], class: 'float' });
  for (const e of free) out.push({ op: 'shift', target: e.id, by: [0, -0.04, 0], class: 'sink' });
  for (const e of free) out.push({ op: 'shift', target: e.id, by: [0.2, 0, 0.2], class: 'displace' });
  for (const e of free) out.push({ op: 'tilt', target: e.id, deg: 25 });
  for (const e of free) out.push({ op: 'mass', target: e.id, factor: 100 });
  // 以上 139 个之后追加：挪 2 毫米，物理上等于没改。任何一套检查在这上面报了，都是它自己的噪声
  const door = movable.find(e => e.spec.interaction?.grab === 'hinge').id;
  out.push({ op: 'hinge_free', target: door }, { op: 'hinge_axis', target: door },
           { op: 'hinge_limit', target: door, limit: [-0.2, 0.3], class: 'hinge_limit_tight' },
           { op: 'hinge_limit', target: door, limit: [-3.1, 3.1], class: 'hinge_limit_none' },
           { op: 'hinge_pivot', target: door, by: [0.6, 0, 0] });
  for (const e of free) out.push({ op: 'shift', target: e.id, by: [0.002, 0, 0.002], class: 'jitter' });
  return out;
}

fs.mkdirSync(args.out, { recursive: true });
const baseline = suites(candidate);
if (shard === 0) fs.writeFileSync(path.join(args.out, 'baseline.json'), JSON.stringify(baseline, null, 1));
const passing = Object.fromEntries(['checklist', 'sequence_lazy', 'sequence_settled'].map(k => [k, new Set(baseline[k].filter(([, p]) => p).map(([key]) => key))]));
const known = new Set(baseline.relations);

const rows = [];
for (const [index, fault] of mutants().entries()) {
  if (index % shards !== shard) continue;
  const started = Date.now();
  const { class: cls, ...f } = fault;
  const result = suites(withFaults(candidate, [f]));
  const row = { index, class: cls ?? fault.op, fault: fmt(f), target: fault.target };
  for (const k of Object.keys(passing)) row[k] = result[k][0][0].startsWith('crash:') ? ['crash'] : result[k].filter(([key, pass]) => passing[k].has(key) && !pass).map(([key]) => key);
  row.relations = result.relations.filter(v => !known.has(v));
  row.seconds = (Date.now() - started) / 1000;
  rows.push(row);
  console.log(JSON.stringify(row));
}
fs.writeFileSync(path.join(args.out, `mutants_${shard}.json`), JSON.stringify(rows, null, 1));
