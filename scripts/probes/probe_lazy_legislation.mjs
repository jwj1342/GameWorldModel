// probe_lazy_legislation.mjs — 模型只立法、不执行：没有规则管这个动作时才叫模型写一条，写完编进世界反复用。
//
//   NODE_USE_ENV_PROXY=1 node scripts/probes/probe_lazy_legislation.mjs --style law|case --player random|scripted --steps 160 --seed 1 --out DIR
//
// 世界是一间符号厨房（scripts/probes/legislation/kitchen_world.json）：物体只有 type / in / on，字段和规则一开始都是空的。
// 玩家动作流按种子生成。每个动作先看有没有规则管；没有就是一次「缺页」，叫模型写规则（或只补标签和字段）。
// 两种立法方式：
//   case  只管「这个动词 + 这几种类型」这一种情况，别的情况用不上
//   law   按标签和字段写一般规律，代码里不许出现类型名和物体 id
// 量三件事：缺页次数随步数怎么涨；新规则有没有改掉以前发生过的事（把历史重放一遍看结果变没变）；
// 流跑完以后一组事先写好的常识检查过多少（legislation/tests.mjs）。没有物理真值，对错只有这组检查能说一点。
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { parseArgs } from '../../harness/common.mjs';
import { TESTS } from './legislation/tests.mjs';

const MODEL = 'anthropic/claude-sonnet-5.5';
const MAX_ATTEMPTS = 3, BUDGET_USD = 4, CALL_TIMEOUT_MS = 100, RANDOM_SHARE = 0.25;
const args = parseArgs(process.argv.slice(2));
const style = args.style, steps = Number(args.steps), seed = Number(args.seed);
const def = JSON.parse(fs.readFileSync('scripts/probes/legislation/kitchen_world.json', 'utf8'));
const [common, lawStyle, caseStyle] = fs.readFileSync('prompts/world_legislator.md', 'utf8').split(/^STYLE_(?:LAW|CASE)\n/m);
const system = common + (style === 'law' ? lawStyle : caseStyle);
const key = fs.readFileSync(path.join(process.env.HOME, '.config/gwm-bench/openrouter_api_key_monthly'), 'utf8').trim();
const typeNames = Object.keys(def.types).filter(t => t !== 'hand');

function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ---- 世界、字段、规则 ----
const schema = { tags: Object.fromEntries(Object.keys(def.types).map(t => [t, []])), fields: {} };
const rules = [];
const usage = { calls: 0, prompt_tokens: 0, completion_tokens: 0, cost: 0 };

function initialWorld() {
  const objects = {};
  for (const [id, o] of Object.entries(def.objects)) objects[id] = { type: o.type, in: o.in ?? null, on: o.on ?? null };
  return migrate({ objects });
}
function migrate(world) {   // 给每个物体补上后来才声明的字段
  for (const o of Object.values(world.objects)) for (const [f, spec] of Object.entries(schema.fields)) if (!(f in o)) o[f] = spec.by_type?.[o.type] ?? spec.default;
  return world;
}
const keyOf = (action, world) => `${action.verb}(${action.args.map(id => world.objects[id].type).join(',')})`;
const helpers = (world) => ({
  has: (id, tag) => (schema.tags[world.objects[id]?.type] ?? []).includes(tag),
  contents: (id) => Object.keys(world.objects).filter(k => world.objects[k].in === id),
  resting: (id) => Object.keys(world.objects).filter(k => world.objects[k].on === id),
});
function compile(body) {
  const context = vm.createContext({});
  context.fn = vm.runInContext(`(function(action, world, h){${body}\n})`, context);
  return (action, world) => { context.args = [action, world, helpers(world)]; return vm.runInContext('fn(...args)', context, { timeout: CALL_TIMEOUT_MS }); };
}
/** 用给定的规则表执行一个动作。返回触发了哪些规则；一条都没有就是缺页。 */
function dispatch(action, world, table = rules) {
  const fired = [], said = [];
  for (const rule of table) {
    if (rule.verb !== action.verb || (style === 'case' && rule.key !== keyOf(action, world))) continue;
    if (rule.applies(action, world) !== true) continue;
    said.push(String(rule.apply(action, world)));
    fired.push(rule.name);
  }
  return { fired, said };
}
function checkWorld(world, before) {   // 类型化状态的不变量
  const ids = Object.keys(world.objects);
  if (ids.length !== Object.keys(before.objects).length || ids.some(id => !before.objects[id])) return '物体被增删了';
  const allowed = new Set(['type', 'in', 'on', ...Object.keys(schema.fields)]);
  for (const id of ids) {
    const o = world.objects[id];
    if (o.type !== before.objects[id].type) return `${id} 的类型被改了`;
    for (const [f, v] of Object.entries(o)) {
      if (!allowed.has(f)) return `写了没声明的字段 ${id}.${f}`;
      if (typeof v === 'number' && !Number.isFinite(v)) return `${id}.${f} 不是有限数`;
    }
    if (o.in != null && o.on != null) return `${id} 同时有 in 和 on`;
    for (const ref of [o.in, o.on]) if (ref != null && !world.objects[ref]) return `${id} 指向不存在的 ${ref}`;
    for (let at = o.in, hops = 0; at != null; at = world.objects[at].in) if (++hops > ids.length) return `${id} 的包含关系成环`;
  }
  return null;
}

// ---- 叫模型 ----
async function ask(messages) {
  if (usage.cost > BUDGET_USD) throw new Error(`超过预算 ${BUDGET_USD} 美元`);
  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: MODEL, messages, temperature: 0, max_tokens: 2000, usage: { include: true } }),
  });
  const body = await response.json();
  if (!body.choices) throw new Error(`模型接口报错：${JSON.stringify(body).slice(0, 300)}`);
  usage.calls++; usage.prompt_tokens += body.usage.prompt_tokens; usage.completion_tokens += body.usage.completion_tokens; usage.cost += body.usage.cost ?? 0;
  return body.choices[0].message.content;
}
function describeCase(action, world) {
  const involved = new Set(action.args);
  for (const id of action.args) { const o = world.objects[id]; for (const n of [o.in, o.on, ...helpers(world).contents(id), ...helpers(world).resting(id)]) if (n) involved.add(n); }
  const sameVerb = rules.filter(r => r.verb === action.verb && (style === 'law' || r.key === keyOf(action, world)));
  return [
    `Type catalogue (type: description [tags]):\n${Object.entries(def.types).map(([t, d]) => `- ${t}: ${d} [${schema.tags[t].join(', ')}]`).join('\n')}`,
    `Declared fields:\n${Object.entries(schema.fields).map(([f, s]) => `- ${f} (default ${JSON.stringify(s.default)}${s.by_type ? `, by type ${JSON.stringify(s.by_type)}` : ''}): ${s.doc}`).join('\n') || '(none yet)'}`,
    `Existing rules for verb "${action.verb}":\n${sameVerb.map(r => `- ${r.name}: ${r.doc}\n  applies: ${r.source.applies}`).join('\n') || '(none)'}`,
    `Action with no governing rule: ${JSON.stringify(action)}  — argument types: ${action.args.map(id => world.objects[id].type).join(', ')}`,
    `State of the objects involved:\n${[...involved].map(id => `${id}: ${JSON.stringify(world.objects[id])}`).join('\n')}`,
  ].join('\n\n');
}
/** 一次缺页：叫模型，过闸，过了就编进世界。返回这次立法的记录。 */
async function legislate(action, world, history) {
  const messages = [{ role: 'system', content: system }, { role: 'user', content: describeCase(action, world) }];
  const record = { calls: 0, rejected: [], kind: null, name: null, retcon: 0 };
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const text = await ask(messages);
    record.calls++;
    const reject = (why) => { record.rejected.push(why); messages.push({ role: 'assistant', content: text }, { role: 'user', content: `Rejected: ${why}. Reply again with the full corrected JSON object.` }); };
    let reply;
    try { reply = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)); } catch { reject('the reply is not one JSON object'); continue; }
    const schemaOnly = reply.applies == null && reply.apply == null;
    if (schemaOnly && style === 'case') { reject('CASE style must provide applies and apply'); continue; }
    if (style === 'law' && !schemaOnly) {
      const named = [...typeNames, ...Object.keys(def.objects).filter(id => id !== 'hand')].find(n => new RegExp(`['"\`]${n}['"\`]`).test(reply.applies + reply.apply));
      if (named) { reject(`the code names "${named}"; a law may only use action.args, tags and fields`); continue; }
    }
    // 在副本上试：字段和标签先加上，规则编译，执行这个动作，查不变量
    const savedTags = structuredClone(schema.tags), savedFields = structuredClone(schema.fields);
    const undo = () => { schema.tags = savedTags; schema.fields = savedFields; };
    if (style === 'law') for (const [t, tags] of Object.entries(reply.new_tags ?? {})) if (schema.tags[t]) schema.tags[t] = [...new Set([...schema.tags[t], ...tags])];
    for (const [f, spec] of Object.entries(reply.new_fields ?? {})) if (!schema.fields[f]) schema.fields[f] = spec;
    let rule = null, problem = null;
    const trial = migrate(structuredClone(world));
    try {
      if (!schemaOnly) rule = { name: reply.name, doc: reply.doc, verb: action.verb, key: keyOf(action, world), source: { applies: reply.applies, apply: reply.apply }, applies: compile(reply.applies), apply: compile(reply.apply) };
      const before = structuredClone(trial);
      const { fired } = dispatch(action, trial, rule ? [...rules, rule] : rules);
      if (!fired.length) problem = schemaOnly ? 'after the schema change still no existing rule applies to this action' : 'applies() is not true for this very action';
      else problem = checkWorld(trial, before);
    } catch (error) { problem = `the code threw: ${error.message}`; }
    if (problem) { undo(); reject(problem); continue; }
    // 接受。再把历史重放一遍：以前的每一步，用现在的规则和标签重新算，结果变了几步
    if (rule) rules.push(rule);
    for (const past of history) {
      const again = migrate(structuredClone(past.pre));
      dispatch(past.action, again);
      if (JSON.stringify(again.objects) !== JSON.stringify(migrate(structuredClone(past.post)).objects)) record.retcon++;
    }
    record.kind = schemaOnly ? 'schema_only' : 'rule'; record.name = reply.name ?? null;
    return record;
  }
  return record;
}

/** 做一个动作；没有规则管就立法。返回这一步的记录，world 原地更新。 */
async function act(action, world, history) {
  migrate(world);
  const pre = structuredClone(world);
  let { fired, said } = dispatch(action, structuredClone(world));
  const fault = fired.length === 0;
  let law = null;
  if (fault) law = await legislate(action, world, history);
  migrate(world);
  ({ fired, said } = dispatch(action, world));
  history.push({ pre, action, post: structuredClone(world) });
  return { action, key: keyOf(action, pre), fault, legislation: law, fired, said, unresolved: fired.length === 0 };
}

// ---- 玩家动作流 ----
function stream(n, rng) {
  const pick = (list) => list[Math.floor(rng() * list.length)];
  const verbs = Object.keys(def.verbs), all = Object.keys(def.objects).filter(id => !['hand', 'floor'].includes(id));
  const ofTypes = (types) => all.filter(id => types.includes(def.objects[id].type));
  return Array.from({ length: n }, () => {
    const verb = pick(verbs);
    const random = rng() < RANDOM_SHARE;
    const chosen = def.verbs[verb].map(types => pick(random ? all : ofTypes(types)));
    return { verb, args: chosen[0] === chosen[1] ? [chosen[0], pick(all.filter(id => id !== chosen[0]))] : chosen };
  });
}

/** 有目的的玩家：一段一段地做家务（取东西、接水、切、点火、打碎、擦、煮、收纳、扔），中间夹两成随机动作。
 *  随机流里四分之三的动作因为「没拿在手上」之类的前提不成立而什么都不发生，世界几乎不变；这个流让状态真的变起来。 */
function scripted(n, rng) {
  const pick = (list) => list[Math.floor(rng() * list.length)];
  const A = (verb, ...a) => ({ verb, args: a });
  const inside = (c) => Object.keys(def.objects).filter(id => def.objects[id].in === c);
  const vessel = () => pick(['mug_2', 'glass', 'kettle', 'bowl', 'mug']);
  const small = () => pick(['apple_2', 'bread', 'book', 'paper', 'candle', 'towel', 'phone', 'plate_2', 'egg', 'butter', 'ice_cube']);
  const SCENES = [
    () => { const c = pick(['fridge', 'cupboard', 'drawer']); const x = pick(inside(c)); return [A('open', c), A('take', x), A('put_on', x, 'counter'), A('close', c)]; },
    () => { const v = vessel(), w = pick(['pot', 'glass', 'bowl', 'sink', 'pan']); return [A('take', v), A('turn_on', 'faucet'), A('hold_under', v, 'faucet'), A('turn_off', 'faucet'), A('pour_into', v, w), A('put_on', v, 'counter')]; },
    () => [A('take', 'kettle'), A('turn_on', 'faucet'), A('hold_under', 'kettle', 'faucet'), A('turn_off', 'faucet'), A('put_on', 'kettle', 'counter'), A('turn_on', 'kettle'), A('turn_off', 'kettle'), A('pour_into', 'kettle', 'mug_2')],
    () => { const f = pick(['apple_2', 'bread', 'candle', 'paper', 'butter', 'egg']); return [A('take', 'knife'), A('cut_with', f, 'knife'), A('put_on', 'knife', 'counter')]; },
    () => { const t = pick(['candle', 'paper', 'book', 'towel']); return [A('open', 'drawer'), A('take', 'lighter'), A('light_with', t, 'lighter'), A('put_in', 'lighter', 'drawer'), A('close', 'drawer')]; },
    () => { const x = pick(['glass', 'plate_2', 'mug_2', 'phone', 'apple_2', 'book', 'egg']); return [A('take', x), A('drop', x)]; },
    () => { const tool = pick(['sponge', 'towel']), s = pick(['counter', 'plate_2', 'phone', 'mug_2', 'glass', 'knife']); return [A('take', tool), A('wipe_with', s, tool), A('put_in', tool, 'sink')]; },
    () => { const f = small(); const where = pick(['pot', 'pan']); return [A('take', f), A('put_in', f, where), A('put_on', where, 'stove'), A('turn_on', 'stove'), A('turn_off', 'stove')]; },
    () => { const f = small(); return [A('open', 'microwave'), A('take', f), A('put_in', f, 'microwave'), A('close', 'microwave'), A('turn_on', 'microwave'), A('turn_off', 'microwave')]; },
    () => { const x = small(), c = pick(['fridge', 'cupboard', 'drawer', 'trash_bin']); return [A('take', x), A('open', c), A('put_in', x, c), A('close', c)]; },
    () => { const d = pick(['lamp', 'phone', 'stove']); return [A('turn_on', d), A('turn_off', d)]; },
  ];
  const filler = stream(n, rng);
  const out = [];
  while (out.length < n) out.push(...(rng() < 0.2 ? [filler[out.length]] : pick(SCENES)()));
  return out.slice(0, n);
}

fs.mkdirSync(args.out, { recursive: true });
const world = initialWorld(), history = [], log = [];
for (const [i, action] of (args.player === 'scripted' ? scripted : stream)(steps, mulberry32(seed)).entries()) {
  const row = { step: i, ...(await act(action, world, history)) };
  log.push(row);
  console.log(`${i} ${row.key} fault=${row.fault}${row.legislation ? ` ${row.legislation.kind}:${row.legislation.name} calls=${row.legislation.calls} retcon=${row.legislation.retcon}` : ''} -> ${row.said.join(' | ').slice(0, 110)}`);
}
const afterStream = { rules: rules.length, calls: usage.calls };

// ---- 常识检查：从初始世界出发，允许继续立法 ----
const tests = [];
for (const test of TESTS) {
  const w = initialWorld(), states = [structuredClone(w.objects)], faults = [];
  for (const action of test.actions) { const row = await act(action, w, []); faults.push(row.fault); states.push(structuredClone(w.objects)); }
  for (const s of states) migrate({ objects: s });
  tests.push({ name: test.name, pass: test.check(states) === true, faults: faults.filter(Boolean).length });
  console.log(`test ${test.name}: ${tests.at(-1).pass ? 'pass' : 'FAIL'} (faults ${tests.at(-1).faults})`);
}
const faults = log.filter(r => r.fault);
const summary = {
  style, player: args.player ?? 'random', model: MODEL, seed, steps, distinct_cases: new Set(log.map(r => r.key)).size,
  faults: faults.length, faults_first_half: faults.filter(r => r.step < steps / 2).length, faults_second_half: faults.filter(r => r.step >= steps / 2).length,
  calls_in_stream: afterStream.calls, rules_after_stream: afterStream.rules,
  schema_only: faults.filter(r => r.legislation.kind === 'schema_only').length,
  rejected_attempts: faults.reduce((s, r) => s + r.legislation.rejected.length, 0), unresolved: log.filter(r => r.unresolved).length,
  legislations_changing_history: faults.filter(r => r.legislation.retcon > 0).length, history_steps_changed: faults.reduce((s, r) => s + r.legislation.retcon, 0),
  nothing_happens: log.filter(r => r.said.some(s => s.startsWith('Nothing happens'))).length,
  fields: Object.keys(schema.fields).length, tags: new Set(Object.values(schema.tags).flat()).size,
  rule_code_chars: rules.reduce((s, r) => s + r.source.applies.length + r.source.apply.length, 0),
  tests_passed: tests.filter(t => t.pass).length, tests_total: tests.length, calls_in_tests: usage.calls - afterStream.calls, usage,
};
fs.writeFileSync(path.join(args.out, 'log.json'), JSON.stringify(log, null, 1));
fs.writeFileSync(path.join(args.out, 'rules.json'), JSON.stringify({ schema, rules: rules.map(r => ({ name: r.name, verb: r.verb, key: r.key, doc: r.doc, ...r.source })) }, null, 1));
fs.writeFileSync(path.join(args.out, 'summary.json'), JSON.stringify({ summary, tests }, null, 1));
console.log(JSON.stringify(summary, null, 1));
