// resident_loop.mjs — 两个智能体维护一个世界的最小闭环。
//
//   node harness/resident_loop.mjs --cand DIR --out DIR --rounds N --resident MODEL --creator MODEL --max-cost USD --photos a.jpg,b.jpg
//
// 两个角色，上下文互不相通：
//   造物者  只看得到照片和场景代码。居民的预期落空时由它决定怎么办：直接改代码（没有选项清单），或者说明为什么不改。
//   居民    只看得到照片和世界现在的样子（每样东西在哪、多大、压在谁上面，加上非几何的状态），看不到代码。
//           每一轮挑一件事去做，事先写下做完应该看到什么。
// 每一轮：
//   1. 居民给出一个动作和一段检查，或者说它想动的东西在世界里不是单独的一样。
//   2. 记下现场，动手，跑检查。成立就到下一轮。
//   3. 不成立，把「做了什么、预期什么、实际怎样」交给造物者。它改了代码的话：新代码搭一个世界，放回动手前的现场，
//      同一个动作重做一遍；这次成立才收下这份代码，世界从这里接着往下走。没过就把原因发回去再要一次，最多两次。
// 这里不做回归检查。以前成立过的预期现在还成不成立，是事后拿每一版代码去量的（harness/expectation_history.mjs），
// 两个智能体都看不到。
//
// 产物：code/ 下每一份跑过的代码各一个目录（000_initial 是起点，rNNN_aK 是第 NNN 轮造物者的第 K 次修改）；
// rounds.jsonl 每轮一行（居民看到的清单、动手前和这一轮结束时的现场、双方的原话、每次修改后重做的结果），
// 有它和 code/ 就能把任何一轮原样重放出来；run.json；两份提示词的副本。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { initRapier } from '../kernel/physics.js';
import { loadCandidate } from './bench_interact.mjs';
import { applyEdits, ask, openrouterKey, parseJson } from './code_agent.mjs';
import { parseArgs } from './common.mjs';
import { attempt, describeOutcome, look, shiftBetween, unrunnable } from './expectation.mjs';
import { openAt, openLive, snapshot } from './hot_reload.mjs';

const CREATOR_TRIES = 2;
// 居民在下一轮看到的、对前面每一轮的一句话交代
const TOLD = {
  held: 'held',
  fixed: 'did not hold at first; the builder changed the room and now it holds',
  declined: 'did not hold; the builder declined to change the room',
  unresolved: 'did not hold; the builder tried and could not make it hold',
  invalid: 'could not be run',
};

function saveCode(out, name, source, from) {
  const dir = path.join(out, 'code', name);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'scene.js'), source);
  for (const f of ['materials.json', 'package.json']) fs.copyFileSync(path.join(from, f), path.join(dir, f));
  return dir;
}

/** resident({ listing, history }) 和 creator({ source, report, said }) 都返回 { reply, text, usage }：
 *  reply 是回答里的 JSON 对象（不是 JSON 时为 null），text 是原文，usage.cost 是这一次调用花的美元。 */
export async function runLoop({ cand, out, rounds, maxCost = Infinity, resident, creator }) {
  let code = '000_initial';
  let dir = saveCode(out, code, fs.readFileSync(path.join(cand, 'scene.js'), 'utf8'), cand);
  let world = openLive(await loadCandidate(dir));
  const history = [], records = [];
  let cost = 0;
  for (let round = 1; round <= rounds && cost < maxCost; round++) {
    const record = { round, code, creator: [] };
    record.listing = look(world);
    const asked = await resident({ listing: record.listing, history });
    cost += asked.usage?.cost ?? 0;
    record.resident = { text: asked.text, usage: asked.usage };
    const wish = asked.reply;
    record.intent = wish?.intent ?? null;
    let report = null;
    if (wish?.missing) {
      record.missing = wish.missing;
      report = `What they wanted to do: ${wish.intent}\nWhy they could not try: ${wish.missing}`;
    } else {
      const bad = !wish ? 'the reply was not one JSON object' : unrunnable(world, wish.action) ?? (typeof wish.check === 'string' ? null : '"check" must be a string');
      if (bad) {
        record.outcome = 'invalid'; record.why = bad;
      } else {
        record.action = wish.action; record.check = wish.check; record.before = snapshot(world);
        const tried = attempt(world, wish);
        record.happened = describeOutcome(wish.action, tried);
        if (tried.error) { record.outcome = 'invalid'; record.why = `the check threw: ${tried.error}`; }
        else if (tried.ok) record.outcome = 'held';
        else report = `What they did: ${wish.action.kind} \`${wish.action.target}\`${wish.action.by ? ` by [${wish.action.by.join(', ')}] metres (x, z)` : ''}\nWhat they expected: ${wish.intent}\nWhat the simulation did:\n${record.happened}`;
      }
    }
    if (report) {
      record.outcome = 'unresolved';
      const source = fs.readFileSync(path.join(dir, 'scene.js'), 'utf8');
      const said = [];      // 这一轮里造物者前几次的回答和各自没过的原因
      for (let n = 1; n <= CREATOR_TRIES && record.outcome === 'unresolved'; n++) {
        const told = await creator({ source, report, said });
        cost += told.usage?.cost ?? 0;
        const step = { text: told.text, usage: told.usage, failure: null };
        record.creator.push(step);
        if (told.reply?.decision === 'decline') { record.outcome = 'declined'; record.why = told.reply.reason; break; }
        const name = `r${String(round).padStart(3, '0')}_a${n}`;
        let next = null;
        try {
          if (!told.reply) throw new Error('the reply is not one JSON object');
          const edited = saveCode(out, name, applyEdits(source, told.reply.edits), dir);
          next = openAt(await loadCandidate(edited), record.before ?? snapshot(world));
        } catch (error) {
          step.failure = `the edit could not be used: ${error.message}`;
        }
        if (next) step.reload = { carried: `${next.carried}/${next.registry.length}`, shifted: shiftBetween(record.listing, look(next)) };      // 还没重做动作：这是修改本身带来的变化
        if (next && record.before) {
          const again = attempt(next, wish);
          step.happened = describeOutcome(wish.action, again);
          if (!again.ok) step.failure = `the resident's action was replayed in the edited room from the moment before it, and their expectation still does not hold${again.error ? ` (their check threw: ${again.error})` : ''}. What the edited simulation did:\n${step.happened}`;
        }
        if (step.failure) { said.push({ text: told.text, failure: step.failure }); continue; }
        record.outcome = 'fixed'; record.notes = told.reply.notes ?? null; record.carried = `${next.carried}/${next.registry.length}`;
        code = name; dir = path.join(out, 'code', name); world = next;
      }
    }
    record.code_after = code; record.cost_so_far = cost; record.after = snapshot(world);
    history.push({ intent: record.intent, outcome: record.outcome, why: record.why ?? null });
    fs.appendFileSync(path.join(out, 'rounds.jsonl'), JSON.stringify(record) + '\n');
    records.push(record);
    console.log(`round ${round} [${record.code}] ${wish?.action ? `${wish.action.kind} ${wish.action.target}` : wish?.missing ? 'missing' : '-'} -> ${record.outcome}${record.code_after !== record.code ? ` (code ${record.code_after})` : ''}  $${cost.toFixed(3)}`);
  }
  return { records, cost, world };
}

function modelAgent(model, key, system, effort, compose) {
  return async (input) => {
    const answer = await ask(model, [{ role: 'system', content: system }, ...compose(input)], key, effort);
    let reply = null;
    try { reply = parseJson(answer.text); } catch { /* 不是 JSON：循环按回答无效处理，原文照样记在这一轮里 */ }
    return { reply, text: answer.text, usage: answer.usage };
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  for (const k of ['cand', 'out', 'rounds', 'resident', 'creator', 'max-cost', 'photos']) if (!args[k]) throw new Error(`缺少 --${k}`);
  await initRapier();
  const key = openrouterKey();
  const photos = args.photos.split(',').map(f => ({ type: 'image_url', image_url: { url: `data:image/jpeg;base64,${fs.readFileSync(f).toString('base64')}` } }));
  const materials = Object.keys(JSON.parse(fs.readFileSync(path.join(args.cand, 'materials.json'), 'utf8'))).join(', ');
  // 居民每轮只是挑一件事、写一两行检查，用不着长时间思考；造物者要改代码，给足
  const resident = modelAgent(args.resident, key, fs.readFileSync('prompts/world_resident.md', 'utf8'), 'low', ({ listing, history }) => [{
    role: 'user', content: [...photos, { type: 'text', text: `The photos above show the real room.\n\nEarlier turns:\n${history.length ? history.map((h, i) => `${i + 1}. ${h.intent} -> ${TOLD[h.outcome]}${h.why ? ` (${h.why})` : ''}`).join('\n') : '(none yet)'}\n\nThe simulated room now:\n${JSON.stringify(listing)}` }],
  }]);
  const creator = modelAgent(args.creator, key, fs.readFileSync('prompts/world_creator.md', 'utf8'), 'high', ({ source, report, said }) => [
    { role: 'user', content: [...photos, { type: 'text', text: `The photos above show the real room.\n\nMaterial names you may use: ${materials}\n\nThe resident's report:\n${report}\n\nCurrent scene.js:\n\`\`\`js\n${source}\n\`\`\`` }] },
    ...said.flatMap(s => [{ role: 'assistant', content: s.text }, { role: 'user', content: `That was not kept: ${s.failure}\nReply again with one JSON object. Edits must still be relative to the current scene.js above.` }]),
  ]);
  fs.mkdirSync(args.out, { recursive: true });
  for (const f of ['world_resident.md', 'world_creator.md']) fs.copyFileSync(path.join('prompts', f), path.join(args.out, f));
  const run = { commit: execSync('git rev-parse HEAD').toString().trim(), node: os.hostname(), started: new Date().toISOString(), args };
  fs.writeFileSync(path.join(args.out, 'run.json'), JSON.stringify(run, null, 1));
  const done = await runLoop({ cand: args.cand, out: args.out, rounds: Number(args.rounds), maxCost: Number(args['max-cost']), resident, creator });
  const outcomes = {};
  for (const r of done.records) outcomes[r.outcome] = (outcomes[r.outcome] ?? 0) + 1;
  const summary = { rounds: done.records.length, outcomes, code_versions: new Set(done.records.map(r => r.code_after)).size, cost_usd: Math.round(done.cost * 1000) / 1000 };
  fs.writeFileSync(path.join(args.out, 'run.json'), JSON.stringify({ ...run, finished: new Date().toISOString(), ...summary }, null, 1));
  console.log(JSON.stringify(summary));
}
