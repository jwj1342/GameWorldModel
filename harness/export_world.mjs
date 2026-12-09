// export_world.mjs — 把「现实」那个世界导出成一份和引擎无关的描述，给别的物理引擎去录。
//
//   node harness/export_world.mjs --cand DIR --scenario FILE --out FILE [--base]
//
// 导出的是场景代码加上剧本里隐藏的差别、还没落稳的样子（落稳留给那边的引擎自己做）。
// 带 --base 时不加隐藏差别，也就是代码世界一开始的样子，给 scripts/isaac/replay_timeline.py 用。
// 格式见 world_sync.mjs 的 describeWorld。structure 是刚体的划分，录像里原样带回来，用来核对学到的结构。
import fs from 'node:fs';
import path from 'node:path';
import { initRapier } from '../kernel/physics.js';
import { structureOf } from '../kernel/live_edit.js';
import { loadCandidate } from './bench_interact.mjs';
import { buildWorld, describeWorld } from './world_sync.mjs';
import { parseArgs } from './common.mjs';

const args = parseArgs(process.argv.slice(2));
for (const key of ['cand', 'scenario', 'out']) if (!args[key]) throw new Error(`缺少 --${key}`);
await initRapier();
const candidate = await loadCandidate(args.cand);
const scenario = JSON.parse(fs.readFileSync(args.scenario, 'utf8'));
const world = buildWorld(candidate, args.base === 'true' ? [] : scenario.hidden);
fs.mkdirSync(path.dirname(path.resolve(args.out)), { recursive: true });
fs.writeFileSync(args.out, JSON.stringify({ structure: structureOf(world), bodies: describeWorld(world) }));
console.log(`wrote ${args.out}: ${world.registry.length} bodies, ${world.parts.size} parts`);
