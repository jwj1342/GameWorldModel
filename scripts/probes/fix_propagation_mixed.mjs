// 同一件家具里行程不一致的抽屉组有多少，例外从抽屉面的大小看不看得出来，以及哪些场景能出这种试次。
//   node scripts/probes/fix_propagation_mixed.mjs
import fs from 'node:fs';
import { siblingGroups } from '../../harness/articulated_scene.mjs';
import { grade, initialJoint } from '../../harness/fix_propagation.mjs';
import { chooseTouched, loadTable } from './fix_propagation_pilot.mjs';

const scenes = fs.readdirSync('work/data/articulate3d').filter(f => f.endsWith('_artic.json')).map(f => f.slice(0, 10));
const within = (a, b) => Math.abs(a - b) <= 0.1 * Math.max(a, b);
let groups = 0, mixedGroups = 0;
const face = { same: [0, 0], different: [0, 0] }, rows = [];
for (const scene of scenes) {
  const table = loadTable(scene);
  for (const g of siblingGroups(table.panels)) {
    if (g[0].cls !== 'drawer' || g.length < 3 || !g.every(p => p.truth.kind === 'sliding' && p.truth.direction === 'out')) continue;
    groups += 1;
    const agree = (p, q) => grade(p.truth, q.truth, 'extent') === 'right';
    if (g.every(p => agree(g[0], p))) continue;
    mixedGroups += 1;
    for (const p of g) for (const q of g) {
      if (p === q) continue;
      const key = [0, 1].every(i => within(p.size[i], q.size[i])) ? 'same' : 'different';
      face[key][1] += 1; face[key][0] += agree(p, q);
    }
  }
  const initial = new Map(table.panels.map(p => [p.id, initialJoint(p)]));
  const trials = chooseTouched(table, initial, { perScene: 2, types: ['travel'], mixed: true });
  for (const t of trials) {
    const touched = table.panels.find(p => p.id === t.touched);
    const siblings = table.panels.filter(p => p !== touched && p.cls === 'drawer' && p.parentId === touched.parentId);
    const holds = siblings.filter(p => grade(touched.truth, p.truth, 'extent') === 'right').length;
    rows.push({ scene, touched: touched.id, travel: touched.truth.travel, siblings: siblings.map(p => p.truth.travel).join(' '), holds, not: siblings.length - holds });
  }
}
console.log(`${mixedGroups} of ${groups} drawer groups (3 or more drawers on one piece of furniture) do not share one travel`);
for (const [k, [a, n]] of Object.entries(face)) console.log(`inside those groups, pairs whose fronts are the ${k} size: travel agrees in ${(100 * a / n).toFixed(1)}% (${a}/${n})`);
console.log(`\n${rows.length} trials in ${new Set(rows.map(r => r.scene)).size} scenes`);
console.log('scene\ttouched\tits travel\tsiblings\tholds for\tdoes not hold for');
for (const r of rows) console.log([r.scene, r.touched, r.travel, r.siblings, r.holds, r.not].join('\t'));
