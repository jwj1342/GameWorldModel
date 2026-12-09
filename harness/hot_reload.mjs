// hot_reload.mjs — 场景代码随便改了之后，正在跑的世界怎么跟上：用新代码重新搭一个世界，再把现场搬过去。
//
// kernel/live_edit.js 的七种改动各有一段手写的「带着状态改」，只管得了那七种。代码可以随便改的时候，通用的做法是：
// 新代码搭出来的世界停在代码写的位置上，旧世界里每样东西已经被挪到了别处，把「从搭出来到现在挪了多少」搬过去。
// 新旧两份代码里物体的 id 和拆法都可能不一样，所以按部件的几何指纹认：搭出来时世界坐标下包围盒的中心和尺寸
// 相同的两个网格算同一个部件。一个刚体跟着它第一个认得的部件走；一个部件都不认得的，id 没变就按 id 认
// （冒烟时造物者一次改动之后，31 个刚体里有 5 个按指纹认不出来）；id 也对不上的（新写的）留在代码写的位置。
//
// 非几何的状态（开没开、里面装了什么）是一个普通对象 world.state，由场景代码可选导出的 initialState() 给初值，
// 换代码时旧的值盖在新的初值上。
//
// 内核里重搭一个世界便宜，所以这里整个重搭。Isaac Sim 启动要一分多钟，那边是在原地比对打补丁
// （scripts/probes/isaac_probe_hot_reload.py）。
import * as THREE from 'three';
import { applyEdit } from '../kernel/live_edit.js';
import { buildWorld, waitForRest } from './world_sync.mjs';

const SETTLE_FRAMES = 150;
const rigid = (pos, quat) => new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion(...quat), new THREE.Vector3(1, 1, 1));
const plain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** 一个网格的几何指纹：世界坐标下包围盒的中心和尺寸，取到毫米。两份代码里指纹相同的网格算同一个部件。 */
export function signature(mesh) {
  const box = new THREE.Box3().setFromObject(mesh);
  const mm = (v) => v.toArray().map(x => Math.round(x * 1000)).join(',');
  return `${mm(box.getCenter(new THREE.Vector3()))}/${mm(box.getSize(new THREE.Vector3()))}`;
}

/** 从场景代码搭一个还没落稳的世界，记下每个部件搭出来时的几何指纹。 */
export function buildLive(candidate) {
  const world = buildWorld(candidate);
  world.scene.updateMatrixWorld(true);
  for (const entry of world.registry) for (const part of entry.parts) part.signature = signature(part.mesh);
  world.module = candidate.module;
  world.state = candidate.module.initialState?.() ?? {};
  return world;
}

/** 同上，落稳。一份代码第一次跑起来用这个。 */
export function openLive(candidate) {
  const world = buildLive(candidate);
  world.step(SETTLE_FRAMES);
  return world;
}

/** 现场：每个部件所在的刚体从搭出来到现在走过的刚体变换（按几何指纹存，换一份代码也认得），加上非几何的状态。 */
export function snapshot(world) {
  const moved = {}, bodies = {};
  const pos = new THREE.Vector3(), quat = new THREE.Quaternion(), scale = new THREE.Vector3();
  for (const entry of world.registry) {
    rigid(entry.group.position.toArray(), entry.group.quaternion.toArray()).multiply(rigid(entry.base.pos, entry.base.quat).invert()).decompose(pos, quat, scale);
    bodies[entry.id] = { pos: pos.toArray(), quat: quat.toArray() };
    for (const part of entry.parts) moved[part.signature] = bodies[entry.id];
  }
  return { moved, bodies, state: structuredClone(world.state) };
}

/** 把现场放进一个刚搭出来的世界，返回有几个刚体跟上了。 */
export function restore(world, snap) {
  let carried = 0;
  const pos = new THREE.Vector3(), quat = new THREE.Quaternion(), scale = new THREE.Vector3();
  for (const entry of world.registry) {
    const known = entry.parts.find(part => snap.moved[part.signature]);
    const by = known ? snap.moved[known.signature] : snap.bodies[entry.id];      // 几何认不出来（在代码里被挪过、改过大小）就按 id 认
    if (!by) continue;
    rigid(by.pos, by.quat).multiply(rigid(entry.base.pos, entry.base.quat)).decompose(pos, quat, scale);
    applyEdit(world, { op: 'set_pose', target: entry.id, pos: pos.toArray(), quat: quat.toArray() });
    carried++;
  }
  // 状态按两层合：新代码给某样东西多加了一个字段时，这个字段要留着初值，不能被旧的整块盖掉
  for (const [key, value] of Object.entries(structuredClone(snap.state))) {
    world.state[key] = plain(value) && plain(world.state[key]) ? { ...world.state[key], ...value } : value;
  }
  return carried;
}

/** 用这份代码搭一个世界，放进给定的现场，等它停稳。热重载和「回到某一刻重做一遍」都是这个。 */
export function openAt(candidate, snap) {
  const world = buildLive(candidate);
  world.carried = restore(world, snap);
  waitForRest(world);
  return world;
}
