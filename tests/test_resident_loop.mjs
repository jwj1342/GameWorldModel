// 居民闭环的管线：两个假的智能体照着剧本回答，循环要走出该有的五种结局，代码和现场都要接得上。
// 用冒烟场景，不调任何模型。运行: node --test tests/test_resident_loop.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { initRapier } from '../kernel/physics.js';
import { look } from '../harness/expectation.mjs';
import { runLoop } from '../harness/resident_loop.mjs';

await initRapier();
const said = (reply) => ({ reply, text: JSON.stringify(reply), usage: { cost: 0.01 } });
// 居民：沙发该推得动（代码里写成了固定的）；杯子端到旁边还在桌上；桌子用一下该记下来（代码里没有状态）；
// 墙该推得动（预期本身是错的）；最后一条指了一样不存在的东西。
const script = [
  { intent: 'a sofa can be pushed', action: { kind: 'push', target: 'sofa', by: [0.3, 0] }, check: 'return after.things.sofa.centre[0] - before.things.sofa.centre[0] > 0.2;' },
  { intent: 'a mug carried along the table stays on it', action: { kind: 'carry', target: 'mug', by: [0.3, 0] }, check: "return after.things.mug.on === 'table' && Math.abs(after.things.mug.centre[0] - before.things.mug.centre[0] - 0.3) < 0.05;" },
  { intent: 'using the table marks it used', action: { kind: 'use', target: 'table' }, check: 'return after.state.table?.used === true;' },
  { intent: 'the wall slides away', action: { kind: 'push', target: 'wall', by: [0, 0.3] }, check: 'return Math.abs(after.things.wall.centre[2] - before.things.wall.centre[2]) > 0.2;' },
  { intent: 'a ghost can be carried', action: { kind: 'carry', target: 'ghost', by: [0.2, 0] }, check: 'return true;' },
];
const histories = [];
const resident = async ({ history }) => { histories.push(history.map(h => h.outcome)); return said(script[history.length]); };
// 造物者：沙发那一条第一次给一个对不上的改动，被打回后再给对的；桌子那一条加状态和 use；别的都拒绝。
const creator = async ({ report, said: earlier }) => {
  if (report.includes('`sofa`')) {
    return earlier.length === 0
      ? said({ decision: 'edit', edits: [{ find: 'no such text', replace: '' }] })
      : said({ decision: 'edit', edits: [{ find: "id: 'sofa', kind: 'static'", replace: "id: 'sofa', kind: 'movable', mass_kg: 30" }], notes: 'the sofa is furniture, not structure' });
  }
  if (report.includes('`table`')) {
    return said({ decision: 'edit', edits: [{ find: 'export function environment(THREE) {', replace: "export function initialState() { return { table: { used: false } }; }\nexport function use(id, state) { if (id === 'table') state.table.used = true; }\nexport function environment(THREE) {" }] });
  }
  return said({ decision: 'decline', reason: 'walls do not move' });
};
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'resident-loop-'));
const done = await runLoop({ cand: 'examples/bench_smoke', out, rounds: 5, resident, creator });
const records = fs.readFileSync(path.join(out, 'rounds.jsonl'), 'utf8').trim().split('\n').map(line => JSON.parse(line));

test('五轮走出五种结局', () => {
  assert.deepEqual(records.map(r => r.outcome), ['fixed', 'held', 'fixed', 'declined', 'invalid']);
});

test('没过的改动被打回并说明原因，过了的那一份成为新代码', () => {
  assert.equal(records[0].creator.length, 2);
  assert.match(records[0].creator[0].failure, /occurs 0 times/);
  assert.equal(records[0].creator[1].failure, null);
  assert.deepEqual(records.map(r => r.code_after), ['r001_a2', 'r001_a2', 'r003_a1', 'r003_a1', 'r003_a1']);
  assert.ok(fs.readFileSync(path.join(out, 'code', 'r003_a1', 'scene.js'), 'utf8').includes("kind: 'movable', mass_kg: 30"));
});

test('换过两次代码之后，现场还在：沙发在被推到的地方，杯子在被端到的地方，状态记下了', () => {
  const now = look(done.world);
  assert.ok(Math.abs(now.things.sofa.centre[0] - (-1.5)) < 0.03);
  assert.ok(Math.abs(now.things.mug.centre[0] - 0.5) < 0.03);
  assert.equal(now.things.mug.on, 'table');
  assert.deepEqual(now.state, { table: { used: true } });
});

test('居民每一轮看得到前面各轮的结局，花费累加', () => {
  assert.deepEqual(histories[4], ['fixed', 'held', 'fixed', 'declined']);
  assert.equal(records[3].why, 'walls do not move');
  assert.ok(Math.abs(done.cost - 0.09) < 1e-9);
});

test('每次修改都记下它本身把世界改成了什么样，轮末的现场也留着', () => {
  assert.deepEqual(records[0].creator[1].reload, { carried: '6/6', shifted: [] });
  assert.deepEqual(records[2].creator[0].reload.shifted, [{ id: 'state', change: 'state', from: {}, to: { table: { used: false } } }]);
  assert.ok(records.every(r => r.listing.things.sofa && r.after.bodies.sofa));
});

// 事后的三样量法在这次运行上都走得通
import { spawnSync } from 'node:child_process';
const post = (script) => spawnSync('node', [`harness/${script}`, '--run', out], { encoding: 'utf8' });
const ran = ['expectation_history.mjs', 'world_changes.mjs', 'loop_trajectory.mjs'].map(post);

test('历史：每条预期在它立住时的代码上重做都成立；起点的代码只满足三条里的一条', () => {
  assert.deepEqual(ran.map(r => r.status), [0, 0, 0], ran.map(r => r.stderr).join('\n'));
  const history = JSON.parse(fs.readFileSync(path.join(out, 'history.json'), 'utf8'));
  assert.deepEqual(history.self_check, { replayed_on_own_code: 3, holds: 3 });
  assert.deepEqual(history.matrix, [['fails', 'holds', 'fails'], ['holds', 'holds', 'fails'], ['holds', 'holds', 'holds']]);
  assert.deepEqual(history.codes.map(c => [c.established_before, c.still_hold]), [[0, 0], [1, 1], [3, 3]]);
});

test('改了什么：沙发那次只碰了居民提到的沙发，桌子那次只加了状态和 use', () => {
  const changes = JSON.parse(fs.readFileSync(path.join(out, 'changes.json'), 'utf8'));
  assert.deepEqual(changes.map(c => c.round), [1, 3]);
  assert.deepEqual(changes[0].on_target, [{ id: 'sofa', what: ['kind', 'mass'] }]);
  assert.deepEqual(changes[0].off_target, []);
  assert.deepEqual([changes[1].on_target, changes[1].state_keys_added, changes[1].use_added], [[], ['table'], true]);
  assert.match(fs.readFileSync(path.join(out, 'trajectory.md'), 'utf8'), /## 第 1 轮：造物者改完后成立/);
});
