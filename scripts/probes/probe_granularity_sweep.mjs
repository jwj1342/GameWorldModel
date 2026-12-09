// probe_granularity_sweep.mjs — 同一个房间按四种粒度切，三套检查各过多少。
//
//   node scripts/probes/probe_granularity_sweep.mjs --cand DIR --out FILE
//
// 不重新让智能体写场景，只在入库的 room 场景上改切分：
//   room       整个房间是一块：所有能动的东西都并进它压着的那个东西里
//   furniture  家具一级：台面上、座位上的小东西并进家具
//   object     入库的样子
//   pieces     每个多网格的物体再拆下一块，拆下来的那块和原物体之间没有任何连接
// 量的是表示的粒度本身对交互检查的影响，不含智能体写不写得出来。
import fs from 'node:fs';
import path from 'node:path';
import { initRapier } from '../../kernel/physics.js';
import { loadCandidate } from '../../harness/bench_interact.mjs';
import { below } from '../../harness/bench_sequence.mjs';
import { parseArgs } from '../../harness/common.mjs';
import { buildWorld, settle, withFaults } from './room_faults.mjs';
import { suites } from './room_suites.mjs';

const args = parseArgs(process.argv.slice(2));
await initRapier();
const candidate = await loadCandidate(args.cand);
const base = buildWorld(candidate);
settle(base);
const movable = base.registry.filter(e => e.kind === 'object');
const under = new Map(movable.map(e => [e.id, below(base, e).under]));
const isMovable = (id) => movable.some(e => e.id === id);
const riders = movable.filter(e => isMovable(under.get(e.id)) || e.id === 'tv');
// 并的顺序：先并压在别的能动物体上的，再并压在固定物上的，这样被并的目标总还在
const LEVELS = {
  room: [...riders, ...movable.filter(e => !riders.includes(e))].map(e => ({ op: 'merge', target: e.id, into: under.get(e.id) })),
  furniture: riders.map(e => ({ op: 'merge', target: e.id, into: under.get(e.id) })),
  object: [],
  pieces: movable.filter(e => e.colliders.length > 1).map(e => ({ op: 'split', target: e.id })),
};
const rows = [];
for (const [level, faults] of Object.entries(LEVELS)) {
  const cand = withFaults(candidate, faults);
  const world = buildWorld(cand);
  const r = suites(cand);
  const count = (pairs) => `${pairs.filter(([, p]) => p).length}/${pairs.length}`;
  rows.push({ level, bodies: world.registry.length, movable_bodies: world.registry.filter(e => e.kind === 'object').length,
              checklist: count(r.checklist), sequence_lazy: count(r.sequence_lazy), sequence_settled: count(r.sequence_settled),
              relation_checks: r.relation_checks, relation_violations: r.relations.length, relations: r.relations });
  console.log(JSON.stringify(rows.at(-1)));
}
fs.mkdirSync(path.dirname(path.resolve(args.out)), { recursive: true });
fs.writeFileSync(args.out, JSON.stringify(rows, null, 1));
