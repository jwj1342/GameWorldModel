// score_rules.mjs — 不重新仿真，用已有的逐部件预测和录像，比较几条「一个事件算不算预测对」的标准。
//
//   node scripts/probes/score_rules.mjs RUN_DIR [RUN_DIR ...]
//
// RUN_DIR 是 harness/world_sync.mjs 的输出目录（里面有 reality.json、frames_told.json、frames_part_poses.json）。
// 两类事件当标签：
//   应该判对  told 那一行的全部事件：结构按构造是对的，剩下的误差只来自两个引擎的差别。
//   应该判错  part_poses 那一行里「受影响」的事件：同一个事件上 told 和 part_poses 的预测有部件相差 2 厘米以上。
//            这两行是同一个引擎、从同一份对齐过的观测出发，只差知不知道结构。
// 每条标准报：told 判对的比例（上界够不够高）、受影响事件判错的比例（还分不分得出结构错）、part_poses 里不受影响的事件判对的比例。
// 另外把 told 行在现行标准下判错的事件拆开看：差在几个部件上、差多少、是被动手的物体还是旁边的东西。
import fs from 'node:fs';
import path from 'node:path';

const MOVED_M = 0.02, AFFECTED_M = 0.02;
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const objectOf = (part) => part.split('#')[0];
const quantile = (xs, q) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : NaN; };
const cm = (m) => (m * 100).toFixed(1);
const pct = (hits, n) => n ? `${(100 * hits / n).toFixed(0)}% (${hits}/${n})` : 'n/a';

/** 一个事件在一行里的逐部件量：真实位移、预测位移、预测误差。动作前的预测位姿按观测算（对齐过的行就是这样）。 */
function eventParts(step, predicted) {
  return Object.keys(step.after).map(name => ({
    name, real: apart(step.before[name].pos, step.after[name].pos),
    pred: apart(step.before[name].pos, predicted[name].pos), err: apart(predicted[name].pos, step.after[name].pos),
  }));
}

const RULES = [];
for (const t of [0.02, 0.03, 0.05, 0.08, 0.10]) RULES.push({ name: `all moved parts within ${t * 100} cm`, right: (moved) => moved.every(p => p.err <= t) });
for (const a of [0.1, 0.25, 0.5]) for (const t of [0.02, 0.03, 0.05]) RULES.push({ name: `within max(${t * 100} cm, ${a} x real move)`, right: (moved) => moved.every(p => p.err <= Math.max(t, a * p.real)) });
for (const q of [0.8, 0.9]) for (const t of [0.02, 0.05]) RULES.push({ name: `${q * 100}% of moved parts within ${t * 100} cm`, right: (moved) => moved.filter(p => p.err <= t).length >= q * moved.length });
for (const t of [0.02, 0.05, 0.10]) RULES.push({ name: `acted object only, within ${t * 100} cm`, right: (moved, acted) => moved.filter(p => objectOf(p.name) === acted).every(p => p.err <= t) });
// 物体级的定性标准：只看「谁动了、谁没动」。一个物体在一边动了 hi 以上、在另一边动了不到 lo，才算不一致；两个数之间的不算。
// 加 ratio 的版本还要求被动手的物体两边都动了的时候，位移相差不超过一倍。
const objects = (parts) => { const out = new Map(); for (const p of parts) { const o = out.get(objectOf(p.name)) ?? { real: 0, pred: 0 }; o.real = Math.max(o.real, p.real); o.pred = Math.max(o.pred, p.pred); out.set(objectOf(p.name), o); } return out; };
const sameMovers = (parts, lo, hi) => [...objects(parts).values()].every(o => !(o.real > hi && o.pred < lo) && !(o.pred > hi && o.real < lo));
for (const [lo, hi] of [[0.01, 0.03], [0.01, 0.05], [0.02, 0.05], [0.02, 0.10]]) {
  RULES.push({ name: `same objects move (still < ${lo * 100}, moved > ${hi * 100} cm)`, all: true, right: (parts) => sameMovers(parts, lo, hi) });
  RULES.push({ name: `  + acted object within a factor of 2`, all: true, right: (parts, acted) => { const a = objects(parts).get(acted); return sameMovers(parts, lo, hi) && !(a.real > hi && a.pred > hi && (a.pred > 2 * a.real || a.real > 2 * a.pred)); } });
}

// 部件级的同一条标准：不用知道哪些部件属于同一个物体
const sameParts = (parts, lo, hi) => parts.every(p => !(p.real > hi && p.pred < lo) && !(p.pred > hi && p.real < lo));
for (const [lo, hi] of [[0.01, 0.03], [0.01, 0.05], [0.02, 0.05]]) {
  RULES.push({ name: `same parts move (still < ${lo * 100}, moved > ${hi * 100} cm)`, all: true, right: (parts) => sameParts(parts, lo, hi) });
  RULES.push({ name: `  + acted part within a factor of 2`, all: true, part: true, right: (parts, acted, actedPart) => { const a = parts.find(p => p.name === actedPart); return sameParts(parts, lo, hi) && !(a.real > hi && a.pred > hi && (a.pred > 2 * a.real || a.real > 2 * a.pred)); } });
}
const movedOf = (parts) => parts.filter(p => p.real > MOVED_M || p.pred > MOVED_M);
const events = [];       // { run, k, kind, acted, told: [parts], poses: [parts], affected }
for (const dir of process.argv.slice(2)) {
  const reality = JSON.parse(fs.readFileSync(path.join(dir, 'reality.json'), 'utf8'));
  const told = JSON.parse(fs.readFileSync(path.join(dir, 'frames_told.json'), 'utf8'));
  const poses = JSON.parse(fs.readFileSync(path.join(dir, 'frames_part_poses.json'), 'utf8'));
  const report = JSON.parse(fs.readFileSync(path.join(dir, 'report.json'), 'utf8'));
  for (const [k, step] of reality.steps.entries()) {
    const gap = Math.max(...Object.keys(step.after).map(name => apart(told[k].predicted[name].pos, poses[k].predicted[name].pos)));
    const changed = new Set(report.changes.filter(c => c.before_step <= k).flatMap(c => [c.edit.target, c.edit.into].filter(Boolean)));
    events.push({ run: dir, k, kind: step.action.kind, acted: objectOf(step.action.part), part: step.action.part,
      told: eventParts(step, told[k].predicted), poses: eventParts(step, poses[k].predicted), affected: gap > AFFECTED_M, gap });
    const e = events.at(-1);
    e.touched = changed.has(e.acted) || movedOf(e.poses).some(p => changed.has(objectOf(p.name)));
  }
}

console.log(`events ${events.length}; affected by structure ${events.filter(e => e.affected).length}`);
for (const run of new Set(events.map(e => e.run))) {
  const mine = events.filter(e => e.run === run);
  console.log(`  ${run}: ${mine.length} events, ${mine.filter(e => e.affected).length} affected`);
}

console.log('\n== rules: told right | affected judged wrong (part_poses) | unaffected judged right (part_poses) | smaller of the first two');
for (const rule of RULES) {
  const input = (parts) => (rule.all ? parts : movedOf(parts));
  const ceiling = events.filter(e => rule.right(input(e.told), e.acted, e.part)).length;
  const affected = events.filter(e => e.affected), unaffected = events.filter(e => !e.affected);
  const caught = affected.filter(e => !rule.right(input(e.poses), e.acted, e.part)).length;
  const clean = unaffected.filter(e => rule.right(input(e.poses), e.acted, e.part)).length;
  const worst = Math.min(ceiling / events.length, affected.length ? caught / affected.length : 1);
  console.log(`${rule.name.padEnd(50)} ${pct(ceiling, events.length).padEnd(16)} ${pct(caught, affected.length).padEnd(14)} ${pct(clean, unaffected.length).padEnd(16)} ${(100 * worst).toFixed(0)}%`);
}

console.log('\n== told events judged wrong by the current rule (all moved parts within 2 cm): what is off');
const wrong = events.filter(e => !movedOf(e.told).every(p => p.err <= 0.02));
const rows = wrong.map(e => {
  const off = movedOf(e.told).filter(p => p.err > 0.02);
  const objects = [...new Set(off.map(p => objectOf(p.name)))];
  const worst = off.reduce((a, b) => (a.err > b.err ? a : b));
  return { e, off, objects, worst, onActed: objects.includes(e.acted), onlyActed: objects.every(o => o === e.acted) };
});
console.log(`wrong ${rows.length} of ${events.length}; by action kind: ${['push', 'shove', 'carry'].map(kind => `${kind} ${rows.filter(r => r.e.kind === kind).length}/${events.filter(e => e.kind === kind).length}`).join(', ')}`);
console.log(`off parts per wrong event: median ${quantile(rows.map(r => r.off.length), 0.5)}, 90th ${quantile(rows.map(r => r.off.length), 0.9)}; objects off: median ${quantile(rows.map(r => r.objects.length), 0.5)}`);
console.log(`worst part error (cm): 25th ${cm(quantile(rows.map(r => r.worst.err), 0.25))}, median ${cm(quantile(rows.map(r => r.worst.err), 0.5))}, 75th ${cm(quantile(rows.map(r => r.worst.err), 0.75))}, max ${cm(Math.max(...rows.map(r => r.worst.err)))}`);
console.log(`worst part error over its real move: median ${quantile(rows.map(r => r.worst.err / Math.max(r.worst.real, 0.001)), 0.5).toFixed(2)}`);
console.log(`only the acted object is off: ${rows.filter(r => r.onlyActed).length}; only bystanders: ${rows.filter(r => !r.onActed).length}; both: ${rows.filter(r => r.onActed && !r.onlyActed).length}`);
for (const r of rows) console.log(`  ${path.basename(path.dirname(r.e.run + '/x'))} ${String(r.e.k).padStart(3)} ${r.e.kind.padEnd(5)} ${r.e.acted.padEnd(18)} off ${String(r.off.length).padStart(2)} parts on ${r.objects.join(',').padEnd(34)} worst ${cm(r.worst.err)} cm (real move ${cm(r.worst.real)}, predicted ${cm(r.worst.pred)})`);

console.log('\n== affected events under part_poses: worst part error (cm), to compare with the engine gap above');
const hit = events.filter(e => e.affected).map(e => Math.max(...movedOf(e.poses).map(p => p.err), 0));
console.log(`n ${hit.length}: 10th ${cm(quantile(hit, 0.1))}, 25th ${cm(quantile(hit, 0.25))}, median ${cm(quantile(hit, 0.5))}, 75th ${cm(quantile(hit, 0.75))}`);
const calm = events.map(e => Math.max(...movedOf(e.told).map(p => p.err), 0));
console.log(`told, all events: median ${cm(quantile(calm, 0.5))}, 75th ${cm(quantile(calm, 0.75))}, 90th ${cm(quantile(calm, 0.9))}, 95th ${cm(quantile(calm, 0.95))}`);

// 第二种标签，按构造定：结构变过的物体在这个事件里被动手，或者在现实里、在 part_poses 的预测里动了。
const touched = events.filter(e => e.touched);
console.log(`\n== the same rules against a label defined by construction: a changed object is acted on or moves (${touched.length} events; ${touched.filter(e => e.affected).length} of them also differ between told and part_poses)`);
for (const rule of RULES) {
  const input = (parts) => (rule.all ? parts : movedOf(parts));
  const ceiling = events.filter(e => rule.right(input(e.told), e.acted, e.part)).length;
  const caught = touched.filter(e => !rule.right(input(e.poses), e.acted, e.part)).length;
  const clean = events.filter(e => !e.touched).filter(e => rule.right(input(e.poses), e.acted, e.part)).length;
  console.log(`${rule.name.padEnd(50)} ${pct(ceiling, events.length).padEnd(16)} ${pct(caught, touched.length).padEnd(14)} ${pct(clean, events.length - touched.length)}`);
}
