// told_vs_reality.mjs — 同一个引擎里，「被告知真实变化」的副本为什么还会预测错。
//
//   node scripts/probes/told_vs_reality.mjs --cand DIR --scenario FILE [--show 3]
//
// 现实和副本并排走：现实按剧本悄悄变结构，副本在同一个时刻被告知同一条改动，然后对齐到动作前的观测。
// 每个事件动手之前比两边的物理状态（刚体类型、质量、每个碰撞体在世界里的位置），动手之后比部件位置。
// 头几个预测差 2 厘米以上的事件，把动手前两边不一样的地方打出来。
import { initRapier } from '../../kernel/physics.js';
import { applyEdit, partPoses } from '../../kernel/live_edit.js';
import { loadCandidate } from '../../harness/bench_interact.mjs';
import { act, alignTo, compare, disturb, openWorld } from '../../harness/world_sync.mjs';
import fs from 'node:fs';
import { parseArgs } from '../../harness/common.mjs';

const args = parseArgs(process.argv.slice(2));
await initRapier();
const candidate = await loadCandidate(args.cand);
const scenario = JSON.parse(fs.readFileSync(args.scenario, 'utf8'));
const reality = openWorld(candidate, scenario.hidden), told = openWorld(candidate, scenario.hidden);
const mm = (v) => (v * 1000).toFixed(1);

/** 一个世界的物理状态：每个刚体的类型、质量、是否休眠、速度，每个碰撞体在世界里的位置。 */
function physical(world) {
  const out = new Map();
  for (const e of world.registry) {
    const colliders = e.colliderHandles.map(h => { const c = world.physics.world.getCollider(h); const t = c.translation(); return [t.x, t.y, t.z]; });
    const v = e.body.linvel();
    out.set(e.id, { type: e.body.bodyType(), mass: e.body.mass(), asleep: e.body.isSleeping(), speed: Math.hypot(v.x, v.y, v.z), gravity: e.body.gravityScale(), colliders, parts: e.parts.map(p => p.name) });
  }
  return out;
}
function differences(a, b) {
  const lines = [];
  for (const [id, x] of a) {
    const y = b.get(id);
    if (!y) { lines.push(`${id}: only in reality`); continue; }
    const what = [];
    if (x.type !== y.type) what.push(`body type ${x.type} vs ${y.type}`);
    if (Math.abs(x.mass - y.mass) > 1e-6 * Math.max(1, x.mass)) what.push(`mass ${x.mass.toFixed(4)} vs ${y.mass.toFixed(4)}`);
    if (x.gravity !== y.gravity) what.push(`gravity scale ${x.gravity} vs ${y.gravity}`);
    if (x.asleep !== y.asleep) what.push(`asleep ${x.asleep} vs ${y.asleep}`);
    if (x.colliders.length !== y.colliders.length) what.push(`colliders ${x.colliders.length} vs ${y.colliders.length}`);
    else {
      const gaps = x.colliders.map((c, i) => Math.hypot(c[0] - y.colliders[i][0], c[1] - y.colliders[i][1], c[2] - y.colliders[i][2]));
      const worst = Math.max(...gaps);
      if (worst > 0.001) what.push(`collider ${gaps.indexOf(worst)} (${x.parts[gaps.indexOf(worst)]}) is ${mm(worst)} mm apart`);
    }
    if (what.length) lines.push(`${id}: ${what.join('; ')}`);
  }
  for (const id of b.keys()) if (!a.has(id)) lines.push(`${id}: only in the told copy`);
  return lines;
}

let shown = 0, wrong = 0;
for (const [k, action] of scenario.plan.entries()) {
  disturb(reality, scenario, k);
  for (const change of scenario.changes.filter(c => c.before_step === k)) applyEdit(told, change.edit);
  const before = partPoses(reality);
  alignTo(told, before, true);
  const state = differences(physical(reality), physical(told));
  act(reality, action); act(told, action);
  const miss = compare(told, partPoses(reality));
  alignTo(told, partPoses(reality), true);
  if (miss.max_m <= 0.02) continue;
  wrong++;
  if (shown++ >= Number(args.show ?? 3)) continue;
  console.log(`\nevent ${k} ${action.kind} ${action.part}: prediction off by up to ${(miss.max_m * 100).toFixed(1)} cm on ${miss.implicated.join(', ')}`);
  console.log(state.length ? `  before the action the two worlds differed in:\n    ${state.join('\n    ')}` : '  before the action the two worlds were physically identical (types, masses, collider positions within 1 mm)');
}
console.log(`\n${wrong} of ${scenario.plan.length} events predicted off by more than 2 cm`);
