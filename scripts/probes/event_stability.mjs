// event_stability.mjs — 一个事件的结果本身稳不稳：结构完全正确的副本，动手前把每个能动的物体随机挪不到 1 毫米，结果会差多少。
//
//   node scripts/probes/event_stability.mjs --cand DIR --scenario FILE --reality FILE --out FILE [--replicas 5] [--jitter 0.001] [--seed 1]
//
// 几份副本都被告知真实的结构变化，每个事件之前都对齐到同一份观测；第 0 份原样，其余各自加一点抖动，然后执行同一个动作。
// 把第 0 份的结果当「现实」，别的副本当「预测」，用 harness/world_sync.mjs 的 judge 判：全都判对，这个事件才算稳。
// 不稳的事件，任何副本都不可能可靠地预测对，是这条判对标准在这个事件分布上的上限。
import fs from 'node:fs';
import { initRapier } from '../../kernel/physics.js';
import { applyEdit, partPoses } from '../../kernel/live_edit.js';
import { loadCandidate } from '../../harness/bench_interact.mjs';
import { act, alignTo, judge, openWorld } from '../../harness/world_sync.mjs';
import { parseArgs } from '../../harness/common.mjs';

const args = parseArgs(process.argv.slice(2));
for (const key of ['cand', 'scenario', 'reality', 'out']) if (!args[key]) throw new Error(`缺少 --${key}`);
const replicas = Number(args.replicas ?? 5), jitter = Number(args.jitter ?? 0.001);
let a = Number(args.seed ?? 1) >>> 0;
const random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

await initRapier();
const candidate = await loadCandidate(args.cand);
const scenario = JSON.parse(fs.readFileSync(args.scenario, 'utf8'));
const recording = JSON.parse(fs.readFileSync(args.reality, 'utf8'));
const worlds = Array.from({ length: replicas }, () => openWorld(candidate, scenario.hidden));
const events = [];
for (const [k, step] of recording.steps.entries()) {
  const outcomes = worlds.map((world, r) => {
    for (const change of scenario.changes.filter(c => c.before_step === k)) applyEdit(world, change.edit);
    alignTo(world, step.before, true);
    // 第 0 份也原地写一遍位姿：这样每一份里所有物体都被唤醒，几份之间只差那一点抖动
    for (const e of world.registry.filter(e => e.kind === 'object')) {
      const p = e.group.position;
      applyEdit(world, { op: 'set_pose', target: e.id, pos: [p.x + (r > 0 ? (2 * random() - 1) * jitter : 0), p.y, p.z + (r > 0 ? (2 * random() - 1) * jitter : 0)], quat: e.group.quaternion.toArray() });
    }
    act(world, step.action);
    return partPoses(world);
  });
  const among = outcomes.slice(1).map(o => judge(step.before, outcomes[0], step.before, o));
  const real = judge(step.before, step.after, step.before, outcomes[0]);
  // 哪些物体在几份副本之间差了 2 厘米以上（只看动了的部件）
  const far = (x, y) => Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
  const unsteady = new Set();
  for (const o of outcomes.slice(1)) for (const name of Object.keys(o)) {
    const moved = far(step.before[name].pos, outcomes[0][name].pos) > 0.02 || far(step.before[name].pos, o[name].pos) > 0.02;
    if (moved && far(o[name].pos, outcomes[0][name].pos) > 0.02) unsteady.add(name.split('#')[0]);
  }
  events.push({ step: k, kind: step.action.kind, part: step.action.part, stable_cm: among.every(v => v.cm), stable_who: among.every(v => v.who), unsteady: [...unsteady], odd: [...new Set(among.flatMap(v => v.odd.map(name => name.split('#')[0])))], acted: step.action.part.split('#')[0], right_cm: real.cm, right_who: real.who });
}
fs.writeFileSync(args.out, JSON.stringify({ scenario: args.scenario, reality: args.reality, replicas, jitter, events }, null, 1));
const n = events.length, count = (f) => events.filter(f).length;
console.log(`${args.reality}`);
console.log(`  stable under ${jitter * 1000} mm jitter: ${count(e => e.stable_cm)}/${n} by cm, ${count(e => e.stable_who)}/${n} by who`);
console.log(`  the unjittered copy against reality: ${count(e => e.right_cm)}/${n} by cm, ${count(e => e.right_who)}/${n} by who`);
console.log(`  on stable events only: ${count(e => e.stable_cm && e.right_cm)}/${count(e => e.stable_cm)} by cm, ${count(e => e.stable_who && e.right_who)}/${count(e => e.stable_who)} by who`);
console.log(`  unstable by cm, by action kind: ${['push', 'shove', 'carry'].map(kind => `${kind} ${count(e => e.kind === kind && !e.stable_cm)}/${count(e => e.kind === kind)}`).join(', ')}`);
const tally = (lists) => { const t = new Map(); for (const list of lists) for (const id of list) t.set(id, (t.get(id) ?? 0) + 1); return [...t].sort((x, y) => y[1] - x[1]).map(([id, c]) => `${id} ${c}`).join(', '); };
console.log(`  objects that differ by cm between replicas (events each): ${tally(events.map(e => e.unsteady))}`);
console.log(`  of the ${count(e => !e.stable_cm)} unstable events, the acted object is among them in ${count(e => e.unsteady.includes(e.acted))}; only other objects in ${count(e => !e.stable_cm && !e.unsteady.includes(e.acted))}`);
console.log(`  objects that move in one replica and not in another: ${tally(events.map(e => e.odd))}`);
