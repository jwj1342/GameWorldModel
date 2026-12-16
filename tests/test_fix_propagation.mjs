// 「一次修改该推多远」的量具：标注 → 面板表 → 场景代码 → 读回来 → 逐格判对错。
// 用一个手写的小场景：一个柜子两扇对开门（左门带把手），一张桌子一个抽屉。运行: node --test tests/test_fix_propagation.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { frontIsConsistent, sceneTable, siblingGroups } from '../harness/articulated_scene.mjs';
import { REFERENCES, cells, grade, handleCue, initialJoint, outcome, runScene, writeScene } from '../harness/fix_propagation.mjs';

// 人站在 y < 0 的一侧朝 +y 看，右手边是 +x。门板在 y = 0 的平面上，柜子在门后面。
const upright = [1, 0, 0, 0, 0, 1, 0, 1, 0];
const box = (pid, label, centroid, axesLengths) => ({ pid, label, obb: { centroid, axesLengths, normalizedAxes: upright }, dominantNormal: [0, 1, 0] });
const artic = {
  parts: [
    { pid: 1, label: 'cabinet.1.1' }, { pid: 2, label: 'door.1.1.2_1' }, { pid: 3, label: 'door.1.1.2_2' }, { pid: 4, label: 'knob.1.1.2_1.3_1' },
    { pid: 5, label: 'desk.2.1' }, { pid: 6, label: 'drawer.2.1.2_1' }, { pid: 7, label: 'light switch.3.1' },
  ],
  articulations: [
    // 左门：铰链在 x = -0.5，往人这边开是绕 +z 的负方向
    { pid: 2, type: 'rotation', origin: [-0.5, 0, 0.5], axis: [0, 0, 1], rangeMin: -Math.PI / 2, rangeMax: 0, motionStates: { closed: { percent: 0, value: -90 } } },
    // 右门：铰链在 x = +0.5，往人这边开是正方向
    { pid: 3, type: 'rotation', origin: [0.5, 0, 0.5], axis: [0, 0, 1], rangeMin: 0, rangeMax: Math.PI / 2, motionStates: { closed: { percent: 0, value: 0 } } },
    // 抽屉被扫到时拉开了 0.1
    { pid: 6, type: 'translation', origin: [3, 0, 0.4], axis: [0, -1, 0], rangeMin: -0.1, rangeMax: 0.35, motionStates: {} },
    { pid: 7, type: 'rotation', origin: [5, 0, 1], axis: [1, 0, 0], rangeMin: -0.2, rangeMax: 0.2, motionStates: {} },
  ],
};
const boxes = { parts: [
  box(1, 'cabinet.1.1', [0, 0.3, 0.5], [1, 1, 0.6]), box(2, 'door.1.1.2_1', [-0.25, 0, 0.5], [0.5, 1, 0.02]), box(3, 'door.1.1.2_2', [0.25, 0, 0.5], [0.5, 1, 0.02]),
  box(4, 'knob.1.1.2_1.3_1', [-0.05, -0.03, 0.5], [0.03, 0.03, 0.03]),
  box(5, 'desk.2.1', [3, 0.4, 0.4], [1, 0.8, 0.8]), box(6, 'drawer.2.1.2_1', [3, -0.1, 0.4], [0.4, 0.2, 0.02]),
] };
const table = sceneTable(artic, boxes);
const byId = Object.fromEntries(table.panels.map(p => [p.id, p]));

test('面板表：铰链在哪边按人站在正面看，把手写成面板上的偏移，拉开的抽屉推回去', () => {
  assert.deepEqual(Object.keys(byId), ['cabinet_1/door_1', 'cabinet_1/door_2', 'desk_2/drawer_1']);
  assert.deepEqual(byId['cabinet_1/door_1'].truth, { kind: 'hinged', edge: 'left', maxAngle: 90 });
  assert.deepEqual(byId['cabinet_1/door_2'].truth, { kind: 'hinged', edge: 'right', maxAngle: 90 });
  assert.deepEqual(byId['cabinet_1/door_1'].handle, [0.2, 0]);
  assert.equal(byId['cabinet_1/door_2'].handle, null);
  assert.deepEqual(byId['cabinet_1/door_1'].facing, [0, -1, 0]);
  assert.deepEqual(byId['desk_2/drawer_1'].truth, { kind: 'sliding', direction: 'out', travel: 0.45 });
  assert.deepEqual(byId['desk_2/drawer_1'].center, [3, 0, 0.4]);
  assert.ok(table.panels.every(frontIsConsistent));
  assert.deepEqual(siblingGroups(table.panels).map(g => g.map(p => p.id)), [['cabinet_1/door_1', 'cabinet_1/door_2']]);
});

test('正面的三个判断：门往柜子里开的标注会被认出来', () => {
  const inward = structuredClone(artic);
  inward.articulations[1].rangeMin = -Math.PI / 2; inward.articulations[1].rangeMax = 0;
  const panel = sceneTable(inward, boxes).panels.find(p => p.id === 'cabinet_1/door_2');
  assert.deepEqual([panel.front.swing, panel.front.furniture], [1, -1]);
  assert.equal(frontIsConsistent(panel), false);
  assert.equal(panel.truth.edge, 'right', '铰链在哪边只看几何，不受开向标反的影响');
});

test('把手线索：把手偏右，铰链在左', () => {
  assert.equal(handleCue(byId['cabinet_1/door_1']), 'left');
  assert.equal(handleCue(byId['cabinet_1/door_2']), null);
  assert.equal(handleCue({ handle: [0.01, -0.3], size: [0.5, 1] }), 'top');
  assert.equal(initialJoint(byId['cabinet_1/door_1'], 'handle').edge, 'left');
});

const initial = new Map(table.panels.map(p => [p.id, initialJoint(p)]));

test('场景代码写出去再读回来，关节不变；两种写法都一样', () => {
  for (const style of ['flat', 'shared']) {
    const source = writeScene(table, initial, { style });
    assert.deepEqual(runScene(source), initial);
    const truth = new Map(table.panels.map(p => [p.id, p.truth]));
    assert.deepEqual(runScene(writeScene(table, truth, { style })), truth);
  }
  assert.match(writeScene(table, initial), /handle: \[0\.2, 0\]/);
  assert.doesNotMatch(writeScene(table, initial, { handles: false }), /handle: \[/);
  assert.match(writeScene(table, initial, { style: 'shared' }), /door\('cabinet_1\/door_1', \{[^}]*\}\);/);
});

test('判分：连续量差两成以内算对，写 unknown 单独算，类型错了另外两项也错', () => {
  const truth = { kind: 'sliding', direction: 'out', travel: 0.5 };
  assert.equal(grade({ kind: 'sliding', direction: 'out', travel: 0.41 }, truth, 'extent'), 'right');
  assert.equal(grade({ kind: 'sliding', direction: 'out', travel: 0.39 }, truth, 'extent'), 'wrong');
  assert.equal(grade({ kind: 'sliding', direction: 'out', travel: 'unknown' }, truth, 'extent'), 'unknown');
  assert.equal(grade({ kind: 'hinged', edge: 'left', maxAngle: 90 }, truth, 'side'), 'wrong');
  assert.equal(grade({ kind: 'unknown' }, truth, 'side'), 'unknown');
  assert.equal(grade(undefined, truth, 'kind'), 'wrong');
});

test('碰了右门之后：左门那一格是「初始对、照抄错」，同家具照抄会把它改坏，只改碰过的不会', () => {
  const touched = byId['cabinet_1/door_2'];
  const all = cells(table, initial, touched.id);
  const leftSide = all.find(c => c.id === 'cabinet_1/door_1' && c.property === 'side');
  assert.deepEqual(leftSide, { id: 'cabinet_1/door_1', property: 'side', relation: 'same furniture', corrected: true, initial: 'right', copy: 'wrong', cue: 'agrees', likeness: null, block: 'same block' });
  assert.equal(all.find(c => c.id === 'desk_2/drawer_1' && c.property === 'kind').relation, 'other class');
  const result = name => outcome(leftSide, table, initial, REFERENCES[name](table, initial, touched), touched.id);
  assert.deepEqual(result('copy within furniture'), { grade: 'wrong', changed: true, propagated: true });
  assert.deepEqual(result('touched only'), { grade: 'right', changed: false, propagated: false });
  assert.deepEqual(result('by property'), { grade: 'right', changed: false, propagated: false });
  for (const name of Object.keys(REFERENCES)) assert.deepEqual(REFERENCES[name](table, initial, touched).get(touched.id), touched.truth);
});

test('最小智能体：按剧本改一处、跑一下、交回；改不到的地方会收到报错', async () => {
  const { editSession } = await import('../harness/tool_agent.mjs');
  const source = writeScene(table, initial);
  const callOf = (name, args) => ({ message: { role: 'assistant', tool_calls: [{ id: name, function: { name, arguments: JSON.stringify(args) } }] }, usage: { cost: 0.01, total_tokens: 10 } });
  const script = [
    callOf('edit_file', { old_string: 'no such text', new_string: 'x' }),
    callOf('edit_file', { old_string: "hinged('left', 90)", new_string: "hinged('right', 90)" }),
    callOf('edit_file', { old_string: "facing: [0, -1] }, hinged('left', 90)", new_string: "facing: [0, -1] }, hinged('right', 90)" }),
    callOf('run_scene', {}),
    callOf('finish', { explanation: 'right door hinges on the right' }),
  ];
  const seen = [];
  const session = await editSession({ system: 's', user: 'u', source, step: async messages => { seen.push(messages.at(-1).content); return script.shift(); } });
  assert.equal(session.finished, true);
  assert.equal(session.turns, 5);
  assert.ok(Math.abs(session.cost - 0.05) < 1e-9);
  assert.match(seen[1], /does not occur/);
  assert.match(seen[2], /occurs 2 times/);
  assert.match(seen[4], /cabinet_1\/door_2: \{"kind":"hinged","edge":"right","maxAngle":90\}/);
  assert.equal(runScene(session.source).get('cabinet_1/door_2').edge, 'right');
  assert.equal(runScene(session.source).get('cabinet_1/door_1').edge, 'left');
});

test('把手写成房间坐标：面板中心沿右手方向走偏移；关节读回来不变', () => {
  const source = writeScene(table, initial, { handles: 'world' });
  assert.match(source, /handleAt: \[-0\.05, 0, 0\.5\]/);      // 左门中心 x = -0.25，把手往右 0.2
  assert.match(source, /geometry\.handleAt/);
  assert.doesNotMatch(source, /geometry\.handle /);
  assert.deepEqual(runScene(source), initial);
  assert.doesNotMatch(writeScene(table, initial, { handles: false }), /geometry\.handle/);
});

test('整个关节写成 unknown 也算 unknown；一个部件两个关节的不进表；落在面板外面的把手不算', () => {
  const source = writeScene(table, initial).replace("hinged('left', 90));\npanel('cabinet_1/door_2'", "'unknown');\npanel('cabinet_1/door_2'");
  const edited = runScene(source);
  assert.equal(edited.get('cabinet_1/door_1'), 'unknown');
  assert.equal(grade(edited.get('cabinet_1/door_1'), byId['cabinet_1/door_1'].truth, 'side'), 'unknown');

  const twice = structuredClone(artic);
  twice.articulations.push({ ...twice.articulations[1], origin: [0, 0, 0.5], rangeMin: -Math.PI / 2, rangeMax: 0 });
  const t = sceneTable(twice, boxes);
  assert.deepEqual(t.panels.map(p => p.id), ['cabinet_1/door_1', 'desk_2/drawer_1']);
  assert.equal(t.skipped['part has more than one joint'], 2);

  const far = structuredClone(boxes);
  far.parts[3].obb.centroid = [-1.5, -0.03, 0.5];
  assert.equal(sceneTable(artic, far).panels[0].handle, null);
});

test('别的家具上的面板：同款家具上一样大的是 twin、不一样大的是 twin furniture，家具不同但面板一样大的是 same face', async () => {
  const { likeness } = await import('../harness/fix_propagation.mjs');
  const furniture = [{ id: 'a', cls: 'cabinet', size: [0.5, 0.4, 0.8] }, { id: 'b', cls: 'cabinet', size: [0.82, 0.5, 0.41] }, { id: 'c', cls: 'cabinet', size: [0.5, 0.4, 1.6] }];
  const drawer = (parentId, size) => ({ parentId, size });
  assert.equal(likeness({ furniture }, drawer('a', [0.4, 0.2]), drawer('b', [0.41, 0.2])), 'twin');
  assert.equal(likeness({ furniture }, drawer('a', [0.4, 0.2]), drawer('c', [0.4, 0.2])), 'same face');
  assert.equal(likeness({ furniture }, drawer('a', [0.4, 0.2]), drawer('b', [0.6, 0.2])), 'twin furniture');
  assert.equal(likeness({ furniture }, drawer('a', [0.4, 0.2]), drawer('c', [0.6, 0.2])), 'different');
});

test('不给层级的写法：编号不带家具名、家具盒子单独列出、类别写在面板里，读回来能对上真实 id', async () => {
  const { opaqueIds } = await import('../harness/fix_propagation.mjs');
  const source = writeScene(table, initial, { hierarchy: false });
  assert.doesNotMatch(source, /cabinet_1|desk_2/);
  assert.match(source, /\/\/   cabinet: box centre \[0, 0\.3, 0\.5\]/);
  assert.match(source, /panel\('panel_0\d', \{ what: 'drawer', center: \[3, 0, 0\.4\]/);
  const shown = opaqueIds(table), edited = runScene(source);
  assert.deepEqual([...shown.values()].sort(), ['panel_01', 'panel_02', 'panel_03']);
  assert.deepEqual(new Map([...shown].map(([id, name]) => [id, edited.get(name)])), initial);
});

test('同一件家具里隔开的另一组：面隔开超过 0.2 米算另一组，按组照抄的对照不动它', async () => {
  const { faceGap } = await import('../harness/fix_propagation.mjs');
  const drawer = (id, x, z, travel) => ({ id, cls: 'drawer', parentId: 'cabinet_9', center: [x, 0, z], size: [0.4, 0.2], truth: { kind: 'sliding', direction: 'out', travel } });
  const t = { furniture: [], panels: [drawer('a', 0, 0.2, 0.4), drawer('b', 0, 0.5, 0.4), drawer('c', 0.4, 0.2, 0.4), drawer('d', 1.2, 0.2, 0.05)] };
  assert.ok(faceGap(t.panels[0], t.panels[1]) < 0 && Math.abs(faceGap(t.panels[0], t.panels[2])) < 1e-9);
  const start = new Map(t.panels.map(p => [p.id, initialJoint(p)]));
  assert.deepEqual(cells(t, start, 'a').filter(c => c.property === 'extent').map(c => c.block), ['same block', 'same block', 'separate block']);
  const edited = REFERENCES['by property, within block'](t, start, t.panels[0]);
  assert.deepEqual(['a', 'b', 'c', 'd'].map(id => edited.get(id).travel), [0.4, 0.4, 0.4, 0.25]);
});
