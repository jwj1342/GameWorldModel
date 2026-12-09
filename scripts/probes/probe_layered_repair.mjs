// probe_layered_repair.mjs — 观测和代码世界对不上时，按「状态 → 参数 → 结构」逐层归因、逐层修。
//
//   node scripts/probes/probe_layered_repair.mjs --cand DIR --out DIR --plan active|passive [--shard i/n]
//
// 代码世界 W 是入库的 room 场景。「现实」R 是同一份场景加一处 W 不知道的差别（一个缺陷算子）：
//   状态：某个物体被人挪了位置
//   参数：某个物体的摩擦变小；门的开合限位变小
//   结构：能动的其实是固定的、固定的其实能动、两个物体其实是连在一起的、一个物体其实是两块、门其实没有铰链或铰链不在那儿
// 在 R 和 W 里做同一串动作，观测是每个网格中心的位置（相当于每个部件上有一个跟踪点，对应关系是给定的）。
// 修复按层找：先对齐初始位置（状态），再在出问题的物体上试参数，再试结构改动。取残差最小的；差不多时取便宜的那层。
// 最后换一串没见过的动作，比较「不修」「只对齐状态」「逐层修」三种世界对现实的预测误差。
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { initRapier } from '../../kernel/physics.js';
import { interactionOf } from '../../kernel/manipulate.js';
import { loadCandidate } from '../../harness/bench_interact.mjs';
import { below, glide, steady } from '../../harness/bench_sequence.mjs';
import { parseArgs } from '../../harness/common.mjs';
import { buildWorld, fmt, settle, trackPositions } from './room_faults.mjs';

const PUSH_FRAMES_AFTER = 20, SHOVE_FRAMES = 15, SETTLE_FRAMES = 60;
const MISMATCH_M = 0.02, STATE_MIN_M = 0.01, MAX_IMPLICATED = 6;
const DIRECTIONS = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]];
const FRICTION_GRID = [0.02, 0.1, 0.3];
const LIMIT_GRID = [[-0.2, 0.2], [-0.2, 0.4], [-0.2, 0.8]];

const args = parseArgs(process.argv.slice(2));
const [shard, shards] = (args.shard ?? '0/1').split('/').map(Number);
await initRapier();
const candidate = await loadCandidate(args.cand);

function act(world, step) {
  const entry = world.tracks.get(step.track).userData.entry;   // 这个网格现在属于哪个刚体，就抓哪个
  const start = entry.group.position.clone(), quat = entry.group.quaternion.clone();
  const frames = step.action === 'push' ? 60 + PUSH_FRAMES_AFTER : SHOVE_FRAMES;
  if (!world.manipulator.grab(entry, start.clone())) { world.step(frames + SETTLE_FRAMES); return; }
  const to = start.clone().add(new THREE.Vector3(...step.by));
  if (step.action === 'push') {
    glide(world, entry, quat, start, to);
    for (let i = 0; i < PUSH_FRAMES_AFTER; i++) { steady(entry, quat); world.step(1); }
  } else {   // shove：匀速带一段就松手，物体带着速度滑出去，滑多远由摩擦决定
    for (let i = 1; i <= SHOVE_FRAMES; i++) {
      const p = start.clone().lerp(to, i / SHOVE_FRAMES);
      world.manipulator.dragToPoint(p.x, p.y, p.z);
      steady(entry, quat);
      world.step(1);
    }
  }
  world.manipulator.release();
  world.step(SETTLE_FRAMES);
}

/** 在一个世界里把一串动作做完，返回每一步之后所有跟踪点的位置（第 0 项是落稳后、动手前）。 */
function rollout(edits, plan) {
  const world = buildWorld(candidate, edits);
  settle(world);
  const frames = [trackPositions(world)];
  for (const step of plan) { act(world, step); frames.push(trackPositions(world)); }
  return frames;
}

function compare(a, b) {
  let sum = 0, n = 0, bad = 0;
  const worst = new Map();   // 物体 id -> 它的跟踪点里最大的误差
  for (let t = 0; t < a.length; t++) {
    for (const key of Object.keys(a[t])) {
      const d = Math.hypot(a[t][key][0] - b[t][key][0], a[t][key][1] - b[t][key][1], a[t][key][2] - b[t][key][2]);
      const e = Number.isFinite(d) ? d : 10;
      sum += e; n++; if (e > MISMATCH_M) bad++;
      const id = key.split('#')[0];
      if (e > (worst.get(id) ?? 0)) worst.set(id, e);
    }
  }
  return { mean_m: sum / n, mismatch: bad / n, worst };
}

// ---- 动作计划：在没有缺陷的 W 上定好，R 和所有候选都用同一份 ----
const base = buildWorld(candidate);
settle(base);
const targets = base.registry.filter(e => !['floor', 'walls'].includes(e.id));
const supportOf = new Map(base.registry.filter(e => e.kind === 'object').map(e => [e.id, below(base, e).under]));
const ridersOf = (id) => [...supportOf].filter(([, s]) => s === id).map(([r]) => r);

function follows(id, dir, dist) {
  const world = buildWorld(candidate);
  settle(world);
  const entry = world.registry.find(e => e.id === id);
  const start = entry.group.position.clone();
  act(world, { action: 'push', track: `${id}#0`, by: dir.map(v => v * dist) });
  return entry.group.position.clone().sub(start).sub(new THREE.Vector3(...dir).multiplyScalar(dist)).length() / dist <= 0.3;
}

function directionsFor(entry) {
  const it = entry.kind === 'object' ? interactionOf(entry) : null;
  if (it?.mode === 'hinge') {   // 门：沿切线方向带
    const radial = entry.group.position.clone().sub(it.pivot);
    radial.addScaledVector(it.axis, -radial.dot(it.axis));
    const t = new THREE.Vector3().crossVectors(it.axis, radial).normalize().toArray();
    return [t, t];
  }
  if (entry.kind !== 'object') return [DIRECTIONS[0], DIRECTIONS[2]];
  const ok = DIRECTIONS.filter(d => follows(entry.id, d, 0.15));
  return [ok[0] ?? DIRECTIONS[0], ok[1] ?? ok[0] ?? DIRECTIONS[1]];
}

const dirs = new Map(targets.map(e => [e.id, directionsFor(e)]));
const scale = (d, s) => d.map(v => v * s);
const PLANS = {
  // 主动试探：每个物体都推一下、带一下再松手
  active: targets.flatMap(e => [{ action: 'push', track: `${e.id}#0`, by: scale(dirs.get(e.id)[0], 0.15) },
                                { action: 'shove', track: `${e.id}#0`, by: scale(dirs.get(e.id)[0], 0.2) }]),
  // 被动观看：只看到有人做了五件事
  passive: [{ action: 'push', track: 'coffee_table#0', by: scale(dirs.get('coffee_table')[0], 0.25) },
            { action: 'push', track: 'armchair#0', by: scale(dirs.get('armchair')[0], 0.2) },
            { action: 'push', track: 'door#0', by: scale(dirs.get('door')[0], 0.3) },
            { action: 'shove', track: 'footstool#0', by: scale(dirs.get('footstool')[0], 0.2) },
            { action: 'push', track: 'piano_bench#0', by: scale(dirs.get('piano_bench')[0], 0.2) }],
  // 留出：换方向、换距离、换速度
  held: targets.flatMap(e => [{ action: 'push', track: `${e.id}#0`, by: scale(dirs.get(e.id)[1], 0.25) },
                              { action: 'shove', track: `${e.id}#0`, by: scale(dirs.get(e.id)[1], 0.3) }]),
};
const plan = PLANS[args.plan];

// ---- 现实和代码的差别 ----
function differences() {
  const movable = base.registry.filter(e => e.kind === 'object');
  const free = movable.filter(e => interactionOf(e).mode === 'free');
  const fixed = base.registry.filter(e => e.kind === 'static' && !['floor', 'walls'].includes(e.id));
  const door = movable.find(e => interactionOf(e).mode === 'hinge').id;
  return [
    ...free.map(e => ({ level: 'state', op: 'shift', target: e.id, by: [0.12, 0, 0.08] })),
    ...free.map(e => ({ level: 'parameter', op: 'friction', target: e.id, value: 0.05 })),
    { level: 'parameter', op: 'hinge_limit', target: door, limit: [-0.2, 0.3] },
    ...movable.map(e => ({ level: 'structure', op: 'to_static', target: e.id })),
    ...fixed.map(e => ({ level: 'structure', op: 'to_movable', target: e.id })),
    ...free.map(e => ({ level: 'structure', op: 'merge', target: e.id, into: supportOf.get(e.id) })),
    ...movable.filter(e => e.colliders.length > 1).map(e => ({ level: 'structure', op: 'split', target: e.id })),
    { level: 'structure', op: 'hinge_free', target: door },
    { level: 'structure', op: 'hinge_axis', target: door },
    { level: 'structure', op: 'hinge_pivot', target: door, by: [0.6, 0, 0] },
  ];
}

function stateEdits(observed, predicted) {
  const edits = [];
  for (const e of base.registry.filter(e => e.kind === 'object')) {
    const keys = Object.keys(observed).filter(k => k.split('#')[0] === e.id);
    const delta = [0, 1, 2].map(i => keys.reduce((s, k) => s + observed[k][i] - predicted[k][i], 0) / keys.length);
    if (Math.hypot(...delta) > STATE_MIN_M) edits.push({ op: 'shift', target: e.id, by: delta });
  }
  return edits;
}

function parameterEdits(id) {
  const entry = base.registry.find(e => e.id === id);
  if (entry.kind !== 'object') return [];
  if (interactionOf(entry).mode === 'hinge') return LIMIT_GRID.map(limit => ({ op: 'hinge_limit', target: id, limit }));
  return FRICTION_GRID.map(value => ({ op: 'friction', target: id, value }));
}

function structureEdits(id) {
  const entry = base.registry.find(e => e.id === id);
  if (entry.kind !== 'object') return [{ op: 'to_movable', target: id }];
  const out = [{ op: 'to_static', target: id }];
  if (interactionOf(entry).mode === 'hinge') {
    out.push({ op: 'hinge_free', target: id }, { op: 'hinge_axis', target: id },
             { op: 'hinge_pivot', target: id, by: [0.6, 0, 0] }, { op: 'hinge_pivot', target: id, by: [-0.6, 0, 0] });
  } else {
    if (supportOf.get(id)) out.push({ op: 'merge', target: id, into: supportOf.get(id) });
    for (const r of ridersOf(id)) out.push({ op: 'merge', target: r, into: id });
  }
  if (entry.colliders.length > 1) out.push({ op: 'split', target: id });
  return out;
}

const sameEdit = (a, b) => a.op === b.op && a.target === b.target && (a.into ?? null) === (b.into ?? null);

fs.mkdirSync(args.out, { recursive: true });
const predicted = rollout([], plan), predictedHeld = rollout([], PLANS.held);
const rows = [];
for (const [index, diff] of differences().entries()) {
  if (index % shards !== shard) continue;
  const started = Date.now();
  const { level, ...fault } = diff;
  const observed = rollout([fault], plan);
  const none = compare(observed, predicted);
  const candidates = [{ level: 'none', edits: [], ...none }];
  const sync = stateEdits(observed[0], predicted[0]);
  let synced = none;
  if (sync.length) {
    synced = compare(observed, rollout(sync, plan));
    candidates.push({ level: 'state', edits: sync, ...synced });
  }
  const implicated = [...synced.worst].filter(([, e]) => e > MISMATCH_M).sort((a, b) => b[1] - a[1]).slice(0, MAX_IMPLICATED).map(([id]) => id);
  for (const id of implicated) for (const edit of parameterEdits(id)) candidates.push({ level: 'parameter', edits: [...sync, edit], ...compare(observed, rollout([...sync, edit], plan)) });
  for (const id of implicated) for (const edit of structureEdits(id)) candidates.push({ level: 'structure', edits: [...sync, edit], ...compare(observed, rollout([...sync, edit], plan)) });
  // 便宜的层在前；后面的要明显更好（少一成且至少半毫米）才换过去
  let chosen = candidates[0];
  for (const c of candidates.slice(1)) if (c.mean_m < chosen.mean_m * 0.9 - 0.0005) chosen = c;

  const observedHeld = rollout([fault], PLANS.held);
  const held = (edits) => { const r = compare(observedHeld, edits.length ? rollout(edits, PLANS.held) : predictedHeld); return { mean_m: r.mean_m, mismatch: r.mismatch }; };
  const row = {
    index, level, fault: fmt(fault),
    observable: none.mismatch > 0,
    observed_none: { mean_m: none.mean_m, mismatch: none.mismatch },
    chosen_level: chosen.level, chosen_edit: chosen.edits.map(fmt), exact: chosen.edits.some(e => sameEdit(e, fault)),
    observed_chosen: { mean_m: chosen.mean_m, mismatch: chosen.mismatch },
    implicated, rollouts: candidates.length + 1,
    held_none: held([]), held_state: held(sync), held_chosen: held(chosen.edits),
    seconds: (Date.now() - started) / 1000,
  };
  rows.push(row);
  console.log(JSON.stringify(row));
}
fs.writeFileSync(path.join(args.out, `repair_${args.plan}_${shard}.json`), JSON.stringify(rows, null, 1));
