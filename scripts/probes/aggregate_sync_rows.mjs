// aggregate_sync_rows.mjs — 把多条流的 report.json 合起来：每一行按「谁动了」预测对的事件数，以及两行之差的区间。
//
//   node scripts/probes/aggregate_sync_rows.mjs --rows part_poses,infer,told_on_touch,told RUN_DIR [RUN_DIR ...]
//
// 只算有东西动的事件（按 --rows 列出的这几行的并集）。区间是按流做自助抽样（有放回地抽流，一万次）的 2.5% 和 97.5% 分位，
// 抽样的单位是流不是事件：同一条流里的事件不独立。流少的时候区间很粗，只当量级看。
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from '../../harness/common.mjs';

const args = parseArgs(process.argv.slice(2));
const rows = args.rows.split(',');
const dirs = process.argv.slice(2).filter((a, i, all) => !a.startsWith('--') && all[i - 1] !== '--rows');
let a = 12345;
const random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

const streams = dirs.map(dir => {
  const report = JSON.parse(fs.readFileSync(path.join(dir, 'report.json'), 'utf8'));
  const logs = rows.map(name => report.variants[name].log.filter(r => r.step !== 'initial'));
  const live = logs[0].map((_, k) => logs.some(steps => steps[k].moved > 0));
  const right = Object.fromEntries(rows.map((name, i) => [name, logs[i].filter((r, k) => live[k] && r.who).length]));
  return { events: live.filter(Boolean).length, right };
});
const sum = (list, f) => list.reduce((s, x) => s + f(x), 0);
const events = sum(streams, s => s.events);
console.log(`${streams.length} streams, ${events} events with something moving`);
for (const name of rows) console.log(`${name.padEnd(18)} ${String(sum(streams, s => s.right[name])).padStart(5)}  ${(100 * sum(streams, s => s.right[name]) / events).toFixed(1)}%`);
console.log('\ndifference between neighbouring rows, events (95% interval over streams):');
for (let i = 1; i < rows.length; i++) {
  const gap = (list) => sum(list, s => s.right[rows[i]] - s.right[rows[i - 1]]);
  const draws = Array.from({ length: 10000 }, () => gap(streams.map(() => streams[Math.floor(random() * streams.length)]))).sort((x, y) => x - y);
  console.log(`${rows[i]} - ${rows[i - 1]}`.padEnd(34) + ` ${String(gap(streams)).padStart(4)}  [${draws[250]}, ${draws[9750]}]`);
}
