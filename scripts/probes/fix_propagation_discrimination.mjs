// 按真值看智能体把修正推到了哪：一条修正对某块没碰过的面板也成立（照抄过来就对）的时候，它推过去了多少；
// 不成立（照抄过来就错）的时候，它照抄了多少。两者之差是区分度：1 是全分对；只改碰过的和全部照抄都是 0，
// 所以 0 既可能是「没分」也可能是「没动」，要连着前两列一起读。
// 只看被纠正的那项属性、和被碰那块同类的面板；初始值本来就对、照抄过来也对的格子不用做决定，不算。
// 抽屉行程在同一件家具里再按「和被碰的是不是挨着的一组」分开报：隔开的另一组是代码里看得见的，挨着的一组里的例外看不出来。
// 「改完对的」是这些格子里最后和真值一致的个数，也就是给智能体的目标。区间是按试次重抽样 2000 次的 95% 区间。
//   node scripts/probes/fix_propagation_discrimination.mjs <运行目录> [<运行目录> ...]
import fs from 'node:fs';
import path from 'node:path';

const PRIMARY = { edge: 'side', travel: 'extent', kind: 'kind' };
const WHERE = {
  'same furniture': r => r.relation === 'same furniture',
  'same furniture, same block': r => r.block === 'same block',
  'same furniture, separate block': r => r.block === 'separate block',
  'other furniture': r => r.relation === 'other furniture',
};
const pct = (k, n) => n ? `${Math.round(100 * k / n)}% (${k}/${n})` : '-';
const split = cs => ({ holds: cs.filter(c => c.copy === 'right'), not: cs.filter(c => c.copy !== 'right') });
const discrimination = cs => {
  const { holds, not } = split(cs);
  return holds.length && not.length ? holds.filter(c => c.propagated).length / holds.length - not.filter(c => c.propagated).length / not.length : null;
};

let seed = 20261216;
const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
function interval(cs) {
  const byTrial = new Map();
  for (const c of cs) byTrial.set(`${c.scene}|${c.touched}`, [...(byTrial.get(`${c.scene}|${c.touched}`) ?? []), c]);
  const trials = [...byTrial.values()], draws = [];
  for (let i = 0; i < 2000; i += 1) {
    const d = discrimination(trials.flatMap(() => trials[Math.floor(random() * trials.length)]));
    if (d !== null) draws.push(d);
  }
  draws.sort((a, b) => a - b);
  return `[${draws[Math.floor(0.025 * (draws.length - 1))].toFixed(2)}, ${draws[Math.floor(0.975 * (draws.length - 1))].toFixed(2)}] over ${trials.length} trials`;
}

console.log(['run', 'trial type', 'where', 'who', 'arm', 'holds: carried over', 'does not hold: copied anyway', 'of which right before', 'discrimination', '95% interval', 'right after', 'unknown'].join('\t'));
for (const runDir of process.argv.slice(2)) {
  const rows = fs.readFileSync(`${runDir}/cells.jsonl`, 'utf8').trim().split('\n').map(l => JSON.parse(l))
    .filter(r => r.property === PRIMARY[r.type] && r.relation !== 'other class' && r.group !== 'either');
  const whos = [...new Set(rows.map(r => `${r.who}|${r.arm}`))];
  for (const type of ['edge', 'travel', 'kind']) for (const [where, inPlace] of Object.entries(WHERE)) {
    if (where.includes('block') && !(type === 'travel' && rows.some(r => r.type === type && r.block === 'separate block'))) continue;
    for (const key of whos) {
      const [who, arm] = key.split('|');
      const cs = rows.filter(r => r.type === type && inPlace(r) && r.who === who && r.arm === arm);
      if (!cs.length) continue;
      const { holds, not } = split(cs), copied = not.filter(c => c.propagated), d = discrimination(cs);
      console.log([path.basename(runDir).replace('20261216-', ''), type, where, who, arm,
        pct(holds.filter(c => c.propagated).length, holds.length), pct(copied.length, not.length), `${copied.filter(c => c.initial === 'right').length}`,
        d === null ? '-' : d.toFixed(2), d === null ? '-' : interval(cs),
        pct(cs.filter(c => c.grade === 'right').length, cs.length), cs.filter(c => c.grade === 'unknown').length].join('\t'));
    }
  }
}
