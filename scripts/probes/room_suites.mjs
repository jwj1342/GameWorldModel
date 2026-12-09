// room_suites.mjs — 在一个候选场景上把三套检查都跑一遍：单步清单、连续序列（lazy 和 settled）、蜕变关系。
import fs from 'node:fs';
import { runChecklist } from '../../harness/bench_interact.mjs';
import { runSequence } from '../../harness/bench_sequence.mjs';
import { runRelations } from './relations.mjs';

const checklist = JSON.parse(fs.readFileSync('configs/bench/room.checklist.json', 'utf8'));
const sequence = JSON.parse(fs.readFileSync('configs/bench/room.sequence.json', 'utf8'));
const anchors = JSON.parse(fs.readFileSync('configs/bench/room.anchors.json', 'utf8')).anchors;

// 序列执行器遇到「清单要转门、场景里的门却没声明铰链」会直接崩（perform 的 turn 分支取不到转轴）。
// 这是评测自己的缺陷，记成一种结果，不让它中断整次分析。
export function suites(cand) {
  const tally = { checks: 0 };
  const list = runChecklist(cand, checklist, anchors, 'anchors');
  const seq = (settleFirst) => {
    let r;
    try { r = runSequence(cand, sequence, { settle: settleFirst, anchors }); } catch (error) { return [[`crash:${error.message}`, false]]; }
    return [...r.steps.flatMap(s => s.checks), ...r.final].map((c, i) => [`${i}:${c.kind}:${c.target}`, c.pass]);
  };
  return {
    checklist: list.items.map(i => [`${i.target}:${i.expect}`, i.pass]),
    sequence_lazy: seq(false),
    sequence_settled: seq(true),
    relations: runRelations(cand, tally),
    relation_checks: tally.checks,
  };
}
