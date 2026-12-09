// sync_render.mjs — 把同步循环的过程画出来：每一步三格，观测到的现实、世界当时的预测、带着找到的改动重放的结果。
//
//   node harness/sync_render.mjs --cand DIR --run DIR --out FILE.png [--steps 1,2,3,4,5]
//
// --run 是 world_sync.mjs 的输出目录。预测和重放里，位置和观测差出 2 厘米以上的部件标成红色。
// 出一张拼好的大图：一行一步。墙和天花板不画，相机在房间上方斜着往下看。
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { chromium } from 'playwright';
import { serveBench } from './bench_render.mjs';
import { chromiumArgs, parseArgs, savePng } from './common.mjs';

const WIDTH = 560, HEIGHT = 420, LABEL = 34;
const HIDE = ['walls', 'window', 'bay_window'];
const MISMATCH_M = 0.02;

function cameraLooking(eye, target) {
  const quat = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(...eye), new THREE.Vector3(...target), new THREE.Vector3(0, 1, 0)));
  return { pos: eye, quat: quat.toArray(), fov_deg: 42, aspect: WIDTH / HEIGHT };
}

const off = (poses, observed) => Object.keys(observed).filter(name => {
  const a = poses[name].pos, b = observed[name].pos;
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > MISMATCH_M;
});

const args = parseArgs(process.argv.slice(2));
for (const key of ['cand', 'run', 'out']) if (!args[key]) throw new Error(`缺少 --${key}`);
const recording = JSON.parse(fs.readFileSync(path.join(args.run, 'reality.json'), 'utf8'));
const frames = JSON.parse(fs.readFileSync(path.join(args.run, 'frames_repair.json'), 'utf8'));
const report = JSON.parse(fs.readFileSync(path.join(args.run, 'report.json'), 'utf8'));
const log = report.variants.repair.log.filter(r => r.step !== 'initial');
const steps = args.steps ? args.steps.split(',').map(Number) : log.filter(r => r.changes.some(c => c.layer && c.layer !== 'state')).map(r => r.step);

const rows = steps.map(k => {
  const observed = recording.steps[k].after, frame = frames[k];
  const found = log[k].changes.filter(c => c.layer && c.layer !== 'state').map(c => `${c.op}(${c.target}${c.into ? ' -> ' + c.into : ''}${c.value != null ? ', ' + c.value : ''})`).join(' + ');
  const action = `${log[k].action.kind} ${log[k].action.part}`;
  return {
    panels: [
      { label: `step ${k}: ${action} — observed`, poses: observed, tint: [] },
      { label: `world predicted (${off(frame.predicted, observed).length} parts off)`, poses: frame.predicted, tint: off(frame.predicted, observed) },
      { label: frame.repaired ? `replayed with ${found} (${off(frame.repaired, observed).length} off)` : 'no change found', poses: frame.repaired ?? frame.predicted, tint: off(frame.repaired ?? frame.predicted, observed) },
    ],
  };
});

const camera = cameraLooking([3.4, 5.6, -0.4], [-0.35, 0.2, -0.55]);
const { server, url } = await serveBench(args.cand);
const browser = await chromium.launch({ headless: true, args: chromiumArgs(), timeout: 90000 });
try {
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT } });
  await page.goto(`${url}/kernel/bench_view.html?mode=flat&w=${WIDTH}&h=${HEIGHT}`, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.__bench && window.__bench.readyState !== 'loading', null, { timeout: 120000 });
  const state = await page.evaluate(() => ({ readyState: window.__bench.readyState, error: window.__bench.error }));
  if (state.readyState !== 'ready') throw new Error(`场景加载失败：${state.error}`);
  const sheet = await page.evaluate(({ rows, camera, hide, W, H, L }) => {
    const canvas = document.createElement('canvas');
    canvas.width = W * 3; canvas.height = (H + L) * rows.length;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.font = '15px sans-serif'; ctx.textBaseline = 'middle';
    rows.forEach((row, r) => row.panels.forEach((panel, c) => {
      window.__bench.pose(panel.poses, { hide, tint: panel.tint });
      window.__bench.render(camera);
      ctx.drawImage(document.querySelector('canvas'), c * W, r * (H + L) + L);
      ctx.fillStyle = '#111111';
      ctx.fillText(panel.label, c * W + 8, r * (H + L) + L / 2);
    }));
    return canvas.toDataURL('image/png').split(',')[1];
  }, { rows, camera, hide: HIDE, W: WIDTH, H: HEIGHT, L: LABEL });
  savePng(sheet, args.out);
  console.log(`wrote ${args.out}: ${rows.length} rows (steps ${steps.join(', ')})`);
} finally {
  await browser.close();
  server.close();
}
