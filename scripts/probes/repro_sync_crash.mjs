// repro_sync_crash.mjs — 重现修补循环把世界改到物理引擎崩溃的那一步，并且能去掉时间线里的若干改动再试，用来找是哪几条改动合在一起触发的。
//
//   node scripts/probes/repro_sync_crash.mjs --cand DIR --timeline FILE --reality FILE --step 43 [--drop to_static:armchair,friction:*] [--no-splits 1]
//
// 做的事和 harness/world_sync.mjs 主循环在这一步做的一样：按时间线重放出世界，按这一步的观测算出该拆的刚体，
// 再带着这些拆分把这一步的动作重放一遍。--drop 去掉时间线里匹配「改动种类:物体」的条目（* 是通配，物体也匹配 split 的新 id）。
// 引擎一崩进程就退出，所以每个变体单独起一个进程。
import fs from 'node:fs';
import { initRapier } from '../../kernel/physics.js';
import { loadCandidate } from '../../harness/bench_interact.mjs';
import { replay, splitsSeen } from '../../harness/world_sync.mjs';
import { parseArgs } from '../../harness/common.mjs';

const args = parseArgs(process.argv.slice(2));
await initRapier();
const candidate = await loadCandidate(args.cand);
const step = JSON.parse(fs.readFileSync(args.reality, 'utf8')).steps[Number(args.step)];
const drops = (args.drop ?? '').split(',').filter(Boolean).map(d => d.split(':'));
const dropped = (edit) => drops.some(([op, target]) => (op === '*' || op === edit.op) && (target === '*' || target === edit.target || target === edit.id));
const timeline = JSON.parse(fs.readFileSync(args.timeline, 'utf8')).filter(item => !(item.edit && dropped(item.edit)));
const world = replay(candidate, timeline);
const splits = args['no-splits'] ? [] : splitsSeen(world, step.after).map(edit => ({ edit }));
console.log(`replayed ${timeline.length} items; splits ${JSON.stringify(splits.map(s => s.edit.parts))}; now ${step.action.kind} ${step.action.part}`);
replay(candidate, [...timeline, ...splits, { action: step.action }]);
console.log('survived');
