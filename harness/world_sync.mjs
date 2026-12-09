// world_sync.mjs — 代码世界跟着观测走：预测和观测对不上时归因、打补丁，补丁热更新进正在运行的世界。
//
//   node harness/world_sync.mjs --cand DIR --scenario FILE --out DIR [--reality FILE] [--rows never,told] [--push-accel 20] [--noise 0.01 [--steady 1]] [--cameras 2 [--depth 1|odo|rays [--depth-sigma 0] [--align-beyond 0.12] [--depth-noise 0.01] [--shape-error 0.05] [--label-bleed 2] [--ignore-edges 2] [--segmentation none]]]
//
// --rows 只跑列出来的几行，不给就全跑：never、pose_only、part_poses、rules、rules_told、rules_infer、infer、infer_twice、infer_all、infer_all_twice、repair、repair_no_friction、repair_resolves、repair_who、repair_who_acted、appear、told_on_touch、told_on_sight、told。
//
// 三个角色：
//   现实    一段录下来的观测：每一步动手之前和之后，每个部件的位姿（相当于部件上贴了标记）。
//           这里的录像由 recordReality 生成：同一份场景代码加上代码不知道的差别，在物理里跑出来。
//           接口只认录像，换成真实拍摄或者别的引擎录的，后面的循环不用改。
//   世界    一个一直开着的物理世界，从场景代码搭起来，之后只通过 kernel/live_edit.js 的改动来变。
//   时间线  世界经历过的每一个动作和每一处改动，按顺序记下来。场景代码加这条时间线就能把世界原样重放出来，
//           找补丁时就是靠重放「如果早知道这一条」来验证候选改动。
//
// 每一步：动手前先对一眼观测（没人动手时东西变了位置，是状态错）；世界里执行同一个动作，再对一眼。
// 对不上时分三层找原因，便宜的在前：
//   状态    直接把位姿对齐到观测。
//   参数    在出问题的物体上试几档摩擦。
//   结构    观测里一个刚体的部件不再刚性地在一起，直接拆（不用重放）；
//           否则试「其实是固定的」「其实能动」「其实和托着它的东西是一体的」。
// 后一层要比前一层明显更好才换过去。只看位姿、不改代码的孪生是关掉后两层的同一个循环，拿来当对照。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { initRapier } from '../kernel/physics.js';
import { buildBenchScene, makeContext } from '../kernel/bench_scene.js';
import { applyEdit, indexParts, partPoses, structureOf } from '../kernel/live_edit.js';
import { makeWorldFrom } from './interaction_probe.mjs';
import { loadCandidate } from './bench_interact.mjs';
import { below, steady } from './bench_sequence.mjs';
import { parseArgs } from './common.mjs';
import { depthCamera, ignoreEdges, observe, roughen, trackTo, withoutLabels } from './depth_track.mjs';

const DT = 1 / 60;
const SETTLE_FRAMES = 150, GLIDE_FRAMES = 60, HOLD_FRAMES = 20, REST_FRAMES = 60, SHOVE_FRAMES = 15;
const CARRY_LIFT_M = 0.3;
const REST_CHECK = 10, REST_MOVE_M = 0.0017, REST_LIMIT = 600;   // 每 10 帧看一眼：所有部件这 10 帧里挪了不到 1.7 毫米（1 厘米每秒）算停稳，最多等 600 帧
const MISMATCH_M = 0.02;            // 部件位置差超过 2 厘米算对不上
const MOVED_M = 0.02;               // 一个动作里位置变了 2 厘米以上的部件算「动了」
const SYNC_M = 0.002, SYNC_DEG = 0.5;
const RIGID_M = 0.01;               // 同一个刚体的部件，按观测算出来的位置差超过 1 厘米就不算刚性
const ON_GAP_M = 0.03;
const ARRIVAL_M = 0.2;               // 新出现的东西不知道长宽时，补的盒子默认 20 厘米见方
const STILL_M = 0.01, SHIFT_M = 0.03;   // 定性判对：一个动作里挪了不到 1 厘米算没动，超过 3 厘米算动了，中间的不算数
const FRICTION_GRID = [0.02, 0.1, 0.3, 0.8];   // 0.8 是场景代码里的默认值：改错的摩擦要能改回去
const MAX_IMPLICATED = 6;
const STRUCTURAL = ['floor', 'walls'];

const round = (v) => Math.round(v * 10000) / 10000;
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

let noise = 0;      // 观测里每个物体位置的噪声（标准差，米）。0 是原来的做法：观测就是真值
/** 告诉循环观测有多吵。循环自己判断「动没动」「还刚不刚性」「要不要对齐」的几个阈值跟着放宽。两次观测之差，一个没动的物体
 *  有 95% 落在 4 倍标准差以内、99.9% 落在 6 倍以内，所以 4 倍以内算没动、6 倍以上算动了。第一版把「动了」定成 12 倍
 *  （照搬没有噪声时 1 厘米和 3 厘米的三倍关系），噪声 2 厘米时 20 厘米的推动都不算动，规则几乎不触发。
 *  给事件打分用的阈值不变，打分对着没加噪声的现实。 */
export function expectNoise(sigma) { noise = sigma; }
const stillGap = () => Math.max(STILL_M, 4 * noise), shiftGap = () => Math.max(SHIFT_M, 6 * noise);
let alignGap = null;      // 单独指定「差多少才去对齐」；不指定就跟着噪声走（4 倍标准差）
/** 位姿是估出来的时候，对齐的门槛要和判断「动没动」的阈值分开定：估出来的绝对位置偏差大（十厘米上下），前后两次之差却准（偏差抵消）。
 *  实测对齐门槛从 1.2 厘米放到 12 厘米，结构正确的副本从 65% 涨到 85%：小偏差上副本自己的物理比估出来的修正可信。 */
export function alignBeyond(gap) { alignGap = gap; }
const syncGap = () => alignGap ?? Math.max(SYNC_M, 4 * noise), rigidGap = () => RIGID_M + 5 * noise;
// SYNC_TRACE=1 时把每一步、每条试过的候选改动打到 stderr，物理引擎崩在哪一步、哪条改动上一眼能看出来
const trace = process.env.SYNC_TRACE ? (line) => console.error(line) : () => {};

/** 从场景代码搭一个世界，能动的物体全部交给物理，落稳。edits 是搭好之后立刻做的改动。 */
export function openWorld(candidate, edits = []) {
  const world = buildWorld(candidate, edits);
  world.step(SETTLE_FRAMES);
  return world;
}

/** 同上，但还没落稳。导出给别的引擎时用这个：让那边自己落稳。 */
export function buildWorld(candidate, edits = []) {
  const world = makeWorldFrom(buildBenchScene(candidate.module, makeContext({ materials: candidate.materials, mode: 'flat' })));
  indexParts(world, candidate.nameOf);
  for (const e of world.registry.filter(e => e.kind === 'object')) {
    world.physics.makeDynamic(e);
    e.dynamic = true; e.simulated = true;
  }
  for (const edit of edits) applyEdit(world, edit);
  // 这个世界里的东西不休眠：每一帧都把所有刚体叫醒。引擎会让动得很慢的刚体睡过去，它可能正歪在半路上（倒到一半的碗、
  // 陷进地面的茶几）。副本对齐到这样的位姿、被叫醒之后，会接着倒下去，而现实里它一直睡着：实测一条流里碗和茶几
  // 在连续十几个事件上被预测成自己挪了 40 厘米和 10 厘米，和当时在推什么无关。
  const step = world.step;
  world.step = (n, trace) => { for (let i = 0; i < n; i++) { for (const e of world.registry) e.body.wakeUp(); step(1, trace); } };
  return world;
}

/** 把世界写成一份和引擎无关的描述：每个刚体的位姿、固定还是能动、摩擦，每个部件在刚体里的位姿、碰撞盒、颜色。
 *  坐标是 y 朝上、米。别的引擎照着它搭出同一个世界（scripts/isaac/ 下的脚本读的就是这个）。 */
export function describeWorld(world) {
  world.scene.updateMatrixWorld(true);
  return world.registry.map(entry => ({
    id: entry.id, kind: entry.kind,
    pos: entry.group.position.toArray(), quat: entry.group.quaternion.toArray(),
    friction: world.physics.world.getCollider(entry.colliderHandles[0]).friction(),
    parts: entry.parts.map(part => {
      const pos = new THREE.Vector3(), quat = new THREE.Quaternion();
      localOf(entry, part).decompose(pos, quat, new THREE.Vector3());
      return { name: part.name, pos: pos.toArray(), quat: quat.toArray(), collider: part.collider, color: part.mesh.material.color.toArray() };
    }),
  }));
}

/** 一直走到全场停稳。到上限还没停返回 false。
 *  动作结束只等固定的 60 帧时，被推倒的东西还在滚：实测推一个固定的电视柜，绿植在这一步里自己挪了 53 厘米。
 *  观测只有位姿没有速度，对齐又把速度清零，所以没停稳就拍下来的现实，副本结构全对也跟不上。 */
export function waitForRest(world) {
  let last = partPoses(world);
  for (let frames = 0; frames < REST_LIMIT; frames += REST_CHECK) {
    world.step(REST_CHECK);
    const now = partPoses(world);
    if (Object.keys(now).every(name => apart(now[name].pos, last[name].pos) < REST_MOVE_M)) return true;
    last = now;
  }
  return false;
}

let pushAccel = Infinity;      // 抓着的东西速度每秒最多改多少（米每二次方秒）。无穷大是原来的做法：速度每一帧直接改到位

/** 给推力设上限。不设的话，被挡住的东西每一帧都被重新按想要的速度往障碍里送，推力相当于无穷大：实测内核里它会被
 *  挤开 3 到 12 厘米，PhysX 里它原地不动，两个引擎在「它动没动」上对不上，规则把它判成固定的。 */
export function limitPush(accel) { pushAccel = accel; }

/** 一帧：把抓着的刚体带向 goal，朝向拉回 quat。 */
function drive(world, entry, quat, goal) {
  if (pushAccel === Infinity) {
    world.manipulator.dragToPoint(goal.x, goal.y, goal.z);
  } else {
    const pos = entry.group.position, now = entry.body.linvel();
    const change = goal.clone().sub(pos).divideScalar(DT).sub(now);
    if (change.length() > pushAccel * DT) change.setLength(pushAccel * DT);
    world.manipulator.dragToPoint(pos.x + (now.x + change.x) * DT, pos.y + (now.y + change.y) * DT, pos.z + (now.z + change.z) * DT);
  }
  steady(entry, quat);
  world.step(1);
}

/** 动作按部件来指：抓的是这个部件现在所属的那个刚体。三种动作：平推、端起来放到旁边、带一下就松手。
 *  松手之后等全场停稳才算结束，返回停稳了没有。 */
export function act(world, action) {
  const entry = world.parts.get(action.part);
  if (!entry) return true;      // 世界里没有这个部件（现实里多出来的东西，世界还不知道）：没法动手，什么都不发生
  const start = entry.group.position.clone(), quat = entry.group.quaternion.clone();
  const frames = { push: GLIDE_FRAMES, carry: 3 * GLIDE_FRAMES, shove: SHOVE_FRAMES }[action.kind];
  if (!frames) throw new Error(`不认识的动作 ${action.kind}`);
  if (!world.manipulator.grab(entry, start.clone())) { world.step(frames + HOLD_FRAMES + REST_FRAMES); return waitForRest(world); }
  const to = start.clone().add(new THREE.Vector3(action.by[0], 0, action.by[1]));
  // 缓起缓停地走一段：手是缓缓推的，不是猛拽
  const glide = (from, goal) => { for (let i = 1; i <= GLIDE_FRAMES; i++) { const t = i / GLIDE_FRAMES; drive(world, entry, quat, from.clone().lerp(goal, t * t * (3 - 2 * t))); } };
  let last = to;
  if (action.kind === 'push') {
    glide(start, to);
  } else if (action.kind === 'carry') {
    const up = start.clone().setY(start.y + CARRY_LIFT_M);
    last = to.clone().setY(start.y + 0.01);
    glide(start, up);
    glide(up, to.clone().setY(up.y));
    glide(to.clone().setY(up.y), last);
  } else {
    for (let i = 1; i <= SHOVE_FRAMES; i++) drive(world, entry, quat, start.clone().lerp(to, i / SHOVE_FRAMES));
  }
  if (action.kind !== 'shove') for (let i = 0; i < HOLD_FRAMES; i++) drive(world, entry, quat, last);
  world.manipulator.release();
  world.step(REST_FRAMES + (action.kind === 'shove' ? HOLD_FRAMES : 0));   // 带一下就松手，没有稳住的那一段
  return waitForRest(world);
}

/** 一个事件预测得对不对，两种算法。before、after 是观测，was、predicted 是世界自己动手前后的部件位姿。
 *    cm   现实里或者预测里动了的部件，都落在真实位置 2 厘米以内。
 *    who  动的是同一批部件：没有哪个部件现实里动了而预测里没动，或者反过来。odd 是这样的部件。
 *  现实换成另一个物理引擎之后，两个引擎在「东西挪了几厘米」上对不上，在「谁动了」上对得上：结构完全正确的世界
 *  按 cm 只对 65%，按 who 对 94%（2026-12-05，种子 1 的三条流，scripts/probes/score_rules.mjs）。 */
export function judge(before, after, was, predicted, lo = STILL_M, hi = SHIFT_M) {
  let cm = true;
  const odd = [];
  for (const name of Object.keys(after)) {
    if (!before[name]) continue;      // 动手之前没看到它，这一次说不出它动没动
    const known = name in predicted;      // 世界里没有的部件（现实里多出来的东西）：预测就是它不在、也不动
    const real = apart(before[name].pos, after[name].pos), pred = known ? apart(was[name].pos, predicted[name].pos) : 0;
    if ((real > MOVED_M || pred > MOVED_M) && (!known || apart(predicted[name].pos, after[name].pos) > MISMATCH_M)) cm = false;
    if ((real > hi && pred < lo) || (pred > hi && real < lo)) odd.push(name);
  }
  return { cm, who: odd.length === 0, odd };
}

/** 托着这个物体的东西；没有紧贴着放在别的东西上就是 null。 */
export function supportOf(world, entry) {
  const { under, gap } = below(world, entry);
  return under && Math.abs(gap) <= ON_GAP_M ? world.registry.find(o => o.id === under) : null;
}

/** 不跑物理的预测，三条规则：被动手的刚体按动作给的位移平移；放在它上面的东西跟着平移；别的都不动。固定的东西不动。 */
export function actByRules(world, action) {
  const entry = world.parts.get(action.part);
  if (!entry) return;
  if (entry.kind === 'static') return;
  const moving = [entry];
  for (const e of moving) moving.push(...world.registry.filter(r => r.kind === 'object' && !moving.includes(r) && supportOf(world, r) === e));
  for (const e of moving) {
    const p = e.group.position;
    applyEdit(world, { op: 'set_pose', target: e.id, pos: [p.x + action.by[0], p.y, p.z + action.by[1]], quat: e.group.quaternion.toArray() });
  }
}

/** 不重放、不搜索，只看这一个事件里被动手的那个物体，用三条规则推结构改动：
 *    世界以为它能动、也预测它会动，现实里它没动          它是固定的
 *    世界以为它是固定的，现实里它动了                    它能动
 *    它动了，托着它的东西现实里也跟着动了、预测里没动    它们是一体的
 *  entry 和 support 是动手之前被动手的物体和托着它的东西。观测里不再刚性的刚体拆开，那一条逐部件对齐的行本来就有。 */
export function inferByRules(entry, support, step, was, predicted, strikes, need) {
  const seen = (name) => step.before[name] && step.after[name];
  const real = (name) => apart(step.before[name].pos, step.after[name].pos), pred = (name) => apart(was[name].pos, predicted[name].pos);
  // 被动手的那个部件前后有一次没看到的话，用同一个刚体里前后都看到的另一个部件；都没看到就什么也推不出来
  const part = [step.action.part, ...entry.parts.map(p => p.name)].find(seen);
  if (!part) return [];
  const under = support?.kind === 'object' ? support.parts.filter(p => seen(p.name)) : [];
  if (entry.kind === 'static') return real(part) > shiftGap() ? [{ op: 'to_movable', target: entry.id }] : [];
  if (real(part) < stillGap()) {
    // need 大于 1 时，「预测会动、现实没动」要连着见到 need 次才判成固定：观测有噪声、有遮挡时，见一次就判容易判错
    if (pred(part) <= shiftGap()) return [];
    strikes.set(entry.id, (strikes.get(entry.id) ?? 0) + 1);
    if (strikes.get(entry.id) < need) return [];
    strikes.delete(entry.id);
    return [{ op: 'to_static', target: entry.id }];
  }
  if (real(part) > shiftGap()) strikes.delete(entry.id);      // 它动了，之前记的作废
  if (real(part) > shiftGap() && under.length && under.every(p => real(p.name) > shiftGap() && pred(p.name) < stillGap())) return [{ op: 'merge', target: entry.id, into: support.id }];
  return [];
}

/** 同样三条规则，证据放宽到这个事件里每一个物体，不只是被动手的那个：
 *    世界以为固定的东西，现实里有部件动了                              它能动
 *    世界以为能动、预测它会动（被推到、被带到），现实里它整个没动      记一次；记满 need 次判成固定，中间它动过就清零
 *    被动手的东西动了，托着它的东西有部件现实里跟着动了、预测里没动    它们是一体的
 *  只看被动手的物体时，变了的东西只有自己被动手才发现得了：实测同一个引擎十条流里，比被告知真相少对的 86 个事件
 *  有 34 个是证据摆在眼前没收下，多半是旁边被推到的东西，或者并成一体的东西被带着转了一下、没有全部部件都挪过 3 厘米。
 *  need 取 2 是给换了引擎的现实用的：那边东西常被挡住推不动，见一次就判成固定，下次推动了又得改回来。 */
function inferFromAll(world, acted, support, step, was, predicted, strikes, need) {
  const real = (name) => apart(step.before[name].pos, step.after[name].pos), pred = (name) => apart(was[name].pos, predicted[name].pos);
  const moved = (entry, by) => entry.parts.some(p => by(p.name) > shiftGap()), still = (entry, by) => entry.parts.every(p => by(p.name) < stillGap());
  const edits = [];
  for (const entry of world.registry.filter(e => !STRUCTURAL.includes(e.id))) {
    if (entry.kind === 'static') { if (moved(entry, real)) edits.push({ op: 'to_movable', target: entry.id }); continue; }
    if (moved(entry, real)) { strikes.delete(entry.id); continue; }
    if (!still(entry, real) || !moved(entry, pred)) continue;
    strikes.set(entry.id, (strikes.get(entry.id) ?? 0) + 1);
    if (strikes.get(entry.id) >= need) { edits.push({ op: 'to_static', target: entry.id }); strikes.delete(entry.id); }
  }
  if (moved(acted, real) && support?.kind === 'object' && support.parts.some(p => real(p.name) > shiftGap() && pred(p.name) < stillGap())) edits.push({ op: 'merge', target: acted.id, into: support.id });
  return edits;
}

/** 观测里出现了世界里没有的部件（现实里多了一样东西）：给它补一个盒子。只知道它的中心在哪，不知道形状。
 *  高度按「它是放在正下方那个面上的」来定：中心到正下方第一个面的距离的两倍。长和宽不知道，用默认的 20 厘米。 */
function arrivals(world, observed) {
  const ids = new Set(Object.keys(observed).filter(name => !world.parts.has(name)).map(name => name.split('#')[0]));
  world.scene.updateMatrixWorld(true);
  return [...ids].map(id => {
    const { pos, quat } = observed[`${id}#0`];
    const hit = new THREE.Raycaster(new THREE.Vector3(...pos), new THREE.Vector3(0, -1, 0)).intersectObjects(world.scene.children, true).find(h => h.object.userData.entry);
    return { op: 'add', id, extent: [ARRIVAL_M, hit ? 2 * hit.distance : ARRIVAL_M, ARRIVAL_M], pos, quat };
  });
}

/** 世界现在的部件位置和观测差多少。 */
export function compare(world, observed) {
  const now = partPoses(world);
  const worst = new Map(), errors = new Map();
  let sum = 0, bad = 0, n = 0, max = 0;
  for (const [name, pose] of Object.entries(now)) {
    if (!observed[name]) continue;      // 这一次没看到的部件不算
    const o = observed[name].pos;
    const d = Math.hypot(pose.pos[0] - o[0], pose.pos[1] - o[1], pose.pos[2] - o[2]);
    sum += d; n++; if (d > MISMATCH_M) bad++; if (d > max) max = d;
    errors.set(name, d);
    const id = world.parts.get(name).id;
    if (d > (worst.get(id) ?? 0)) worst.set(id, d);
  }
  const implicated = [...worst].filter(([, d]) => d > MISMATCH_M).sort((a, b) => b[1] - a[1]).slice(0, MAX_IMPLICATED).map(([id]) => id);
  return { mean_m: n ? sum / n : 0, max_m: max, share: n ? bad / n : 0, implicated, errors };
}

const localOf = (entry, part) => entry.group.matrixWorld.clone().invert().multiply(part.mesh.matrixWorld);

/** 这个部件被看到在 observed，那它所属的刚体在哪。 */
function impliedBody(entry, part, observed) {
  const scale = new THREE.Vector3();
  part.mesh.matrixWorld.decompose(new THREE.Vector3(), new THREE.Quaternion(), scale);
  const seen = new THREE.Matrix4().compose(new THREE.Vector3(...observed.pos), new THREE.Quaternion(...observed.quat), scale);
  return seen.multiply(localOf(entry, part).invert());
}

/** 按观测把一个物体的部件分成几组，每组内部是刚性的。只有一组，说明观测里它还是一个刚体。
 *  先按顺序开组，再让每个部件归到最贴合的那一组。只开组不重排的话，相对原刚体只挪了几毫米的部件会留在原来的大组里，
 *  一个刚体被拆成两半：实测靠垫的五个部件里四个被拆走、一个留在躺椅上，之后这两半又分别被改成固定，
 *  下一次端靠垫时拆出来的那个部件夹在两个固定刚体中间，物理引擎崩溃。 */
export function rigidGroups(entry, observed) {
  const off = (group, part) => new THREE.Vector3().setFromMatrixPosition(group.body.clone().multiply(localOf(entry, part))).distanceTo(new THREE.Vector3(...observed[part.name].pos));
  const parts = entry.parts.filter(p => observed[p.name]);      // 只用这一次看到的部件；一个都没看到就没有组
  const groups = [];
  for (const part of parts) {
    if (!groups.some(g => off(g, part) <= rigidGap())) groups.push({ body: impliedBody(entry, part, observed[part.name]), parts: [] });
  }
  for (const part of parts) groups.reduce((best, g) => (off(g, part) < off(best, part) ? g : best)).parts.push(part);
  return groups.filter(g => g.parts.length).sort((a, b) => b.parts.length - a.parts.length);
}

/** 观测里哪些物体的部件不再刚性地在一起，该怎么拆。只算不改。 */
export function splitsSeen(world, observed) {
  world.scene.updateMatrixWorld(true);
  const objectOf = (part) => part.name.split('#')[0];
  return world.registry.flatMap(entry => {
    const groups = rigidGroups(entry, observed);
    const stay = new Set(groups[0]?.parts.map(objectOf));
    return groups.slice(1).map(g => {
      // 没看到的部件跟着同一个物体里看到的部件走：靠垫只露出两块的时候，整只靠垫一起拆出去
      const going = new Set(g.parts.map(objectOf).filter(id => !stay.has(id)));
      const hidden = entry.parts.filter(p => !observed[p.name] && going.has(objectOf(p)));
      return { op: 'split', layer: 'structure', target: entry.id, parts: [...g.parts, ...hidden].map(p => p.name), id: g.parts[0].name.replace('#', '_') };
    });
  });
}

/** 把世界的位姿对齐到观测。split 为真时，观测里不再刚性的物体先拆开。返回做过的改动。 */
export function alignTo(world, observed, split, gap = syncGap()) {
  const edits = split ? splitsSeen(world, observed) : [];
  for (const edit of edits) applyEdit(world, edit);
  const place = (id, body) => {
    const entry = world.registry.find(e => e.id === id);
    const pos = new THREE.Vector3(), quat = new THREE.Quaternion();
    body.decompose(pos, quat, new THREE.Vector3());
    const moved = pos.distanceTo(entry.group.position), turned = THREE.MathUtils.radToDeg(quat.angleTo(entry.group.quaternion));
    if (moved <= gap && turned <= SYNC_DEG) return;
    edits.push({ op: 'set_pose', layer: 'state', target: id, pos: pos.toArray(), quat: quat.toArray(), moved_m: round(moved) });
    applyEdit(world, edits.at(-1));
  };
  world.scene.updateMatrixWorld(true);
  // 拆出来的新刚体在观测里自己是刚性的，和别的物体一样按部件最多的那一组定位
  // 一个部件都没看到的物体不动它：它在哪由世界自己的物理接着算
  for (const entry of world.registry) { const groups = rigidGroups(entry, observed); if (groups.length) place(entry.id, groups[0].body); }
  return edits;
}

/** 从场景代码和时间线把世界重放出来。 */
export function replay(candidate, timeline) {
  const world = openWorld(candidate);
  for (const item of timeline) { if (item.action) act(world, item.action); else if (item.rest) waitForRest(world); else applyEdit(world, item.edit); }
  return world;
}

/** 这一步预测错了。在出问题的物体上试候选改动：改动放在动作之前，重放这一步，看哪条最能解释观测。
 *
 *  候选改动按「原来预测错的那些部件现在对了多少」来比，不按全场的平均误差比。一条改动说的是某几个物体的事，
 *  它对不对要看这几个物体；别的物体被连带碰到多少，换一个引擎就不一样。实测：现实由 Isaac（PhysX）录的时候，
 *  「靠垫和躺椅是一体的」把躺椅的误差从 39.8 厘米降到 0.07 厘米，但内核里端着躺椅走会多蹭到沙发和茶几，
 *  全场平均只从 1.27 降到 1.16 厘米，按全场平均比就收不下这条。全场平均只用来把关：不能比什么都不改更差。 */
function explain(candidate, timeline, step, was, miss, verdict, { rule, accept, friction, withActed }) {
  const { action, after: observed } = step;
  const before = replay(candidate, timeline);
  // withActed：被动手的物体总放进候选的范围，哪怕这一次没看到它。它被挡住看不见的时候，它的后果可能只落在旁边看得见的东西上
  //（预测它被推过去撞开了邻居，现实里邻居没动），只在动得不一样的物体上找原因就找不到它头上。
  const hinted = withActed && before.parts.has(action.part) ? [before.parts.get(action.part).id] : [];
  const ids = rule === 'who' ? [...new Set([...hinted, ...verdict.odd.filter(name => before.parts.has(name)).map(name => before.parts.get(name).id)])].slice(0, MAX_IMPLICATED) : miss.implicated;
  const entries = ids.map(id => before.registry.find(e => e.id === id)).filter(e => e && !STRUCTURAL.includes(e.id));
  const focus = entries.flatMap(e => e.parts.map(p => p.name)).filter(name => observed[name]);      // 只在这一次看得见的部件上比
  const onFocus = (fit) => focus.reduce((sum, name) => sum + fit.errors.get(name), 0) / focus.length;
  const options = [{ layer: 'none', edit: null, fit: miss, verdict, mean_m: miss.mean_m, focus_m: onFocus(miss) }];
  const attempt = (layer, edit) => {
    trace(`  try ${JSON.stringify(edit)}`);
    const world = replay(candidate, [...timeline, { edit }, { action }]);
    const fit = compare(world, observed);
    if (fit.mean_m > miss.mean_m) return options.push({ layer, edit: null, rejected: true });
    const poses = partPoses(world);
    // 候选是从同一条时间线重放出来的，动手之前的部件位姿就是正在运行的那个世界动手之前的那份（was）
    options.push({ layer, edit: { ...edit, layer }, fit, verdict: judge(step.before, observed, was, poses, stillGap(), shiftGap()), mean_m: fit.mean_m, focus_m: onFocus(fit), poses });
  };
  if (friction) for (const e of entries.filter(e => e.kind === 'object')) for (const value of FRICTION_GRID) attempt('parameter', { op: 'friction', target: e.id, value });
  for (const e of entries) {
    if (e.kind === 'static') { attempt('structure', { op: 'to_movable', target: e.id }); continue; }
    attempt('structure', { op: 'to_static', target: e.id });
    const support = supportOf(before, e);
    if (support?.kind === 'object') attempt('structure', { op: 'merge', target: e.id, into: support.id });
    for (const rider of before.registry.filter(r => r.kind === 'object' && r !== e && supportOf(before, r) === e)) attempt('structure', { op: 'merge', target: rider.id, into: e.id });
  }
  // 便宜的层在前；后面的要明显更好（少一成且至少半毫米）才换过去。
  // accept 是 resolves 时，候选还必须把这个事件解释掉（带着它重放，事件按 rule 算预测对）才考虑；
  // 只把误差降了一部分的不收。实测只按「更好」收，什么都没变、只换引擎的 100 个事件里收下 19 条改动。
  const resolves = (o) => accept !== 'resolves' || o.verdict[rule];
  let chosen = options[0];
  for (const o of options.slice(1)) if (!o.rejected && resolves(o) && o.focus_m < chosen.focus_m * 0.9 - 0.0005) chosen = o;
  return { ...chosen, tried: options.length - 1, rollouts: options.length };
}

/** 第 k 个动作之前现实里悄悄发生的事：有人挪了东西（interventions），或者结构变了（changes）。 */
export function disturb(reality, scenario, k) {
  for (const move of scenario.interventions.filter(i => i.before_step === k)) {
    const entry = reality.registry.find(e => e.id === move.target);
    const pos = entry.group.position.toArray().map((v, i) => v + move.by[i]);
    applyEdit(reality, { op: 'set_pose', target: move.target, pos, quat: entry.group.quaternion.toArray() });
    reality.step(REST_FRAMES); waitForRest(reality);
  }
  for (const change of scenario.changes.filter(c => c.before_step === k)) {
    applyEdit(reality, change.edit);
    reality.step(REST_FRAMES); waitForRest(reality);
  }
}

let cameraCount = 0;      // 录现实的时候架几台相机来记「哪些部件看得见」；0 是不记，观测里什么都有
let recordSurface = false;  // 另记一份「每个物体朝第一台相机那一面的平均位置」，给不直接给位姿的观测用
/** 架几台相机（1、2 或 4）。相机在墙围出来的范围里、离墙和顶各 40 厘米的四个角上，按一开始各自看得见多少部件从多到少排，
 *  取前几台。不排的话第一个角正好被壁龛挡死，一台相机什么都看不见（实测看得见的部件只有 1%）。 */
export function watchWith(count, depth = false) { cameraCount = count; recordSurface = depth; }

export function cameraSpots(world) {
  const room = new THREE.Box3().setFromObject(world.registry.find(e => e.id === 'walls').group);
  const [x0, x1, z0, z1, y] = [room.min.x + 0.4, room.max.x - 0.4, room.min.z + 0.4, room.max.z - 0.4, room.max.y - 0.4];
  const corners = [[x0, z0], [x1, z1], [x0, z1], [x1, z0]].map(([x, z]) => new THREE.Vector3(x, y, z));
  const views = new Map(corners.map(eye => [eye, visibleParts(world, [eye]).length]));
  return corners.sort((a, b) => views.get(b) - views.get(a)).slice(0, cameraCount);
}

/** 至少有一台相机看得见的部件：从相机到部件中心的视线上，第一个碰到的就是这个部件自己。 */
export function visibleParts(world, eyes) {
  world.scene.updateMatrixWorld(true);
  const names = [], centre = new THREE.Vector3();
  for (const entry of world.registry) for (const part of entry.parts) {
    new THREE.Box3().setFromObject(part.mesh).getCenter(centre);
    const seen = eyes.some(eye => {
      const hit = new THREE.Raycaster(eye, centre.clone().sub(eye).normalize()).intersectObjects(world.scene.children, true).find(h => h.object.userData.entry);
      return hit?.object === part.mesh;
    });
    if (seen) names.push(part.name);
  }
  return names;
}

/** 深度相机加完美的分割能给什么：每个物体朝相机这一面上看得见的点的平均位置。
 *  每个部件按它自己的包围盒算：六个面上各取三乘三个点，从相机往这些点看，视线上第一个碰到的盒子还属于这个物体，就算看见了
 *  碰到的那一点。看见的点不到五个的物体算没看见。地面和墙不采点，但照样挡视线。
 *  视线和盒子求交是自己算的（先和世界坐标里的外包盒比，过了再变到部件自己的坐标里比），一拍一万多条视线不到一秒。
 *  第一版每个部件只取七个点、用 three.js 的 Raycaster：只有一个部件的小东西最多七个点，多看见少看见一个点平均位置就跳几厘米。 */
export function surfaceCentroids(world, eye) {
  world.scene.updateMatrixWorld(true);
  const boxes = [];
  for (const entry of world.registry) for (const part of entry.parts) {
    if (!part.mesh.geometry.boundingBox) part.mesh.geometry.computeBoundingBox();
    const local = part.mesh.geometry.boundingBox;
    boxes.push({ id: part.name.split('#')[0], local, toWorld: part.mesh.matrixWorld, toLocal: part.mesh.matrixWorld.clone().invert(), outer: new THREE.Box3().copy(local).applyMatrix4(part.mesh.matrixWorld) });
  }
  const origin = new THREE.Vector3(), direction = new THREE.Vector3(), target = new THREE.Vector3(), point = new THREE.Vector3();
  const ray = new THREE.Ray(), inner = new THREE.Ray();
  /** 这条视线上第一个碰到的盒子和碰到的距离。 */
  const first = () => {
    let best = null, near = Infinity;
    for (const box of boxes) {
      if (!ray.intersectsBox(box.outer)) continue;
      inner.copy(ray).applyMatrix4(box.toLocal);            // 交点在部件自己的坐标里求，再变回世界坐标量它离相机多远
      if (!inner.intersectBox(box.local, point)) continue;
      const t = point.applyMatrix4(box.toWorld).distanceTo(eye);
      if (t < near) { near = t; best = box; }
    }
    return best && { box: best, distance: near };
  };
  const sums = new Map(), spots = [-0.6, 0, 0.6];
  for (const box of boxes) {
    if (STRUCTURAL.includes(box.id)) continue;
    const centre = box.local.getCenter(new THREE.Vector3()), half = box.local.getSize(new THREE.Vector3()).multiplyScalar(0.5);
    for (let axis = 0; axis < 3; axis++) for (const side of [-1, 1]) for (const u of spots) for (const v of spots) {
      const offset = [0, 0, 0];
      offset[axis] = side; offset[(axis + 1) % 3] = u; offset[(axis + 2) % 3] = v;
      target.set(centre.x + offset[0] * half.x, centre.y + offset[1] * half.y, centre.z + offset[2] * half.z).applyMatrix4(box.toWorld);
      ray.set(origin.copy(eye), direction.copy(target).sub(eye).normalize());
      const hit = first();
      if (!hit || hit.box.id !== box.id) continue;
      const sum = sums.get(box.id) ?? { x: 0, y: 0, z: 0, n: 0 };
      sum.x += eye.x + direction.x * hit.distance; sum.y += eye.y + direction.y * hit.distance; sum.z += eye.z + direction.z * hit.distance; sum.n++;
      sums.set(box.id, sum);
    }
  }
  return Object.fromEntries([...sums].filter(([, sum]) => sum.n >= 5).map(([id, sum]) => [id, [sum.x / sum.n, sum.y / sum.n, sum.z / sum.n]]));
}

/** 生成「现实」的录像：场景代码加上隐藏的差别，照计划动手，中途可以有人挪东西、结构可以悄悄变。 */
export function recordReality(candidate, scenario) {
  const reality = openWorld(candidate, scenario.hidden);
  const recording = { initial: partPoses(reality), steps: [] };
  // 架了相机的话，每拍一次另记一份「这一拍哪些部件看得见」；位姿照旧全记，打分用得着
  const eyes = cameraCount ? cameraSpots(reality) : null;
  if (eyes) recording.seen_initial = visibleParts(reality, eyes);
  if (eyes && recordSurface) { recording.eyes = eyes.map(eye => eye.toArray()); recording.surface_initial = surfaceCentroids(reality, eyes[0]); }
  const actions = [...scenario.plan.map(a => ({ ...a, phase: 'plan' })), ...scenario.heldout.map(a => ({ ...a, phase: 'heldout' }))];
  for (const [k, { phase, ...action }] of actions.entries()) {
    disturb(reality, scenario, k);
    const before = partPoses(reality), seenBefore = eyes && visibleParts(reality, eyes), surfaceBefore = eyes && recordSurface && surfaceCentroids(reality, eyes[0]);
    const settled = act(reality, action);
    recording.steps.push({ phase, action, before, after: partPoses(reality), settled, ...(eyes ? { seen_before: seenBefore, seen_after: visibleParts(reality, eyes) } : {}),
      ...(eyes && recordSurface ? { surface_before: surfaceBefore, surface_after: surfaceCentroids(reality, eyes[0]) } : {}) });
  }
  recording.structure = structureOf(reality);
  return recording;
}

/** 主循环。repair 为假时只对齐位姿，不找参数和结构上的原因。parts 为真时，观测里散开的刚体跟着拆开，
 * 也就是逐个部件对齐位姿，修补本来就带这一条。sync 为假时连位姿也不对齐，世界从不更新，是下界。
 * truth 给了的话（{ hidden, changes }），现实里每一处结构差别在它出现的时候直接告诉世界，是上界。
 * late 为真时晚一步告诉：等到第一个被它影响的事件过去之后（这个事件预测错了，而且被动手的或者动得不一样的物体里有它），
 * 才告诉世界。只看观测、不能提问的做法最好也只能做到这样：每一处变化至少错一次。
 * 计划阶段允许改代码，留出阶段只预测。
 * rule 是修补用哪条标准判断「这个事件预测错了」：cm 是有部件差 2 厘米以上，who 是动的不是同一批部件（见 judge）。
 * accept 是候选改动怎么才收下：better 是让出问题的物体上的误差降一成，resolves 是还得把这个事件解释掉（见 explain）。
 * rules 为真时世界不跑物理，按三条规则预测（见 actByRules）。
 * friction 为假时候选里不放摩擦：现实里的变化从来不改摩擦，这一层收下的每一条都是假的，关掉它是一个对照。
 * infer 给了的话结构改动不靠重放找，靠三条规则从观测里直接推，是修补循环的对照：acted 只看被动手的物体（见 inferByRules），
 * all 看这个事件里每一个物体（见 inferFromAll），need 是推不动要见到几次才判成固定。
 * appear 为真时，观测里出现了世界里没有的部件就补一个默认的盒子（见 arrivals）。
 * seen 是副本看到的录像，不给就是 recording 本身；给了的话（比如加了噪声的一份）副本的对齐、推断、修补都只看它，
 * 每个事件算不算预测对仍然对着 recording 打分。 */
export function runSync(candidate, recording, { repair, parts = repair, sync = true, truth = null, rule = 'cm', accept = 'better', rules = false, infer = false, need = 1, friction = true, late = false, seen = recording, appear = false, withActed = false, depth = false }) {
  const world = openWorld(candidate);
  const timeline = [];
  // depth 为真时副本看到的不是位姿，是每个物体朝相机那一面上看得见的点的平均位置。副本把自己也照样看一遍，两边的差就是
  // 这个物体该挪多少；把这个差加到自己现在的部件位姿上，当成「观测到的位姿」交给后面照旧的流程。朝向看不出来，沿用副本自己的。
  const eye = depth ? new THREE.Vector3(...recording.eyes[0]) : null;
  const fromDepth = (surface) => {
    const own = surfaceCentroids(world, eye), out = {};
    for (const [name, pose] of Object.entries(partPoses(world))) {
      const id = name.split('#')[0];
      // 只换算水平方向。高度不动，留给副本自己的物理：看得见的那一面随视角变，换算出来的高度差会把物体按进地面或者托到半空，
      // 实测连高度一起换算时副本越走越偏，五十个事件之后平均误差十几厘米，有的物体直接掉出场景。
      if (surface[id] && own[id]) out[name] = { pos: [pose.pos[0] + surface[id][0] - own[id][0], pose.pos[1], pose.pos[2] + surface[id][2] - own[id][2]], quat: pose.quat };
    }
    return out;
  };
  // depth 是 'rays' 时观测是一张深度图加分割（见 depth_track.mjs）。mirror 只用来把录像里的现实摆出来照一张图，相当于那台相机；
  // follow 把副本对到这张图上，返回副本里对上了的物体的部件位姿，交给后面当成「观测到的位姿」。
  const lens = depth === 'rays' ? depthCamera(eye, new THREE.Box3().setFromObject(world.registry.find(e => e.id === 'walls').group).getCenter(new THREE.Vector3()).setY(0.5)) : null;
  const mirror = lens ? openWorld(candidate) : null;
  const follow = (poses) => {
    alignTo(mirror, poses, false, 0.0005);
    const { edits, visible } = trackTo(world, observe(mirror, lens), lens);
    timeline.push(...edits.map(edit => ({ edit })));
    return Object.fromEntries(Object.entries(partPoses(world)).filter(([name]) => visible.has(world.parts.get(name).id)));
  };
  const align = (observed, split, gap) => { const edits = sync ? alignTo(world, observed, split, gap) : []; timeline.push(...edits.map(edit => ({ edit }))); return edits; };
  // depth 是 'odo' 时，动作之后不拿估出来的绝对位置去对齐，拿前后两次之差：现实里这个物体朝相机那一面挪了多少，减去副本里
  // 它挪了多少，差多少补多少。绝对位置的偏差在两次之差里抵消了，所以这一步可以改得很细（2 厘米）。
  // 实测不如不改：被告知真相 79% 到 81%，不改是 85%。留着是为了能重现这个数。
  const afterGap = depth === 'odo' ? 0.02 : undefined;
  const tell = (edits) => { for (const edit of edits) { applyEdit(world, edit); timeline.push({ edit }); } };
  const objectOf = (part) => part.split("#")[0];
  const pending = truth && late ? [...truth.hidden] : [];      // late 时用：现实里已经有、还没告诉世界的差别
  if (truth && !late) tell(truth.hidden);
  const notable = (edits) => edits.filter(e => e.op !== 'set_pose' || e.moved_m > MISMATCH_M).map(({ pos, quat, ...rest }) => rest);
  const log = [{ step: 'initial', changes: notable(align(lens ? follow(recording.initial) : depth ? fromDepth(recording.surface_initial) : seen.initial, parts)) }];
  const frames = [];          // 每一步：世界当时的预测；这一步找到了改动的话，还有带着改动重放出来的样子
  let rollouts = 0;
  const strikes = new Map();   // 每个物体「预测会动、现实没动」连着见到了几次
  for (const [k, step] of recording.steps.entries()) {
    trace(`step ${k} ${step.action.kind} ${step.action.part}`);
    // 副本看到的这一步（可能带噪声、有遮挡，或者是从深度换算来的）；打分用 step，是没加噪声的现实
    const look = lens ? { ...step, before: follow(step.before) } : depth ? { ...step, before: fromDepth(step.surface_before) } : seen.steps[k];
    const learn = repair && step.phase === 'plan', split = parts && step.phase === 'plan';
    const due = truth ? truth.changes.filter(c => c.before_step === k).map(c => c.edit) : [];
    if (late) pending.push(...due); else tell(due);
    const came = appear ? arrivals(world, look.before) : [];      // 观测里多出来的东西，先补上再对齐
    tell(came);
    const drift = notable(align(look.before, split));          // 没人动手时变了的东西
    // 从深度换算位姿只是一步近似（挪过去之后看得见的那一面会变），对齐完再换算、再对齐一次
    if (depth && !lens) { look.before = fromDepth(step.surface_before); align(look.before, split); }
    // 对齐之后先让世界自己停稳，再动手：观测到的位姿在这个世界的物理里不一定站得住（另一个引擎的接触间隙不一样），
    // 这一下挪动不该算到动作头上。时间线里记一笔，重放时照做。
    if (sync && !rules) { waitForRest(world); timeline.push({ rest: true }); }
    const known = [...timeline];
    const was = partPoses(world);
    const ownBefore = depth === 'odo' ? surfaceCentroids(world, eye) : null;
    if (ownBefore) look.before = Object.fromEntries(Object.entries(was).filter(([name]) => step.surface_before[name.split('#')[0]] && ownBefore[name.split('#')[0]]));
    const acted = world.parts.get(step.action.part), under = acted ? supportOf(world, acted) : null;
    if (rules) actByRules(world, step.action); else act(world, step.action);
    timeline.push({ action: step.action });
    const predicted = partPoses(world), error = compare(world, step.after);      // 先记下预测，再让副本去跟这一拍的观测
    if (lens) look.after = follow(step.after);
    else if (ownBefore) {
      const ownAfter = surfaceCentroids(world, eye);
      look.after = {};
      for (const [name, pose] of Object.entries(partPoses(world))) {
        const id = name.split('#')[0], [a, b, c, d] = [step.surface_after[id], step.surface_before[id], ownAfter[id], ownBefore[id]];
        if (a && b && c && d) look.after[name] = { pos: [pose.pos[0] + (a[0] - b[0]) - (c[0] - d[0]), pose.pos[1], pose.pos[2] + (a[2] - b[2]) - (c[2] - d[2])], quat: pose.quat };
      }
    } else if (depth) look.after = fromDepth(step.surface_after);
    const miss = compare(world, look.after);
    const frame = { predicted, repaired: null };
    const moved = Object.keys(step.after).filter(name => apart(step.before[name].pos, step.after[name].pos) > MOVED_M || (name in was && apart(was[name].pos, frame.predicted[name].pos) > MOVED_M));
    const verdict = judge(step.before, step.after, was, frame.predicted);
    const sight = judge(look.before, look.after, was, frame.predicted, stillGap(), shiftGap());      // 副本自己看到的对不对
    const open = (fit, v) => (rule === 'who' ? !v.who : fit.implicated.length > 0);
    const changes = came.map(edit => ({ ...edit, layer: 'structure' }));
    if (learn && open(miss, sight)) {
      // 观测里有刚体散开了，先把拆分算进去；拆完还解释不了的部分，才去试别的候选
      const splits = splitsSeen(world, look.after).map(edit => ({ edit }));
      let left = miss, leftVerdict = sight;
      if (splits.length) {
        const again = replay(candidate, [...known, ...splits, { action: step.action }]);
        left = compare(again, look.after); frame.repaired = partPoses(again); rollouts++;
        leftVerdict = judge(look.before, look.after, was, frame.repaired, stillGap(), shiftGap());
      }
      // 一步只收一条改动。试过在收下的改动之上接着找（一步最多三条）：剩下的残差多半是接触上的小偏差，
      // 会被「把水瓶并进茶几」这类多余的改动解释掉，留出动作上的预测误差从 0.30 厘米涨到 0.75 厘米。
      // 一步里真有两处不对时，第二处留给后面的试探动作。
      const found = open(left, leftVerdict) ? explain(candidate, [...known, ...splits], look, was, left, leftVerdict, { rule, accept, friction, withActed }) : { edit: null, tried: 0, rollouts: 0 };
      rollouts += found.rollouts;
      changes.push(...notable(align(look.after, true, afterGap)));        // 先对齐再改结构：合并要按观测到的相对位姿来并
      if (found.edit) {
        applyEdit(world, found.edit);
        timeline.push({ edit: found.edit });
        frame.repaired = found.poses;
        changes.push({ ...found.edit, explains: `${round(left.mean_m * 100)} -> ${round(found.mean_m * 100)} cm`, tried: found.tried });
        left = found.fit; leftVerdict = found.verdict;
      }
      if (open(left, leftVerdict)) changes.push({ op: 'unexplained', tried: found.tried, left_cm: round(left.mean_m * 100) });
    }
    // late 是 'seen' 时按副本自己看到的来：这个事件在观测里对不上、而且对不上的东西里有它，才告诉。观测有遮挡时，
    // 现实里已经露出后果、相机却没看见的那些事件不算数，这才是只靠这份观测最好能做到的。
    const tip = late === 'seen' ? sight : verdict;
    if (late && !tip.who) {
      const involved = new Set([objectOf(step.action.part), ...tip.odd.map(objectOf)]);
      const shown = pending.filter(edit => [edit.target, edit.into, edit.id].some(id => involved.has(id)));
      changes.push(...notable(align(look.after, true, afterGap)));
      tell(shown);
      for (const edit of shown) pending.splice(pending.indexOf(edit), 1);
      changes.push(...shown.map(edit => ({ ...edit, layer: 'told' })));
    }
    if (infer && acted && step.phase === 'plan') {
      const guesses = infer === 'all' ? inferFromAll(world, acted, under, look, was, frame.predicted, strikes, need) : inferByRules(acted, under, look, was, frame.predicted, strikes, need);
      changes.push(...notable(align(look.after, true, afterGap)));
      tell(guesses);
      changes.push(...guesses.map(edit => ({ ...edit, layer: 'structure' })));
    }
    changes.push(...notable(align(look.after, split, afterGap)));
    for (const c of changes.filter(c => c.op !== 'set_pose')) trace(`  got ${JSON.stringify(c)}`);
    log.push({ step: k, phase: step.phase, action: step.action, drift, predicted_error_cm: round(error.mean_m * 100), mismatch_share: round(error.share), moved: moved.length, right: verdict.cm, who: verdict.who, odd: verdict.odd.length, implicated: miss.implicated, changes });
    frames.push(frame);
  }
  return { world, timeline, log, rollouts, frames };
}

/** 给录像加观测噪声：每拍一次（初始、每个动作前、每个动作后），每个物体整体平移一个随机量，三个轴独立、标准差 sigma。
 *  同一个物体的部件一起挪，像一个按物体给位姿的跟踪器。地面和墙不加。 */
function blur(recording, sigma, seed) {
  let a = seed >>> 0;
  const uniform = () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const normal = () => Math.sqrt(-2 * Math.log(1 - uniform())) * Math.cos(2 * Math.PI * uniform());
  const shot = (poses) => {
    const offsets = new Map();
    return Object.fromEntries(Object.entries(poses).map(([name, pose]) => {
      const id = name.split('#')[0];
      if (STRUCTURAL.includes(id)) return [name, pose];
      if (!offsets.has(id)) offsets.set(id, [normal() * sigma, normal() * sigma, normal() * sigma]);
      return [name, { pos: pose.pos.map((v, i) => v + offsets.get(id)[i]), quat: pose.quat }];
    }));
  };
  return { ...recording, initial: shot(recording.initial), steps: recording.steps.map(step => ({ ...step, before: shot(step.before), after: shot(step.after) })) };
}

/** 利用「没人碰的东西不会动」：一个物体这一次观测到的位置和它之前的平均位置差不到 4 倍标准差，就认为它没动，
 *  把这一次并进平均值，副本看到的是平均值；差得多就认为它动了，从这一次重新开始平均。只用到当时和之前的观测。
 *  单次观测的误差是 sigma，平均 n 次之后是 sigma 除以根号 n。挪了不到 4 倍标准差的小位移会被当成没动抹掉。 */
function averageStill(seen, sigma) {
  const mean = new Map();      // 部件名 -> { pos, n }
  const shot = (poses) => Object.fromEntries(Object.entries(poses).map(([name, pose]) => {
    const kept = mean.get(name);
    const same = kept && apart(kept.pos, pose.pos) <= 4 * sigma;
    const next = same ? { pos: kept.pos.map((v, i) => (v * kept.n + pose.pos[i]) / (kept.n + 1)), n: kept.n + 1 } : { pos: pose.pos, n: 1 };
    mean.set(name, next);
    return [name, { pos: next.pos, quat: pose.quat }];
  }));
  const initial = shot(seen.initial);
  return { ...seen, initial, steps: seen.steps.map(step => { const before = shot(step.before); return { ...step, before, after: shot(step.after) }; }) };
}

/** 相机看不见的部件从观测里去掉。seen 是副本本来会看到的录像（可能已经加了噪声），recording 里记着每一拍看得见哪些部件。 */
function hide(seen, recording) {
  const keep = (poses, names) => Object.fromEntries(names.filter(name => poses[name]).map(name => [name, poses[name]]));
  return { ...seen, initial: keep(seen.initial, recording.seen_initial),
    steps: seen.steps.map((step, k) => ({ ...step, before: keep(step.before, recording.steps[k].seen_before), after: keep(step.after, recording.steps[k].seen_after) })) };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  for (const key of ['cand', 'scenario', 'out']) if (!args[key]) throw new Error(`缺少 --${key}`);
  await initRapier();
  const candidate = await loadCandidate(args.cand);
  const scenario = JSON.parse(fs.readFileSync(args.scenario, 'utf8'));
  if (args.cameras) watchWith(Number(args.cameras), Boolean(args.depth));
  if (args['push-accel']) limitPush(Number(args['push-accel']));          // 推力上限，内核自己录现实和副本预测都用它
  fs.mkdirSync(args.out, { recursive: true });
  const started = Date.now();
  // --reality 给了就用现成的录像（比如另一个引擎录的），否则在内核里现录一份
  const recording = args.reality ? JSON.parse(fs.readFileSync(args.reality, 'utf8')) : recordReality(candidate, scenario);
  fs.writeFileSync(path.join(args.out, 'reality.json'), JSON.stringify(recording));
  // --noise 给了的话，副本看到的是加了噪声的录像，打分仍然对着没加噪声的那份
  const sigma = Number(args.noise ?? 0);
  // 从看得见的点的平均位置换算来的位姿当成有 1 厘米噪声来对待。对着深度图配出来的位姿（rays）不放宽：它准到毫米，
  // 放宽之后现实里只被推动三四厘米的重东西会被当成没动，规则的假改动多一倍（已经看过的四十条流上 88 次对 46 次）。
  expectNoise(args.depth ? Number(args['depth-sigma'] ?? (args.depth === 'rays' ? 0 : 0.01)) : sigma);
  if (args['align-beyond']) alignBeyond(Number(args['align-beyond']));
  if (args['ignore-edges']) ignoreEdges(Number(args['ignore-edges']));      // 配准不用离物体边界这么多个像素以内的像素
  if (args.segmentation === 'none') withoutLabels();      // 观测里只有深度，没有分割：谁是谁靠副本自己的预期
  if (args['depth-noise'] || args['shape-error'] || args['label-bleed']) roughen({ noise: Number(args['depth-noise'] ?? 0), shape: Number(args['shape-error'] ?? 0), bleed: Number(args['label-bleed'] ?? 0) });      // 量配准经不经得起：深度带噪声、形状有出入、分割在边界上错
  const noisy = sigma ? blur(recording, sigma, Number(args['noise-seed'] ?? 1)) : recording;
  const smooth = sigma && args.steady ? averageStill(noisy, sigma) : noisy;      // --steady：没动的东西把多次观测平均起来
  const seen = args.cameras ? hide(smooth, recording) : smooth;                   // --cameras：相机看不见的部件不出现在观测里

  const mean = (rows, key) => round(rows.reduce((s, r) => s + r[key], 0) / rows.length);
  const report = { scenario: args.scenario, push_accel: args['push-accel'] ? Number(args['push-accel']) : null, noise_m: sigma, steady: Boolean(args.steady), cameras: Number(args.cameras ?? 0), depth: Boolean(args.depth), hidden: scenario.hidden, interventions: scenario.interventions, changes: scenario.changes, variants: {} };
  if (args.cameras) {      // 平均每一拍看得见的部件占多少、至少露出一个部件的物体占多少
    const names = Object.keys(recording.initial), objects = new Set(names.map(name => name.split('#')[0])).size;
    report.parts_seen = round(recording.steps.reduce((s, step) => s + step.seen_after.length, 0) / recording.steps.length / names.length);
    report.objects_seen = round(recording.steps.reduce((s, step) => s + new Set(step.seen_after.map(name => name.split('#')[0])).size, 0) / recording.steps.length / objects);
    console.log(`cameras ${args.cameras}: parts seen ${report.parts_seen}, objects seen ${report.objects_seen}`);
  }
  const truth = { hidden: scenario.hidden, changes: scenario.changes };
  const modes = [['never', { repair: false, sync: false }], ['pose_only', { repair: false }], ['part_poses', { repair: false, parts: true }],
    ['rules', { repair: false, parts: true, rules: true }], ['rules_told', { repair: false, parts: true, rules: true, truth }],
    ['rules_infer', { repair: false, parts: true, rules: true, infer: 'acted' }], ['infer', { repair: false, parts: true, infer: 'acted' }],
    ['infer_twice', { repair: false, parts: true, infer: 'acted', need: 2 }],
    ['infer_all', { repair: false, parts: true, infer: 'all' }], ['infer_all_twice', { repair: false, parts: true, infer: 'all', need: 2 }],
    ['repair', { repair: true }], ['repair_no_friction', { repair: true, friction: false }], ['repair_resolves', { repair: true, accept: 'resolves' }], ['repair_who', { repair: true, rule: 'who', accept: 'resolves' }], ['repair_who_acted', { repair: true, rule: 'who', accept: 'resolves', withActed: true }],
    ['appear', { repair: false, parts: true, infer: 'acted', appear: true }],
    ['told_on_touch', { repair: false, parts: true, truth, late: true }], ['told_on_sight', { repair: false, parts: true, truth, late: 'seen' }], ['told', { repair: false, parts: true, truth }]];
  for (const [name, mode] of modes.filter(([name]) => !args.rows || args.rows.split(',').includes(name))) {
    const t = Date.now();
    const run = runSync(candidate, recording, { ...mode, seen, depth: ['odo', 'rays'].includes(args.depth) ? args.depth : Boolean(args.depth) });
    const steps = run.log.filter(r => r.step !== 'initial');
    const learned = run.timeline.filter(i => i.edit && i.edit.op !== 'set_pose').map(i => i.edit);
    const same = JSON.stringify(structureOf(run.world)) === JSON.stringify(recording.structure);
    // 时间线自己就能把这个世界重放出来吗：重放一遍，和一直开着的那个世界比部件位置
    const drift = compare(replay(candidate, run.timeline), partPoses(run.world));
    report.variants[name] = {
      plan_error_cm: mean(steps.filter(r => r.phase === 'plan'), 'predicted_error_cm'),
      heldout_error_cm: mean(steps.filter(r => r.phase === 'heldout'), 'predicted_error_cm'),
      heldout_mismatch_share: mean(steps.filter(r => r.phase === 'heldout'), 'mismatch_share'),
      events: steps.length, events_right: steps.filter(r => r.right).length, events_right_who: steps.filter(r => r.who).length,
      learned, structure_matches_reality: same, rollouts: run.rollouts,
      replay_from_timeline_max_cm: round(drift.max_m * 100), seconds: round((Date.now() - t) / 1000), log: run.log,
    };
    fs.writeFileSync(path.join(args.out, `timeline_${name}.json`), JSON.stringify(run.timeline));
    fs.writeFileSync(path.join(args.out, `frames_${name}.json`), JSON.stringify(run.frames));
    console.log(`\n== ${name}`);
    for (const r of run.log) {
      const what = r.step === 'initial' ? 'initial' : `${r.step} ${r.phase} ${r.action.kind} ${r.action.part}  predicted off by ${r.predicted_error_cm} cm`;
      console.log(what);
      for (const c of [...(r.drift ?? []).map(c => ({ ...c, when: 'before' })), ...r.changes]) console.log(`    ${c.when ?? 'after'}: ${JSON.stringify(c)}`);
    }
    const v = report.variants[name];
    console.log(`right ${v.events_right}/${v.events} by cm, ${v.events_right_who}/${v.events} by who; plan ${v.plan_error_cm} cm, held-out ${v.heldout_error_cm} cm (share ${v.heldout_mismatch_share}), structure matches reality: ${same}, rollouts ${v.rollouts}, ${v.seconds}s`);
  }
  report.seconds = round((Date.now() - started) / 1000);
  fs.writeFileSync(path.join(args.out, 'report.json'), JSON.stringify(report, null, 1));
}
