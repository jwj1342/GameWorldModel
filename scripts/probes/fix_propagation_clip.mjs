// 给 Isaac 里录动图准备布景：一个真实房间里挑出来的几件家具，真实的关节一版，每个智能体改完的场景各一版。
// 输出一份 JSON，scripts/isaac/panel_clip.py 照着它搭、拉开、截图。几何都来自扫描的标注，柜体是按面板的范围补的盒子。
//   node scripts/probes/fix_propagation_clip.mjs <剪辑.json> <输出的布景.json>
// 剪辑.json：{ scene, furniture: [家具 id], operated: 被告知的面板 id, variants: [{ name, source }], width, height, phases }
//   source 是 'real'（标注的真值）、'initial'（默认值），或者一份改完的 scene.js 的路径
//   phases 是四段各几帧：{ start, open, hold, close }；handles: false 时不画把手（智能体那一次也没看到把手）
import fs from 'node:fs';
import { PROPERTIES, grade, initialJoint, runScene } from '../../harness/fix_propagation.mjs';
import { loadTable } from './fix_propagation_pilot.mjs';

const [clipFile, outFile] = process.argv.slice(2);
const clip = JSON.parse(fs.readFileSync(clipFile, 'utf8'));
const table = loadTable(clip.scene);
const panels = table.panels.filter(p => clip.furniture.includes(p.parentId));

const add = (a, b) => a.map((x, i) => x + b[i]);
const sub = (a, b) => a.map((x, i) => x - b[i]);
const scale = (a, s) => a.map(x => x * s);
const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const UP = [0, 0, 1];
// 每块面板自己的坐标：x 往右（人面对正面时），y 往柜子里面，z 往上。
const frameOf = p => { const n = Math.hypot(p.facing[0], p.facing[1]), f = [p.facing[0] / n, p.facing[1] / n, 0]; return { out: f, right: [-f[1], f[0], 0], inward: scale(f, -1) }; };

// 柜体：标注里只有一个盒子的三条边长，没有朝向，所以按这件家具上面板的范围画，深度取盒子最短的那条边。
const bodies = clip.furniture.map(id => {
  const own = panels.filter(p => p.parentId === id), first = own[0], { right, inward } = frameOf(first);
  const xs = own.flatMap(p => { const x = dot(sub(p.center, first.center), right); return [x - p.size[0] / 2, x + p.size[0] / 2]; });
  const zs = own.flatMap(p => [p.center[2] - p.size[1] / 2, p.center[2] + p.size[1] / 2]);
  const shortest = Math.min(...table.furniture.find(f => f.id === id).size), depth = shortest >= 0.25 ? shortest : 0.45;   // 只扫到正面的柜子，盒子只有几厘米厚
  const width = Math.max(...xs) - Math.min(...xs) + 0.04, height = Math.max(...zs) - Math.min(...zs) + 0.04;
  const centre = add(add(first.center, scale(right, (Math.max(...xs) + Math.min(...xs)) / 2)), scale(inward, depth / 2 + 0.012));
  centre[2] = (Math.max(...zs) + Math.min(...zs)) / 2;
  return { id, center: centre, right, inward, size: [width, depth, height] };
});
const depthOf = id => bodies.find(b => b.id === id).size[1];

const COLOUR = { neutral: [0.72, 0.60, 0.44], right: [0.30, 0.62, 0.38], wrong: [0.85, 0.33, 0.22], unknown: [0.6, 0.6, 0.6] };
const variants = clip.variants.map(({ name, source }) => {
  const joints = source === 'real' ? new Map(panels.map(p => [p.id, p.truth]))
    : source === 'initial' ? new Map(panels.map(p => [p.id, initialJoint(p)]))
    : runScene(fs.readFileSync(source, 'utf8'));
  let right = 0;
  const list = panels.map(p => {
    const joint = joints.get(p.id), grades = PROPERTIES.map(property => grade(joint, p.truth, property));
    const verdict = source === 'real' ? 'neutral' : grades.includes('unknown') ? 'unknown' : grades.every(g => g === 'right') ? 'right' : 'wrong';
    if (verdict === 'right' && p.id !== clip.operated) right += 1;
    return { id: p.id, center: p.center, size: p.size, ...frameOf(p), handle: clip.handles === false ? null : p.handle, depth: depthOf(p.parentId) - 0.05,
      joint: joint && typeof joint === 'object' ? joint : null, colour: COLOUR[verdict], operated: p.id === clip.operated };
  });
  console.log(`${name}: ${source === 'real' ? 'annotation' : `${right} of ${panels.length - 1} untouched panels move as in the real room`}`);
  return { name, panels: list };
});

// 机位：站在家具右前方、略高的地方斜着看过去，这样抽屉往外拉出多少看得见。地面放在最低的柜体下面一点，墙贴在柜体背后。
const target = scale(panels.map(p => p.center).reduce(add), 1 / panels.length);
const { out, right, inward } = frameOf(panels[0]);
const across = panels.map(p => dot(sub(p.center, target), right)), tall = panels.map(p => p.center[2]);
const extent = Math.max(Math.max(...across) - Math.min(...across) + 0.8, Math.max(...tall) - Math.min(...tall) + 0.4);
const floor = Math.min(...bodies.map(b => b.center[2] - b.size[2] / 2)) - 0.1;
const back = Math.max(...bodies.map(b => dot(sub(b.center, target), inward) + b.size[1] / 2)) + 0.02;
fs.writeFileSync(outFile, JSON.stringify({
  width: clip.width, height: clip.height, phases: clip.phases, bodies, variants,
  camera: { eye: add(add(add(target, scale(out, 1.15 * extent)), scale(right, 1.05 * extent)), scale(UP, 0.5 * extent)), target },
  floor, wall: { center: [...add(target, scale(inward, back)).slice(0, 2), floor + 1.5], right, inward, size: [8, 0.02, 3] },
}, null, 1));
console.log(`${panels.length} panels on ${bodies.length} pieces of furniture, ${variants.length} variants`);
