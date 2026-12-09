// 把事件流预实验的几份 report.json 汇成一张表：每条流、每一行，预测对的事件数、收下的结构和参数改动、其中和现实对不上的。
import fs from 'node:fs';
const root = 'docs/results/stream-pilot-20261202';
const key = (e) => `${e.op}(${e.target}${e.into ? '->' + e.into : ''})`;
for (const engine of ['kernel', 'isaac']) for (const stream of ['still', 'few', 'many']) {
  const file = `${root}/${engine}/${stream}/report.json`;
  if (!fs.existsSync(file)) continue;
  const report = JSON.parse(fs.readFileSync(file, 'utf8'));
  const truth = new Set([...report.hidden, ...report.changes.map(c => c.edit)].map(key));
  console.log(`\n== ${engine} ${stream}: changes ${report.changes.map(c => c.before_step + ':' + key(c.edit)).join(' ') || 'none'}`);
  for (const [name, v] of Object.entries(report.variants)) {
    const steps = v.log.filter(r => r.step !== 'initial');
    const fifths = [0, 1, 2, 3, 4].map(i => steps.slice(i * steps.length / 5, (i + 1) * steps.length / 5).filter(r => r.right).length);
    const learned = v.learned.map(key);
    const wrong = name === 'told' ? [] : learned.filter(e => !truth.has(e));
    console.log(`${name.padEnd(11)} right ${String(v.events_right).padStart(3)}/${v.events}  by fifths ${fifths.join(' ')}  edits ${learned.length} false ${wrong.length}  ${v.seconds}s  ${name === 'repair' ? learned.join(' ') : ''}`);
  }
}
