// sync_animate.mjs — 把同步循环里的一步做成动画：同一个动作，现实里怎么动、世界原来怎么预测、带着这一步找到的改动怎么预测。
//
//   node harness/sync_animate.mjs --cand DIR --scenario FILE --run DIR --step K --out DIR
//
// --run 是 world_sync.mjs 的输出目录，而且得是内核自己录现实的那次：这里把现实在内核里按剧本重新跑一遍，
// 才有动作过程中每一帧的位姿（录像里只有动手前后两帧）。世界那两格从场景代码加时间线重放到这一步之前，再执行动作。
// 每隔几帧物理记一次部件位姿，三格并排渲成一串 PNG（frame_000.png …），拼成动图交给 ImageMagick。
// 和现实差出 2 厘米以上的部件标成红色。
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { chromium } from 'playwright';
import { initRapier } from '../kernel/physics.js';
import { partPoses } from '../kernel/live_edit.js';
import { loadCandidate } from './bench_interact.mjs';
import { serveBench } from './bench_render.mjs';
import { act, disturb, openWorld, replay } from './world_sync.mjs';
import { chromiumArgs, parseArgs, savePng } from './common.mjs';

const WIDTH = 560, HEIGHT = 420, LABEL = 40;
const HIDE = ['walls', 'window', 'bay_window'];
const MISMATCH_M = 0.02;
const EVERY = 4;                    // 每 4 帧物理记一次
const LABELS = ['what really happens', 'the copy, as built', 'the copy, after the edit'];

/** 执行一个动作，过程中每隔 EVERY 帧记一次部件位姿。 */
function capture(world, action) {
  const shots = [partPoses(world)], step = world.step.bind(world);
  let n = 0;
  world.step = (frames = 1) => { for (let i = 0; i < frames; i++) { step(1); if (++n % EVERY === 0) shots.push(partPoses(world)); } };
  act(world, action);
  world.step = step;
  return shots;
}

const off = (poses, observed) => Object.keys(observed).filter(name => {
  const a = poses[name].pos, b = observed[name].pos;
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > MISMATCH_M;
});

const args = parseArgs(process.argv.slice(2));
for (const key of ['cand', 'scenario', 'run', 'step', 'out']) if (args[key] == null) throw new Error(`缺少 --${key}`);
const k = Number(args.step);
await initRapier();
const candidate = await loadCandidate(args.cand);
const scenario = JSON.parse(fs.readFileSync(args.scenario, 'utf8'));
const timeline = JSON.parse(fs.readFileSync(path.join(args.run, 'timeline_repair.json'), 'utf8'));
const actions = [...scenario.plan, ...scenario.heldout];

// 现实：照剧本跑到这一步之前
const reality = openWorld(candidate, scenario.hidden);
for (let j = 0; j < k; j++) { disturb(reality, scenario, j); act(reality, actions[j]); }
disturb(reality, scenario, k);
// 世界：时间线里第 k 个动作之前的一切；这一步找到的改动是它之后、下一个动作之前那些不是对齐位姿的改动
const at = timeline.map((item, i) => item.action ? i : -1).filter(i => i >= 0);
const before = timeline.slice(0, at[k]);
const found = timeline.slice(at[k] + 1, at[k + 1] ?? timeline.length).filter(i => i.edit && i.edit.op !== 'set_pose');
const shots = [capture(reality, actions[k]), capture(replay(candidate, before), actions[k]), capture(replay(candidate, [...before, ...found]), actions[k])];
const count = Math.min(...shots.map(s => s.length));
console.log(`step ${k}: ${actions[k].kind} ${actions[k].part}, edits ${found.map(i => `${i.edit.op}(${i.edit.target})`).join(' + ') || 'none'}, ${count} frames`);

const quat = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(3.4, 5.6, -0.4), new THREE.Vector3(-0.35, 0.2, -0.55), new THREE.Vector3(0, 1, 0)));
const camera = { pos: [3.4, 5.6, -0.4], quat: quat.toArray(), fov_deg: 42, aspect: WIDTH / HEIGHT };
const { server, url } = await serveBench(args.cand);
const browser = await chromium.launch({ headless: true, args: chromiumArgs(), timeout: 90000 });
try {
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT } });
  await page.goto(`${url}/kernel/bench_view.html?mode=flat&w=${WIDTH}&h=${HEIGHT}`, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.__bench && window.__bench.readyState !== 'loading', null, { timeout: 120000 });
  for (let i = 0; i < count; i++) {
    const panels = shots.map((s, c) => ({ label: LABELS[c], poses: s[i], tint: c ? off(s[i], shots[0][i]) : [] }));
    const png = await page.evaluate(({ panels, camera, hide, W, H, L }) => {
      const canvas = document.createElement('canvas');
      canvas.width = W * panels.length; canvas.height = H + L;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.font = '22px sans-serif'; ctx.textBaseline = 'middle';
      panels.forEach((panel, c) => {
        window.__bench.pose(panel.poses, { hide, tint: panel.tint });
        window.__bench.render(camera);
        ctx.drawImage(document.querySelector('canvas'), c * W, L);
        ctx.fillStyle = '#111111';
        ctx.fillText(panel.label + (c ? `: ${panel.tint.length} parts wrong` : ''), c * W + 10, L / 2);
      });
      return canvas.toDataURL('image/png').split(',')[1];
    }, { panels, camera, hide: HIDE, W: WIDTH, H: HEIGHT, L: LABEL });
    savePng(png, path.join(args.out, `frame_${String(i).padStart(3, '0')}.png`));
  }
  console.log(`wrote ${count} frames to ${args.out}`);
} finally {
  await browser.close();
  server.close();
}
