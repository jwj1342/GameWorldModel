// depth_track.mjs — 副本不直接拿到位姿，只拿到一张深度图加完美的分割时，怎么把自己对到现实上。
//
// 相机在房间顶上的一个角，朝房间中间看。一张图是每个像素一条视线：这条视线上第一个碰到的是哪个物体、有多远。
// 部件按它自己的包围盒算（视线和盒子求交是自己算的；每个盒子只试它在图上占到的那一块里的视线）。
//
// 对齐的办法：一个物体一个物体来。把副本里的这个物体单独照一遍，和现实那张图里属于它的像素逐个比。
// 两边都看到它的像素上，深度差多少，说明它沿这条视线该挪多少。所有这样的像素合起来，解它该平移多少、转多少（各三个数）：
//   深度差 ≈ 法向 ·（平移 + 转动 × 到物体原点的矢量）/（法向 · 视线方向）
// 只看深度差有盲区：只露出顶面的时候，水平怎么挪深度都不变。所以再加一项：两张图里它看得见的点的平均位置之差，权重小一些。
// 再加一个「不动」的先验，像素太少时不乱动。这是点到面配准最基本的做法，对应关系来自副本自己渲出来的图。
//
// 配完看对得怎么样：现实里属于它的像素和副本照出来的像素，有多大比例落在同一处、深度差在 3 厘米以内。
// 对得不好的时候，多半是它在一边倒了、在另一边没倒，小步修正够不着。这时换起点：细长的东西按看得见的点的长轴定方向、
// 再试绕长轴的八个转角；不细长的六个面各朝下一次、每次绕竖直轴转八个角度。每个起点先按看得见的那一块整体搬过去
// 粗看一眼，只把最像的几个细对，取对得最好的。
// 换起点得到的位姿要明显更好才用，怎么摆都对不上的就不改，也不算看见了。
//
// 走到这一版之前的两版，留在 docs/results/maintenance-instrument-20261205/README.md 的「位姿要自己估」一节：
// 第一版拿整个副本照一张图来比，把「被挡住」当成了「挪了」；第二版只解水平平移和绕竖直轴的转角，倒下的东西永远对不上。
import * as THREE from 'three';
import { applyEdit } from '../kernel/live_edit.js';

const WIDTH = 640, HEIGHT = 480, FOV_DEG = 90;      // 三米外一个 9 厘米宽的杯子在图上是 9 个像素宽
const GRAZING = 0.2;                 // 法向和视线几乎垂直的像素不用：深度差被放大得不可信
const MIN_PIXELS = 12;               // 现实那张图里它不到这么多像素，就当没看见
const CENTROID_WEIGHT = 0.05, STAY_WEIGHT = 0.05;
const MAX_SHIFT_M = 0.3, MAX_TURN = 0.5;     // 一步解出来比这还大，线性近似已经不成立，改成按看得见的那一块整体搬过去
// 最后算下来比这还小的修正不做：什么都没发生的时候副本自己的状态准到毫米。试过收到 2 毫米、半度（和直接给位姿时对齐的
// 门槛一样），在已经看过的四十条流上没有可靠的好处（规则多对 12 个事件，共 4000 个；被告知真相少对 3 个），所以没有改。
const MIN_SHIFT_M = 0.01, MIN_TURN = 0.02;
const OUTLIER_M = 0.25;              // 同一个像素两边深度差得比这还多，多半是两边看到的不是同一个面，不进方程
const BEHIND_M = 0.02;
const INLIER_M = 0.03;               // 深度差在 3 厘米以内算对上了
const GOOD_FIT = 0.6, SURE_FIT = 0.9;        // 对上的像素不到六成，这个位姿不可信；不到九成，再试试别的起点有没有更好的
const STEPS = 16;                    // 一个物体从一个起点出发最多修这么多步；没动的东西第一步就停
const SKIP = ['floor', 'walls'];
// 别的起点里用到的：物体自己的六个面各朝下一次（在它自己的坐标里转）、绕一根轴转的八个角度。
// 小步修正大约够得着 25 度以内的偏差（scripts/probes/track_toppled.mjs），所以转角每 45 度放一个。
const turn = (x, y, z, degrees) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(x, y, z).normalize(), THREE.MathUtils.degToRad(degrees));
const FACES_DOWN = [turn(1, 0, 0, 0), turn(1, 0, 0, 90), turn(1, 0, 0, -90), turn(0, 0, 1, 90), turn(0, 0, 1, -90), turn(1, 0, 0, 180)];
const AROUND = [0, 45, 90, 135, 180, 225, 270, 315];
const TRIES = 4;                     // 粗看之后细对几个
// 换起点得到的位姿要比原地修出来的明显更好才用。只好一点点的多半是对称造成的：一块地毯翻个面、一个方盒子转九十度，
// 看起来几乎一样。差距定得小的时候（0.02），一块固定的地毯被翻了面、挪了 11 厘米（已经看过的留出流，种子 13）。
const CLEARLY = 0.1;
const MOVE_FIT = 0.75;
const REACH_M = 0.8;                 // 没有分割的时候，一个物体只去认领离它原来位置这么近的、多出来的像素
const LONG = 2;                      // 一堆点沿最长方向的散布是第二长方向的两倍以上（方差之比），算细长


/** 一台从 eye 朝 target 看的相机：位置和每个像素的视线方向。 */
export function depthCamera(eye, target) {
  const forward = target.clone().sub(eye).normalize();
  const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
  const up = new THREE.Vector3().crossVectors(right, forward);
  const span = Math.tan(THREE.MathUtils.degToRad(FOV_DEG) / 2);
  const rays = new Float32Array(WIDTH * HEIGHT * 3);
  const direction = new THREE.Vector3();
  for (let j = 0; j < HEIGHT; j++) for (let i = 0; i < WIDTH; i++) {
    const x = (2 * (i + 0.5) / WIDTH - 1) * span, y = (1 - 2 * (j + 0.5) / HEIGHT) * span * HEIGHT / WIDTH;
    direction.copy(forward).addScaledVector(right, x).addScaledVector(up, y).normalize();
    rays.set([direction.x, direction.y, direction.z], (j * WIDTH + i) * 3);
  }
  return { eye: eye.clone(), rays, forward, right, up, span };
}

const blank = () => ({ depth: new Float32Array(WIDTH * HEIGHT).fill(Infinity), normal: new Float32Array(WIDTH * HEIGHT * 3) });

/** 把一批盒子照进一张图：每个像素留最近的那个。touched 给了的话，记下这次新照到的像素。 */
function rasterize(boxes, camera, image, touched = null) {
  const ray = new THREE.Ray(camera.eye.clone(), new THREE.Vector3()), inner = new THREE.Ray(), point = new THREE.Vector3(), at = new THREE.Vector3(), normal = new THREE.Vector3(), corner = new THREE.Vector3();
  for (const box of boxes) {
    // 这个盒子在图上最多占到哪一块：八个角投到图上，取外接的矩形，只试矩形里的视线。有角落在相机后面的盒子整张图都试。
    let i0 = Infinity, i1 = -Infinity, j0 = Infinity, j1 = -Infinity;
    for (let c = 0; c < 8; c++) {
      corner.set(c & 1 ? box.local.max.x : box.local.min.x, c & 2 ? box.local.max.y : box.local.min.y, c & 4 ? box.local.max.z : box.local.min.z).applyMatrix4(box.toWorld).sub(camera.eye);
      const along = corner.dot(camera.forward);
      if (along < 0.05) { [i0, i1, j0, j1] = [0, WIDTH - 1, 0, HEIGHT - 1]; break; }
      const i = (corner.dot(camera.right) / along / camera.span + 1) / 2 * WIDTH - 0.5, j = (1 - corner.dot(camera.up) / along / (camera.span * HEIGHT / WIDTH)) / 2 * HEIGHT - 0.5;
      i0 = Math.min(i0, i); i1 = Math.max(i1, i); j0 = Math.min(j0, j); j1 = Math.max(j1, j);
    }
    for (let j = Math.max(0, Math.floor(j0)); j <= Math.min(HEIGHT - 1, Math.ceil(j1)); j++) for (let i = Math.max(0, Math.floor(i0)); i <= Math.min(WIDTH - 1, Math.ceil(i1)); i++) {
      const k = j * WIDTH + i;
      ray.direction.set(camera.rays[3 * k], camera.rays[3 * k + 1], camera.rays[3 * k + 2]);
      inner.copy(ray).applyMatrix4(box.toLocal);
      if (!inner.intersectBox(box.local, point)) continue;
      const distance = at.copy(point).applyMatrix4(box.toWorld).distanceTo(camera.eye);
      if (distance >= image.depth[k]) continue;
      if (touched && image.depth[k] === Infinity) touched.push(k);
      image.depth[k] = distance;
      if (image.id) image.id[k] = box.id;
      // 碰到的是盒子的哪个面：哪个轴上离中心最接近半边长
      const offsets = [(point.x - box.centre.x) / box.half.x, (point.y - box.centre.y) / box.half.y, (point.z - box.centre.z) / box.half.z];
      const axis = offsets.reduce((most, v, n) => (Math.abs(v) > Math.abs(offsets[most]) ? n : most), 0);
      normal.set(0, 0, 0).setComponent(axis, Math.sign(offsets[axis])).transformDirection(box.toWorld);
      image.normal.set([normal.x, normal.y, normal.z], 3 * k);
    }
  }
}

const boundsOf = (part) => {
  if (!part.mesh.geometry.boundingBox) part.mesh.geometry.computeBoundingBox();
  const local = part.mesh.geometry.boundingBox;
  return { local, centre: local.getCenter(new THREE.Vector3()), half: local.getSize(new THREE.Vector3()).multiplyScalar(0.5) };
};

/** 从这台相机看这个世界：每个像素第一个碰到的物体（没有就是 null）、深度、碰到那一点的法向。 */
export function depthImage(world, camera) {
  world.scene.updateMatrixWorld(true);
  const boxes = [];
  for (const entry of world.registry) for (const part of entry.parts) {
    boxes.push({ id: part.name.split('#')[0], ...boundsOf(part), toWorld: part.mesh.matrixWorld, toLocal: part.mesh.matrixWorld.clone().invert() });
  }
  const image = { id: new Array(WIDTH * HEIGHT).fill(null), ...blank() };
  rasterize(boxes, camera, image);
  return image;
}

// 三个专门用来量配准经不经得起的旋钮：观测到的深度每个像素加多大的噪声（米），配准用的形状每个部件每条边和现实差多少（比例），
// 分割在物体的边界上错几个像素宽（边界上的像素有一半被标成隔壁的物体，做这么多遍）。
let depthNoise = 0, shapeError = 0, labelBleed = 0;
export function roughen({ noise = 0, shape = 0, bleed = 0 }) { depthNoise = noise; shapeError = shape; labelBleed = bleed; }
// 配准这边的对策：观测里离物体边界不到这么多个像素的像素不用。默认是 0，也就是留出集上确认过的那个行为。
let edgeIgnore = 0;
export function ignoreEdges(pixels) { edgeIgnore = pixels; }
// 观测里有没有分割。没有的时候 observe 给出的图只有深度，谁是谁由配准靠副本自己的预期去定（见 trackTo）。
let labelsGiven = true;
export function withoutLabels() { labelsGiven = false; }
let seed = 1;
const uniform = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** 相机拍到的那张图：depthImage 加上深度噪声和分割在边界上的错。 */
export function observe(world, camera) {
  const image = depthImage(world, camera);
  for (let pass = 0; pass < labelBleed; pass++) {
    const before = [...image.id];
    for (let j = 0; j < HEIGHT; j++) for (let i = 0; i < WIDTH; i++) {
      const k = j * WIDTH + i;
      const beside = [i > 0 && k - 1, i < WIDTH - 1 && k + 1, j > 0 && k - WIDTH, j < HEIGHT - 1 && k + WIDTH].filter(n => n !== false && before[n] !== before[k]);
      if (beside.length && uniform() < 0.5) image.id[k] = before[beside[Math.floor(uniform() * beside.length)]];
    }
  }
  if (depthNoise) for (let k = 0; k < image.depth.length; k++) if (image.depth[k] < Infinity) image.depth[k] += depthNoise * Math.sqrt(-2 * Math.log(1 - uniform())) * Math.cos(2 * Math.PI * uniform());
  if (!labelsGiven) image.id = null;
  return image;
}

/** 配准用的一个部件的盒子。shapeError 不为零时每条边按部件名定一个固定的比例放大或缩小（绕盒子中心），模仿副本的形状写得不准。 */
function modelBox(part) {
  const bounds = boundsOf(part);
  if (!shapeError) return bounds;
  let h = 2166136261;
  for (const ch of part.name) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  const factor = [0, 1, 2].map(i => 1 + shapeError * (2 * ((Math.imul(h ^ (i + 1), 2654435761) >>> 0) / 4294967296) - 1));
  const half = new THREE.Vector3(bounds.half.x * factor[0], bounds.half.y * factor[1], bounds.half.z * factor[2]);
  return { local: new THREE.Box3(bounds.centre.clone().sub(half), bounds.centre.clone().add(half)), centre: bounds.centre, half };
}

const ONE = new THREE.Vector3(1, 1, 1);
const matrixOf = (pose) => new THREE.Matrix4().compose(pose.pos, pose.quat, ONE);

/** 一个物体摆在某个位姿上时，它的各个盒子。 */
function placed(shape, pose) {
  const body = matrixOf(pose);
  return shape.map(part => { const toWorld = body.clone().multiply(part.inBody); return { ...part, toWorld, toLocal: toWorld.clone().invert() }; });
}

/** 把副本对到一张现实的深度图上，原地改副本的位姿。返回做过的位姿改动，和对上了的物体。
 *  real.id 是 null 的时候观测里没有分割，哪些像素归哪个物体靠副本自己的预期来定：
 *  副本先把自己整个照一张（belief），和现实比出两类像素。现实比预期近的，是多出来一块还没人认领的东西；
 *  现实比预期远的，是该在那儿的东西不见了。一个物体只有在自己原来的位置上有「不见了」的像素时，才允许认领附近
 *  「多出来」的像素（它挪过去了）；否则比它近的东西一律当成挡在它前面的，不说明它动了。认领过的像素别的物体不能再认领。 */
export function trackTo(world, real, camera) {
  world.scene.updateMatrixWorld(true);
  const edits = [], visible = new Set();
  const scratch = blank(), corner = new THREE.Vector3();
  const floor = new THREE.Box3().setFromObject(world.registry.find(e => e.id === 'floor').group).max.y;
  const labelled = real.id !== null, near = INLIER_M + 3 * depthNoise;
  const spot = (k, depth) => new THREE.Vector3(camera.eye.x + camera.rays[3 * k] * depth, camera.eye.y + camera.rays[3 * k + 1] * depth, camera.eye.z + camera.rays[3 * k + 2] * depth);
  const belief = labelled ? null : depthImage(world, camera);
  const appeared = new Uint8Array(real.depth.length);      // 1：现实比预期近，还没人认领；2：已经被认领
  const believedAs = new Map();      // 物体 id -> 副本以为是它的像素
  const loose = [];                  // 多出来的像素和它们在空间里的位置
  if (!labelled) for (let k = 0; k < real.depth.length; k++) {
    if (real.depth[k] < belief.depth[k] - near) { appeared[k] = 1; loose.push([k, spot(k, real.depth[k])]); }
    if (belief.id[k] === null) continue;
    if (!believedAs.has(belief.id[k])) believedAs.set(belief.id[k], []);
    believedAs.get(belief.id[k]).push(k);
  }
  // 离别的标签不到 edgeIgnore 个像素的像素不用：分割在物体边界上最容易错，标错的像素带着隔壁物体的深度
  const unsure = new Uint8Array(real.depth.length);
  for (let pass = 0; labelled && pass < edgeIgnore; pass++) {
    const marked = [];
    for (let j = 0; j < HEIGHT; j++) for (let i = 0; i < WIDTH; i++) {
      const k = j * WIDTH + i;
      if (unsure[k]) continue;
      const beside = [i > 0 && k - 1, i < WIDTH - 1 && k + 1, j > 0 && k - WIDTH, j < HEIGHT - 1 && k + WIDTH].filter(n => n !== false);
      if (beside.some(n => (pass === 0 ? real.id[n] !== real.id[k] : unsure[n]))) marked.push(k);
    }
    for (const k of marked) unsure[k] = 1;
  }
  const seenBy = new Map();          // 物体 id -> 现实那张图里属于它的像素
  for (let k = 0; labelled && k < real.id.length; k++) { if (real.id[k] === null || unsure[k]) continue; if (!seenBy.has(real.id[k])) seenBy.set(real.id[k], []); seenBy.get(real.id[k]).push(k); }

  const idsOf = (entry) => new Set(entry.parts.map(p => p.name.split('#')[0]));
  const size = (entry) => [...idsOf(entry)].reduce((sum, id) => sum + (believedAs.get(id)?.length ?? 0), 0);
  // 没有分割的时候先配大的：茶几先把自己挪出来的那一条认领走，桌上的小东西再去认领剩下的
  const entries = world.registry.filter(e => !SKIP.includes(e.id));
  if (!labelled) entries.sort((a, b) => size(b) - size(a));
  for (const entry of entries) {
    const ids = idsOf(entry);
    let seen, claims, shifted = false;      // 现实里（可能）是它的像素；一个像素能不能算成它；它原来的位置上是不是有一块不见了
    if (labelled) {
      seen = [...ids].flatMap(id => seenBy.get(id) ?? []);
      claims = (k) => ids.has(real.id[k]);
    } else {
      const believed = [...ids].flatMap(id => believedAs.get(id) ?? []);
      const held = believed.filter(k => Math.abs(real.depth[k] - belief.depth[k]) < near);
      shifted = believed.filter(k => real.depth[k] > belief.depth[k] + near).length >= MIN_PIXELS;
      const centre = believed.reduce((sum, k) => sum.add(spot(k, belief.depth[k])), new THREE.Vector3()).divideScalar(believed.length || 1);
      // 它挪走了的话，去认领附近多出来的像素：离它原来的位置最近的那些，数量和它原来占的差不多（一块大小相当的东西）
      const around = shifted ? loose.filter(([k, at]) => appeared[k] === 1 && at.distanceTo(centre) < REACH_M).sort((a, b) => a[1].distanceTo(centre) - b[1].distanceTo(centre)).slice(0, believed.length).map(([k]) => k) : [];
      seen = [...held, ...around];
      claims = (k) => (appeared[k] === 1 ? shifted : appeared[k] === 0 && ids.has(belief.id[k]));
    }
    if (seen.length < MIN_PIXELS) continue;
    const start = { pos: entry.group.position.clone(), quat: entry.group.quaternion.clone() };
    const toBody = matrixOf(start).invert();
    const shape = entry.parts.map(part => ({ ...modelBox(part), inBody: toBody.clone().multiply(part.mesh.matrixWorld) }));

    // 这个物体摆在 pose 上时和现实对得怎么样，以及下一步该怎么挪
    const look = (pose) => {
      const touched = [];
      rasterize(placed(shape, pose), camera, scratch, touched);
      const A = Array.from({ length: 6 }, () => new Array(6).fill(0)), b = new Array(6).fill(0);
      const mine = new THREE.Vector3(), theirs = new THREE.Vector3(), whole = new THREE.Vector3();
      let matched = 0, inliers = 0, total = 0, mineCount = 0, theirsCount = 0;
      const point = (k, depth) => [camera.eye.x + camera.rays[3 * k] * depth, camera.eye.y + camera.rays[3 * k + 1] * depth, camera.eye.z + camera.rays[3 * k + 2] * depth];
      for (const k of touched) {
        const own = point(k, scratch.depth[k]);
        whole.x += own[0]; whole.y += own[1]; whole.z += own[2];
        if (unsure[k]) continue;
        const there = point(k, real.depth[k]), gap = real.depth[k] - scratch.depth[k];
        // 这个像素上现实里是不是它。有分割时看标签。没有分割时：它能认领的像素，差得不太离谱就算；不能认领的像素上，
        // 现实和它照出来的一样远时要看副本原来以为这儿是谁。那个物体还在原处、解释得了这个像素，这个像素就不说明什么
        // （不然一块薄地毯滑到哪片空地板上都「对得上」）；那个物体不在了，露出来的就算它的（压在地毯上的茶几挪走了）。
        let its;
        if (labelled) its = claims(k);
        else if (claims(k)) its = Math.abs(gap) <= OUTLIER_M;
        else if (Math.abs(gap) >= near) its = false;
        else if (Math.abs(real.depth[k] - belief.depth[k]) < near) continue;
        else its = true;
        if (!its) {
          // 不是它。看到的是更远的东西，说明它不在这儿；看到的是更近的东西，它只是被挡住了，不说明什么
          if (gap > (labelled ? -BEHIND_M : 0)) { mine.x += own[0]; mine.y += own[1]; mine.z += own[2]; mineCount++; total++; }
          continue;
        }
        mine.x += own[0]; mine.y += own[1]; mine.z += own[2]; mineCount++;
        theirs.x += there[0]; theirs.y += there[1]; theirs.z += there[2]; theirsCount++;
        total++;
        if (Math.abs(gap) < INLIER_M + 3 * depthNoise) inliers++;
        if (Math.abs(gap) > OUTLIER_M) continue;
        const n = [scratch.normal[3 * k], scratch.normal[3 * k + 1], scratch.normal[3 * k + 2]], u = [camera.rays[3 * k], camera.rays[3 * k + 1], camera.rays[3 * k + 2]];
        const facing = n[0] * u[0] + n[1] * u[1] + n[2] * u[2];
        if (Math.abs(facing) < GRAZING) continue;
        const r = [own[0] - pose.pos.x, own[1] - pose.pos.y, own[2] - pose.pos.z];
        const row = [n[0] / facing, n[1] / facing, n[2] / facing, (r[1] * n[2] - r[2] * n[1]) / facing, (r[2] * n[0] - r[0] * n[2]) / facing, (r[0] * n[1] - r[1] * n[0]) / facing];
        for (let i = 0; i < 6; i++) { b[i] += row[i] * gap; for (let j = 0; j < 6; j++) A[i][j] += row[i] * row[j]; }
        matched++;
      }
      for (const k of seen) {
        if (scratch.depth[k] < Infinity) continue;
        const there = point(k, real.depth[k]);
        theirs.x += there[0]; theirs.y += there[1]; theirs.z += there[2]; theirsCount++;
        if (labelled) total++;      // 没有分割的时候，附近多出来的像素不一定都是它的，没盖住不扣分
      }
      for (const k of touched) scratch.depth[k] = Infinity;
      // 该整体搬多少：现实里它看得见的那一块的平均位置，减去副本里它没被挡住的那一块的平均位置。
      // 副本里它整个被现实里更近的东西挡住时（副本以为它在沙发后面，现实里它在桌上），拿它整个照出来的那一块来算。
      const from = mineCount ? mine.divideScalar(mineCount) : touched.length ? whole.divideScalar(touched.length) : null;
      const jump = from && theirsCount ? theirs.divideScalar(theirsCount).sub(from) : null;
      // 没有分割的时候，现实里哪些像素是它并不知道，没盖住的不扣分；那就得防着它躲进别的东西里面：
      // 照出来的像素大半被挡住、只剩几个对得上的，不算对上。
      const hidden = !labelled && (inliers < MIN_PIXELS || total < 0.3 * touched.length);
      return { fit: total && !hidden ? inliers / total : 0, matched, A, b, jump, exposed: touched.length ? total / touched.length : 0 };
    };
    // 有哪一块落到地板下面的位姿先整个抬到地板上面再比。藏在地板下面的那一块相机看不见，不抬的话它不扣分：
    // 第一版里一只拖鞋被摆进地板 4 厘米也算对上了，物理一步就把它弹飞（留出集种子 13）。
    // 本来就有一截在地板顶面以下的东西（这个房间里三块地毯各埋进去 3 厘米）按它现在的深度算，不往上抬。
    const lowestAt = (pose) => {
      let lowest = Infinity;
      for (const box of placed(shape, pose)) for (let c = 0; c < 8; c++) {
        lowest = Math.min(lowest, corner.set(c & 1 ? box.local.max.x : box.local.min.x, c & 2 ? box.local.max.y : box.local.min.y, c & 4 ? box.local.max.z : box.local.min.z).applyMatrix4(box.toWorld).y);
      }
      return lowest;
    };
    const ground = Math.min(floor - 0.005, lowestAt(start));
    const onFloor = (pose) => { const lowest = lowestAt(pose); return lowest < ground ? { pos: pose.pos.clone().setY(pose.pos.y + ground - lowest), quat: pose.quat } : pose; };
    // 从 pose 出发修若干步，返回路上对得最好的那个位姿。一上来就对得不好的，先按看得见的那一块整体搬过去再细对
    const refine = (pose) => {
      let best = null;
      for (let step = 0; ; step++) {
        pose = onFloor(pose);
        const now = look(pose);
        if (!best || now.fit >= best.fit) best = { pose, fit: now.fit };
        if (step === STEPS || !now.jump) break;
        let shift = now.jump, turn = [0, 0, 0];
        if (!(step === 0 && now.fit < GOOD_FIT) && now.matched >= MIN_PIXELS) {
          const pull = CENTROID_WEIGHT * now.matched, stay = STAY_WEIGHT * now.matched;
          for (let i = 0; i < 6; i++) now.A[i][i] += stay + (i < 3 ? pull : 0);
          for (let i = 0; i < 3; i++) now.b[i] += pull * now.jump.getComponent(i);
          const solved = solve(now.A, now.b);
          if (Math.hypot(solved[0], solved[1], solved[2]) <= MAX_SHIFT_M && Math.hypot(solved[3], solved[4], solved[5]) <= MAX_TURN) { shift = new THREE.Vector3(solved[0], solved[1], solved[2]); turn = solved.slice(3); }
        }
        const angle = Math.hypot(...turn);
        if (shift.length() < 0.0005 && angle < 0.001) break;
        const spin = angle > 0 ? new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(...turn).divideScalar(angle), angle) : new THREE.Quaternion();
        pose = { pos: pose.pos.clone().add(shift), quat: spin.multiply(pose.quat) };
      }
      return best;
    };

    // 没有分割、它又大半被挡着、原来的位置上也没有什么不见了：这一拍看不出它的事，不去找它
    if (!labelled && !shifted && look(start).exposed < 0.3) continue;
    let best = refine(start);
    if (best.fit < SURE_FIT) {
      const starts = [];
      // 细长的东西（音箱、电视、绿植）：现实里它看得见的那些点的长轴，就是它现在躺着的方向。把它自己的长轴对到这个方向上
      // （正反各一次），只剩绕长轴转多少要试。不细长的东西没有这个线索，六个面各朝下一次、每次绕竖直轴转八个角度。
      const own = longAxis(shape.flatMap(part => [0, 1, 2, 3, 4, 5, 6, 7].map(c => corner.set(c & 1 ? part.local.max.x : part.local.min.x, c & 2 ? part.local.max.y : part.local.min.y, c & 4 ? part.local.max.z : part.local.min.z).applyMatrix4(part.inBody).toArray())));
      const lying = longAxis(seen.map(k => [camera.eye.x + camera.rays[3 * k] * real.depth[k], camera.eye.y + camera.rays[3 * k + 1] * real.depth[k], camera.eye.z + camera.rays[3 * k + 2] * real.depth[k]]));
      if (own.ratio > LONG && lying.ratio > LONG) {
        for (const sign of [1, -1]) {
          const along = lying.axis.clone().multiplyScalar(sign), align = new THREE.Quaternion().setFromUnitVectors(own.axis, along);
          for (const degrees of AROUND) starts.push(new THREE.Quaternion().setFromAxisAngle(along, THREE.MathUtils.degToRad(degrees)).multiply(align));
        }
      } else {
        const upright = entry.pose().quat;      // 场景里它原本的朝向
        for (const degrees of AROUND) for (const face of FACES_DOWN) starts.push(turn(0, 1, 0, degrees).multiply(upright).multiply(face));
      }
      const scored = [];
      for (const quat of starts) {
        const first = onFloor({ pos: start.pos.clone(), quat }), jump = look(first).jump;
        if (!jump) continue;
        const pose = onFloor({ pos: first.pos.clone().add(jump), quat });
        scored.push({ pose, fit: look(pose).fit });
      }
      scored.sort((a, b) => b.fit - a.fit);
      for (const { pose } of scored.slice(0, TRIES)) {
        const tried = refine(pose);
        if (tried.fit > best.fit + CLEARLY) best = tried;
      }
    }
    if (best.fit < GOOD_FIT) continue;
    // 没有分割的时候，把它搬到 10 厘米以外要更有把握：矮小的东西贴在哪块平面上都能对上六七成。
    // 开发流上试了三个门槛（规则、被告知真相）：六成 68.0%、84.2%；七成五 71.2%、90.3%；九成 67.5%、89.5%。
    if (!labelled && best.fit < MOVE_FIT && best.pose.pos.distanceTo(start.pos) > 0.1) continue;
    visible.add(entry.id);
    if (!labelled) {      // 它最后盖住、深度也对得上的那些多出来的像素归它了
      const touched = [];
      rasterize(placed(shape, best.pose), camera, scratch, touched);
      for (const k of touched) { if (appeared[k] === 1 && Math.abs(real.depth[k] - scratch.depth[k]) < near) appeared[k] = 2; scratch.depth[k] = Infinity; }
    }
    const moved = best.pose.pos.distanceTo(start.pos);
    if (moved < MIN_SHIFT_M && best.pose.quat.angleTo(start.quat) < MIN_TURN) continue;
    edits.push({ op: 'set_pose', layer: 'state', target: entry.id, pos: best.pose.pos.toArray(), quat: best.pose.quat.toArray(), moved_m: Math.round(moved * 10000) / 10000 });
    applyEdit(world, edits.at(-1));
  }
  return { edits, visible };
}

/** 一堆点散得最开的方向，以及它比第二个方向散开多少倍（方差之比）。幂迭代。 */
function longAxis(points) {
  const mean = [0, 1, 2].map(i => points.reduce((s, p) => s + p[i], 0) / points.length);
  const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const p of points) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[i][j] += (p[i] - mean[i]) * (p[j] - mean[j]) / points.length;
  const top = (M) => {
    let v = [1, 0.7, 0.4];
    for (let n = 0; n < 60; n++) { const w = M.map(row => row[0] * v[0] + row[1] * v[1] + row[2] * v[2]), length = Math.hypot(...w); v = w.map(x => x / length); }
    return { v, value: v.reduce((s, x, i) => s + x * (M[i][0] * v[0] + M[i][1] * v[1] + M[i][2] * v[2]), 0) };
  };
  const first = top(C), second = top(C.map((row, i) => row.map((x, j) => x - first.value * first.v[i] * first.v[j])));
  return { axis: new THREE.Vector3(...first.v), ratio: first.value / second.value };
}

/** 线性方程组，高斯消元，每一列挑绝对值最大的做主元。 */
function solve(A, b) {
  const n = b.length, M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let pivot = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[pivot][c])) pivot = r;
    [M[c], M[pivot]] = [M[pivot], M[c]];
    for (let r = c + 1; r < n; r++) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) { let sum = M[r][n]; for (let k = r + 1; k < n; k++) sum -= M[r][k] * x[k]; x[r] = sum / M[r][r]; }
  return x;
}
