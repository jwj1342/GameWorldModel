// live_edit_artifacts.mjs — 量两种会污染「现实」录像的人为假象：
//   1. 把放在上面的小件并进托着它的东西之后，那个东西自己会不会动（之前见过茶几下沉 2.4 厘米）。
//      对照：不合并，只把它唤醒（原地 set_pose）；以及先多落稳 600 帧再合并。
//   2. 把固定的东西改成能动之后，没人碰它，它自己会不会动。会动说明它在场景代码里和墙、地面是互相穿插的，放开就被挤出去。
//
//   node scripts/probes/live_edit_artifacts.mjs --cand DIR
import * as THREE from 'three';
import { initRapier } from '../../kernel/physics.js';
import { applyEdit } from '../../kernel/live_edit.js';
import { loadCandidate } from '../../harness/bench_interact.mjs';
import { below } from '../../harness/bench_sequence.mjs';
import { openWorld } from '../../harness/world_sync.mjs';
import { parseArgs } from '../../harness/common.mjs';

const args = parseArgs(process.argv.slice(2));
await initRapier();
const candidate = await loadCandidate(args.cand);
const find = (world, id) => world.registry.find(e => e.id === id);
const cm = (v) => (v * 100).toFixed(2);
const places = (world) => new Map(world.registry.map(e => [e.id, e.group.position.clone()]));
/** 做一件事，再走 frames 帧：目标物体挪了多少（竖直分量单列），别的物体里挪得最多的是谁。 */
function effect(world, id, change, frames = 60) {
  const before = places(world);
  change();
  world.step(frames);
  const moved = find(world, id).group.position.clone().sub(before.get(id));
  const others = world.registry.filter(e => e.id !== id && before.has(e.id)).map(e => ({ id: e.id, d: e.group.position.distanceTo(before.get(e.id)) })).sort((a, b) => b.d - a.d)[0];
  return `moved ${cm(moved.length())} cm (dy ${cm(moved.y)}); most-moved other: ${others.id} ${cm(others.d)} cm`;
}

const first = openWorld(candidate);
const riders = first.registry.filter(e => e.kind === 'object').map(e => ({ id: e.id, ...below(first, e) }))
  .filter(r => r.under && Math.abs(r.gap) <= 0.03 && find(first, r.under).kind === 'object');
console.log(`== merge a rider into what it sits on (${riders.length} pairs)`);
for (const { id, under } of riders) {
  const merged = openWorld(candidate);
  const a = effect(merged, under, () => applyEdit(merged, { op: 'merge', target: id, into: under }));
  const woken = openWorld(candidate);
  const e = find(woken, under);
  const b = effect(woken, under, () => applyEdit(woken, { op: 'set_pose', target: under, pos: e.group.position.toArray(), quat: e.group.quaternion.toArray() }));
  const idle = openWorld(candidate);
  const c = effect(idle, under, () => {}, 600);
  const d = effect(idle, under, () => applyEdit(idle, { op: 'merge', target: id, into: under }));
  console.log(`${id} -> ${under}\n   merge:               ${a}\n   wake only:           ${b}\n   600 more frames:     ${c}\n   then merge:          ${d}`);
}

console.log('\n== make a fixed thing movable and leave it alone for 60 frames, then 240 more');
for (const id of first.registry.filter(e => e.kind === 'static' && !/floor|walls|window|rug/.test(e.id)).map(e => e.id)) {
  const world = openWorld(candidate);
  const a = effect(world, id, () => applyEdit(world, { op: 'to_movable', target: id }));
  const b = effect(world, id, () => {}, 240);
  console.log(`${id.padEnd(18)} ${a}\n${''.padEnd(18)} +240: ${b}`);
}

console.log('\n== leave the untouched world alone for 600 frames: who is still moving after the 150-frame settle');
const still = openWorld(candidate);
const start = places(still);
still.step(600);
for (const e of still.registry.map(e => ({ id: e.id, d: e.group.position.distanceTo(start.get(e.id)), dy: e.group.position.y - start.get(e.id).y })).filter(e => e.d > 0.002).sort((a, b) => b.d - a.d)) console.log(`${e.id.padEnd(18)} ${cm(e.d)} cm (dy ${cm(e.dy)})`);
