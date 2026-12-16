// 同款家具这条线索在真实数据里成不成立，以及哪些场景能用来测它。
// 对每个抽屉，看别的家具上的抽屉：同款家具上的同款抽屉（twin）、同款家具上的另一层抽屉（twin furniture）、
// 只是面板一样大（same face）、都不一样（different），
// 各有多少对的行程一样（差两成以内）。再列出能出「同款」试次的场景：被碰的抽屉在别的家具上有 twin。
//   node scripts/probes/fix_propagation_twins.mjs
import fs from 'node:fs';
import { grade, initialJoint, likeness } from '../../harness/fix_propagation.mjs';
import { chooseTouched, loadTable } from './fix_propagation_pilot.mjs';

const scenes = fs.readdirSync('work/data/articulate3d').filter(f => f.endsWith('_artic.json')).map(f => f.slice(0, 10));
const tally = { twin: [0, 0], 'twin furniture': [0, 0], 'same face': [0, 0], different: [0, 0] }, rows = [];
for (const scene of scenes) {
  const table = loadTable(scene);
  const drawers = table.panels.filter(p => p.cls === 'drawer' && p.truth.kind === 'sliding');
  for (const p of drawers) for (const q of drawers) {
    if (p === q || p.parentId === q.parentId) continue;
    const like = likeness(table, p, q);
    tally[like][1] += 1; tally[like][0] += grade(p.truth, q.truth, 'extent') === 'right';
  }
  const initial = new Map(table.panels.map(p => [p.id, initialJoint(p)]));
  const trials = chooseTouched(table, initial, { perScene: 2, types: ['travel'], twins: true });
  if (!trials.length) continue;
  const cells = trials.flatMap(t => {
    const touched = table.panels.find(p => p.id === t.touched);
    return table.panels.filter(p => p.cls === 'drawer' && p.parentId !== touched.parentId).map(p => ({ like: likeness(table, touched, p), copy: grade(touched.truth, p.truth, 'extent') }));
  });
  const count = (like, copy) => cells.filter(c => c.like === like && (!copy || c.copy === copy)).length;
  rows.push({ scene, trials: trials.length, panels: table.panels.length, twin: count('twin'), twinRight: count('twin', 'right'), same: count('same face'), sameRight: count('same face', 'right'), touched: trials.map(t => t.touched).join(' ') });
}
for (const [like, [k, n]] of Object.entries(tally)) console.log(`drawers on different furniture, ${like}: travel agrees in ${(100 * k / n).toFixed(1)}% (${k}/${n}) of ordered pairs`);
console.log(`\n${rows.length} scenes have a trial whose touched drawer has a twin on other furniture`);
console.log('scene\ttrials\tpanels\ttwin cells\tof which copying is right\tsame-face cells\tof which copying is right\ttouched');
for (const r of rows.sort((a, b) => b.twin + b.same - a.twin - a.same)) console.log([r.scene, r.trials, r.panels, r.twin, r.twinRight, r.same, r.sameRight, r.touched].join('\t'));
