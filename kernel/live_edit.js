// live_edit.js — 在一个正在运行的世界上改结构：不重建、不重置，没被改到的物体原样往下走。
//
// 世界是 harness 里 makeWorldFrom 搭出来的那种（scene、registry、physics）。先调一次 indexParts，
// 给每个物体建一张「部件」表：一个网格、它的碰撞盒、一个不随结构改动而变的名字（物体 id#序号）。
// 之后所有改动都按部件名和物体 id 来指：
//   to_static / to_movable   固定和能动互换
//   split                    把一个刚体里的若干部件拆出来，成为一个新刚体，位姿和速度接上
//   merge                    把一个刚体整个并进另一个刚体，按当前的相对位姿
//   add                      多了一样新东西：一个盒子，成为一个新刚体
//   set_pose                 直接改位姿（观测说它在别处）
//   friction                 改摩擦
// 这些改动同时也是世界代码的补丁：一串改动按顺序记下来，就是这份世界的提交历史（见 harness/world_sync.mjs）。
import * as THREE from 'three';
import { RAPIER } from './physics.js';

const entryOf = (world, id) => {
  const entry = world.registry.find(e => e.id === id);
  if (!entry) throw new Error(`世界里没有物体 ${id}`);
  return entry;
};

/** nameOf 给了的话，部件名由它定（比如按几何对回另一份代码里的名字）；否则是「物体 id#序号」。 */
export function indexParts(world, nameOf = null) {
  world.parts = new Map();   // 部件名 -> 它现在属于哪个物体
  world.scene.updateMatrixWorld(true);
  for (const entry of world.registry) {
    const meshes = [];
    entry.group.traverse(n => { if (n.isMesh) meshes.push(n); });
    if (meshes.length !== entry.colliders.length) throw new Error(`${entry.id} 的网格数和碰撞盒数对不上`);
    entry.parts = meshes.map((mesh, i) => ({ name: nameOf ? nameOf(mesh) : `${entry.id}#${i}`, mesh, collider: entry.colliders[i] }));
    for (const part of entry.parts) world.parts.set(part.name, entry);
  }
  return world;
}

/** 每个部件现在的世界位姿。观测就是这个形状：相当于每个部件上贴了一个能读出六自由度位姿的标记。 */
export function partPoses(world) {
  world.scene.updateMatrixWorld(true);
  const out = {};
  const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  for (const entry of world.registry) {
    for (const part of entry.parts) {
      part.mesh.matrixWorld.decompose(p, q, s);
      out[part.name] = { pos: p.toArray(), quat: q.toArray() };
    }
  }
  return out;
}

function awake(world, entry) {
  world.physics.makeDynamic(entry);
  entry.dynamic = true; entry.simulated = true;
}

export const EDITS = {
  to_static(world, { target }) {
    const entry = entryOf(world, target);
    entry.body.setBodyType(RAPIER.RigidBodyType.Fixed, true);
    entry.kind = 'static'; entry.dynamic = false; entry.simulated = false;
    entry.spec.interaction = { grab: false };
  },

  to_movable(world, { target }) {
    const entry = entryOf(world, target);
    entry.kind = 'object';
    entry.spec.interaction = undefined;
    awake(world, entry);
  },

  set_pose(world, { target, pos, quat }) {
    const entry = entryOf(world, target);
    entry.body.setTranslation({ x: pos[0], y: pos[1], z: pos[2] }, true);
    entry.body.setRotation({ x: quat[0], y: quat[1], z: quat[2], w: quat[3] }, true);
    entry.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    entry.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    entry.group.position.set(...pos); entry.group.quaternion.set(...quat);
  },

  friction(world, { target, value }) {
    const entry = entryOf(world, target);
    for (const handle of entry.colliderHandles) world.physics.world.getCollider(handle).setFriction(value);
  },

  // 新刚体的原点和原来那个刚体重合，所以部件的局部位姿和碰撞盒的偏移都不用改
  split(world, { target, parts, id }) {
    const from = entryOf(world, target);
    if (world.registry.some(e => e.id === id)) throw new Error(`已经有物体叫 ${id}`);
    const moved = parts.map(name => {
      const part = from.parts.find(p => p.name === name);
      if (!part) throw new Error(`${target} 里没有部件 ${name}`);
      return part;
    });
    if (moved.length === from.parts.length) throw new Error(`不能把 ${target} 的全部部件都拆走`);
    world.scene.updateMatrixWorld(true);
    const group = new THREE.Group();
    group.name = id;
    group.position.copy(from.group.position); group.quaternion.copy(from.group.quaternion);
    world.scene.add(group);
    group.updateMatrixWorld(true);
    const pose = { pos: group.position.toArray(), quat: group.quaternion.toArray() };
    const entry = {
      id, name: id, kind: 'object', class: id, group, colliders: moved.map(p => p.collider), parts: moved, base: pose,
      spec: { id, class: id, interaction: undefined, motion: {} },
      pose: () => ({ pos: new THREE.Vector3(...pose.pos), quat: new THREE.Quaternion(...pose.quat) }),
      dynamic: false, simulated: false, idIndex: Math.max(...world.registry.map(e => e.idIndex)) + 1, instanceIndex: 0, visible: true, events: [],
    };
    for (const part of moved) {
      const index = from.parts.indexOf(part);
      world.physics.removeCollider(from, index);
      from.parts.splice(index, 1); from.colliders.splice(index, 1);
      group.attach(part.mesh);
      part.mesh.userData.entry = entry;
      world.parts.set(part.name, entry);
    }
    world.physics.addEntry(entry);
    world.registry.push(entry);
    awake(world, entry);
    if (from.simulated) {            // 原刚体在动，新刚体带着同样的速度出来（原点重合，线速度不用换算）
      entry.body.setLinvel(from.body.linvel(), true);
      entry.body.setAngvel(from.body.angvel(), true);
    }
  },

  // 多了一样场景代码里没有的东西：一个盒子，自己是一个能动的刚体，只有一个部件 `id#0`。
  // extent 是长宽高，pos、quat 是盒子中心的位姿。这一条改动在固定的清单之外：它要写出新的几何。
  add(world, { id, extent, pos, quat = [0, 0, 0, 1] }) {
    if (world.registry.some(e => e.id === id)) throw new Error(`已经有物体叫 ${id}`);
    const group = new THREE.Group();
    group.name = id;
    group.position.set(...pos); group.quaternion.set(...quat);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...extent), new THREE.MeshStandardMaterial({ color: 0x8899aa }));
    group.add(mesh);
    world.scene.add(group);
    group.updateMatrixWorld(true);
    const collider = { shape: 'box', extent: [...extent], offset: [0, 0, 0] };
    const pose = { pos: [...pos], quat: [...quat] };
    const entry = {
      id, name: id, kind: 'object', class: id, group, colliders: [collider], parts: [{ name: `${id}#0`, mesh, collider }], base: pose,
      spec: { id, class: id, interaction: undefined, motion: {} },
      pose: () => ({ pos: new THREE.Vector3(...pose.pos), quat: new THREE.Quaternion(...pose.quat) }),
      dynamic: false, simulated: false, idIndex: Math.max(...world.registry.map(e => e.idIndex)) + 1, instanceIndex: 0, visible: true, events: [],
    };
    mesh.userData.entry = entry;
    world.parts.set(`${id}#0`, entry);
    world.physics.addEntry(entry);
    world.registry.push(entry);
    awake(world, entry);
  },

  merge(world, { target, into }) {
    const from = entryOf(world, target), to = entryOf(world, into);
    world.scene.updateMatrixWorld(true);
    // 从 from 的局部坐标到 to 的局部坐标
    const relative = new THREE.Matrix4().copy(to.group.matrixWorld).invert().multiply(from.group.matrixWorld);
    const turn = new THREE.Quaternion().setFromRotationMatrix(relative);
    for (const part of from.parts) {
      const c = part.collider;
      const rotation = c.rotation ? turn.clone().multiply(new THREE.Quaternion(...c.rotation)) : turn.clone();
      part.collider = { ...c, offset: new THREE.Vector3(...c.offset).applyMatrix4(relative).toArray(), rotation: rotation.toArray() };
      to.group.attach(part.mesh);
      part.mesh.userData.entry = to;
      to.parts.push(part); to.colliders.push(part.collider);
      world.physics.addCollider(to, part.collider);
      world.parts.set(part.name, to);
    }
    world.physics.removeEntry(from);
    world.scene.remove(from.group);
    world.registry.splice(world.registry.indexOf(from), 1);
  },
};

export function applyEdit(world, edit) {
  if (!EDITS[edit.op]) throw new Error(`不认识的改动 ${edit.op}`);
  EDITS[edit.op](world, edit);
}

/** 世界现在的结构：有哪些刚体、各自固定还是能动、各含哪些部件。两份世界结构一样，当且仅当这个值一样。 */
export function structureOf(world) {
  return world.registry
    .map(e => ({ kind: e.kind, parts: e.parts.map(p => p.name).sort() }))
    .sort((a, b) => (a.parts[0] < b.parts[0] ? -1 : 1));
}
