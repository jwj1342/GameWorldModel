// room_faults.mjs — 往场景程序里注入缺陷。四条路线的探针（变异检出、分层修复、唤醒策略）共用。
//
// 缺陷作用在 describe() 的返回值上，也就是智能体交的那份物体数组：改 kind、把两个物体并成一个、
// 把一个物体拆成两个、挪位置、改铰链。这样现有的清单和连续序列不用改就能在带缺陷的场景上跑。
// 每个网格在注入之前先打上记号（物体 id + 序号），之后不管它被并到哪个物体里，都能按记号找回来。
import * as THREE from 'three';
import { buildBenchScene, makeContext } from '../../kernel/bench_scene.js';
import { makeWorldFrom } from '../../harness/interaction_probe.mjs';

const find = (described, id) => {
  const d = described.find(d => d.id === id);
  if (!d) throw new Error(`场景里没有 ${id}`);
  return d;
};
const meshesOf = (object3D) => { const out = []; object3D.traverse(n => { if (n.isMesh) out.push(n); }); return out; };

export const OPERATORS = {
  to_static(described, { target }) { find(described, target).kind = 'static'; return described; },
  to_movable(described, { target }) { find(described, target).kind = 'movable'; return described; },
  merge(described, { target, into }) {
    const a = find(described, target), b = find(described, into);
    a.object3D.updateMatrixWorld(true); b.object3D.updateMatrixWorld(true);
    b.object3D.attach(a.object3D);
    return described.filter(d => d !== a);
  },
  split(described, { target }) {
    const d = find(described, target);
    d.object3D.updateMatrixWorld(true);
    const piece = meshesOf(d.object3D).at(-1);
    const root = new THREE.Group();
    piece.getWorldPosition(root.position);
    root.updateMatrixWorld(true);
    root.attach(piece);
    return [...described, { id: `${target}__piece`, kind: 'movable', object3D: root }];
  },
  shift(described, { target, by }) {
    const p = find(described, target).object3D.position;
    p.set(p.x + by[0], p.y + by[1], p.z + by[2]);
    return described;
  },
  tilt(described, { target, deg }) { find(described, target).object3D.rotateX(THREE.MathUtils.degToRad(deg)); return described; },
  mass(described, { target, factor }) { const d = find(described, target); d.mass_kg = (d.mass_kg ?? 1) * factor; return described; },
  hinge_free(described, { target }) { delete find(described, target).interaction; return described; },
  hinge_axis(described, { target }) { find(described, target).interaction.axis = [1, 0, 0]; return described; },
  hinge_limit(described, { target, limit }) { find(described, target).interaction.limit = limit; return described; },
  hinge_pivot(described, { target, by }) {
    const it = find(described, target).interaction;
    it.pivot = it.pivot.map((v, i) => v + by[i]);
    return described;
  },
};

// 这些缺陷改的是物理参数，要等刚体建出来以后才能改
const AFTER_BUILD = {
  friction(world, { target, value }) {
    const entry = world.registry.find(e => e.id === target);
    for (const h of entry.colliderHandles) world.physics.world.getCollider(h).setFriction(value);
  },
};

/** 带缺陷的候选场景，接口和 loadCandidate 的返回值一样，可以直接交给 runChecklist / runSequence。 */
export function withFaults(candidate, faults) {
  return {
    materials: candidate.materials,
    module: {
      environment: candidate.module.environment,
      describe(T, ctx) {
        let described = candidate.module.describe(T, ctx);
        for (const d of described) meshesOf(d.object3D).forEach((m, i) => { m.userData.track = `${d.id}#${i}`; });
        for (const f of faults) if (OPERATORS[f.op]) described = OPERATORS[f.op](described, f);
        return described;
      },
    },
  };
}

export function buildWorld(candidate, faults = []) {
  const world = makeWorldFrom(buildBenchScene(withFaults(candidate, faults).module, makeContext({ materials: candidate.materials, mode: 'flat' })));
  for (const f of faults) if (AFTER_BUILD[f.op]) AFTER_BUILD[f.op](world, f);
  world.labels = new Map(world.registry.map(e => [e.id, { id: e.id }]));   // perform() 按标签找物体，这里标签就是 id
  world.tracks = new Map();
  world.scene.traverse(n => { if (n.isMesh && n.userData.track) world.tracks.set(n.userData.track, n); });
  return world;
}

/** 把所有能动的物体交给物理，落稳。现实里没有「焊死」这回事，要拿来当现实的世界都先过这一步。 */
export function settle(world, frames = 150) {
  for (const e of world.registry.filter(e => e.kind === 'object')) {
    world.physics.makeDynamic(e);
    e.dynamic = true; e.simulated = true;
  }
  world.step(frames);
}

export function trackPositions(world) {
  world.scene.updateMatrixWorld(true);
  const out = {};
  for (const [key, mesh] of world.tracks) out[key] = mesh.getWorldPosition(new THREE.Vector3()).toArray();
  return out;
}

export function fmt(f) {
  const { op, target, ...rest } = f;
  const extra = Object.entries(rest).map(([k, v]) => `${k}=${JSON.stringify(v)}`).join(',');
  return `${op}(${target}${extra ? ';' + extra : ''})`;
}
