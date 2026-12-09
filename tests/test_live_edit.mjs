// 运行中改结构：改到的部件位姿要接上，没改到的物体要原样往下走。
// 运行: node --test tests/test_live_edit.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { initRapier } from '../kernel/physics.js';
import { buildBenchScene, makeContext } from '../kernel/bench_scene.js';
import { applyEdit, indexParts, partPoses, structureOf } from '../kernel/live_edit.js';
import { canGrab } from '../kernel/manipulate.js';
import { makeWorldFrom } from '../harness/interaction_probe.mjs';

await initRapier();

// 地面；一张桌子，桌身和一只碗写成了一个刚体；桌上一只杯子；墙上一块悬空的固定搁板；高处一个一直在下落的见证者
const module = {
  describe(T) {
    const box = (size, at) => { const m = new T.Mesh(new T.BoxGeometry(...size), new T.MeshStandardMaterial()); m.position.set(...at); return m; };
    const thing = (id, kind, at, meshes) => { const g = new T.Group(); g.position.set(...at); meshes.forEach(m => g.add(m)); return { id, kind, object3D: g }; };
    return [
      thing('floor', 'static', [0, -0.1, 0], [box([8, 0.2, 8], [0, 0, 0])]),
      thing('table', 'movable', [0, 0.25, 0], [box([1, 0.5, 0.6], [0, 0, 0]), box([0.2, 0.1, 0.2], [0.2, 0.3, 0])]),
      thing('cup', 'movable', [-0.3, 0.56, 0], [box([0.12, 0.12, 0.12], [0, 0, 0])]),
      thing('shelf', 'static', [3, 1.5, 0], [box([0.6, 0.05, 0.3], [0, 0, 0])]),
      thing('witness', 'movable', [-3, 60, 0], [box([0.2, 0.2, 0.2], [0, 0, 0])]),
    ];
  },
};

function open() {
  const world = indexParts(makeWorldFrom(buildBenchScene(module, makeContext())));
  for (const e of world.registry.filter(e => e.kind === 'object')) { world.physics.makeDynamic(e); e.dynamic = true; e.simulated = true; }
  world.step(60);
  return world;
}
const at = (world, part) => new THREE.Vector3(...partPoses(world)[part].pos);
const entry = (world, id) => world.registry.find(e => e.id === id);

test('拆分：部件位姿不跳，拆出来的是独立刚体，见证者的下落不受影响', () => {
  const world = open(), control = open();
  const before = at(world, 'table#1');
  applyEdit(world, { op: 'split', target: 'table', parts: ['table#1'], id: 'bowl' });
  assert.ok(at(world, 'table#1').distanceTo(before) < 1e-6);
  assert.deepEqual(structureOf(world).map(b => b.parts), [['cup#0'], ['floor#0'], ['shelf#0'], ['table#0'], ['table#1'], ['witness#0']]);
  world.step(30); control.step(30);
  assert.ok(Math.abs(at(world, 'witness#0').y - at(control, 'witness#0').y) < 1e-6, '见证者被打断了');
  assert.ok(at(world, 'table#1').distanceTo(before) < 0.005, '拆出来的碗应当还稳稳放在桌上');
  // 只推碗，桌子不该跟着走
  const table = at(world, 'table#0');
  entry(world, 'bowl').body.setLinvel({ x: 0, y: 0, z: 1.5 }, true);
  world.step(30);
  assert.ok(at(world, 'table#1').distanceTo(before) > 0.1);
  assert.ok(at(world, 'table#0').distanceTo(table) < 0.01);
});

test('合并：并进去之后和新刚体一起走，相对位置不变', () => {
  const world = open();
  const offset = at(world, 'cup#0').sub(at(world, 'table#0'));
  applyEdit(world, { op: 'merge', target: 'cup', into: 'table' });
  assert.equal(entry(world, 'cup'), undefined);
  assert.equal(world.parts.get('cup#0').id, 'table');
  entry(world, 'table').body.setLinvel({ x: 2, y: 0, z: 0 }, true);
  world.step(40);
  assert.ok(at(world, 'table#0').x > 0.05, '桌子应当被推动了');
  assert.ok(at(world, 'cup#0').sub(at(world, 'table#0')).distanceTo(offset) < 1e-3);
});

test('固定和能动互换', () => {
  const world = open();
  applyEdit(world, { op: 'to_static', target: 'cup' });
  assert.equal(canGrab(entry(world, 'cup')), false);
  const shelf = at(world, 'shelf#0').y;
  applyEdit(world, { op: 'to_movable', target: 'shelf' });
  world.step(60);
  assert.ok(shelf - at(world, 'shelf#0').y > 0.5, '悬空的搁板变成能动的以后应当掉下去');
  assert.equal(canGrab(entry(world, 'shelf')), true);
});

test('拆了再并回去，结构回到原样', () => {
  const world = open();
  const original = structureOf(world);
  applyEdit(world, { op: 'split', target: 'table', parts: ['table#1'], id: 'bowl' });
  applyEdit(world, { op: 'merge', target: 'bowl', into: 'table' });
  assert.deepEqual(structureOf(world), original);
});

test('多了一样新东西：成为一个新刚体，落在地面上，别的物体不受影响', () => {
  const world = open();
  const witness = at(world, 'witness#0').y;
  applyEdit(world, { op: 'add', id: 'parcel', extent: [0.3, 0.2, 0.3], pos: [2, 0.4, 2] });
  assert.equal(world.parts.get('parcel#0'), entry(world, 'parcel'));
  world.step(90);
  assert.ok(Math.abs(at(world, 'parcel#0').y - 0.1) < 0.01, `盒子中心高度 ${at(world, 'parcel#0').y}`);
  assert.ok(at(world, 'witness#0').y < witness);
});
