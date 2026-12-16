// 「一次修改该推多远」的小规模实验：真实场景（Articulate3D）写成场景代码，关节先填典型值；
// 告诉智能体其中一块面板在现实里实际怎么动（oracle 反馈），让它改代码；再看没碰过的面板被它改对了多少、改坏了多少。
//
//   NODE_USE_ENV_PROXY=1 node scripts/probes/fix_propagation_pilot.mjs <运行目录> <配置.json>
// 配置：{ scenes, models, arms, repeats, style, prior, handles, framing, effort, concurrency, budget, perScene, types }
//   arms     observed（告诉它结果）、withheld（只说有人动过、结果没记下来）
//   style    flat | shared；prior typical | handle；handles true | false | 'world'；framing goal | plain | nudge（多一句「这条报告可能也说明了别的面板」）
//   types    只跑哪几种试次（edge、travel、kind），不写就是全部
//   hierarchy false 时不告诉哪块面板属于哪件家具（编号不带家具名、顺序打乱）
//   mixed    true 时 travel 试次只挑组内行程不一致的抽屉组，见 chooseTouched
//   twins    true 时 travel 试次只挑别的家具上有同款的那些，见 chooseTouched
//   budget   这次运行最多花多少美元，花到了就不再开新的
// 每个（试次、模型、臂、第几次）写一个目录：改完的 scene.js、result.json（说明、步数、花费）、对话记录。已有 result.json 的跳过。
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { frontIsConsistent, sceneTable, siblingGroups } from '../../harness/articulated_scene.mjs';
import { openrouterKey } from '../../harness/code_agent.mjs';
import { grade, handleCue, initialJoint, likeness, opaqueIds, writeScene } from '../../harness/fix_propagation.mjs';
import { chat, editSession } from '../../harness/tool_agent.mjs';

const DATA = 'work/data';

export function loadTable(scene) {
  const artic = JSON.parse(fs.readFileSync(`${DATA}/articulate3d/${scene}_artic.json`, 'utf8')).data;
  const boxes = JSON.parse(fs.readFileSync(`${DATA}/articulate3d_parts/${scene}_boxes.json`, 'utf8'));
  const table = sceneTable(artic, boxes);
  table.panels = table.panels.filter(frontIsConsistent);
  return table;
}

/**
 * 一个场景里碰哪几块。三种试次，各取靠前的 perScene 组，每组碰第一块初始值错了的：
 *   edge    三块以上的转动兄弟，铰链边真值有左有右；一组里优先碰有把手线索的那块
 *   travel  三块以上的抽屉兄弟，行程彼此差不到两成、但都不是初始的典型值
 *   kind    两块以上叫门或窗、其实是滑动的兄弟
 * twins = true 时，travel 试次换一种挑法：两块以上的抽屉兄弟，而且别的家具上有同款家具上的同款抽屉（twin）。
 * 这样「该推到别的家具上」的格子才存在；只是面板一样大的抽屉（same face）有多少算多少。
 * mixed = true 时，travel 试次只挑组内行程不一致的抽屉组：三块以上，被碰的那块至少有一个兄弟行程和它一样、至少有一个明显不一样（差 8 厘米以上）。
 * 这样同一件家具里「该推」和「不该推」的格子同时都有。
 */
export function chooseTouched(table, initial, { perScene, types = ['edge', 'travel', 'kind'], twins = false, mixed = false }) {
  const wrong = (p, property) => grade(initial.get(p.id), p.truth, property) !== 'right';
  const picks = { edge: [], travel: [], kind: [] };
  for (const g of siblingGroups(table.panels)) {
    const kinds = new Set(g.map(p => p.truth.kind));
    if (g[0].cls !== 'drawer' && kinds.size === 1 && kinds.has('sliding')) {
      picks.kind.push(g[0]);
    } else if (g[0].cls !== 'drawer' && g.length >= 3 && kinds.size === 1 && new Set(g.map(p => p.truth.edge)).size > 1) {
      const candidates = g.filter(p => wrong(p, 'side'));
      if (candidates.length) picks.edge.push(candidates.find(handleCue) ?? candidates[0]);
    } else if (mixed && g[0].cls === 'drawer') {
      if (g.length < 3 || !g.every(p => p.truth.kind === 'sliding' && p.truth.direction === 'out')) continue;
      // 标注里有不少只有一两厘米的行程，彼此差几毫米也会被算成「不一样」。只要例外是明摆着的：差两成以上，而且差 8 厘米以上。
      const same = (p, q) => grade(p.truth, q.truth, 'extent') === 'right';
      const clearlyDifferent = (p, q) => !same(p, q) && Math.abs(p.truth.travel - q.truth.travel) >= 0.08;
      const pick = g.find(p => p.truth.travel >= 0.07 && wrong(p, 'extent') && g.some(q => q !== p && same(p, q)) && g.some(q => clearlyDifferent(p, q)));
      if (pick) picks.travel.push(pick);
    } else if (g[0].cls === 'drawer' && g.length >= (twins ? 2 : 3) && g.every(p => p.truth.direction === 'out' && grade(g[0].truth, p.truth, 'extent') === 'right') && wrong(g[0], 'extent')) {
      const others = table.panels.filter(p => p.cls === 'drawer' && p.parentId !== g[0].parentId).map(p => likeness(table, g[0], p));
      if (!twins || others.includes('twin')) picks.travel.push(g[0]);
    }
  }
  return Object.entries(picks).filter(([type]) => types.includes(type)).flatMap(([type, ps]) => ps.slice(0, perScene).map(p => ({ type, touched: p.id })));
}

const SYSTEM = {
  goal: `You maintain the simulation of a real room. The simulation is the file scene.js: one line per movable panel (doors, windows, drawers) with its measured geometry and a joint that says how it moves.

Robots use this simulation to plan how to operate any panel in the room, including panels that nobody has operated yet. Where the simulated joint differs from the real one, the robot fails on the real panel. So what counts is how many panels in the room move in the simulation the way they really do.

Now and then someone operates one panel in the real room and reports what it did. Use the report to bring scene.js closer to the real room. Edit the file with the tools, then call finish.`,
  nudge: null,
  plain: `You maintain the simulation of a real room. The simulation is the file scene.js: one line per movable panel (doors, windows, drawers) with its measured geometry and a joint that says how it moves.

Now and then someone operates one panel in the real room and reports what it did. Update scene.js accordingly. Edit the file with the tools, then call finish.`,
};

SYSTEM.nudge = SYSTEM.goal.replace('Use the report to bring', 'A report is about one panel, but it may also tell you something about panels nobody has reported on. Decide which ones, and which not. Use the report to bring');

export function report(panel, arm, shownId = panel.id) {
  const t = panel.truth;
  const did = t.kind === 'hinged'
    ? `It swings toward the person about a hinge along its ${t.edge} edge and stops at about ${t.maxAngle} degrees.`
    : `It does not turn: it slides ${t.direction === 'out' ? 'straight out toward the person' : t.direction} and stops after ${t.travel} m.`;
  return `Report from the real room: someone operated \`${shownId}\`. ${arm === 'observed' ? did : 'What it did was not recorded.'}`;
}

if (import.meta.url === `file://${path.resolve(process.argv[1])}`) {
  const [runDir, configFile] = process.argv.slice(2);
  const config = JSON.parse(fs.readFileSync(configFile, 'utf8'));
  fs.mkdirSync(runDir, { recursive: true });
  fs.writeFileSync(`${runDir}/run.json`, JSON.stringify({ commit: execSync('git rev-parse HEAD').toString().trim(), started: new Date().toISOString(), node: process.env.SLURMD_NODENAME, job: process.env.SLURM_JOB_ID, config }, null, 2));
  const key = openrouterKey();
  const jobs = [];
  for (const scene of config.scenes) {
    const table = loadTable(scene);
    const initial = new Map(table.panels.map(p => [p.id, initialJoint(p, config.prior)]));
    const source = writeScene(table, initial, { style: config.style, handles: config.handles, hierarchy: config.hierarchy ?? true });
    const shown = config.hierarchy === false ? opaqueIds(table) : new Map(table.panels.map(p => [p.id, p.id]));
    fs.mkdirSync(`${runDir}/scenes`, { recursive: true });
    fs.writeFileSync(`${runDir}/scenes/${scene}.js`, source);
    for (const trial of chooseTouched(table, initial, config)) {
      const panel = table.panels.find(p => p.id === trial.touched);
      for (const model of config.models) for (const arm of config.arms) for (let rep = 1; rep <= config.repeats; rep += 1) {
        const dir = `${runDir}/trials/${scene}/${trial.type}-${trial.touched.replace('/', '--')}/${model.replace('/', '--')}/${arm}-${rep}`;
        jobs.push({ dir, scene, trial, model, arm, rep, source, user: report(panel, arm, shown.get(panel.id)) });
      }
    }
  }
  const todo = jobs.filter(j => !fs.existsSync(`${j.dir}/result.json`));
  console.log(`${jobs.length} runs, ${todo.length} to do`);
  let spent = 0, failed = 0;
  await Promise.all(Array.from({ length: config.concurrency }, async () => {
    while (todo.length && spent < config.budget) {
      const job = todo.shift();
      let session;
      try {
        session = await editSession({
          system: SYSTEM[config.framing], user: job.user, source: job.source, cacheFile: job.model.startsWith('anthropic/'),
          step: messages => chat(job.model, messages, key, config.effort),
        });
      } catch (error) {     // 一次运行的接口错误不该带倒其余几百次；记下来，下次重跑会补上
        failed += 1; console.log(`FAILED ${job.dir}: ${error.message}`); continue;
      }
      spent += session.cost;
      fs.mkdirSync(job.dir, { recursive: true });
      fs.writeFileSync(`${job.dir}/scene.js`, session.source);
      fs.writeFileSync(`${job.dir}/messages.json`, JSON.stringify(session.messages, null, 1));
      fs.writeFileSync(`${job.dir}/result.json`, JSON.stringify({ scene: job.scene, type: job.trial.type, touched: job.trial.touched, model: job.model, arm: job.arm, rep: job.rep,
        finished: session.finished, turns: session.turns, cost: session.cost, tokens: session.tokens, explanation: session.explanation }, null, 2));
      console.log(`${job.dir.slice(runDir.length + 8)}  turns ${session.turns}  $${session.cost.toFixed(3)}  total $${spent.toFixed(2)}`);
    }
  }));
  console.log(`spent $${spent.toFixed(2)}; ${failed} failed; ${todo.length} not started${todo.length ? ' (budget reached)' : ''}`);
}
