// 按真值看智能体分不分得清：一条修正对某块没碰过的面板也成立（照抄过来就对）的时候，它推过去了多少；
// 不成立（照抄过来就错）的时候，它错抄了多少。两者之差是区分度：1 是全分对，0 是完全没分（一律不推或一律照抄都是 0）。
// 只看被纠正的那项属性、和被碰那块同类的面板；初始值本来就等于被碰那块真值的格子不用做决定，不算。
//   node scripts/probes/fix_propagation_discrimination.mjs <运行目录> [<运行目录> ...]
import fs from 'node:fs';
import path from 'node:path';

const PRIMARY = { edge: 'side', travel: 'extent', kind: 'kind' };
const pct = (k, n) => n ? `${Math.round(100 * k / n)}% (${k}/${n})` : '-';
console.log(['run', 'trial type', 'where', 'who', 'arm', 'holds: carried over', 'does not hold: copied anyway', 'discrimination', 'unknown'].join('\t'));
for (const runDir of process.argv.slice(2)) {
  const rows = fs.readFileSync(`${runDir}/cells.jsonl`, 'utf8').trim().split('\n').map(l => JSON.parse(l))
    .filter(r => r.property === PRIMARY[r.type] && r.relation !== 'other class' && r.group !== 'either');
  const whos = [...new Set(rows.map(r => `${r.who}|${r.arm}`))];
  for (const type of ['edge', 'travel', 'kind']) for (const where of ['same furniture', 'other furniture']) for (const key of whos) {
    const [who, arm] = key.split('|');
    const cs = rows.filter(r => r.type === type && r.relation === where && r.who === who && r.arm === arm);
    const holds = cs.filter(c => c.copy === 'right'), not = cs.filter(c => c.copy !== 'right');
    if (!holds.length && !not.length) continue;
    const hit = holds.filter(c => c.propagated).length, falseCopy = not.filter(c => c.propagated).length;
    const d = holds.length && not.length ? (hit / holds.length - falseCopy / not.length).toFixed(2) : '-';
    console.log([path.basename(runDir).replace('20261216-', ''), type, where, who, arm, pct(hit, holds.length), pct(falseCopy, not.length), d, cs.filter(c => c.grade === 'unknown').length].join('\t'));
  }
}
