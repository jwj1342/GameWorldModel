// visibility_of_recording.mjs — 给一份现成的录像（比如 Isaac Sim 录的）补上「每一拍哪些部件相机看得见」。
//
//   node scripts/probes/visibility_of_recording.mjs --cand DIR --reality FILE --cameras 1 --out FILE
//
// 内核自己录现实的时候可以边录边记（harness/world_sync.mjs 的 --cameras）。别的引擎录的只有位姿，这里在内核里搭同一个房间，
// 每一拍把物体摆到录像里的位置，再从相机往每个部件的中心看。只挪位姿，不跑物理。输出是原来的录像加上
// eyes（相机位置）、seen_initial、每一步的 seen_before 和 seen_after，world_sync.mjs 带 --reality 和 --cameras 时用的就是这几样。
// 录像里中途多出来的东西内核这边没有，不会出现在看得见的名单里，所以这个脚本不能用在有 add 的流上。
import fs from 'node:fs';
import { initRapier } from '../../kernel/physics.js';
import { loadCandidate } from '../../harness/bench_interact.mjs';
import { alignTo, cameraSpots, openWorld, visibleParts, watchWith } from '../../harness/world_sync.mjs';
import { parseArgs } from '../../harness/common.mjs';

const args = parseArgs(process.argv.slice(2));
for (const key of ['cand', 'reality', 'cameras', 'out']) if (!args[key]) throw new Error(`缺少 --${key}`);
await initRapier();
watchWith(Number(args.cameras));
const world = openWorld(await loadCandidate(args.cand));
const recording = JSON.parse(fs.readFileSync(args.reality, 'utf8'));
alignTo(world, recording.initial, false);
const eyes = cameraSpots(world);
recording.eyes = eyes.map(eye => eye.toArray());      // 相机在哪也记下来，位姿要从深度图配的时候（--depth）要用
recording.seen_initial = visibleParts(world, eyes);
for (const step of recording.steps) {
  alignTo(world, step.before, false);
  step.seen_before = visibleParts(world, eyes);
  alignTo(world, step.after, false);
  step.seen_after = visibleParts(world, eyes);
}
fs.writeFileSync(args.out, JSON.stringify(recording));
const share = recording.steps.reduce((s, step) => s + step.seen_after.length, 0) / recording.steps.length / Object.keys(recording.initial).length;
console.log(`wrote ${args.out}: ${args.cameras} camera(s), ${(100 * share).toFixed(0)}% of the parts seen on average`);
