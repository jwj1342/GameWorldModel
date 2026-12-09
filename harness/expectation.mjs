// expectation.mjs — 居民的一条预期：做一个动作，做完之后世界应该是什么样。这里管「世界长什么样」「怎么动手」「成不成立」。
//
// 预期由两部分组成：
//   action  { kind: 'push' | 'shove' | 'carry' | 'use', target: 物体 id, by: [dx, dz] }
//           前三种是一只悬空的手（harness/world_sync.mjs 的 act）；use 是「按平常的用法用一下」，
//           交给场景代码可选导出的 use(id, state) 处理，没导出就什么也不发生。
//   check   一段 JavaScript 函数体，参数是动手前后的两次 look，返回 true 才算成立。它是模型写的代码。
import * as THREE from 'three';
import { act, supportOf } from './world_sync.mjs';

export const ACTIONS = ['push', 'shove', 'carry', 'use'];
const MOVED_M = 0.01;
const round = (v) => v.toArray().map(x => Math.round(x * 1000) / 1000);
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** 居民看到的世界：每样东西包围盒的中心和尺寸（米，y 朝上）、紧贴着压在谁上面，加上非几何的状态。
 *  不含「固定还是能动」，那要自己动手试。 */
export function look(world) {
  world.scene.updateMatrixWorld(true);
  const things = {};
  for (const entry of world.registry) {
    const box = new THREE.Box3().setFromObject(entry.group);
    things[entry.id] = { centre: round(box.getCenter(new THREE.Vector3())), size: round(box.getSize(new THREE.Vector3())), on: supportOf(world, entry)?.id ?? null };
  }
  return { things, state: structuredClone(world.state) };
}

/** 动手。返回做完之后全场停稳了没有。 */
export function perform(world, action) {
  if (action.kind === 'use') {
    world.module.use?.(action.target, world.state);
    return true;
  }
  return act(world, { kind: action.kind, part: `${action.target}#0`, by: action.by });
}

/** 这个动作在这个世界里做不做得了；做不了返回一句原因。 */
export function unrunnable(world, action) {
  if (!ACTIONS.includes(action?.kind)) return `unknown action kind ${action?.kind}`;
  if (!world.registry.some(e => e.id === action.target)) return `there is no thing with id ${action.target}`;
  if (action.kind !== 'use' && !(Array.isArray(action.by) && action.by.length === 2 && action.by.every(Number.isFinite))) return '"by" must be [dx, dz] in metres';
  return null;
}

/** 做一遍，看预期成不成立。check 抛错（比如读了一样不存在的东西）记进 error；世界自己的代码在动手时抛错（造物者写的 use 有毛病）
 *  记进 crash。两种都算不成立。 */
export function attempt(world, expectation) {
  const before = look(world);
  let rested = true, crash = null, ok = false, error = null;
  try { rested = perform(world, expectation.action); } catch (e) { crash = e.message; }
  const after = look(world);
  if (!crash) try { ok = new Function('before', 'after', expectation.check)(before, after) === true; } catch (e) { error = e.message; }
  return { ok, error, crash, rested, before, after };
}

/** 把一次动手前后的变化说成给人看的几行：被动手的那样东西怎样了，还有谁动了、谁换了支撑、状态变了什么。 */
export function describeOutcome(action, { before, after, rested, crash }) {
  const lines = [];
  const show = (p) => `(${p.map(v => v.toFixed(2)).join(', ')})`;
  const ids = Object.keys(after.things).filter(id => before.things[id]);
  const shift = (id) => apart(before.things[id].centre, after.things[id].centre);
  const others = ids.filter(id => id !== action.target).sort((a, b) => shift(b) - shift(a));
  for (const id of [...ids.filter(id => id === action.target), ...others]) {
    const moved = shift(id), was = before.things[id], now = after.things[id];
    if (moved < MOVED_M && id !== action.target && was.on === now.on) continue;
    const where = moved < MOVED_M ? 'did not move' : `moved ${moved.toFixed(2)} m, centre ${show(was.centre)} -> ${show(now.centre)}`;
    const support = was.on === now.on ? '' : `; was resting on ${was.on ?? 'nothing'}, now on ${now.on ?? 'nothing'}`;
    lines.push(`- ${id}${id === action.target ? ' (the thing acted on)' : ''}: ${where}${support}`);
    if (lines.length === 12) break;
  }
  const state = JSON.stringify(before.state) === JSON.stringify(after.state) ? 'unchanged' : `${JSON.stringify(before.state)} -> ${JSON.stringify(after.state)}`;
  lines.push(`- state: ${state}`);
  if (!rested) lines.push('- things were still moving 10 seconds after the action');
  if (crash) lines.push(`- the room's own code threw an error while handling the action: ${crash}`);
  return lines.join('\n');
}

/** 两次 look 之间没人动手，世界自己变了什么：谁多出来、谁不见了、谁挪了、谁变了大小、状态变了没有。
 *  换代码前后各看一眼，得到的就是「这次修改本身把正在跑的世界改成了什么样」。 */
export function shiftBetween(before, after) {
  const out = [];
  for (const id of Object.keys(after.things)) {
    if (!before.things[id]) { out.push({ id, change: 'appeared' }); continue; }
    const moved = apart(before.things[id].centre, after.things[id].centre), resized = apart(before.things[id].size, after.things[id].size);
    if (moved >= MOVED_M) out.push({ id, change: 'moved', by_m: Math.round(moved * 1000) / 1000 });
    if (resized >= MOVED_M) out.push({ id, change: 'resized', by_m: Math.round(resized * 1000) / 1000 });
  }
  for (const id of Object.keys(before.things)) if (!after.things[id]) out.push({ id, change: 'disappeared' });
  if (JSON.stringify(before.state) !== JSON.stringify(after.state)) out.push({ id: 'state', change: 'state', from: before.state, to: after.state });
  return out;
}
