// 真实场景里，兄弟面板（同一件家具下的同类门、柜门、窗、抽屉）哪些关节属性是共有的、哪些是各自的。
// 和 articulate3d_siblings.mjs 的区别：这里用了每个部件的包围盒，把开着被扫到的门转回关着的姿态，
// 铰链在哪条边、往哪边滑都是在面板自己的正面坐标里说的，不再靠轴向量的符号。
//   node scripts/probes/articulate3d_sharing.mjs work/data/articulate3d work/data/articulate3d_parts [场景号 ...]
// 不给场景号就统计全部场景并按「有多少组可用的兄弟」排出前 30 个；给了就只统计这几个，并逐个场景打印。
import { readdirSync, readFileSync } from 'node:fs';
import { frontIsConsistent, sceneTable, siblingGroups } from '../../harness/articulated_scene.mjs';

const [articDir, boxDir, ...only] = process.argv.slice(2);
const scenes = only.length ? only : readdirSync(articDir).filter(f => f.endsWith('_artic.json')).map(f => f.slice(0, 10));
const pct = (n, d) => d ? `${(100 * n / d).toFixed(1)}% (${n}/${d})` : `- (0/0)`;

const tables = new Map(), skipped = {};
for (const scene of scenes) {
  const artic = JSON.parse(readFileSync(`${articDir}/${scene}_artic.json`, 'utf8')).data;
  const boxes = JSON.parse(readFileSync(`${boxDir}/${scene}_boxes.json`, 'utf8'));
  const table = sceneTable(artic, boxes);
  tables.set(scene, table);
  for (const [k, v] of Object.entries(table.skipped)) skipped[k] = (skipped[k] ?? 0) + v;
}
const all = [...tables.values()].flatMap(t => t.panels);
console.log(`${scenes.length} scenes, ${all.length} panels in the table`);
console.log('left out:', JSON.stringify(skipped));
for (const cls of ['door', 'cabinet door', 'window', 'drawer']) {
  const ps = all.filter(p => p.cls === cls);
  const kinds = {};
  for (const p of ps) { const k = p.truth.kind === 'hinged' ? `hinged ${p.truth.edge}` : `sliding ${p.truth.direction}`; kinds[k] = (kinds[k] ?? 0) + 1; }
  console.log(`  ${cls}: ${ps.length}`, JSON.stringify(kinds), `with a handle: ${ps.filter(p => p.handle).length}`);
}

// 自检：每块面板的正面有三个独立判断（开的时候往哪边走、背离家具中心、把手凸出来的一边），两两对一下。
// 家具上的门只能往外开，所以 swing 和 furniture 一致的比例同时核了「绕轴右手转」和「往不是 0 的那头开」。
const agree = (ps, x, y) => { const both = ps.filter(p => p.front[x] && p.front[y]); return pct(both.filter(p => p.front[x] === p.front[y]).length, both.length); };
for (const [name, ps] of [["hinged doors and cabinet doors", all.filter(p => p.truth.kind === "hinged" && p.cls !== "window")], ["windows", all.filter(p => p.cls === "window")], ["drawers", all.filter(p => p.cls === "drawer")]]) {
  console.log(`self-check, ${name}: swing vs furniture ${agree(ps, "swing", "furniture")}; swing vs handle ${agree(ps, "swing", "handle")}; furniture vs handle ${agree(ps, "furniture", "handle")}`);
}
const consistent = all.filter(frontIsConsistent);
console.log(`panels whose front is unambiguous: ${pct(consistent.length, all.length)}; everything below uses only these`);
for (const t of tables.values()) t.panels = t.panels.filter(frontIsConsistent);
all.length = 0; all.push(...consistent);

// 把手这条线索有多准：把手明显偏在一边的转动面板里，铰链在另一边的占多少。
const cue = p => {
  if (!p.handle) return null;
  const [r, u] = [p.handle[0] / (p.size[0] / 2), p.handle[1] / (p.size[1] / 2)];
  return Math.abs(r) >= 0.3 ? (r > 0 ? 'left' : 'right') : Math.abs(u) >= 0.3 ? (u > 0 ? 'bottom' : 'top') : null;   // 先看左右，把手不偏左右才看上下
};
for (const cls of ['door', 'cabinet door', 'window']) {
  const hinged = all.filter(p => p.cls === cls && p.truth.kind === 'hinged');
  const cued = hinged.filter(p => cue(p));
  console.log(`handle cue, ${cls}: ${pct(cued.length, hinged.length)} of hinged panels have an off-centre handle; hinge is on the opposite edge in ${pct(cued.filter(p => cue(p) === p.truth.edge).length, cued.length)}`);
}

// 行程的分布：模板式的初始场景会给同类填同一个典型值，看真值离典型值多远。
const quantiles = xs => { const v = [...xs].sort((a, b) => a - b); return [0.1, 0.25, 0.5, 0.75, 0.9].map(q => v[Math.floor(q * (v.length - 1))]).join(" / "); };
for (const cls of ["door", "cabinet door", "window"]) console.log(`max angle (deg), ${cls}: 10/25/50/75/90th percentile ${quantiles(all.filter(p => p.cls === cls && p.truth.kind === "hinged").map(p => p.truth.maxAngle))}`);
console.log(`travel (m), drawer: 10/25/50/75/90th percentile ${quantiles(all.filter(p => p.cls === "drawer" && p.truth.kind === "sliding").map(p => p.truth.travel))}`);

// 兄弟之间：把甲的真值照抄给乙，乙对不对。连续量差两成以内算对。
const side = p => p.truth.kind === 'hinged' ? p.truth.edge : p.truth.direction;
const extent = p => p.truth.kind === 'hinged' ? p.truth.maxAngle : p.truth.travel;
const checks = {
  kind: (p, q) => p.truth.kind === q.truth.kind,
  side: (p, q) => p.truth.kind === q.truth.kind && side(p) === side(q),
  extent: (p, q) => p.truth.kind === q.truth.kind && Math.abs(extent(p) - extent(q)) <= 0.2 * extent(q),
};
function pairStats(name, groupsOf) {
  console.log(`\n== ${name}`);
  console.log('class\tpanels\tpairs\tkind\tside\textent');
  for (const cls of ['door', 'cabinet door', 'window', 'drawer']) {
    const groups = [...tables.values()].flatMap(t => groupsOf(t.panels)).filter(g => g[0].cls === cls);
    const pairs = groups.flatMap(g => g.flatMap((p, i) => g.filter((_, j) => j !== i).map(q => [p, q])));
    const rates = Object.values(checks).map(f => pairs.length ? (100 * pairs.filter(([p, q]) => f(p, q)).length / pairs.length).toFixed(1) : '-');
    console.log(`${cls}\t${groups.reduce((s, g) => s + g.length, 0)}\t${pairs.length}\t${rates.join('\t')}`);
  }
}
pairStats('siblings: same furniture, same class', siblingGroups);
pairStats('same class anywhere in the scene', panels => {
  const by = new Map();
  for (const p of panels) by.set(p.cls, [...(by.get(p.cls) ?? []), p]);
  return [...by.values()].filter(g => g.length > 1);
});

// 每个场景：有几组三块以上的兄弟、组内铰链边是不是混着的。
const rows = [...tables].map(([scene, t]) => {
  const groups = siblingGroups(t.panels).filter(g => g.length >= 3);
  const mixed = groups.filter(g => g[0].truth.kind === 'hinged' && new Set(g.map(side)).size > 1);
  return { scene, panels: t.panels.length, groups: groups.length, inGroups: groups.reduce((s, g) => s + g.length, 0), mixedHinge: mixed.length,
    classes: [...new Set(groups.map(g => g[0].cls))].join('+'), handles: t.panels.filter(p => p.handle).length,
    sliding: t.panels.filter(p => p.cls !== 'drawer' && p.truth.kind === 'sliding').length };
}).sort((a, b) => b.mixedHinge - a.mixedHinge || b.inGroups - a.inGroups);
console.log('\nscene\tpanels\tgroups>=3\tin groups\tgroups with mixed hinge edge\tsliding doors\twith handle\tclasses');
for (const r of rows.slice(0, only.length ? rows.length : 30)) console.log([r.scene, r.panels, r.groups, r.inGroups, r.mixedHinge, r.sliding, r.handles, r.classes].join('\t'));

if (only.length) {
  for (const [scene, t] of tables) {
    console.log(`\n-- ${scene}`);
    for (const g of siblingGroups(t.panels)) {
      console.log(`  ${g[0].parentId} ${g[0].cls} x${g.length}: ` + g.map(p => `${side(p)}/${extent(p)}${p.handle ? `/h${cue(p) ? '→' + cue(p) : '·'}` : ''}`).join('  '));
    }
  }
}

// 不同家具上的抽屉：面板大小差不多的（宽和高都差一成以内），行程是不是也一样。看「同款」能不能跨家具当线索。
{
  const pairs = [...tables.values()].flatMap(t => {
    const ds = t.panels.filter(p => p.cls === 'drawer' && p.truth.kind === 'sliding');
    return ds.flatMap(p => ds.filter(q => q !== p && q.parentId !== p.parentId).map(q => [p, q]));
  });
  const sameSize = ([p, q]) => [0, 1].every(i => Math.abs(p.size[i] - q.size[i]) <= 0.1 * Math.max(p.size[i], q.size[i]));
  const alike = pairs.filter(sameSize), unlike = pairs.filter(pq => !sameSize(pq));
  console.log(`\ndrawers on different furniture: travel agrees for ${pct(alike.filter(([p, q]) => checks.extent(p, q)).length, alike.length)} of pairs whose fronts are the same size, ${pct(unlike.filter(([p, q]) => checks.extent(p, q)).length, unlike.length)} of pairs whose fronts differ`);
}
