// score_replay.mjs — 一份回放和一份「现实」的录像逐步比：每个动作之后，部件位置差多少。
//
//   node harness/score_replay.mjs --reality FILE --replay FILE [--out FILE]
//
// 回放是 scripts/isaac/replay_timeline.py 写出来的 replay.json：把同步循环学到的时间线在 Isaac Sim 里走一遍，
// 每个动作之后记一次部件位姿。时间线里带着每一步之后对齐到观测的位姿改动，所以这里量的也是一步预测的误差，
// 和 world_sync.mjs 报的是同一个量，只是做预测的换成了另一个引擎里的世界。
import fs from 'node:fs';
import { parseArgs } from './common.mjs';

const MISMATCH_M = 0.02;
const round = (v) => Math.round(v * 10000) / 10000;

const args = parseArgs(process.argv.slice(2));
for (const key of ['reality', 'replay']) if (!args[key]) throw new Error(`缺少 --${key}`);
const reality = JSON.parse(fs.readFileSync(args.reality, 'utf8'));
const replay = JSON.parse(fs.readFileSync(args.replay, 'utf8'));
if (replay.states.length !== reality.steps.length) throw new Error(`回放有 ${replay.states.length} 步，录像有 ${reality.steps.length} 步`);

const steps = reality.steps.map((step, k) => {
  const got = replay.states[k].after;
  const d = Object.entries(step.after).map(([name, pose]) => Math.hypot(...pose.pos.map((v, i) => v - got[name].pos[i])));
  return { step: k, phase: step.phase, action: `${step.action.kind} ${step.action.part}`,
           error_cm: round(d.reduce((a, b) => a + b, 0) / d.length * 100), mismatch_share: round(d.filter(x => x > MISMATCH_M).length / d.length) };
});
const mean = (rows, key) => round(rows.reduce((s, r) => s + r[key], 0) / rows.length);
const of = (phase) => steps.filter(s => s.phase === phase);
const report = {
  plan_error_cm: mean(of('plan'), 'error_cm'), heldout_error_cm: mean(of('heldout'), 'error_cm'), heldout_mismatch_share: mean(of('heldout'), 'mismatch_share'),
  structure_matches_reality: JSON.stringify(replay.structure) === JSON.stringify(reality.structure), steps,
};
if (args.out) fs.writeFileSync(args.out, JSON.stringify(report, null, 1));
const { steps: _, ...summary } = report;
console.log(JSON.stringify(summary));
