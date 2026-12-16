// 把被碰抽屉的行程照抄给别的抽屉，机会和风险各多大。不调模型，只读标注和已有的判分结果。
// A 默认值的准确率；B、C 同款组 16 个试次上照抄到同一件家具、几何匹配的家具、不匹配的家具各修对和改坏多少；
// D 全部 237 个场景的抽屉对上的同一件事；E Sonnet 的说明里有没有提到匹配的那件家具。
//   node scripts/probes/fix_propagation_copy_rule.mjs
import fs from 'node:fs';
import { grade, initialJoint, likeness } from '../../harness/fix_propagation.mjs';
import { loadTable } from './fix_propagation_pilot.mjs';
const W = 'work/fix-propagation/20261216-';
const pct = (k, n) => n ? `${(100 * k / n).toFixed(1)}% (${k}/${n})` : '-';
const cfg = run => JSON.parse(fs.readFileSync(`${W}${run}/config.json`, 'utf8'));
const allScenes = fs.readdirSync('work/data/articulate3d').filter(f => f.endsWith('_artic.json')).map(f => f.slice(0, 10));

console.log('== A. 什么都不改时，初始默认值对的比例（每块面板、每项属性）');
for (const [name, scenes] of [['全部 237 个场景', allScenes], ['铰链边组 12 个', cfg('round1').scenes], ['同款组 12 个', cfg('twins-goal').scenes], ['例外组 10 个', cfg('mixed-goal').scenes]]) {
  const t = {};
  for (const scene of scenes) for (const p of loadTable(scene).panels) {
    const cls = p.cls === 'drawer' ? 'drawer' : 'door/cabinet door/window';
    for (const prop of ['kind', 'side', 'extent']) { t[cls] ??= {}; t[cls][prop] ??= [0, 0]; t[cls][prop][1] += 1; t[cls][prop][0] += grade(initialJoint(p), p.truth, prop) === 'right'; }
  }
  for (const [cls, v] of Object.entries(t)) console.log(`  ${name}\t${cls}\tkind ${pct(...v.kind)}\tside ${pct(...v.side)}\textent ${pct(...v.extent)}`);
}

const rows = run => fs.readFileSync(`${W}${run}/cells.jsonl`, 'utf8').trim().split('\n').map(l => JSON.parse(l)).filter(r => r.type === 'travel' && r.property === 'extent' && r.relation !== 'other class');
const trans = cs => { const o = { 'W→R': 0, 'R→W': 0, 'W→W': 0, 'R→R': 0, 'W→?': 0, 'R→?': 0 }; for (const c of cs) o[`${c.initial === 'right' ? 'R' : 'W'}→${c.grade === 'right' ? 'R' : c.grade === 'unknown' ? '?' : 'W'}`] += 1; return o; };
const show = o => `错→对 ${o['W→R']}\t对→错 ${o['R→W']}\t错→错 ${o['W→W']}\t对→对 ${o['R→R']}${o['W→?'] + o['R→?'] ? `\tunknown ${o['W→?'] + o['R→?']}` : ''}`;
const tg = rows('twins-goal');
const where = c => c.relation === 'same furniture' ? '同一件家具' : c.likeness.startsWith('twin') ? '别的家具：同款' : '别的家具：非同款';

console.log('\n== B. 同款组 16 个试次，被碰抽屉之外的全部抽屉（每次运行的格数），把被碰抽屉的行程照抄过去会怎样');
for (const w of ['同一件家具', '别的家具：同款', '别的家具：非同款']) {
  const cs = tg.filter(c => c.who === 'copy across scene' && where(c) === w);
  console.log(`  全部照抄\t${w}\t${cs.length} 格\t${show(trans(cs))}`);
}
const other = tg.filter(c => c.who === 'copy across scene' && c.relation === 'other furniture');
console.log(`  全部照抄\t别的家具合计\t${other.length} 格\t${show(trans(other))}`);
console.log(`  其中「修正成立、默认值错」的格子（Sonnet 0/214 的分母，每次运行 ${other.filter(c => c.copy === 'right' && c.initial !== 'right').length} 格）：同款家具上 ${other.filter(c => c.copy === 'right' && c.initial !== 'right' && c.likeness.startsWith('twin')).length}，非同款上 ${other.filter(c => c.copy === 'right' && c.initial !== 'right' && !c.likeness.startsWith('twin')).length}`);
for (const who of ['by property, twins too', 'touched only']) console.log(`  ${who}\t别的家具合计\t${show(trans(tg.filter(c => c.who === who && c.relation === 'other furniture')))}`);
for (const [run, who] of [['twins-goal', 'anthropic/claude-sonnet-5.5'], ['twins-nudge', 'anthropic/claude-sonnet-5.5'], ['twins-goal', 'openai/gpt-6.2-sol'], ['twins-goal-opus', 'anthropic/claude-opus-5.5']]) {
  const cs = rows(run).filter(c => c.who === who && c.relation === 'other furniture');
  console.log(`  ${run} ${who.split('/')[1]}（${new Set(cs.map(c => c.rep)).size} 次运行合计）\t别的家具\t${cs.length} 格\t${show(trans(cs))}`);
}

console.log('\n== C. 逐个试次：照抄到同款家具 / 非同款家具（每次运行）');
const trials = [...new Set(tg.map(c => `${c.scene} ${c.touched}`))];
for (const t of trials) {
  const cs = tg.filter(c => c.who === 'copy across scene' && `${c.scene} ${c.touched}` === t && c.relation === 'other furniture');
  const a = trans(cs.filter(c => c.likeness.startsWith('twin'))), b = trans(cs.filter(c => !c.likeness.startsWith('twin')));
  console.log(`  ${t}\t同款 错→对 ${a['W→R']} 对→错 ${a['R→W']} 错→错 ${a['W→W']} 对→对 ${a['R→R']}\t非同款 错→对 ${b['W→R']} 对→错 ${b['R→W']} 错→错 ${b['W→W']} 对→对 ${b['R→R']}`);
}

console.log('\n== D. 全部 237 个场景：碰一个默认值错了的抽屉，把它的行程照抄给另一个抽屉（有序对）');
const tally = {};
for (const scene of allScenes) {
  const table = loadTable(scene);
  const drawers = table.panels.filter(p => p.cls === 'drawer' && p.truth.kind === 'sliding');
  for (const p of drawers) {
    if (grade(initialJoint(p), p.truth, 'extent') === 'right') continue;
    for (const q of drawers) {
      if (q === p) continue;
      const w = q.parentId === p.parentId ? '同一件家具' : likeness(table, p, q).startsWith('twin') ? '别的家具：同款' : '别的家具：非同款';
      const key = `${grade(initialJoint(q), q.truth, 'extent') === 'right' ? 'R' : 'W'}→${grade(p.truth, q.truth, 'extent') === 'right' ? 'R' : 'W'}`;
      tally[w] ??= { 'W→R': 0, 'R→W': 0, 'W→W': 0, 'R→R': 0 }; tally[w][key] += 1;
    }
  }
}
for (const [w, o] of Object.entries(tally)) { const n = Object.values(o).reduce((s, v) => s + v, 0); console.log(`  ${w}\t${n} 对\t错→对 ${pct(o['W→R'], n)}\t对→错 ${pct(o['R→W'], n)}\t错→错 ${pct(o['W→W'], n)}\t对→对 ${pct(o['R→R'], n)}\t每修对一格改坏 ${(o['R→W'] / o['W→R']).toFixed(2)} 格`); }

console.log('\n== E. Sonnet 在同款组的说明里有没有提到同款的那件家具');
for (const run of ['twins-goal', 'twins-nudge']) {
  let n = 0, named = 0, similar = 0;
  for (const t of trials) {
    const [scene, touched] = t.split(' ');
    const twins = [...new Set(tg.filter(c => `${c.scene} ${c.touched}` === t && c.relation === 'other furniture' && c.likeness.startsWith('twin')).map(c => c.id.split('/')[0]))];
    for (const rep of [1, 2]) {
      const e = JSON.parse(fs.readFileSync(`${W}${run}/trials/${scene}/travel-${touched.replace('/', '--')}/anthropic--claude-sonnet-5.5/observed-${rep}/result.json`, 'utf8')).explanation ?? '';
      const ids = twins.filter(id => new RegExp(`${id}\\b|cabinets? [0-9, and]*\\b${id.split('_').pop()}\\b`).test(e));
      n += 1; named += ids.length > 0; similar += /similar|identical|same (kind|model|type|unit|size)|look[- ]alike|matching|twin/i.test(e);
    }
  }
  console.log(`  ${run}: ${n} 次运行，说明里点名了同款家具的 ${named} 次，用了「相似 / 一样」这类词的 ${similar} 次`);
}
