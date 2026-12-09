// sample_sync_stream.mjs — 抽一条事件流的剧本给 harness/world_sync.mjs 用：N 个随机动作，中途现实的结构悄悄变若干次。
//
//   node scripts/probes/sample_sync_stream.mjs --cand DIR --events 100 --changes 3 --seed 1 --out FILE
//        [--pool movable] [--near 0.3] [--carry 0.4] [--free-check 1] [--push-accel 20] [--adds 3]
//
// 四个可选项不给的时候，抽出来的动作和变化和 2026-12-02 那一版一样（文件里多一个 sampler 字段）。给了之后同一个种子的动作序列会变。
//
// 动作：物体在房间里除地面、墙、窗、地毯之外的东西里均匀抽；六成平推、两成带一下松手、两成端起来放到旁边
// （只有小件才端，大件改成平推）；方向在四个水平方向里抽。动作序列只由 --seed 决定，和 --changes 无关，
// 所以同一个种子、不同变化次数的几条流，动作是一样的。
// 变化：时刻在第 5 个动作之后、最后 10 个动作之前均匀抽；种类在「能动的变成固定」「固定的变成能动」
// 「放在别的东西上的小件和托着它的东西粘成一体」里抽。抽的时候世界跟着剧本一路跑，粘合只在当时确实放在上面的东西里选。
// 剧本里没有 hidden：一开始现实和场景代码完全一样，所有差别都是使用过程中才出现的。
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { initRapier } from '../../kernel/physics.js';
import { applyEdit } from '../../kernel/live_edit.js';
import { loadCandidate } from '../../harness/bench_interact.mjs';
import { below } from '../../harness/bench_sequence.mjs';
import { act, limitPush, openWorld, waitForRest } from '../../harness/world_sync.mjs';
import { parseArgs } from '../../harness/common.mjs';

const SKIP = /floor|walls|window|rug/;
const SMALL_M = 0.7;                 // 最长边不到这么长的才端得起来
const REACH = { push: 0.2, shove: 0.25, carry: 0.3 };
const DIRECTIONS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const ON_GAP_M = 0.03;

/** 带种子的随机数（mulberry32）。 */
function random(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const pick = (rng, list) => list[Math.floor(rng() * list.length)];

const args = parseArgs(process.argv.slice(2));
for (const key of ['cand', 'events', 'changes', 'seed', 'out']) if (args[key] == null) throw new Error(`缺少 --${key}`);
const events = Number(args.events), count = Number(args.changes), seed = Number(args.seed);
const carry = Number(args.carry ?? 0.2), near = Number(args.near ?? 0), movableOnly = args.pool === 'movable';
if (args['push-accel']) limitPush(Number(args['push-accel']));
await initRapier();
const candidate = await loadCandidate(args.cand);
const world = openWorld(candidate);
const pool = world.registry.filter(e => !SKIP.test(e.id)).map(e => {
  const size = new THREE.Box3().setFromObject(e.group).getSize(new THREE.Vector3());
  return { id: e.id, part: e.parts[0].name, small: e.kind === 'object' && Math.max(size.x, size.y, size.z) < SMALL_M, movable: e.kind === 'object', jointed: ['hinge', 'slide'].includes(e.spec.interaction?.grab) };
});
// --free-check：固定的东西放开之后自己会动的（挂在墙上的暖气片会掉下去），不拿来当「固定变能动」的对象
const falls = new Set();
if (args['free-check']) for (const thing of pool.filter(t => !t.movable)) {
  const trial = openWorld(candidate), entry = trial.registry.find(e => e.id === thing.id), from = entry.group.position.clone();
  applyEdit(trial, { op: 'to_movable', target: thing.id });
  waitForRest(trial);
  if (entry.group.position.distanceTo(from) > 0.005) falls.add(thing.id);
}

const actionRng = random(seed), changeRng = random(seed + 1000), arrivalRng = random(seed + 2000);
const arrive = new Set();
while (arrive.size < Number(args.adds ?? 0)) arrive.add(5 + Math.floor(arrivalRng() * (events - 15)));
const when = new Set();
while (when.size < count) when.add(5 + Math.floor(changeRng() * (events - 15)));
const plan = [], changes = [], touched = new Set(), recent = [];
for (let k = 0; k < events; k++) {
  if (when.has(k)) {
    const free = world.registry.filter(e => !SKIP.test(e.id) && !touched.has(e.id) && !e.id.startsWith('arrival_') && !(movableOnly && pool.find(t => t.id === e.id).jointed));
    const riders = free.filter(e => e.kind === 'object').map(e => ({ e, ...below(world, e) }))
      .filter(r => r.under && Math.abs(r.gap) <= ON_GAP_M && world.registry.find(o => o.id === r.under).kind === 'object' && !touched.has(r.under));
    const fixed = free.filter(e => e.kind === 'static' && !falls.has(e.id));
    // 能当「固定变能动」对象的东西用完了就不抽这一种（十处变化、可用的固定物体只有六七个时会碰到）
    const kinds = ['to_static', ...(fixed.length ? ['to_movable'] : []), ...(riders.length ? ['merge'] : [])];
    const kind = pick(changeRng, kinds);
    let edit;
    if (kind === 'to_static') edit = { op: 'to_static', target: pick(changeRng, free.filter(e => e.kind === 'object')).id };
    if (kind === 'to_movable') edit = { op: 'to_movable', target: pick(changeRng, fixed).id };
    if (kind === 'merge') { const r = pick(changeRng, riders); edit = { op: 'merge', target: r.e.id, into: r.under }; touched.add(r.under); }
    touched.add(edit.target);
    applyEdit(world, edit);
    changes.push({ before_step: k, edit });
    for (const id of [edit.target, edit.into].filter(Boolean)) { recent.push({ id, k }); pool.find(t => t.id === id).movable ||= edit.op === 'to_movable'; }
  }
  // --adds N：中途多出来 N 样场景代码里没有的东西。每样是一个随机大小的盒子，放在地面上一块空着的地方，之后和别的东西一样会被动手。
  if (arrive.has(k)) {
    // 落点在墙围出来的范围里、离墙半米以上，高度贴着地面
    const floor = new THREE.Box3().setFromObject(world.registry.find(e => e.id === "walls").group);
    floor.max.y = new THREE.Box3().setFromObject(world.registry.find(e => e.id === "floor").group).max.y;
    const extent = [0.1 + 0.4 * arrivalRng(), 0.08 + 0.42 * arrivalRng(), 0.1 + 0.4 * arrivalRng()].map(v => Math.round(v * 1000) / 1000);
    const taken = world.registry.filter(e => e.id !== 'floor').flatMap(e => e.parts.map(p => new THREE.Box3().setFromObject(p.mesh)));
    let pos = null;
    for (let tries = 0; tries < 500 && !pos; tries++) {
      const at = [floor.min.x + 0.5 + arrivalRng() * (floor.max.x - floor.min.x - 1), floor.max.y + extent[1] / 2 + 0.005, floor.min.z + 0.5 + arrivalRng() * (floor.max.z - floor.min.z - 1)];
      const box = new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(...at), new THREE.Vector3(...extent).addScalar(0.04));
      if (!taken.some(other => other.intersectsBox(box))) pos = at.map(v => Math.round(v * 1000) / 1000);
    }
    if (!pos) throw new Error('地面上找不到空地放新东西');
    const edit = { op: 'add', id: `arrival_${changes.filter(c => c.edit.op === 'add').length + 1}`, extent, pos, quat: [0, 0, 0, 1] };
    applyEdit(world, edit);
    changes.push({ before_step: k, edit });
    pool.push({ id: edit.id, part: `${edit.id}#0`, small: Math.max(...extent) < SMALL_M, movable: true, jointed: false });
    recent.push({ id: edit.id, k });
  }
  // --pool movable：只对一开始就能动、或者后来变成能动的东西动手（没人去推壁炉）；变成固定的东西照样会有人去试。
  // 带铰链或滑轨的东西（房间里是那扇门）不动手、也不当变化对象：内核里抓住它时按铰链走，导出到 Isaac 的世界里它只是一个
  // 自由刚体，同一个动作在两个引擎里不是一回事。
  // --near P：有 P 的概率对最近 20 个事件里变过的东西动手，变化发生在有人活动的地方。
  const choices = movableOnly ? pool.filter(t => t.movable && !t.jointed) : pool;
  const lately = near ? recent.filter(r => k - r.k < 20).map(r => pool.find(t => t.id === r.id)) : [];
  const thing = lately.length && actionRng() < near ? pick(actionRng, lately) : pick(actionRng, choices);
  const roll = actionRng(), dir = pick(actionRng, DIRECTIONS);
  const kind = roll < 0.75 * (1 - carry) ? 'push' : roll < 1 - carry ? 'shove' : thing.small ? 'carry' : 'push';
  plan.push({ kind, part: thing.part, by: dir.map(v => v * REACH[kind]) });
  act(world, plan.at(-1));
}

const scenario = {
  scene: 'room',
  note: `抽出来的事件流：${events} 个随机动作，中途结构悄悄变 ${count} 次，种子 ${seed}。由 scripts/probes/sample_sync_stream.mjs 生成，不要手改。`,
  sampler: { adds: Number(args.adds ?? 0), carry, near, pool: movableOnly ? 'movable' : 'all', free_check: Boolean(args['free-check']), push_accel: args['push-accel'] ? Number(args['push-accel']) : null },
  hidden: [], interventions: [], changes, plan, heldout: [],
};
fs.mkdirSync(path.dirname(path.resolve(args.out)), { recursive: true });
fs.writeFileSync(args.out, JSON.stringify(scenario, null, 1));
console.log(`wrote ${args.out}: ${plan.length} actions on ${new Set(plan.map(a => a.part)).size} things, changes ${changes.map(c => `${c.before_step}:${c.edit.op}(${c.edit.target ?? c.edit.id}${c.edit.into ? '->' + c.edit.into : ''})`).join(' ') || 'none'}`);
