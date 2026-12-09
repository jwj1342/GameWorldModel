// track_toppled.mjs — 现实里一样东西倒了，深度图配准能不能让副本里的它跟着倒下去。
//
//   node scripts/probes/track_toppled.mjs                                  小场景：桌子，和一个另加的又高又瘦的箱子
//   node scripts/probes/track_toppled.mjs --cand DIR --ids plant,tv        指定场景里的几样东西
//
// 每样东西试八个方向。现实里把它抬起一点、朝这个方向歪过去（--tip，默认 60 度；小场景里桌子 75 度、箱子 30 度），
// 让物理自己走到停稳，所以最后的姿态是真能停住的：侧躺、底朝天、靠在别的东西上。副本从没动过的那一个出发去对。
// 每一格打印：它的各个部件离现实最远的那个差多少厘米（对号入座）、各部件的平均位置差多少厘米（不对号入座：
// 桌子转半圈形状一样、桌腿对调了，深度图分不出来），现实里它最后歪了多少度、挪了多远，配准认为对上了没有。
import * as THREE from 'three';
import { initRapier } from '../../kernel/physics.js';
import { applyEdit, partPoses } from '../../kernel/live_edit.js';
import { loadCandidate } from '../../harness/bench_interact.mjs';
import { cameraSpots, openWorld, waitForRest, watchWith } from '../../harness/world_sync.mjs';
import { depthCamera, depthImage, trackTo } from '../../harness/depth_track.mjs';
import { parseArgs } from '../../harness/common.mjs';

const args = parseArgs(process.argv.slice(2));
await initRapier();
const candidate = await loadCandidate(args.cand ?? 'examples/bench_smoke');
const TOWER = { op: 'add', id: 'tower', extent: [0.25, 0.9, 0.25], pos: [0.9, 0.45, 1.0] };
const open = () => { const world = openWorld(candidate); if (!args.cand) applyEdit(world, TOWER); return world; };
const cases = args.cand ? args.ids.split(',').map(id => [id, Number(args.tip ?? 60), 0.15]) : [['table', 75, 0.45], ['tower', 30, 0.1]];
let camera;
if (args.cand) {      // 和 world_sync.mjs 的 --cameras 1 --depth rays 同一台相机
  const world = open();
  watchWith(1);
  camera = depthCamera(cameraSpots(world)[0], new THREE.Box3().setFromObject(world.registry.find(e => e.id === 'walls').group).getCenter(new THREE.Vector3()).setY(0.5));
} else camera = depthCamera(new THREE.Vector3(1.5, 2.4, 2.5), new THREE.Vector3(0, 0.5, 0));
const up = new THREE.Vector3(0, 1, 0);
const centre = (poses, names) => names.reduce((sum, n) => sum.add(new THREE.Vector3(...poses[n].pos)), new THREE.Vector3()).divideScalar(names.length);

let matched = 0, total = 0;
for (const [id, tip, lift] of cases) {
  const line = [];
  for (let heading = 0; heading < 360; heading += 45) {
    const reference = open(), world = open();
    const there = reference.registry.find(e => e.id === id).group, home = there.position.clone();
    const axis = new THREE.Vector3(Math.cos(THREE.MathUtils.degToRad(heading)), 0, Math.sin(THREE.MathUtils.degToRad(heading)));
    const tipped = new THREE.Quaternion().setFromAxisAngle(axis, THREE.MathUtils.degToRad(tip)).multiply(there.quaternion);
    applyEdit(reference, { op: 'to_movable', target: id });
    applyEdit(reference, { op: 'set_pose', target: id, pos: [home.x, home.y + lift, home.z], quat: tipped.toArray() });
    waitForRest(reference);
    const tilt = Math.round(THREE.MathUtils.radToDeg(up.clone().applyQuaternion(there.quaternion).angleTo(up)));
    const { visible } = trackTo(world, depthImage(reference, camera), camera);
    const real = partPoses(reference), mine = partPoses(world), names = Object.keys(real).filter(n => n.startsWith(`${id}#`));
    const worst = Math.max(...names.map(n => new THREE.Vector3(...real[n].pos).distanceTo(new THREE.Vector3(...mine[n].pos))));
    const off = centre(real, names).distanceTo(centre(mine, names));
    total++; if (off < 0.05) matched++;
    line.push(`${heading}: ${(worst * 100).toFixed(1)} cm part by part, centre off by ${(off * 100).toFixed(1)} cm (reality: tilted ${tilt} deg, moved ${(there.position.distanceTo(home) * 100).toFixed(0)} cm${visible.has(id) ? '' : '; not matched'})`);
  }
  console.log(`${id} tipped over towards each heading:\n  ${line.join('\n  ')}`);
}
console.log(`centre within 5 cm of reality: ${matched} of ${total}`);
