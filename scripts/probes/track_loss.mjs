// track_loss.mjs — 位姿要副本自己估的时候（--depth），副本是在哪个物体上、从哪一步开始跟丢的。
//
//   node scripts/probes/track_loss.mjs --row told RUN_DIR [RUN_DIR ...]
//
// RUN_DIR 是 harness/world_sync.mjs 的输出目录（reality.json、frames_<行>.json、timeline_<行>.json）。
// 每条流打印三样：
//   预测误差按流的五段分别是多少（所有部件的平均，厘米）——看是不是越走越偏
//   到最后各部件的平均位置离现实 5 厘米以内的物体有几个（不对号入座，对称的东西部件对调了不算错）
//   到最后还差 5 厘米以上的物体（逐部件，取最差的部件）：从哪一步开始差到 5 厘米以上、那一步的动作是什么、最后差多少
//   时间线里被改位姿改得最多的物体：改了几次、最大一次多少厘米
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from '../../harness/common.mjs';

const args = parseArgs(process.argv.slice(2));
const row = args.row ?? 'told';
const dirs = process.argv.slice(2).filter((a, i, all) => !a.startsWith('--') && all[i - 1] !== '--row');
const LOST_M = 0.05;
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const objectOf = (part) => part.split('#')[0];
const cm = (m) => Math.round(m * 1000) / 10;
const upOf = ([x, y, z, w]) => [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)];
const tilt = (a, b) => { const [u, v] = [upOf(a), upOf(b)]; return Math.round(Math.acos(Math.min(1, u[0] * v[0] + u[1] * v[1] + u[2] * v[2])) * 180 / Math.PI); };      // 两个朝向的「朝上」方向差多少度

for (const dir of dirs) {
  const reality = JSON.parse(fs.readFileSync(path.join(dir, 'reality.json'), 'utf8'));
  const frames = JSON.parse(fs.readFileSync(path.join(dir, `frames_${row}.json`), 'utf8'));
  const timeline = JSON.parse(fs.readFileSync(path.join(dir, `timeline_${row}.json`), 'utf8'));
  const steps = reality.steps;
  const errorAt = (k) => {                       // 物体 -> 这一步预测和现实差多少（取它的部件里最大的）
    const out = new Map();
    for (const [name, pose] of Object.entries(steps[k].after)) {
      if (!frames[k].predicted[name]) continue;
      const id = objectOf(name), off = apart(pose.pos, frames[k].predicted[name].pos);
      out.set(id, Math.max(out.get(id) ?? 0, off));
    }
    return out;
  };
  const fifth = Math.ceil(steps.length / 5), means = [];
  for (let from = 0; from < steps.length; from += fifth) {
    const chunk = steps.slice(from, from + fifth).map((_, i) => { const e = [...errorAt(from + i).values()]; return e.reduce((a, b) => a + b, 0) / e.length; });
    means.push(cm(chunk.reduce((a, b) => a + b, 0) / chunk.length));
  }
  console.log(`${dir} (${row}, ${steps.length} events)`);
  console.log(`  mean error by fifth of the stream (cm): ${means.join(' ')}`);

  const last = errorAt(steps.length - 1), since = new Map();
  for (let k = steps.length - 1; k >= 0; k--) {
    const now = errorAt(k);
    for (const id of last.keys()) if (last.get(id) > LOST_M && !since.has(id) && !(now.get(id) > LOST_M)) since.set(id, k + 1);
  }
  // 不对号入座的版本：一个物体各部件的平均位置。桌子转半圈形状一样、桌腿对调了，逐部件算差一米多，平均位置不变。
  const centreOf = (poses) => {
    const sums = new Map();
    for (const [name, pose] of Object.entries(poses)) { const s = sums.get(objectOf(name)) ?? [0, 0, 0, 0]; pose.pos.forEach((v, i) => { s[i] += v; }); s[3]++; sums.set(objectOf(name), s); }
    return new Map([...sums].map(([id, s]) => [id, [s[0] / s[3], s[1] / s[3], s[2] / s[3]]]));
  };
  const realCentres = centreOf(steps.at(-1).after), ownCentres = centreOf(frames.at(-1).predicted);
  const astray = [...realCentres.keys()].filter(id => ownCentres.has(id) && apart(realCentres.get(id), ownCentres.get(id)) > LOST_M);
  console.log(`  at the end, objects whose centre is within ${cm(LOST_M)} cm of reality: ${realCentres.size - astray.length} of ${realCentres.size}${astray.length ? ` (astray: ${astray.map(id => `${id} ${cm(apart(realCentres.get(id), ownCentres.get(id)))} cm`).join(', ')})` : ''}`);
  const lost = [...last].filter(([, off]) => off > LOST_M).sort((a, b) => b[1] - a[1]);
  console.log(`  still off by more than ${cm(LOST_M)} cm at the end: ${lost.length} of ${last.size} objects`);
  for (const [id, off] of lost.slice(0, 12)) {
    const k = since.get(id) ?? 0, action = steps[k].action;
    // 开始差到 5 厘米以上的那一步：现实里它挪了多少、歪了多少度，副本预测它挪了多少、歪了多少度；两边差在水平、高度、歪斜上各多少
    const part = Object.keys(steps[k].after).find(name => objectOf(name) === id && frames[k].predicted[name]);
    const real = steps[k].after[part], before = steps[k].before[part], pred = frames[k].predicted[part];
    const flat = Math.hypot(real.pos[0] - pred.pos[0], real.pos[2] - pred.pos[2]);
    console.log(`    ${id}: ${cm(off)} cm, since event ${k} (${action.kind} ${action.part}); at that event reality moved it ${cm(apart(before.pos, real.pos))} cm and tilted it ${tilt(before.quat, real.quat)} deg, the copy was off by ${cm(flat)} cm sideways, ${cm(real.pos[1] - pred.pos[1])} cm in height, ${tilt(real.quat, pred.quat)} deg in tilt`);
  }

  const moves = new Map();
  for (const item of timeline) {
    if (item.edit?.op !== 'set_pose') continue;
    const m = moves.get(item.edit.target) ?? { count: 0, most: 0 };
    m.count++; m.most = Math.max(m.most, item.edit.moved_m ?? 0);
    moves.set(item.edit.target, m);
  }
  const busiest = [...moves].sort((a, b) => b[1].count - a[1].count).slice(0, 8);
  console.log(`  pose corrections: ${[...moves.values()].reduce((a, m) => a + m.count, 0)} in all; most corrected: ${busiest.map(([id, m]) => `${id} ${m.count} (largest ${cm(m.most)} cm)`).join(', ')}`);
}
