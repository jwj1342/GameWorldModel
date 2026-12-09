// explain_gap.mjs — 一行（比如规则推结构、修补）比「被告知真相」少对的那些事件，各是因为什么。
//
//   node scripts/probes/explain_gap.mjs --row infer RUN_DIR [RUN_DIR ...]
//
// RUN_DIR 是 harness/world_sync.mjs 的输出目录（report.json、reality.json、frames_<行>.json）。
// 只看「被告知真相」按「谁动了」预测对、这一行预测错的事件。每个这样的事件，看被动手的物体和动得不一样的物体：
//   还没发现    其中有现实里已经变了、这一行到这时还没收下的变化。再分两种：
//                 这一步收下了   这个事件就是把它暴露出来的那一次，任何只看不问的做法都得错这一次
//                 这一步没收下   证据摆在眼前也没收下，是这一行的做法漏掉的
//   假改动      其中有这一行之前收下、现实里没发生过、还没改回来的改动
//   别的        两样都不沾
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from '../../harness/common.mjs';

const args = parseArgs(process.argv.slice(2));
const row = args.row ?? 'infer';
const dirs = process.argv.slice(2).filter((a, i, all) => !a.startsWith('--') && all[i - 1] !== '--row');
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const objectOf = (part) => part.split('#')[0];
const key = (e) => `${e.op}(${e.target ?? e.id}${e.into ? '->' + e.into : ''})`;
const things = (e) => [e.target, e.into, e.id].filter(Boolean);
const undo = { to_static: 'to_movable', to_movable: 'to_static' };

const total = { lost: 0, first: 0, missed: 0, wrong: 0, other: 0, won: 0, live: 0 };
for (const dir of dirs) {
  const report = JSON.parse(fs.readFileSync(path.join(dir, 'report.json'), 'utf8'));
  const reality = JSON.parse(fs.readFileSync(path.join(dir, 'reality.json'), 'utf8'));
  const frames = JSON.parse(fs.readFileSync(path.join(dir, `frames_${row}.json`), 'utf8'));
  const mine = report.variants[row].log.filter(r => r.step !== 'initial'), told = report.variants.told.log.filter(r => r.step !== 'initial');
  const truth = new Map(report.changes.map(c => [key(c.edit), c]));
  const learned = new Set();          // 已经收下的真变化
  const wrong = new Map();            // 物体 -> 还没改回来的假改动
  const count = { lost: 0, first: 0, missed: 0, wrong: 0, other: 0, won: 0, live: 0 };
  const notes = [];
  for (const [k, step] of reality.steps.entries()) {
    const pending = [...truth.values()].filter(c => c.before_step <= k && !learned.has(key(c.edit)));
    const edits = mine[k].changes.filter(c => ['to_static', 'to_movable', 'merge', 'friction', 'split'].includes(c.op));
    if (mine[k].moved > 0 || told[k].moved > 0) count.live++;
    if (told[k].who && !mine[k].who) {
      count.lost++;
      const odd = Object.keys(step.after).filter(name => {
        const real = apart(step.before[name].pos, step.after[name].pos), pred = apart(step.before[name].pos, frames[k].predicted[name].pos);
        return (real > 0.03 && pred < 0.01) || (pred > 0.03 && real < 0.01);
      });
      const involved = new Set([objectOf(step.action.part), ...odd.map(objectOf)]);
      const hidden = pending.filter(c => things(c.edit).some(id => involved.has(id)));
      const stale = [...involved].filter(id => wrong.has(id));
      if (hidden.length) {
        const now = hidden.some(c => edits.some(e => key(e) === key(c.edit)));
        count[now ? 'first' : 'missed']++;
        if (!now) notes.push(`  ${k} ${step.action.kind} ${step.action.part}: ${hidden.map(c => key(c.edit)).join(', ')} still not learned; moved differently: ${[...new Set(odd.map(objectOf))].join(', ')}`);
      } else if (stale.length) {
        count.wrong++;
      } else {
        count.other++;
      }
    }
    if (!told[k].who && mine[k].who) count.won++;
    for (const e of edits) {
      if (truth.has(key(e)) && truth.get(key(e)).before_step <= k) { learned.add(key(e)); continue; }
      if (e.op === 'split') { wrong.delete(e.target); for (const [id, w] of wrong) if (w.op === 'merge' && w.into === e.target) wrong.delete(id); continue; }
      if (wrong.get(e.target)?.op === undo[e.op]) { wrong.delete(e.target); continue; }
      for (const id of things(e)) wrong.set(id, e);
    }
  }
  console.log(`${dir}: ${row} loses ${count.lost} of ${count.live} events to told: revealed by this very event ${count.first}, evidence there but not learned ${count.missed}, a false edit ${count.wrong}, neither ${count.other}; wins ${count.won} that told gets wrong`);
  for (const line of notes) console.log(line);
  for (const name of Object.keys(total)) total[name] += count[name];
}
console.log(`\nall ${dirs.length} streams: ${row} loses ${total.lost} of ${total.live} events to told: revealed by this very event ${total.first}, evidence there but not learned ${total.missed}, a false edit ${total.wrong}, neither ${total.other}; wins ${total.won}`);
