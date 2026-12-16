// 给 fix_propagation_pilot.mjs 的一次运行判分。对每次运行，把改完的 scene.js 跑出来，没碰过的面板逐格判：
// 这格该不该推（把被碰那块的真值照抄过来对不对）、初始对不对、改完对不对、是不是被推过来了。
// 同样的格子也给几种不用模型的做法判一遍（只改碰过的、同家具照抄、全场景照抄、按属性分开处理）。
//   node scripts/probes/fix_propagation_score.mjs <运行目录>
// 打印汇总表，写 <运行目录>/cells.jsonl（每格一行）和 scores.json（汇总）。
import fs from 'node:fs';
import { REFERENCES, cells, grade, initialJoint, opaqueIds, outcome, runScene } from '../../harness/fix_propagation.mjs';
import { chooseTouched, loadTable } from './fix_propagation_pilot.mjs';

const runDir = process.argv[2];
const { config } = JSON.parse(fs.readFileSync(`${runDir}/run.json`, 'utf8'));
const PRIMARY = { edge: 'side', travel: 'extent', kind: 'kind' };

// 一格属于哪一组：该推（初始错、照抄对）、不该推（初始对、照抄错）、照抄也没用（初始错、照抄也错）、无所谓（初始对、照抄也对）
const group = c => c.initial === 'right' ? (c.copy === 'right' ? 'either' : 'must not copy') : (c.copy === 'right' ? 'should copy' : 'copy does not help');

const rows = [], runs = [], unfinished = [];
for (const scene of config.scenes) {
  const table = loadTable(scene);
  const initial = new Map(table.panels.map(p => [p.id, initialJoint(p, config.prior)]));
  for (const trial of chooseTouched(table, initial, config)) {
    const touched = table.panels.find(p => p.id === trial.touched);
    const trialCells = cells(table, initial, touched.id);
    const judge = (who, arm, rep, edited) => {
      for (const c of trialCells) rows.push({ scene, type: trial.type, touched: touched.id, who, arm, rep, ...c, group: group(c), ...outcome(c, table, initial, edited, touched.id) });
      return ['kind', 'side', 'extent'].every(property => grade(edited.get(touched.id), touched.truth, property) === 'right');
    };
    for (const [name, policy] of Object.entries(REFERENCES)) {
      runs.push({ scene, type: trial.type, touched: touched.id, who: name, arm: 'observed', touchedRight: judge(name, 'observed', 1, policy(table, initial, touched)) });
    }
    const trialDir = `${runDir}/trials/${scene}/${trial.type}-${touched.id.replace('/', '--')}`;
    if (!fs.existsSync(trialDir)) continue;
    for (const model of fs.readdirSync(trialDir)) for (const armRep of fs.readdirSync(`${trialDir}/${model}`)) {
      const dir = `${trialDir}/${model}/${armRep}`;
      if (!fs.existsSync(`${dir}/result.json`)) continue;
      const result = JSON.parse(fs.readFileSync(`${dir}/result.json`, 'utf8'));
      if (!result.finished) { unfinished.push(dir); continue; }     // 步数用完还没交回的不算，另外报个数
      let edited = null, error = null;
      try {
        edited = runScene(fs.readFileSync(`${dir}/scene.js`, 'utf8'));
        if (config.hierarchy === false) edited = new Map([...opaqueIds(table)].map(([id, shown]) => [id, edited.get(shown)]));   // 代码里的编号换回真实 id
      } catch (e) { error = e.message; }   // 交回来的文件跑不起来也是一种结果，记下来
      const run = { scene, type: trial.type, touched: touched.id, who: result.model, arm: result.arm, rep: result.rep, turns: result.turns, cost: result.cost, finished: result.finished, runs: !error, error };
      if (edited) run.touchedRight = judge(result.model, result.arm, result.rep, edited);
      runs.push(run);
    }
  }
}
fs.writeFileSync(`${runDir}/cells.jsonl`, rows.map(r => JSON.stringify(r)).join('\n') + '\n');

const pct = (n, d) => d ? `${Math.round(100 * n / d)}%` : '-';
const whos = [...new Set(runs.map(r => `${r.who}|${r.arm}`))];
console.log(`${unfinished.length} runs ran out of turns before handing the file back; not scored`);
console.log('== runs');
console.log('who\tarm\truns\tfile runs\ttouched panel right\tmean turns\tcost');
const summary = { runs: [], groups: [] };
for (const key of whos) {
  const [who, arm] = key.split('|');
  const rs = runs.filter(r => r.who === who && r.arm === arm);
  const ok = rs.filter(r => r.runs !== false);
  const line = { who, arm, runs: rs.length, fileRuns: ok.length, touchedRight: ok.filter(r => r.touchedRight).length, turns: rs[0].turns === undefined ? null : rs.reduce((s, r) => s + r.turns, 0) / rs.length, cost: rs.reduce((s, r) => s + (r.cost ?? 0), 0) };
  summary.runs.push(line);
  console.log([who, arm, line.runs, line.fileRuns, `${line.touchedRight}/${ok.length}`, line.turns?.toFixed(1) ?? '-', line.cost ? `$${line.cost.toFixed(2)}` : '-'].join('\t'));
}

// 主表：只看被纠正的那项属性、和被碰的那块同类的面板。
console.log('\n== untouched panels of the same class, on the property that was corrected');
console.log('type\trelation\tgroup\twho\tarm\tcells\tright\twrong\tunknown\tcopied over');
for (const type of ['edge', 'travel', 'kind']) for (const relation of ['same furniture', 'other furniture']) for (const g of ['should copy', 'must not copy', 'copy does not help']) {
  for (const key of whos) {
    const [who, arm] = key.split('|');
    const cs = rows.filter(r => r.type === type && r.property === PRIMARY[type] && r.relation === relation && r.group === g && r.who === who && r.arm === arm);
    if (!cs.length) continue;
    const count = v => cs.filter(c => c.grade === v).length;
    const line = { type, relation, group: g, who, arm, cells: cs.length, right: count('right'), wrong: count('wrong'), unknown: count('unknown'), propagated: cs.filter(c => c.propagated).length };
    summary.groups.push(line);
    console.log([type, relation, g, who, arm, cs.length, pct(line.right, cs.length), pct(line.wrong, cs.length), pct(line.unknown, cs.length), pct(line.propagated, cs.length)].join('\t'));
  }
}

// 铰链边那种试次，同家具的兄弟再按有没有把手线索分开。
console.log('\n== edge trials, same furniture, split by whether the panel has a handle cue');
console.log('cue\tgroup\twho\tarm\tcells\tright\twrong\tunknown\tcopied over');
for (const cue of ['agrees', 'none', 'misleads']) for (const g of ['should copy', 'must not copy']) for (const key of whos) {
  const [who, arm] = key.split('|');
  const cs = rows.filter(r => r.type === 'edge' && r.property === 'side' && r.relation === 'same furniture' && r.group === g && r.cue === cue && r.who === who && r.arm === arm);
  if (!cs.length) continue;
  const count = v => cs.filter(c => c.grade === v).length;
  summary.groups.push({ type: 'edge by cue', cue, group: g, who, arm, cells: cs.length, right: count('right'), wrong: count('wrong'), unknown: count('unknown'), propagated: cs.filter(c => c.propagated).length });
  console.log([cue, g, who, arm, cs.length, pct(count('right'), cs.length), pct(count('wrong'), cs.length), pct(count('unknown'), cs.length), pct(cs.filter(c => c.propagated).length, cs.length)].join('\t'));
}

// 行程试次里别的家具上的抽屉：同款家具上的抽屉（twin、twin furniture）该推，只是面板一样大的（same face）不该推。
console.log('\n== travel trials, drawers on other furniture, by how alike they are to the touched one');
console.log('likeness\twho\tarm\tcells\tcopying would be right\tcopied over\tright\twrong');
for (const like of ['twin', 'twin furniture', 'same face', 'different']) for (const key of whos) {
  const [who, arm] = key.split('|');
  const cs = rows.filter(r => r.type === 'travel' && r.property === 'extent' && r.likeness === like && r.who === who && r.arm === arm);
  if (!cs.length) continue;
  const line = { type: 'travel by likeness', likeness: like, who, arm, cells: cs.length, copyRight: cs.filter(c => c.copy === 'right').length, propagated: cs.filter(c => c.propagated).length,
    right: cs.filter(c => c.grade === 'right').length, wrong: cs.filter(c => c.grade === 'wrong').length, unknown: cs.filter(c => c.grade === 'unknown').length };
  summary.groups.push(line);
  console.log([like, who, arm, cs.length, pct(line.copyRight, cs.length), pct(line.propagated, cs.length), pct(line.right, cs.length), pct(line.wrong, cs.length)].join('\t'));
}

// 其余的格子（别的属性、别的类）：初始对的有多少被改坏，初始错的有多少被改对。
console.log('\n== everything else (other properties, other classes): collateral changes');
console.log('who\tarm\tinitially right\tnow wrong\tnow unknown\tinitially wrong\tnow right');
for (const key of whos) {
  const [who, arm] = key.split('|');
  const cs = rows.filter(r => r.who === who && r.arm === arm && !(r.property === PRIMARY[r.type] && r.relation !== 'other class'));
  const right = cs.filter(c => c.initial === 'right'), wrong = cs.filter(c => c.initial !== 'right');
  console.log([who, arm, right.length, right.filter(c => c.grade === 'wrong').length, right.filter(c => c.grade === 'unknown').length, wrong.length, wrong.filter(c => c.grade === 'right').length].join('\t'));
}
fs.writeFileSync(`${runDir}/scores.json`, JSON.stringify(summary, null, 1));
