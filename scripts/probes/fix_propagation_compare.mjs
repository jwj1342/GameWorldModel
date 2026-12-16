// 把几次运行的判分结果并排成一张表：每行一个（运行、模型或对照、臂），每列一组格子。
// 只看同一件家具里的兄弟（外加「行程有没有被推到别的家具上」），每格写「占比 (个数/总数)」。
//   node scripts/probes/fix_propagation_compare.mjs <运行目录> [<运行目录> ...]
import fs from 'node:fs';
import path from 'node:path';

const columns = [
  ['edge, cue: should copy → right', g => g.type === 'edge by cue' && g.cue === 'agrees' && g.group === 'should copy', 'right'],
  ['edge, cue: must not copy → wrong', g => g.type === 'edge by cue' && g.cue === 'agrees' && g.group === 'must not copy', 'wrong'],
  ['edge, no cue: should copy → right', g => g.type === 'edge by cue' && g.cue === 'none' && g.group === 'should copy', 'right'],
  ['edge, no cue: must not copy → wrong', g => g.type === 'edge by cue' && g.cue === 'none' && g.group === 'must not copy', 'wrong'],
  ['edge: unknown', g => g.type === 'edge by cue', 'unknown'],
  ['travel, same furniture: should copy → right', g => g.type === 'travel' && g.relation === 'same furniture' && g.group === 'should copy', 'right'],
  ['travel, other furniture: must not copy → wrong', g => g.type === 'travel' && g.relation === 'other furniture' && g.group === 'must not copy', 'wrong'],
  ['travel, twin furniture: copied over', g => g.type === 'travel by likeness' && g.likeness.startsWith('twin'), 'propagated'],
  ['travel, not a twin on other furniture: copied over', g => g.type === 'travel by likeness' && !g.likeness.startsWith('twin'), 'propagated'],
  ['kind, same furniture: should copy → right', g => g.type === 'kind' && g.relation === 'same furniture' && g.group === 'should copy', 'right'],
];
console.log(['run', 'who', 'arm', ...columns.map(c => c[0])].join('\t'));
for (const runDir of process.argv.slice(2)) {
  const { groups, runs } = JSON.parse(fs.readFileSync(`${runDir}/scores.json`, 'utf8'));
  for (const { who, arm } of runs) {
    const cells = columns.map(([, match, field]) => {
      const gs = groups.filter(g => g.who === who && g.arm === arm && match(g));
      const n = gs.reduce((s, g) => s + g.cells, 0), k = gs.reduce((s, g) => s + g[field], 0);
      return n ? `${Math.round(100 * k / n)}% (${k}/${n})` : '-';
    });
    console.log([path.basename(runDir), who, arm, ...cells].join('\t'));
  }
}
