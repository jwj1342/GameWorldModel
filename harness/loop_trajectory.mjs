// loop_trajectory.mjs — 把居民闭环的一次运行写成一份逐轮可读的轨迹，给人看、挑汇报材料用。
//
//   node harness/loop_trajectory.mjs --run DIR      （DIR 是 resident_loop.mjs 的输出目录）
//
// 每一轮：居民想做什么、怎么检查、世界里发生了什么、结局；造物者每一次怎么说、改了哪几行（和这一轮开始时的代码比）、
// 没被收下的原因。只读 rounds.jsonl 和 code/，写出 trajectory.md。
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { parseJson } from './code_agent.mjs';
import { parseArgs } from './common.mjs';

const OUTCOME = { held: '一开始就成立', fixed: '造物者改完后成立', declined: '造物者拒绝修改', unresolved: '造物者改了两次都没成立', invalid: '居民的提议没法执行' };
const args = parseArgs(process.argv.slice(2));
if (!args.run) throw new Error('缺少 --run');
const records = fs.readFileSync(path.join(args.run, 'rounds.jsonl'), 'utf8').trim().split('\n').map(line => JSON.parse(line));
const out = [`# 居民闭环的轨迹：${path.basename(path.resolve(args.run))}`, ''];
const tally = {};
for (const r of records) tally[r.outcome] = (tally[r.outcome] ?? 0) + 1;
out.push(`${records.length} 轮：${Object.entries(tally).map(([k, n]) => `${OUTCOME[k]} ${n}`).join('，')}。花费 ${records.at(-1).cost_so_far.toFixed(2)} 美元。`, '');
const changesFile = path.join(args.run, 'changes.json');
const changes = fs.existsSync(changesFile) ? JSON.parse(fs.readFileSync(changesFile, 'utf8')) : [];      // world_changes.mjs 跑过的话，把每次修改碰了哪些东西也写进来
const touched = (list) => list.map(c => `\`${c.id}\`（${c.what.join('、')}）`).join('，') || '无';
let spent = 0;
for (const r of records) {
  out.push(`## 第 ${r.round} 轮：${OUTCOME[r.outcome]}`, '');
  out.push(`开始时的代码 \`${r.code}\`${r.code_after !== r.code ? `，结束时换成 \`${r.code_after}\`` : ''}。这一轮花费 ${(r.cost_so_far - spent).toFixed(2)} 美元。`, '');
  spent = r.cost_so_far;
  if (r.intent) out.push(`**居民想做的**：${r.intent}`, '');
  if (r.missing) out.push(`**它说缺的东西**：${r.missing}`, '');
  if (r.action) out.push(`**动作**：${r.action.kind} \`${r.action.target}\`${r.action.by ? `，位移 [${r.action.by.join(', ')}] 米` : ''}`, '', '**检查**：', '```js', r.check, '```', '');
  if (r.happened) out.push('**世界里发生的**：', '', r.happened, '');
  if (r.why && r.outcome !== 'declined') out.push(`**原因**：${r.why}`, '');
  const change = changes.find(c => c.round === r.round);
  if (change) out.push(`**被收下的修改碰了什么**：居民提到的东西里 ${touched(change.on_target)}；没提到的东西里 ${touched(change.off_target)}${change.state_keys_added.length ? `；新状态 ${change.state_keys_added.join('、')}` : ''}${change.use_added ? '；新增 use()' : ''}。代码减 ${change.lines_removed} 行、加 ${change.lines_added} 行。`, '');
  r.creator.forEach((step, i) => {
    let reply = null;
    try { reply = parseJson(step.text); } catch { /* 不是 JSON 的回答照原文摘一段 */ }
    out.push(`### 造物者第 ${i + 1} 次`, '');
    if (!reply) out.push('回答不是一个 JSON 对象，开头是：', '', '```', step.text.slice(0, 400), '```', '');
    else if (reply.decision === 'decline') out.push(`拒绝：${reply.reason}`, '');
    else out.push(`说明：${reply.notes ?? '（没写）'}`, '');
    const edited = path.join(args.run, 'code', `r${String(r.round).padStart(3, '0')}_a${i + 1}`, 'scene.js');
    if (fs.existsSync(edited)) {
      const diff = spawnSync('diff', ['-u', path.join(args.run, 'code', r.code, 'scene.js'), edited], { encoding: 'utf8' }).stdout.split('\n').slice(2).join('\n');
      out.push('```diff', diff.trimEnd(), '```', '');
    }
    if (step.reload) out.push(`换上这份代码后、还没重做动作时：${step.reload.carried} 个刚体带着原来的位置接上了；世界自己变了的有 ${step.reload.shifted.length ? step.reload.shifted.map(s => `${s.id}（${s.change}${s.by_m ? ` ${s.by_m} 米` : ''}）`).join('、') : '无'}。`, '');
    if (step.happened) out.push('改完后从动手前重做一遍：', '', step.happened, '');
    out.push(step.failure ? `没被收下：${step.failure.split('\n')[0]}` : (reply?.decision === 'decline' ? '' : '被收下。'), '');
  });
}
fs.writeFileSync(path.join(args.run, 'trajectory.md'), out.join('\n'));
console.log(`写了 ${path.join(args.run, 'trajectory.md')}，${records.length} 轮`);
