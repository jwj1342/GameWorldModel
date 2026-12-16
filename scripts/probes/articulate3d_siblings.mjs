// 真实场景里，长得像的兄弟部件有多少，关节参数一不一样。
// 读 Articulate3D（ScanNet++ 上人工标的部件和关节）的 *_artic.json。兄弟 = 同一场景里、同一个父物体下、同一类的可动部件
// （比如同一个柜子的四扇门）；宽松的兄弟 = 同一场景里同一类的可动部件。对每一对兄弟问：把甲的参数照抄给乙，乙对不对。
//   node scripts/probes/articulate3d_siblings.mjs work/data/articulate3d
import { readdirSync, readFileSync } from 'node:fs';

const dir = process.argv[2];
const parts = [];
let missing = 0; // 有几条关节指向的部件在部件表里没有（数据本身如此），单独报出来
for (const f of readdirSync(dir).filter(f => f.endsWith('_artic.json'))) {
  const { data } = JSON.parse(readFileSync(`${dir}/${f}`, 'utf8'));
  const label = Object.fromEntries(data.parts.map(p => [p.pid, p.label]));
  for (const a of data.articulations) {
    if (!label[a.pid]) { missing += 1; continue; }
    const [cls, ...path] = label[a.pid].split('.');
    const span = a.rangeMax - a.rangeMin;
    const sign = Math.sign(a.rangeMax + a.rangeMin) || 1;
    parts.push({ scene: f.slice(0, 10), cls, parent: path.slice(0, -1).join('.'), type: a.type, axis: a.axis, opening: a.axis.map(v => v * sign), span });
  }
}

const dot = (u, v) => u.reduce((s, x, i) => s + x * v[i], 0);
const checks = {
  type: (p, q) => p.type === q.type,
  axis_parallel: (p, q) => Math.abs(dot(p.axis, q.axis)) > 0.95,
  same_opening: (p, q) => dot(p.opening, q.opening) > 0.95,
  mirrored: (p, q) => dot(p.opening, q.opening) < -0.95,
  span_within_10pct: (p, q) => Math.abs(p.span - q.span) <= 0.1 * Math.max(p.span, q.span),
};

function groups(key) {
  const by = new Map();
  for (const p of parts) by.set(key(p), [...(by.get(key(p)) ?? []), p]);
  return [...by.values()].filter(g => g.length > 1);
}

function report(name, gs) {
  const inGroups = gs.reduce((s, g) => s + g.length, 0);
  console.log(`\n== ${name}: ${gs.length} groups, ${inGroups} of ${parts.length} parts (${(100 * inGroups / parts.length).toFixed(1)}%) have a sibling`);
  const classes = [...new Set(gs.map(g => g[0].cls))];
  const counts = classes.map(c => [c, gs.filter(g => g[0].cls === c).reduce((s, g) => s + g.length, 0)]).sort((a, b) => b[1] - a[1]);
  console.log('class\tparts\tpairs\t' + Object.keys(checks).join('\t'));
  for (const [cls] of [['all'], ...counts.slice(0, 8)]) {
    const pairs = gs.filter(g => cls === 'all' || g[0].cls === cls)
      .flatMap(g => g.flatMap((p, i) => g.filter((_, j) => j !== i).map(q => [p, q])));
    const n = cls === 'all' ? inGroups : counts.find(c => c[0] === cls)[1];
    const rates = Object.values(checks).map(f => (100 * pairs.filter(([p, q]) => f(p, q)).length / pairs.length).toFixed(1));
    console.log(`${cls}\t${n}\t${pairs.length}\t${rates.join('\t')}`);
  }
}

console.log(`${missing} articulations point to a part missing from the part list; skipped`);
console.log(`${parts.length} articulated parts in ${new Set(parts.map(p => p.scene)).size} scenes`);
report('siblings: same scene, same parent object, same class', groups(p => `${p.scene}|${p.parent}|${p.cls}`));
report('loose siblings: same scene, same class', groups(p => `${p.scene}|${p.cls}`));

const spans = new Map();
for (const p of parts.filter(p => p.type === 'rotation')) {
  const d = Math.round(p.span * 180 / Math.PI);
  spans.set(d, (spans.get(d) ?? 0) + 1);
}
console.log('\nmost common rotation spans (degrees: parts), to spot annotation defaults:');
console.log([...spans].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([d, n]) => `${d}: ${n}`).join(', '));
