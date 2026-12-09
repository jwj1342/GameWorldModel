// relations.mjs — 不需要真值的蜕变关系：只拿场景程序自己和自己比。
//
// 清单的每一条都要人对着照片写「这个东西该怎样」。这里的每一条只说「不管它是什么，执行出来都该满足」：
//   rest       放开重力，谁都不该自己挪走或倒下
//   transport  推一个托着别的东西的物体，上面的东西跟着走、还在它上面
//   reverse    推过去再推回来，回到原处；声明成能动的，至少有一个方向推得动
//   lift       拿起来再放回去，还在原处、还在原来那个东西上面，底下那个东西没被带动
//   hinge      声明的开合范围两头都转得到，转完还连在转轴上
// 每条关系对场景里所有适用的物体都跑，不需要物体名单。违反记成一个键，比如 rest:wine_glass。
import * as THREE from 'three';
import { canGrab, interactionOf } from '../../kernel/manipulate.js';
import { below, glide, perform, steady } from '../../harness/bench_sequence.mjs';
import { buildWorld, settle } from './room_faults.mjs';

const DIRECTIONS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const REST_SHIFT_M = 0.05, REST_TILT_DEG = 10, UPRIGHT_DEG = 15, ON_GAP_M = 0.03;
const PUSH_M = 0.2, FOLLOW_TOL = 0.3, RETURN_M = 0.05, LIFT_M = 0.3, LIFT_MAX_EXTENT_M = 0.6, STAYED_M = 0.02;
const HINGE_REACH = 0.8, HINGE_ATTACHED_M = 0.03;

const tiltOf = (entry) => THREE.MathUtils.radToDeg(new THREE.Vector3(0, 1, 0).applyQuaternion(entry.group.quaternion).angleTo(new THREE.Vector3(0, 1, 0)));
const byId = (world, id) => world.registry.find(e => e.id === id);
const flat = (v) => new THREE.Vector3(v.x, 0, v.z);

function fresh(candidate) {
  const world = buildWorld(candidate);
  settle(world);
  return world;
}

function pushed(world, id, by) {
  const entry = byId(world, id);
  const start = entry.group.position.clone();
  if (!perform(world, { action: 'push', target: id, by }).grabbed) return false;
  const want = new THREE.Vector3(by[0], 0, by[1]);
  return flat(entry.group.position.clone().sub(start)).sub(want).length() / want.length() <= FOLLOW_TOL;
}

function rest(candidate, out, tally) {
  const world = buildWorld(candidate);
  const objects = world.registry.filter(e => e.kind === 'object');
  const before = new Map(objects.map(e => [e.id, { pos: e.group.position.clone(), quat: e.group.quaternion.clone() }]));
  settle(world);
  for (const e of objects) {
    const b = before.get(e.id);
    const shift = e.group.position.distanceTo(b.pos);
    const tilt = THREE.MathUtils.radToDeg(e.group.quaternion.angleTo(b.quat));
    tally.checks++;
    if (!(shift <= REST_SHIFT_M && tilt <= REST_TILT_DEG)) out.push(`rest:${e.id}`);
  }
}

function transport(candidate, out, tally) {
  const base = fresh(candidate);
  const riders = new Map();
  for (const r of base.registry.filter(e => e.kind === 'object')) {
    const { under, gap } = below(base, r);
    if (under && byId(base, under).kind === 'object' && Math.abs(gap) <= ON_GAP_M) riders.set(under, [...(riders.get(under) ?? []), r.id]);
  }
  for (const [support, on] of riders) {
    tally.checks += on.length;
    let moved = false;
    for (const d of DIRECTIONS) {
      const world = fresh(candidate);
      if (!pushed(world, support, d.map(v => v * PUSH_M))) continue;
      moved = true;
      for (const id of on) {
        const r = byId(world, id);
        const { under, gap } = below(world, r);
        if (!(under === support && Math.abs(gap) <= ON_GAP_M && tiltOf(r) <= UPRIGHT_DEG)) out.push(`transport:${support}>${id}`);
      }
      break;
    }
    if (!moved) out.push(`transport:${support}:stuck`);
  }
}

function freeMovables(candidate) {
  return fresh(candidate).registry.filter(e => canGrab(e) && interactionOf(e).mode === 'free').map(e => e.id);
}

function reverse(candidate, out, tally) {
  for (const id of freeMovables(candidate)) {
    tally.checks++;
    let moved = false;
    for (const d of DIRECTIONS) {
      const world = fresh(candidate);
      const entry = byId(world, id);
      const start = entry.group.position.clone();
      if (!pushed(world, id, d.map(v => v * PUSH_M))) continue;
      moved = true;
      perform(world, { action: 'push', target: id, by: d.map(v => -v * PUSH_M) });
      if (!(flat(entry.group.position.clone().sub(start)).length() <= RETURN_M && tiltOf(entry) <= UPRIGHT_DEG)) out.push(`reverse:${id}`);
      break;
    }
    if (!moved) out.push(`immovable:${id}`);
  }
}

function lift(candidate, out, tally) {
  for (const id of freeMovables(candidate)) {
    const world = fresh(candidate);
    const entry = byId(world, id);
    const size = new THREE.Box3().setFromObject(entry.group).getSize(new THREE.Vector3());
    if (Math.max(size.x, size.y, size.z) > LIFT_MAX_EXTENT_M) continue;
    tally.checks++;
    const start = entry.group.position.clone(), quat = entry.group.quaternion.clone();
    const support = below(world, entry).under;
    const supportEntry = support && byId(world, support);
    const supportStart = supportEntry?.group.position.clone();
    world.manipulator.grab(entry, start.clone());
    const up = start.clone().setY(start.y + LIFT_M);
    glide(world, entry, quat, start, up);
    const reached = (entry.group.position.y - start.y) / LIFT_M;
    glide(world, entry, quat, up, start.clone().setY(start.y + 0.01));
    world.manipulator.release();
    world.step(150);
    const after = below(world, entry);
    const ok = reached >= 0.5 && flat(entry.group.position.clone().sub(start)).length() <= ON_GAP_M && tiltOf(entry) <= UPRIGHT_DEG
      && after.under === support && Math.abs(after.gap) <= ON_GAP_M
      && (!supportEntry || supportEntry.kind !== 'object' || supportEntry.group.position.distanceTo(supportStart) <= STAYED_M);
    if (!ok) out.push(`lift:${id}`);
  }
}

function hinge(candidate, out, tally) {
  const hinges = fresh(candidate).registry.filter(e => canGrab(e) && interactionOf(e).mode === 'hinge').map(e => e.id);
  for (const id of hinges) {
    const limit = interactionOf(byId(fresh(candidate), id)).limit ?? [-1.2, 1.2];
    for (const angle of limit.filter(a => Math.abs(a) > 0.05)) {
      tally.checks += 2;
      const world = fresh(candidate);
      const entry = byId(world, id);
      const { pivot } = interactionOf(entry);
      const startQuat = entry.group.quaternion.clone();
      const local = entry.group.worldToLocal(pivot.clone());   // 转轴在门自己坐标系里的位置
      // 不用 perform 的 turn：那一段松手后还要等 2.5 秒，门没有真的关节，松手后是个自由刚体。这里只看抓着的时候。
      world.manipulator.grab(entry, entry.group.position.clone());
      const { axis } = interactionOf(entry);
      const toRest = entry.group.position.clone().sub(pivot);
      const radial = toRest.clone().addScaledVector(axis, -toRest.dot(axis));
      const radius = radial.length();
      const tangent = new THREE.Vector3().crossVectors(axis, radial).normalize();
      radial.normalize();
      for (let i = 1; i <= 80; i++) {
        const a = angle * Math.min(1, i / 60);
        const p = pivot.clone().addScaledVector(radial, radius * Math.cos(a)).addScaledVector(tangent, radius * Math.sin(a)).addScaledVector(axis, toRest.dot(axis));
        world.manipulator.dragToPoint(p.x, p.y, p.z);
        world.step(1);
      }
      const turned = entry.group.quaternion.angleTo(startQuat);
      world.scene.updateMatrixWorld(true);
      const drift = entry.group.localToWorld(local.clone()).distanceTo(pivot);
      world.manipulator.release();
      if (!(turned >= HINGE_REACH * Math.abs(angle))) out.push(`hinge-range:${id}`);
      if (!(drift <= HINGE_ATTACHED_M)) out.push(`hinge-attached:${id}`);
    }
  }
}

/** 返回违反的键。tally.checks 记实际检查了多少处：一个没有可动物体的世界一处也查不了，零违反不等于通过。 */
export function runRelations(candidate, tally = { checks: 0 }) {
  const violations = [];
  rest(candidate, violations, tally);
  transport(candidate, violations, tally);
  reverse(candidate, violations, tally);
  lift(candidate, violations, tally);
  hinge(candidate, violations, tally);
  return [...new Set(violations)];
}
