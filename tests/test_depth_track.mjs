// 深度图配准：现实里一个物体挪了、转了、倒了，副本对着现实那张深度图应该跟过去，没动的东西不该被带着动。
// 运行: node --test tests/test_depth_track.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { initRapier } from '../kernel/physics.js';
import { applyEdit, partPoses } from '../kernel/live_edit.js';
import { loadCandidate } from '../harness/bench_interact.mjs';
import { openWorld } from '../harness/world_sync.mjs';
import { depthCamera, depthImage, trackTo } from '../harness/depth_track.mjs';

await initRapier();
const candidate = await loadCandidate('examples/bench_smoke');
const camera = depthCamera(new THREE.Vector3(1.5, 2.4, 2.5), new THREE.Vector3(0, 0.5, 0));

for (const [what, shift, turn] of [['平移', [0.06, -0.04], 0], ['转动', [0, 0], 0.12], ['平移加转动', [0.05, 0.03], -0.1]]) {
  test(`桌子被挪开（${what}）之后，对着原来的深度图能回到原位`, () => {
    const reference = openWorld(candidate), world = openWorld(candidate);
    const real = depthImage(reference, camera);
    const table = world.registry.find(e => e.id === 'table'), home = table.group.position.clone(), facing = table.group.quaternion.clone();
    const quat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn).multiply(facing);
    applyEdit(world, { op: 'set_pose', target: 'table', pos: [home.x + shift[0], home.y, home.z + shift[1]], quat: quat.toArray() });
    trackTo(world, real, camera);
    const off = table.group.position.distanceTo(home), angle = THREE.MathUtils.radToDeg(table.group.quaternion.angleTo(facing));
    assert.ok(off < 0.015 && angle < 1.5, `还差 ${(off * 100).toFixed(1)} 厘米、${angle.toFixed(1)} 度`);
  });
}

// 桌上的杯子在现实里挪了位置：杯子要跟过去，桌子不能跟着动。桌面被杯子挡住的那一块变了地方，
// 第一版把这当成桌子挪了（一条流里地毯被挪了三百多次）。30 厘米那一档杯子前后的像素完全不重叠。
for (const shift of [0.05, 0.3]) {
  test(`桌上的杯子挪了 ${shift * 100} 厘米：杯子跟过去，桌子不动`, () => {
    const reference = openWorld(candidate), world = openWorld(candidate);
    const there = reference.registry.find(e => e.id === 'mug').group;
    applyEdit(reference, { op: 'set_pose', target: 'mug', pos: [there.position.x - shift, there.position.y, there.position.z], quat: there.quaternion.toArray() });
    const table = world.registry.find(e => e.id === 'table').group, home = table.position.clone(), mug = world.registry.find(e => e.id === 'mug').group;
    trackTo(world, depthImage(reference, camera), camera);
    const off = mug.position.distanceTo(there.position);
    assert.ok(off < 0.015, `杯子还差 ${(off * 100).toFixed(1)} 厘米`);
    assert.equal(table.position.distanceTo(home), 0);
  });
}

// 只解水平平移和绕竖直轴转角的那一版，东西一倒就永远对不上，还会被反复搬来搬去。现在解完整的位姿，对不上时试几个倒下的起点。
test('桌子在现实里倒了：副本里的桌子跟着倒下去，每个部件都对上', () => {
  const reference = openWorld(candidate), world = openWorld(candidate);
  const there = reference.registry.find(e => e.id === 'table').group;
  const lying = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), THREE.MathUtils.degToRad(80)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.2)).multiply(there.quaternion);
  applyEdit(reference, { op: 'set_pose', target: 'table', pos: [there.position.x + 0.1, 0.5, there.position.z], quat: lying.toArray() });      // 0.5 米高：没有哪一块在地板下面
  trackTo(world, depthImage(reference, camera), camera);
  // 桌子转半圈和原来一模一样，深度图分不出来，所以不要求对号入座：现实里每个部件的位置上，副本里都得有一个部件
  const real = partPoses(reference), mine = partPoses(world), names = Object.keys(real).filter(n => n.startsWith('table#'));
  for (const name of names) {
    const off = Math.min(...names.map(other => new THREE.Vector3(...real[name].pos).distanceTo(new THREE.Vector3(...mine[other].pos))));
    assert.ok(off < 0.02, `${name} 的位置上最近的部件还差 ${(off * 100).toFixed(1)} 厘米`);
  }
});

test('杯子被端到了沙发上：副本里的杯子跟过去，高度也对', () => {
  const reference = openWorld(candidate), world = openWorld(candidate);
  const there = reference.registry.find(e => e.id === 'mug').group;
  applyEdit(reference, { op: 'set_pose', target: 'mug', pos: [-1.8, 0.85, -1.2], quat: there.quaternion.toArray() });
  trackTo(world, depthImage(reference, camera), camera);
  const off = world.registry.find(e => e.id === 'mug').group.position.distanceTo(there.position);
  assert.ok(off < 0.015, `杯子还差 ${(off * 100).toFixed(1)} 厘米`);
});

// 留出集上炸过的那一种：副本里一只拖鞋被碰得立了起来，现实里它没动。第一版把它摆进地板里 4 厘米也算对上了，物理把它弹飞。
test('副本里一块薄板立起来了，现实里它平躺在地上：副本把它放平，不摆进地板里', () => {
  const reference = openWorld(candidate), world = openWorld(candidate);
  for (const w of [reference, world]) applyEdit(w, { op: 'add', id: 'slab', extent: [0.25, 0.05, 0.1], pos: [0.9, 0.025, 1.0] });
  const upright = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
  applyEdit(world, { op: 'set_pose', target: 'slab', pos: [0.82, 0.05, 1.0], quat: upright.toArray() });
  trackTo(world, depthImage(reference, camera), camera);
  const slab = world.registry.find(e => e.id === 'slab').group.position;
  const off = slab.distanceTo(new THREE.Vector3(0.9, 0.025, 1.0));
  assert.ok(off < 0.015, `薄板还差 ${(off * 100).toFixed(1)} 厘米，高度 ${(slab.y * 100).toFixed(1)} 厘米`);
});

// 观测里没有分割、只有深度：谁是谁靠副本自己的预期。
const unlabelled = (world) => ({ ...depthImage(world, camera), id: null });

test('没有分割：桌子挪了 6 厘米又转了一点，副本跟过去', () => {
  const reference = openWorld(candidate), world = openWorld(candidate);
  const there = reference.registry.find(e => e.id === 'table').group;
  const turned = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.1).multiply(there.quaternion);
  applyEdit(reference, { op: 'set_pose', target: 'table', pos: [there.position.x + 0.05, there.position.y, there.position.z + 0.03], quat: turned.toArray() });
  trackTo(world, unlabelled(reference), camera);
  const table = world.registry.find(e => e.id === 'table').group;
  const off = table.position.distanceTo(there.position), angle = THREE.MathUtils.radToDeg(table.quaternion.angleTo(there.quaternion));
  assert.ok(off < 0.015 && angle < 1.5, `还差 ${(off * 100).toFixed(1)} 厘米、${angle.toFixed(1)} 度`);
});

for (const shift of [0.05, 0.3]) {
  test(`没有分割：桌上的杯子挪了 ${shift * 100} 厘米，杯子跟过去，桌子不动`, () => {
    const reference = openWorld(candidate), world = openWorld(candidate);
    const there = reference.registry.find(e => e.id === 'mug').group;
    applyEdit(reference, { op: 'set_pose', target: 'mug', pos: [there.position.x - shift, there.position.y, there.position.z], quat: there.quaternion.toArray() });
    const table = world.registry.find(e => e.id === 'table').group, home = table.position.clone(), mug = world.registry.find(e => e.id === 'mug').group;
    trackTo(world, unlabelled(reference), camera);
    const off = mug.position.distanceTo(there.position);
    assert.ok(off < 0.015, `杯子还差 ${(off * 100).toFixed(1)} 厘米`);
    assert.equal(table.position.distanceTo(home), 0);
  });
}

test('没有分割：什么都没动的时候，副本一样东西都不改', () => {
  const reference = openWorld(candidate), world = openWorld(candidate);
  const { edits } = trackTo(world, unlabelled(reference), camera);
  assert.equal(edits.length, 0);
});
