// articulated_scene.mjs — 把 Articulate3D 一个场景的标注（关节 + 每个部件的包围盒）变成一张「面板表」：
// 每块能动的面板（门、柜门、窗、抽屉）关着时在哪、多大、正面朝哪边、把手在面板上的哪个位置，以及它真实的关节，
// 关节用人看得懂的说法：铰链在面板的哪条边、能开多少度；或者往哪边滑、滑多远。
//
// 标注里的约定（从数据里核过，见 scripts/probes/articulate3d_sharing.mjs 的自检）：
//   - 关节的 0 是扫描时的状态。转动的部件几乎都是关着被扫的，范围要么是 [0, max] 要么是 [min, 0]，往不是 0 的那一头开。
//     motionStates.closed 永远写在 rangeMin 上，是标注工具的默认值，不能当成关着的位置：家具上的门只能往外开，
//     按 closed 算有一半的门会往家具里面开，按「往不是 0 的那头开」算八成半以上往外。
//   - 平移的部件范围跨过 0 的（抽屉被扫到时拉开了一点），关着的位置是 rangeMin。
//   - 标签形如 "door.1.1.2_1"：类别、物体号、根部件号，后面每一段是「层_序号」；去掉最后一段就是父部件。

const sub = (a, b) => a.map((x, i) => x - b[i]);
const add = (a, b) => a.map((x, i) => x + b[i]);
const scale = (a, s) => a.map(x => x * s);
const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => scale(a, 1 / Math.hypot(...a));
const round2 = v => Math.round(v * 100) / 100 + 0;   // 加 0 是为了不出现 -0
const UP = [0, 0, 1];

export function parseLabel(label) {
  const [cls, ...path] = label.trim().split('.');
  return { cls: cls.trim(), path: path.join('.'), parent: path.slice(0, -1).join('.'), objectId: path[0] };
}

export const PANEL_CLASSES = ['door', 'cabinet door', 'window', 'drawer'];
const HANDLE = /handle|knob|pull/;

/**
 * 一个场景的面板表。artic 是 *_artic.json 的 data，boxes 是抽出来的 { parts: [{ pid, label, obb, dominantNormal }] }。
 * 返回 { panels, furniture, skipped }：skipped 按原因计数，哪些可动部件没进表、为什么。
 *
 * 每块面板的正面（facing）有三个独立的判断：开的时候面板往哪边走（swing）、背离父家具中心的那边（furniture）、
 * 把手凸出来的那边（handle）。正面取家具那个，没有就取 swing；三个判断各自的符号都留在 front 里，
 * 用的人可以只挑互相不矛盾的面板。
 */
export function sceneTable(artic, boxes) {
  const box = new Map(boxes.parts.map(p => [p.pid, p]));
  const byPath = new Map(artic.parts.map(p => [parseLabel(p.label).path, p]));
  const skipped = {};
  const skip = reason => { skipped[reason] = (skipped[reason] ?? 0) + 1; };
  const panels = [], furniture = new Map(), counters = new Map();

  for (const joint of artic.articulations) {
    const part = artic.parts.find(p => p.pid === joint.pid);
    if (!part) { skip('joint points to a part that is not in the part list'); continue; }
    const { cls, path, parent } = parseLabel(part.label);
    if (!PANEL_CLASSES.includes(cls)) continue;
    const b = box.get(joint.pid);
    if (!b || !b.obb) { skip('no box'); continue; }
    const rotation = joint.type === 'rotation';
    if (rotation && joint.rangeMin < -0.1 && joint.rangeMax > 0.1) { skip('rotation range goes both ways'); continue; }
    if (!rotation && joint.rangeMax <= 1e-6) { skip('translation range is not positive'); continue; }

    const axis = unit(joint.axis);
    const opening = rotation ? scale(axis, joint.rangeMax >= -joint.rangeMin ? 1 : -1) : axis;
    const shift = rotation ? [0, 0, 0] : scale(axis, joint.rangeMin);          // 抽屉被扫到时拉开的那一点，推回去
    const center = add(b.obb.centroid, shift);
    const axes = [0, 1, 2].map(i => ({ dir: b.obb.normalizedAxes.slice(3 * i, 3 * i + 3), length: b.obb.axesLengths[i] }));

    // 面板的法向取包围盒里最贴近主法向的那根轴，另外两根里更竖的那根是「上」。
    const normalAxis = axes.reduce((best, a) => Math.abs(dot(a.dir, b.dominantNormal)) > Math.abs(dot(best.dir, b.dominantNormal)) ? a : best);
    if (Math.abs(normalAxis.dir[2]) > 0.5) { skip('panel is not upright'); continue; }
    const [upAxis, sideAxis] = axes.filter(a => a !== normalAxis).sort((p, q) => Math.abs(q.dir[2]) - Math.abs(p.dir[2]));
    if (Math.abs(upAxis.dir[2]) < 0.8) { skip('panel is not upright'); continue; }
    const n = normalAxis.dir;

    const parentPart = byPath.get(parent);
    const parentBox = parentPart && box.get(parentPart.pid)?.obb;
    const grips = artic.parts.filter(p => parseLabel(p.label).parent === path && HANDLE.test(parseLabel(p.label).cls) && box.get(p.pid)?.obb)
      .map(p => add(box.get(p.pid).obb.centroid, shift));
    const grip = grips.length ? scale(grips.reduce(add), 1 / grips.length) : null;

    const sign = (v, tolerance) => Math.abs(v) > tolerance ? Math.sign(v) : 0;
    const onFurniture = parentBox && !/frame/.test(parentPart.label);
    const front = {
      swing: sign(dot(n, rotation ? cross(opening, sub(center, joint.origin)) : (Math.abs(dot(n, axis)) > 0.8 ? axis : [0, 0, 0])), 1e-9),
      furniture: onFurniture ? sign(dot(n, sub(center, parentBox.centroid)), 0.02) : 0,
      handle: grip ? sign(dot(n, sub(grip, center)), 0.005) : 0,
    };
    const facingSign = front.furniture || front.swing || front.handle;
    if (!facingSign) { skip('cannot tell which side is the front'); continue; }
    const facing = scale(n, facingSign);
    const right = cross(scale(facing, -1), UP);

    let truth, hingeOffsetRatio = null;
    if (rotation) {
      const offset = sub(joint.origin, center);
      const vertical = Math.abs(dot(axis, upAxis.dir)) > 0.9, horizontal = Math.abs(dot(axis, sideAxis.dir)) > 0.9;
      if (!vertical && !horizontal) { skip('hinge is not along a panel edge'); continue; }
      const along = vertical ? dot(offset, right) : offset[2];
      hingeOffsetRatio = Math.abs(along) / ((vertical ? sideAxis.length : upAxis.length) / 2);
      if (hingeOffsetRatio < 0.5 || hingeOffsetRatio > 1.6) { skip('hinge is not near a panel edge'); continue; }
      const edge = vertical ? (along > 0 ? 'right' : 'left') : (along > 0 ? 'top' : 'bottom');
      truth = { kind: 'hinged', edge, maxAngle: Math.round((joint.rangeMax - joint.rangeMin) * 180 / Math.PI) };
    } else {
      const direction = Math.abs(dot(axis, n)) > 0.8 ? (dot(axis, facing) > 0 ? 'out' : 'in')
        : dot(axis, right) > 0.8 ? 'right' : dot(axis, right) < -0.8 ? 'left' : axis[2] > 0.8 ? 'up' : axis[2] < -0.8 ? 'down' : null;
      if (!direction) { skip('slide direction is not along the panel'); continue; }
      truth = { kind: 'sliding', direction, travel: round2(joint.rangeMax - joint.rangeMin) };
    }

    const parentCls = parentPart ? parseLabel(parentPart.label).cls : 'room';
    const parentId = parentPart ? `${parentCls.replace(/ /g, '_')}_${parseLabel(parentPart.label).objectId}` : 'room';
    if (parentBox && !furniture.has(parentId)) {
      furniture.set(parentId, { id: parentId, cls: parentCls, center: parentBox.centroid.map(round2), size: parentBox.axesLengths.map(round2) });
    }
    const counterKey = `${parentId}/${cls}`;
    counters.set(counterKey, (counters.get(counterKey) ?? 0) + 1);
    panels.push({
      id: `${parentId}/${cls.replace(/ /g, '_')}_${counters.get(counterKey)}`, pid: joint.pid, cls, parentId,
      center: center.map(round2), size: [sideAxis.length, upAxis.length].map(round2), facing: facing.map(round2),
      handle: handleOffset(grip, center, right, [sideAxis.length, upAxis.length]),
      truth, front, hingeOffsetRatio,
    });
  }
  // 同一个部件标了不止一个关节的，会变成几块位置一样、真值不同的面板，都不要。放在最后去掉，别的面板编号不变。
  const jointsOf = pid => panels.filter(p => p.pid === pid).length;
  const single = panels.filter(p => jointsOf(p.pid) === 1);
  if (single.length < panels.length) skipped['part has more than one joint'] = panels.length - single.length;
  return { panels: single, furniture: [...furniture.values()], skipped };
}

/** 把手在面板上的偏移（往右、往上）。标注里有些把手的盒子中心落在面板外面很远，那种不算，返回 null。 */
function handleOffset(grip, center, right, size) {
  if (!grip) return null;
  const offset = [dot(sub(grip, center), right), grip[2] - center[2]];
  return offset.every((v, i) => Math.abs(v) <= 0.6 * size[i]) ? offset.map(round2) : null;
}

/** 正面的几个判断互相不矛盾，而且（转动的）确实是朝正面开的。 */
export function frontIsConsistent(panel) {
  const signs = Object.values(panel.front).filter(Boolean);
  return signs.every(s => s === signs[0]) && panel.truth.direction !== 'in';
}

/** 同一个父物体下、同一类的面板是一组兄弟；只留两块以上的组。 */
export function siblingGroups(panels) {
  const groups = new Map();
  for (const p of panels) groups.set(`${p.parentId}/${p.cls}`, [...(groups.get(`${p.parentId}/${p.cls}`) ?? []), p]);
  return [...groups.values()].filter(g => g.length > 1);
}
