// summarize_sync_rows.mjs — 把若干份 harness/world_sync.mjs 的 report.json 汇成一张表。
//
//   node scripts/probes/summarize_sync_rows.mjs RUN_DIR [RUN_DIR ...]
//
// 只算有东西动的事件：现实里或者任何一行的预测里有部件挪了 2 厘米以上。对着固定的东西空推、谁都预测对的事件不算。
// 每条流、每一行：按「谁动了」和按厘米预测对的事件数；收下的改动数（不算位姿对齐和直接看出来的拆分）、
// 其中现实里没发生过的、现实里的变化有几条被收下过；流结束时刚体划分和现实一不一样。
import fs from 'node:fs';
import path from 'node:path';

const key = (e) => `${e.op}(${e.target ?? e.id}${e.into ? "->" + e.into : ""})`;
for (const dir of process.argv.slice(2)) {
  const report = JSON.parse(fs.readFileSync(path.join(dir, 'report.json'), 'utf8'));
  const truth = new Set([...report.hidden, ...report.changes.map(c => c.edit)].map(key));
  const rows = Object.entries(report.variants).map(([name, v]) => [name, v, v.log.filter(r => r.step !== 'initial')]);
  const live = rows[0][2].map((_, k) => rows.some(([, , steps]) => steps[k].moved > 0));
  const n = live.filter(Boolean).length;
  console.log(`\n== ${dir}: ${report.changes.length} changes, ${n} of ${live.length} events with something moving`);
  console.log(`${'row'.padEnd(20)} ${'who'.padStart(4)} ${'cm'.padStart(4)}  edits false found  same-structure  seconds`);
  for (const [name, v, steps] of rows) {
    const learned = v.learned.filter(e => e.op !== 'split').map(key);
    const learns = name.startsWith('repair') || name.includes('infer') || name === 'appear';
    const wrong = learns ? learned.filter(e => !truth.has(e)).length : '-';
    const found = learns ? `${[...truth].filter(t => learned.includes(t)).length}/${truth.size}` : '-';
    const right = (field) => steps.filter((r, k) => live[k] && r[field]).length;
    console.log(`${name.padEnd(20)} ${String(right('who')).padStart(4)} ${String(right('right')).padStart(4)}  ${String(learns ? learned.length : '-').padStart(5)} ${String(wrong).padStart(5)} ${String(found).padStart(5)}  ${String(v.structure_matches_reality).padEnd(14)}  ${v.seconds}`);
  }
}
