// loop_render.mjs — 把居民闭环里的一轮做成动画帧：同一个动作，在这一轮开始时的代码里怎么动，在造物者改完的代码里怎么动。
//
//   node harness/loop_render.mjs --run DIR --round N --out DIR [--codes 版本甲,版本乙] [--zoom 0.55]
//
// 两格都从这一轮动手前的现场开始（rounds.jsonl 里记着），各自用自己那份代码搭世界、执行同一个动作，
// 每隔几帧物理记一次部件位姿，交给无头浏览器按同一个机位渲染。这一轮没换代码就只有一格。
// 给了 --codes 就改成比这两版代码（code/ 下的目录名）：拿来看一条以前成立的预期在后来某一版上怎么坏的。
// 机位从斜上方对着被动手的那样东西，墙和窗不画。写出 before_000.png …、after_000.png …（两串一样长，
// 先停下的那一格停在最后一帧上），左右拼接和做动图交给 ImageMagick（见 jobs/resident_loop_render.sh）。
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { chromium } from 'playwright';
import { initRapier } from '../kernel/physics.js';
import { partPoses } from '../kernel/live_edit.js';
import { loadCandidate } from './bench_interact.mjs';
import { serveBench } from './bench_render.mjs';
import { chromiumArgs, parseArgs, savePng } from './common.mjs';
import { look, perform } from './expectation.mjs';
import { openAt } from './hot_reload.mjs';

const WIDTH = 640, HEIGHT = 480, LABEL = 36;
const HIDE = ['walls', 'window', 'bay_window'];
const EVERY = 4;                    // 每 4 帧物理记一次
const EYE = [1.6, 3.0, 1.9];        // 机位相对被动手的东西的位置（米）

/** 执行一个动作，过程中每隔 EVERY 帧记一次部件位姿。 */
function capture(world, action) {
  const shots = [partPoses(world)], step = world.step.bind(world);
  let n = 0;
  world.step = (frames = 1) => { for (let i = 0; i < frames; i++) { step(1); if (++n % EVERY === 0) shots.push(partPoses(world)); } };
  perform(world, action);
  world.step = step;
  return shots;
}

async function render(dir, shots, count, camera, label, out, prefix) {
  const { server, url } = await serveBench(dir);
  const browser = await chromium.launch({ headless: true, args: chromiumArgs(), timeout: 90000 });
  try {
    const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT } });
    await page.goto(`${url}/kernel/bench_view.html?mode=flat&w=${WIDTH}&h=${HEIGHT}`, { waitUntil: 'load', timeout: 60000 });
    await page.waitForFunction(() => window.__bench && window.__bench.readyState !== 'loading', null, { timeout: 120000 });
    for (let i = 0; i < count; i++) {
      const png = await page.evaluate(({ poses, camera, hide, label, W, H, L }) => {
        window.__bench.pose(poses, { hide });
        window.__bench.render(camera);
        const canvas = document.createElement('canvas');
        canvas.width = W; canvas.height = H + L;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H + L);
        ctx.drawImage(document.querySelector('canvas'), 0, L);
        ctx.fillStyle = '#111111'; ctx.font = '20px sans-serif'; ctx.textBaseline = 'middle';
        ctx.fillText(label, 10, L / 2);
        return canvas.toDataURL('image/png').split(',')[1];
      }, { poses: shots[Math.min(i, shots.length - 1)], camera, hide: HIDE, label, W: WIDTH, H: HEIGHT, L: LABEL });
      savePng(png, path.join(out, `${prefix}_${String(i).padStart(3, '0')}.png`));
    }
  } finally {
    await browser.close();
    server.close();
  }
}

const args = parseArgs(process.argv.slice(2));
for (const key of ['run', 'round', 'out']) if (args[key] == null) throw new Error(`缺少 --${key}`);
await initRapier();
const record = fs.readFileSync(path.join(args.run, 'rounds.jsonl'), 'utf8').trim().split('\n').map(line => JSON.parse(line)).find(r => r.round === Number(args.round));
if (!record?.before) throw new Error(`第 ${args.round} 轮没有动手（提议没法执行，或者是说缺东西）`);
const names = args.codes ? args.codes.split(',') : [record.code, ...(record.code_after !== record.code ? [record.code_after] : [])];
const dirs = names.map(name => path.join(args.run, 'code', name));
const worlds = [];
for (const dir of dirs) worlds.push(openAt(await loadCandidate(dir), record.before));
const centre = new THREE.Vector3(...look(worlds[0]).things[record.action.target].centre);
const eye = centre.clone().add(new THREE.Vector3(...EYE).multiplyScalar(Number(args.zoom ?? 1)));      // --zoom 小于 1 把机位拉近，投影时看得清小东西
const quat = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(eye, centre, new THREE.Vector3(0, 1, 0)));
const camera = { pos: eye.toArray(), quat: quat.toArray(), fov_deg: 42, aspect: WIDTH / HEIGHT };
const shots = worlds.map(world => capture(world, record.action));
const count = Math.max(...shots.map(s => s.length));
const what = `${record.action.kind} ${record.action.target}`;
const labels = args.codes ? names.map(name => `${what}: code ${name}`) : [`${what}: the room as it was`, `${what}: after the builder's edit`];
await render(dirs[0], shots[0], count, camera, labels[0], args.out, 'before');
if (dirs[1]) await render(dirs[1], shots[1], count, camera, labels[1], args.out, 'after');
console.log(`round ${record.round} (${record.outcome}): ${what}, ${count} frames, ${dirs.length} panel(s) -> ${args.out}`);
