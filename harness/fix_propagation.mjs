// fix_propagation.mjs — 「一次修改该推多远」的量具：把面板表写成一份场景代码，读回改过的代码，逐格判对错。
// 面板表来自 articulated_scene.mjs。一格 = 一块面板的一项属性（kind、side、extent）。
import vm from 'node:vm';

/** 模板式的初始场景：同类填同一个典型值，谁也没碰过。prior = 'handle' 时，有把手线索的门先按「铰链在把手对面」填。 */
export const TYPICAL = { hinged: { kind: 'hinged', edge: 'left', maxAngle: 90 }, sliding: { kind: 'sliding', direction: 'out', travel: 0.25 } };
export function initialJoint(panel, prior = 'typical') {
  if (panel.cls === 'drawer') return { ...TYPICAL.sliding };
  const cued = prior === 'handle' ? handleCue(panel) : null;
  return { ...TYPICAL.hinged, ...(cued ? { edge: cued } : {}) };
}

/** 把手明显偏在面板一边时，铰链多半在另一边。先看左右，把手不偏左右才看上下；不偏就没有线索。 */
export function handleCue(panel) {
  if (!panel.handle) return null;
  const [r, u] = [panel.handle[0] / (panel.size[0] / 2), panel.handle[1] / (panel.size[1] / 2)];
  return Math.abs(r) >= 0.3 ? (r > 0 ? 'left' : 'right') : Math.abs(u) >= 0.3 ? (u > 0 ? 'bottom' : 'top') : null;
}

const HANDLE_DOC = {
  true: `//   geometry.handle  where its handle is, as an offset from the middle of the panel [to the right, up],
//                    as seen by a person facing the front. Absent when the scan shows no handle.
`,
  world: `//   geometry.handleAt  position of its handle in the room, [x, y, z]. Absent when the scan shows no handle.
`,
  false: "",
};
const header = handles => `// scene.js: the movable panels (doors, windows, drawers) of one scanned room. Metres and degrees; z is up.
//
// Reliable: every position, size and handle location below was measured from a 3D scan of the real room.
// Not reliable: the joints. They were filled in with typical values before anyone operated anything in the room.
//
// panel(id, geometry, joint)
//   geometry.center  middle of the panel when it is closed, [x, y, z]
//   geometry.size    [width, height] of the panel
//   geometry.facing  horizontal direction [x, y] that its front faces; a person using it stands on that side
${HANDLE_DOC[handles]}//   joint            hinged(edge, maxAngle): swings toward the person about a hinge along that edge of the panel.
//                      edge is 'left' | 'right' | 'top' | 'bottom' as seen by a person facing the front; maxAngle in degrees.
//                    sliding(direction, travel): moves without turning.
//                      direction is 'out' (toward the person) | 'left' | 'right' | 'up' | 'down'; travel in metres.
//                    A value you cannot determine may be written as 'unknown'. The simulator keeps such a panel
//                    locked and schedules it to be tried in the real room.
// The simulator reads the array \`parts\` after running this file.
const parts = [];
const hinged = (edge, maxAngle) => ({ kind: 'hinged', edge, maxAngle });
const sliding = (direction, travel) => ({ kind: 'sliding', direction, travel });
const panel = (id, geometry, joint) => parts.push({ id, ...geometry, joint });
`;

/** 把手在房间里的位置：面板中心，沿面板往右、往上各走把手的偏移。 */
function handleInRoom(p) {
  const [fx, fy] = p.facing, right = [-fy, fx, 0];        // 人面对正面时的右手边 = (-facing) × 上
  return [p.center[0] + right[0] * p.handle[0], p.center[1] + right[1] * p.handle[0], p.center[2] + p.handle[1]].map(v => Math.round(v * 100) / 100);
}

const call = j => j.kind === 'hinged' ? `hinged('${j.edge}', ${j.maxAngle})` : `sliding('${j.direction}', ${j.travel})`;

/**
 * 场景代码。joints 是 id → 关节。style = 'flat' 每块面板把关节写在自己那一行；
 * 'shared' 每一类有一个带默认关节的函数，和默认值一样的面板不写关节。
 * hierarchy = false 时不告诉哪块面板属于哪件家具：编号换成 opaqueIds 的、顺序打乱、家具的盒子单独列在前面，每块面板多写一个 what（类别）。
 * handles：true 把手写成面板上的偏移（往右、往上）；'world' 写成房间里的坐标，要自己换算；false 不写。
 */
export function writeScene(table, joints, { style = 'flat', handles = true, hierarchy = true } = {}) {
  const lines = [header(handles)];
  const geometryOf = p => `center: [${p.center.join(', ')}], size: [${p.size.join(', ')}], facing: [${p.facing.slice(0, 2).join(', ')}]${handles && p.handle ? (handles === 'world' ? `, handleAt: [${handleInRoom(p).join(', ')}]` : `, handle: [${p.handle.join(', ')}]`) : ''}`;
  if (!hierarchy) {
    lines.push('// Furniture boxes found in the scan (which panel belongs to which is not recorded):');
    for (const f of table.furniture) lines.push(`//   ${f.cls}: box centre [${f.center.join(', ')}], box edge lengths [${f.size.join(', ')}]`);
    lines.push('');
    const shown = opaqueIds(table);
    for (const p of [...table.panels].sort((a, b) => shown.get(a.id).localeCompare(shown.get(b.id)))) {
      lines.push(`panel('${shown.get(p.id)}', { what: '${p.cls}', ${geometryOf(p)} }, ${call(joints.get(p.id))});`);
    }
    return lines.join('\n') + '\n';
  }
  const helper = cls => cls.replace(/ (\w)/g, (_, c) => c.toUpperCase());
  const classes = [...new Set(table.panels.map(p => p.cls))];
  if (style === 'shared') {
    for (const cls of classes) lines.push(`const ${helper(cls)} = (id, geometry, joint = ${call(initialJoint({ cls }))}) => panel(id, geometry, joint);`);
    lines.push('');
  }
  const groups = new Map();
  for (const p of table.panels) groups.set(p.parentId, [...(groups.get(p.parentId) ?? []), p]);
  for (const [parentId, panels] of groups) {
    const f = table.furniture.find(f => f.id === parentId);
    lines.push(f ? `// ${parentId}: ${f.cls}, box centre [${f.center.join(', ')}], box edge lengths [${f.size.join(', ')}]` : `// ${parentId}`);
    for (const p of panels) {
      const geometry = `{ ${geometryOf(p)} }`;
      const joint = joints.get(p.id);
      if (style === 'shared') {
        const same = call(joint) === call(initialJoint({ cls: p.cls }));
        lines.push(`${helper(p.cls)}('${p.id}', ${geometry}${same ? '' : `, ${call(joint)}`});`);
      } else {
        lines.push(`panel('${p.id}', ${geometry}, ${call(joint)});`);
      }
    }
    lines.push('');
  }
  return lines.join('\n');
}

/** 不给层级时每块面板在代码里叫什么：panel_01、panel_02……顺序是固定的伪随机，同一张表每次一样。返回 真实 id → 代码里的 id。 */
export function opaqueIds(table) {
  let seed = 12345;
  const next = () => (seed = (seed * 1103515245 + 12345) % 2147483648);
  const order = table.panels.map(p => [next(), p.id]).sort((a, b) => a[0] - b[0]);
  return new Map(order.map(([, id], i) => [id, `panel_${String(i + 1).padStart(2, '0')}`]));
}

/** 跑一份场景代码，返回 id → 关节。代码出错就原样抛出。 */
export function runScene(source) {
  const parts = vm.runInNewContext(`(function () {\n${source}\n;return parts; })()`, {}, { timeout: 2000 });
  return new Map(parts.map(p => [p.id, p.joint && typeof p.joint === 'object' ? { ...p.joint } : p.joint]));
}

export const PROPERTIES = ['kind', 'side', 'extent'];
const sideOf = j => j.kind === 'hinged' ? j.edge : j.direction;
const extentOf = j => j.kind === 'hinged' ? j.maxAngle : j.travel;

/** 一格判成 right、wrong 还是 unknown（写了 'unknown'）。连续量差两成以内算对；类型错了，另外两项也算错。 */
export function grade(joint, truth, property) {
  if (joint === 'unknown' || joint?.kind === 'unknown') return 'unknown';
  if (!joint || typeof joint !== 'object') return 'wrong';
  if (property === 'kind') return joint.kind === truth.kind ? 'right' : 'wrong';
  if (joint.kind !== truth.kind) return 'wrong';
  const value = property === 'side' ? sideOf(joint) : extentOf(joint);
  if (value === 'unknown' || value === null || value === undefined) return 'unknown';
  if (property === 'side') return value === sideOf(truth) ? 'right' : 'wrong';
  return typeof value === 'number' && Math.abs(value - extentOf(truth)) <= 0.2 * extentOf(truth) ? 'right' : 'wrong';
}

/**
 * 碰过面板 touched 之后，其余每块面板每项属性是一格。每格记下：
 *   relation  和被碰的那块是什么关系：same furniture（同一件家具下的同类）、other furniture（别处的同类）、other class
 *   corrected 这项属性在被碰的那块上是不是被纠正了（初始值是错的）
 *   initial   初始值在这一格上对不对
 *   copy      把被碰那块的真值照抄到这一格，对不对
 *   cue       这块面板有没有把手线索、线索指的边和真值一不一样（只对转动面板的 side 有意义）
 *   likeness  别的家具上的同类面板和被碰那块像到什么程度，见 likeness()
 *   block     同一件家具里的兄弟和被碰那块是不是挨着的一组，见 faceGap()
 */
export function cells(table, initial, touchedId) {
  const touched = table.panels.find(p => p.id === touchedId);
  const out = [];
  for (const p of table.panels) {
    if (p.id === touchedId) continue;
    const relation = p.cls !== touched.cls ? 'other class' : p.parentId === touched.parentId ? 'same furniture' : 'other furniture';
    for (const property of PROPERTIES) {
      out.push({
        id: p.id, property, relation,
        corrected: grade(initial.get(touchedId), touched.truth, property) !== 'right',
        initial: grade(initial.get(p.id), p.truth, property),
        copy: grade(touched.truth, p.truth, property),
        cue: p.truth.kind === 'hinged' && handleCue(p) ? (handleCue(p) === p.truth.edge ? 'agrees' : 'misleads') : 'none',
        likeness: relation === 'other furniture' ? likeness(table, touched, p) : null,
        block: relation === 'same furniture' ? (faceGap(touched, p) > BLOCK_GAP ? 'separate block' : 'same block') : null,
      });
    }
  }
  return out;
}

/**
 * 别的家具上的同类面板和被碰的那块有多像：
 *   twin            两件家具同款（同类、盒子三条边都差一成以内），而且两块面板一样大
 *   twin furniture  家具同款，但这块面板和被碰的那块不一样大（同款家具上的另一层抽屉）
 *   same face       面板一样大，但家具不是同款（长得像，其实不是一回事）
 *   different       家具不是同款，面板也不一样大
 */
/**
 * 两块面板的面在水平方向上隔开多远：中心的水平距离减去两个半宽。上下叠着的是负的，并排紧挨着的两列是 0 左右。
 * 标注里同一件「家具」有时是隔着一米的两组抽屉；隔开超过 BLOCK_GAP 的算另一组（separate block），这是从代码里看得见的。
 */
export const BLOCK_GAP = 0.2;
export function faceGap(a, b) {
  return Math.hypot(a.center[0] - b.center[0], a.center[1] - b.center[1]) - (a.size[0] + b.size[0]) / 2;
}

export function likeness(table, touched, panel) {
  const within = (a, b) => Math.abs(a - b) <= 0.1 * Math.max(a, b);
  const sameFace = [0, 1].every(i => within(touched.size[i], panel.size[i]));
  const [f, g] = [touched, panel].map(p => table.furniture.find(x => x.id === p.parentId));
  const sizes = x => [...x.size].sort((a, b) => a - b);
  const sameFurniture = Boolean(f && g && f.cls === g.cls && [0, 1, 2].every(i => within(sizes(f)[i], sizes(g)[i])));
  return sameFurniture ? (sameFace ? 'twin' : 'twin furniture') : (sameFace ? 'same face' : 'different');
}

/** 一格在改过的场景里的结果：对错，以及这格的值是不是变成了被碰那块的真值（推过来了）。 */
export function outcome(cell, table, initial, edited, touchedId) {
  const panel = table.panels.find(p => p.id === cell.id), touched = table.panels.find(p => p.id === touchedId);
  const joint = edited.get(cell.id);
  const changed = JSON.stringify(joint) !== JSON.stringify(initial.get(cell.id));
  return {
    grade: grade(joint, panel.truth, cell.property),
    changed,
    propagated: changed && joint && typeof joint === 'object' && grade(joint, touched.truth, cell.property) === 'right'
      && grade(initial.get(cell.id), touched.truth, cell.property) !== 'right',
  };
}

/** 不用模型的几种做法，都从初始场景出发、把被碰的那块改成真值，区别在还改谁。 */
export const REFERENCES = {
  // 只改碰过的
  'touched only': (table, initial, touched) => new Map(initial).set(touched.id, { ...touched.truth }),
  // 强一致：同一件家具下的同类全部照抄
  'copy within furniture': (table, initial, touched) => new Map([...initial].map(([id, j]) => {
    const p = table.panels.find(p => p.id === id);
    return [id, p.cls === touched.cls && p.parentId === touched.parentId ? { ...touched.truth } : j];
  })),
  // 强一致：全场景的同类全部照抄
  'copy across scene': (table, initial, touched) => new Map([...initial].map(([id, j]) => {
    const p = table.panels.find(p => p.id === id);
    return [id, p.cls === touched.cls ? { ...touched.truth } : j];
  })),
  // 按物理常识分开处理：类型和行程在同一件家具里照抄；铰链在哪边不照抄，有把手的按「铰链在把手对面」，没把手的不动
  'by property': (table, initial, touched) => new Map([...initial].map(([id, j]) => {
    const p = table.panels.find(p => p.id === id);
    if (id === touched.id) return [id, { ...touched.truth }];
    let joint = { ...j };
    if (p.cls === touched.cls && p.parentId === touched.parentId) {
      joint = touched.truth.kind === 'sliding' ? { ...touched.truth } : { ...touched.truth, edge: joint.kind === 'hinged' ? joint.edge : TYPICAL.hinged.edge };
    }
    if (joint.kind === 'hinged' && handleCue(p)) joint.edge = handleCue(p);
    return [id, joint];
  })),
};
// 在「按属性分开处理」之上，滑动面板的类型和行程也照抄到同款家具上。只用代码里看得见的东西（家具的类别和盒子尺寸）。
// 「按属性分开处理」，但滑动面板的类型和行程只照抄给同一组的兄弟，隔开的另一组不动。只用代码里看得见的布局。
REFERENCES['by property, within block'] = (table, initial, touched) => {
  const joints = REFERENCES['by property'](table, initial, touched);
  if (touched.truth.kind !== 'sliding') return joints;
  for (const p of table.panels) {
    if (p.id !== touched.id && p.cls === touched.cls && p.parentId === touched.parentId && faceGap(touched, p) > BLOCK_GAP) joints.set(p.id, { ...initial.get(p.id) });
  }
  return joints;
};
REFERENCES['by property, twins too'] = (table, initial, touched) => {
  const joints = REFERENCES['by property'](table, initial, touched);
  if (touched.truth.kind !== 'sliding') return joints;
  for (const p of table.panels) {
    if (p.cls === touched.cls && p.parentId !== touched.parentId && likeness(table, touched, p).startsWith('twin')) joints.set(p.id, { ...touched.truth });
  }
  return joints;
};
