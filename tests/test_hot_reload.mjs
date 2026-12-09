// 场景代码随便改了之后，世界要带着现场接上：东西还在它被挪到的地方，哪怕它在新代码里换了 id。
// 用冒烟场景。运行: node --test tests/test_hot_reload.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { initRapier } from '../kernel/physics.js';
import { loadCandidate } from '../harness/bench_interact.mjs';
import { look, perform } from '../harness/expectation.mjs';
import { openAt, openLive, snapshot } from '../harness/hot_reload.mjs';

await initRapier();
const SMOKE = 'examples/bench_smoke';
const original = fs.readFileSync(path.join(SMOKE, 'scene.js'), 'utf8');
/** 把一份改过的源码写成一个候选目录。 */
async function candidateFrom(source) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hot-reload-'));
  fs.writeFileSync(path.join(dir, 'scene.js'), source);
  for (const f of ['materials.json', 'package.json']) fs.copyFileSync(path.join(SMOKE, f), path.join(dir, f));
  return loadCandidate(dir);
}
const swap = (source, find, replace) => { assert.equal(source.split(find).length, 2, `源码里应当正好有一处 ${find}`); return source.replace(find, replace); };
const near = (a, b, tolerance) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < tolerance;

const world = openLive(await loadCandidate(SMOKE));
perform(world, { kind: 'carry', target: 'mug', by: [0.3, 0] });
perform(world, { kind: 'push', target: 'floating_box', by: [0, 0.4] });
const seen = look(world);
const snap = snapshot(world);

test('动作确实把东西挪开了', () => {
  assert.ok(Math.abs(seen.things.mug.centre[0] - 0.5) < 0.03);
  assert.equal(seen.things.mug.on, 'table');
  assert.ok(seen.things.floating_box.centre[2] > 1.1);
});

test('改了 kind、换了 id，东西都还在被挪到的地方', async () => {
  let source = swap(original, "id: 'sofa', kind: 'static'", "id: 'sofa', kind: 'movable', mass_kg: 30");
  source = swap(source, "id: 'mug'", "id: 'cup'");
  const next = openAt(await candidateFrom(source), snap);
  const now = look(next);
  assert.equal(next.carried, next.registry.length);
  assert.equal(now.things.mug, undefined);
  assert.ok(near(now.things.cup.centre, seen.things.mug.centre, 0.005));
  assert.equal(now.things.cup.on, 'table');
  assert.ok(near(now.things.floating_box.centre, seen.things.floating_box.centre, 0.005));
  assert.equal(next.registry.find(e => e.id === 'sofa').kind, 'object');
});

test('改过大小的网格按几何认不出来，id 没变就按 id 认，还在被挪到的地方', async () => {
  const source = swap(original, 'at(box(0.3, 0.3, 0.3, ', 'at(box(0.3, 0.32, 0.3, ');
  const next = openAt(await candidateFrom(source), snap);
  assert.equal(next.carried, next.registry.length);
  assert.ok(Math.abs(look(next).things.floating_box.centre[2] - seen.things.floating_box.centre[2]) < 0.02);
});

test('大小和 id 都换了的当成新东西，留在代码写的位置', async () => {
  let source = swap(original, 'at(box(0.3, 0.3, 0.3, ', 'at(box(0.3, 0.32, 0.3, ');
  source = swap(source, "id: 'floating_box'", "id: 'crate'");
  const next = openAt(await candidateFrom(source), snap);
  assert.equal(next.carried, next.registry.length - 1);
  assert.ok(Math.abs(look(next).things.crate.centre[2] - 0.8) < 0.05);
});

test('状态接过去：旧的值留着，新代码多出来的字段用初值', async () => {
  const source = `${original}\nexport function initialState() { return { lamp: { on: false, level: 2 }, door: 'shut' }; }\n`;
  const next = openAt(await candidateFrom(source), { ...snap, state: { lamp: { on: true }, visits: 3 } });
  assert.deepEqual(next.state, { lamp: { on: true, level: 2 }, door: 'shut', visits: 3 });
});

test('世界自己的代码在动手时抛错：记下来，算不成立，不让整个循环停掉', async () => {
  const { attempt } = await import('../harness/expectation.mjs');
  const broken = openAt(await candidateFrom(`${original}\nexport function use() { throw new Error('boom'); }\n`), snap);
  const tried = attempt(broken, { action: { kind: 'use', target: 'table' }, check: 'return true;' });
  assert.deepEqual([tried.ok, tried.crash, tried.error], [false, 'boom', null]);
});
