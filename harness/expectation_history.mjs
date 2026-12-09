// expectation_history.mjs — 居民闭环跑完之后量两件事：世界有没有越改越坏，代码有没有越改越乱。
//
//   node harness/expectation_history.mjs --run DIR      （DIR 是 resident_loop.mjs 的输出目录）
//
// 闭环里每一轮只检查当下那一条预期。这里把每一条「当时成立了」的预期（一开始就成立的，和造物者改完才成立的）
// 拿到每一版被收下的代码上重做一遍：用那一版代码搭世界，放回当时动手前的现场，同一个动作、同一段检查。
// 每一格五种结果：holds 成立；fails 不成立；threw 检查自己抛错；crashed 世界自己的代码在动手时抛错；
// gone 被动手的那样东西在这一版里已经没有这个 id。
// 对一版代码，看它被收下时已经立住的那些预期里还有几条成立，这就是「以前对的现在还对多少」。
// 代码那一侧先只数最粗的几样：行数、字符数、重复行占比、分支数、刚体数和部件数。
//
// 写出 history.json，并打一张表。
import fs from 'node:fs';
import path from 'node:path';
import { initRapier } from '../kernel/physics.js';
import { loadCandidate } from './bench_interact.mjs';
import { parseArgs } from './common.mjs';
import { attempt, unrunnable } from './expectation.mjs';
import { openAt } from './hot_reload.mjs';

const round = (v) => Math.round(v * 1000) / 1000;

function codeMetrics(source) {
  const lines = source.split('\n').map(line => line.trim()).filter(line => line && !line.startsWith('//'));
  const seen = new Map();
  for (const line of lines) if (line.length >= 20) seen.set(line, (seen.get(line) ?? 0) + 1);      // 太短的行（单个括号、return）重复不说明什么
  const repeated = [...seen.values()].filter(n => n > 1).reduce((sum, n) => sum + n, 0);
  return { lines: lines.length, chars: source.length, repeated_line_ratio: round(repeated / lines.length), branches: (source.match(/\b(if|switch)\s*\(/g) ?? []).length };
}

const args = parseArgs(process.argv.slice(2));
if (!args.run) throw new Error('缺少 --run');
await initRapier();
const records = fs.readFileSync(path.join(args.run, 'rounds.jsonl'), 'utf8').trim().split('\n').map(line => JSON.parse(line));
// 被收下的代码，按收下的先后；adopted 是它在第几轮被收下（起点是第 0 轮）
const codes = [{ name: '000_initial', adopted: 0 }];
for (const r of records) if (r.code_after !== r.code) codes.push({ name: r.code_after, adopted: r.round });
const established = records.filter(r => r.before && ['held', 'fixed'].includes(r.outcome));

const matrix = [];
for (const code of codes) {
  const dir = path.join(args.run, 'code', code.name);
  const candidate = await loadCandidate(dir);
  const row = [];
  let bodies = 0, parts = 0;
  for (const e of established) {
    const world = openAt(candidate, e.before);
    bodies = world.registry.length; parts = world.parts.size;
    if (unrunnable(world, e.action)) { row.push('gone'); continue; }
    const tried = attempt(world, e);
    row.push(tried.ok ? 'holds' : tried.crash ? 'crashed' : tried.error ? 'threw' : 'fails');
  }
  matrix.push(row);
  const prior = established.map((e, i) => ({ e, result: row[i] })).filter(x => x.e.round <= code.adopted);
  Object.assign(code, codeMetrics(fs.readFileSync(path.join(dir, 'scene.js'), 'utf8')), {
    bodies, parts,
    established_before: prior.length,
    still_hold: prior.filter(x => x.result === 'holds').length,
    broken: prior.filter(x => x.result !== 'holds').map(x => ({ round: x.e.round, result: x.result, intent: x.e.intent })),
    holds_of_all: row.filter(result => result === 'holds').length,
  });
}
// 自检：一条预期在它立住时的那版代码上重做，必须成立。不成立说明「放回现场重做」本身不可靠，下面的数不能读。
const own = established.filter((e, i) => matrix[codes.findIndex(c => c.name === e.code_after)][i] === 'holds').length;
fs.writeFileSync(path.join(args.run, 'history.json'), JSON.stringify({
  self_check: { replayed_on_own_code: established.length, holds: own },
  codes, expectations: established.map(e => ({ round: e.round, outcome: e.outcome, intent: e.intent })), matrix,
}, null, 1));
console.log(`${established.length} 条立住过的预期，${codes.length} 版代码`);
console.log(`自检：每条预期在它立住时的那版代码上重做，成立 ${own}/${established.length}`);
console.log('代码\t收下于\t行数\t重复行\t分支\t刚体\t此前立住\t仍成立\t全部里成立');
for (const c of codes) console.log([c.name, c.adopted, c.lines, c.repeated_line_ratio, c.branches, c.bodies, c.established_before, c.still_hold, `${c.holds_of_all}/${established.length}`].join('\t'));
