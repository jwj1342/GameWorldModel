// 同步循环：现实和代码差一处结构时，循环要能把它找回来，而且改完以后预测得更准。
// 用冒烟场景，现实里沙发其实推得动、杯子其实粘在桌上。
// 运行: node --test tests/test_world_sync.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { initRapier } from '../kernel/physics.js';
import { applyEdit, partPoses, structureOf } from '../kernel/live_edit.js';
import { loadCandidate } from '../harness/bench_interact.mjs';
import * as THREE from 'three';
import { compare, openWorld, recordReality, replay, runSync, splitsSeen, surfaceCentroids } from '../harness/world_sync.mjs';

await initRapier();
const candidate = await loadCandidate('examples/bench_smoke');
const scenario = {
  hidden: [{ op: 'to_movable', target: 'sofa' }, { op: 'merge', target: 'mug', into: 'table' }],
  interventions: [{ before_step: 2, target: 'floating_box', by: [0.3, 0, 0] }],
  changes: [],
  plan: [{ kind: 'push', part: 'sofa#0', by: [0.3, 0] }, { kind: 'carry', part: 'mug#0', by: [0, 0.4] }, { kind: 'push', part: 'floating_box#0', by: [0, 0.2] }],
  heldout: [{ kind: 'push', part: 'sofa#0', by: [0, 0.3] }, { kind: 'carry', part: 'mug#0', by: [0.4, 0] }],
};
const recording = recordReality(candidate, scenario);
const twin = runSync(candidate, recording, { repair: false });
const fixed = runSync(candidate, recording, { repair: true });
const learned = (run) => run.timeline.filter(i => i.edit && i.edit.op !== 'set_pose').map(i => `${i.edit.op}(${i.edit.target})`);
const heldout = (run) => run.log.filter(r => r.phase === 'heldout').reduce((s, r) => s + r.predicted_error_cm, 0);

test('两处结构差别都找回来，刚体划分和现实一致', () => {
  assert.deepEqual(learned(fixed), ['to_movable(sofa)', 'merge(mug)']);
  assert.deepEqual(structureOf(fixed.world), recording.structure);
});

test('只对齐位姿的对照不改结构，留出动作上预测得更差', () => {
  assert.deepEqual(learned(twin), []);
  assert.ok(heldout(fixed) < heldout(twin) / 2, `修补 ${heldout(fixed)}，只对齐位姿 ${heldout(twin)}`);
});

test('没人动手时被挪开的东西只对齐位姿', () => {
  const step = fixed.log.find(r => r.step === 2);
  assert.deepEqual(step.drift.map(c => `${c.op}(${c.target})`), ['set_pose(floating_box)']);
  assert.deepEqual(step.changes.filter(c => c.layer && c.layer !== 'state'), []);
});

test('只凭场景代码和时间线能把世界原样重放出来', () => {
  assert.ok(compare(replay(candidate, fixed.timeline), partPoses(fixed.world)).max_m < 1e-9);
});

// 结构在使用中悄悄变了：第 1 个动作之前杯子被粘到桌上，没人告诉世界。之后端杯子，现实里桌子跟着走。
const stream = {
  hidden: [], interventions: [],
  changes: [{ before_step: 1, edit: { op: 'merge', target: 'mug', into: 'table' } }],
  plan: [{ kind: 'push', part: 'floating_box#0', by: [0, 0.2] }, { kind: 'carry', part: 'mug#0', by: [0, 0.4] }],
  heldout: [],
};
const streamRecording = recordReality(candidate, stream);
const rightAt = (mode, k) => runSync(candidate, streamRecording, mode).log.find(r => r.step === k).right;

test('中途悄悄变了结构：从不更新的世界在碰到它的那个事件上预测错，被告知真相的世界预测对', () => {
  assert.equal(rightAt({ repair: false, sync: false }, 0), true);
  assert.equal(rightAt({ repair: false, sync: false }, 1), false);
  assert.equal(rightAt({ repair: false, parts: true, truth: { hidden: stream.hidden, changes: stream.changes } }, 1), true);
});

test('观测里两个部件一起转开了一点：两个都拆出去，不把挪得少的那个留在原来的刚体里', () => {
  const world = openWorld(candidate);
  const observed = partPoses(world);
  // 桌子的两条腿绕着其中一条旁边 3 厘米的竖轴转 0.1 弧度：近的那条只挪 3 毫米，远的那条挪 6 厘米
  const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.1);
  const pivot = new THREE.Vector3(...observed['table#1'].pos).add(new THREE.Vector3(0.03, 0, 0));
  for (const name of ['table#1', 'table#3']) {
    const pos = new THREE.Vector3(...observed[name].pos).sub(pivot).applyQuaternion(turn).add(pivot);
    observed[name] = { pos: pos.toArray(), quat: turn.clone().multiply(new THREE.Quaternion(...observed[name].quat)).toArray() };
  }
  assert.deepEqual(splitsSeen(world, observed).map(edit => edit.parts), [['table#1', 'table#3']]);
});

test('三条不用物理的规则：知道沙发能动就预测它被推走，不知道就预测它不动', () => {
  const who = (mode) => runSync(candidate, recording, { repair: false, parts: true, rules: true, ...mode }).log.find(r => r.step === 0).who;
  assert.equal(who({ truth: { hidden: scenario.hidden, changes: [] } }), true);
  assert.equal(who({}), false);
});

test('按「谁动了」找原因、解释掉事件才收下：两处结构差别照样找回来', () => {
  const run = runSync(candidate, recording, { repair: true, rule: 'who', accept: 'resolves' });
  assert.deepEqual(learned(run), ['to_movable(sofa)', 'merge(mug)']);
});

test('规则推结构：只看被动手的物体和看每一个物体，两处结构差别都找回来', () => {
  for (const infer of ['acted', 'all']) {
    const run = runSync(candidate, recording, { repair: false, parts: true, infer });
    assert.deepEqual(learned(run), ['to_movable(sofa)', 'merge(mug)'], infer);
  }
});

// 现实里中途多了一样场景代码里没有的东西，之后有人去推它。
const arrival = {
  hidden: [], interventions: [],
  changes: [{ before_step: 1, edit: { op: 'add', id: 'arrival_1', extent: [0.3, 0.3, 0.3], pos: [1.0, 0.155, -1.5], quat: [0, 0, 0, 1] } }],
  plan: [{ kind: 'push', part: 'floating_box#0', by: [0, 0.2] }, { kind: 'push', part: 'arrival_1#0', by: [0.3, 0] }],
  heldout: [],
};
const arrivalRecording = recordReality(candidate, arrival);
const whoAt = (mode, k) => runSync(candidate, arrivalRecording, mode).log.find(r => r.step === k).who;

test('多了一样新东西：不知道它的世界预测错，被告知的和自己补一个盒子的世界预测对', () => {
  assert.equal(whoAt({ repair: false, parts: true }, 1), false);
  assert.equal(whoAt({ repair: false, parts: true, truth: { hidden: [], changes: arrival.changes } }, 1), true);
  assert.equal(whoAt({ repair: false, parts: true, appear: true }, 1), true);
});

test('杯子一直看不见：循环照常走，沙发那一处照样找回来，杯子那一处推不出来', () => {
  const without = (poses) => Object.fromEntries(Object.entries(poses).filter(([name]) => name !== 'mug#0'));
  const seen = { ...recording, initial: without(recording.initial), steps: recording.steps.map(step => ({ ...step, before: without(step.before), after: without(step.after) })) };
  const run = runSync(candidate, recording, { repair: false, parts: true, infer: 'acted', seen });
  assert.deepEqual(learned(run), ['to_movable(sofa)']);
});

test('朝相机那一面的平均位置：物体平移多少，它就跟着平移多少', () => {
  const world = openWorld(candidate), eye = new THREE.Vector3(0.5, 2.4, 2.5);
  const entry = world.registry.find(e => e.id === 'floating_box');
  const before = surfaceCentroids(world, eye).floating_box;
  const p = entry.group.position;
  applyEdit(world, { op: 'set_pose', target: 'floating_box', pos: [p.x + 0.2, p.y, p.z], quat: entry.group.quaternion.toArray() });
  const after = surfaceCentroids(world, eye).floating_box;
  assert.ok(Math.abs(after[0] - before[0] - 0.2) < 0.03 && Math.abs(after[2] - before[2]) < 0.03, `${before} -> ${after}`);
});
