// probe_before_use.mjs — 用之前先试一下：变化第一次被碰到的那一下，能不能靠主动试探提前吃掉，要花多少次试探。
//
//   node scripts/probes/probe_before_use.mjs --cand DIR --scenario FILE --out FILE [--push-accel 20] [--stale 0,5,10,20,50]
//
// 现实和副本并排走（现实是同一个内核，不用录像，因为试探会改变现实后面怎么走）。每个事件之前，如果下一步要动手的物体
// 已经有 stale 个事件没被碰过（没被动手、也没被试探过），就先朝动作的方向轻推它 6 厘米当作试探：副本先预测、再看结果、
// 按三条规则改结构。然后才是真正的动作，只有它计分。stale 是「多久没碰就不信了」：0 是每次都试，Infinity 是从不试
// （就是规则那一行）。试探不计分，只计次数。
// 结构改动和 harness/world_sync.mjs 里「物理预测，三条规则推结构」那一行是同一套：对齐、停稳、预测、推断、再对齐。
import fs from 'node:fs';
import path from 'node:path';
import { initRapier } from '../../kernel/physics.js';
import { applyEdit, partPoses } from '../../kernel/live_edit.js';
import { loadCandidate } from '../../harness/bench_interact.mjs';
import { act, alignTo, disturb, inferByRules, judge, limitPush, openWorld, supportOf, waitForRest } from '../../harness/world_sync.mjs';
import { parseArgs } from '../../harness/common.mjs';

const NUDGE_M = 0.06, MOVED_M = 0.02;
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const args = parseArgs(process.argv.slice(2));
if (args['push-accel']) limitPush(Number(args['push-accel']));
await initRapier();
const candidate = await loadCandidate(args.cand);
const scenario = JSON.parse(fs.readFileSync(args.scenario, 'utf8'));
const policies = String(args.stale ?? '0,5,10,20,50').split(',').map(Number).concat(Infinity);

/** 副本对一个动作先预测、再看现实的结果、按规则改结构。返回这个事件按「谁动了」预测对了没有、有没有东西动。 */
function step(reality, copy, action, strikes) {
  const before = partPoses(reality);
  alignTo(copy, before, true);
  waitForRest(copy);
  const was = partPoses(copy);
  const acted = copy.parts.get(action.part), under = acted ? supportOf(copy, acted) : null;
  act(reality, action);
  act(copy, action);
  const after = partPoses(reality), predicted = partPoses(copy);
  const verdict = judge(before, after, was, predicted);
  const moved = Object.keys(after).some(name => apart(before[name].pos, after[name].pos) > MOVED_M || apart(was[name].pos, predicted[name].pos) > MOVED_M);
  const guesses = acted ? inferByRules(acted, under, { action, before, after }, was, predicted, strikes, 1) : [];
  alignTo(copy, after, true);
  for (const edit of guesses) applyEdit(copy, edit);
  alignTo(copy, after, true);
  return { who: verdict.who, moved, learned: guesses };
}

const rows = [];
for (const stale of policies) {
  const reality = openWorld(candidate, scenario.hidden), copy = openWorld(candidate);
  const strikes = new Map(), last = new Map();      // last：每个物体上一次被碰是第几个事件
  let probes = 0, revealed = 0, right = 0, live = 0;
  const learned = [];
  for (const [k, action] of scenario.plan.entries()) {
    disturb(reality, scenario, k);
    const id = action.part.split('#')[0];
    if (k - (last.get(id) ?? -Infinity) > stale) {
      const reach = Math.hypot(...action.by);
      const probe = step(reality, copy, { kind: 'push', part: action.part, by: action.by.map(v => v / reach * NUDGE_M) }, strikes);
      probes++;
      if (probe.learned.length) revealed++;
      learned.push(...probe.learned.map(edit => ({ ...edit, at: k, by: 'probe' })));
    }
    const event = step(reality, copy, action, strikes);
    last.set(id, k);
    if (event.moved) { live++; if (event.who) right++; }
    learned.push(...event.learned.map(edit => ({ ...edit, at: k, by: 'use' })));
  }
  rows.push({ stale: Number.isFinite(stale) ? stale : 'never', probes, revealed_by_probe: revealed, events: live, right, learned });
  console.log(`probe when untouched for more than ${String(Number.isFinite(stale) ? stale : 'never').padEnd(5)} events: ${String(probes).padStart(3)} probes, ${revealed} of them revealed something; use events right ${right}/${live}`);
}
fs.mkdirSync(path.dirname(path.resolve(args.out)), { recursive: true });
fs.writeFileSync(args.out, JSON.stringify({ scenario: args.scenario, changes: scenario.changes, rows }, null, 1));
