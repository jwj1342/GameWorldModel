// probe_interaction_locality.mjs — 真实的厨房活动里，人在一段时间内到底碰多少种东西。
//
//   node scripts/probes/probe_interaction_locality.mjs --data data/epic-kitchens-100 --out FILE
//
// 按需展开要成立，前提是交互有局部性：接下来要碰的东西大多是刚碰过的。这和虚拟内存靠程序的局部性是一回事，
// 所以用同一套量法：工作集大小（连续 τ 个动作里出现多少种不同的物体）、容量为 k 的 LRU 缓存的缺页率。
// 物体按 EPIC-KITCHENS-100 的名词类算（300 类），一个动作提到的所有名词都算碰到。
// 对照是把同一段视频里的引用顺序打乱：频率分布不变，只去掉时间上的局部性。
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from '../../harness/common.mjs';

const WINDOWS = [1, 2, 5, 10, 20, 50, 100];
const CACHES = [1, 2, 4, 8, 16, 32, 64];
const SHUFFLES = 5;

function parseCsv(text) {
  const rows = []; let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c; }
    else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  const header = rows.shift();
  return rows.filter(r => r.length === header.length).map(r => Object.fromEntries(header.map((h, i) => [h, r[i]])));
}

function mulberry32(seed) {
  return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const median = (v) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[(s.length - 1) >> 1] : null; };
const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;
const round = (v) => Math.round(v * 1000) / 1000;
const seconds = (stamp) => { const [h, m, s] = stamp.split(':').map(Number); return h * 3600 + m * 60 + s; };

function workingSet(actions, tau) {   // 所有长度为 tau 的窗口里，不同物体数的平均
  const sizes = [];
  for (let i = 0; i + tau <= actions.length; i++) sizes.push(new Set(actions.slice(i, i + tau).flat()).size);
  return mean(sizes);
}

function lru(refs, k) {
  const cache = []; const seen = new Set(); let miss = 0, again = 0;
  for (const r of refs) {
    const at = cache.indexOf(r);
    if (at >= 0) cache.splice(at, 1);
    else { miss++; if (seen.has(r)) again++; if (cache.length >= k) cache.shift(); }
    cache.push(r); seen.add(r);
  }
  return { miss: miss / refs.length, again: again / refs.length };
}

const args = parseArgs(process.argv.slice(2));
const rows = ['EPIC_100_train.csv', 'EPIC_100_validation.csv'].flatMap(f => parseCsv(fs.readFileSync(path.join(args.data, f), 'utf8')));
const videos = new Map();
for (const r of rows) {
  const list = videos.get(r.video_id) ?? [];
  list.push({ frame: Number(r.start_frame), t: seconds(r.start_timestamp), nouns: JSON.parse(r.all_noun_classes), participant: r.participant_id });
  videos.set(r.video_id, list);
}
for (const list of videos.values()) list.sort((a, b) => a.frame - b.frame);

const inventory = new Map();   // 每个参与者（一间厨房）所有视频里出现过的物体
for (const list of videos.values()) for (const a of list) { const s = inventory.get(a.participant) ?? new Set(); a.nouns.forEach(n => s.add(n)); inventory.set(a.participant, s); }

const perVideo = [...videos.values()].map(list => ({ actions: list.map(a => a.nouns), refs: list.flatMap(a => a.nouns), minutes: (list.at(-1).t - list[0].t) / 60, kitchen: inventory.get(list[0].participant).size, list }));
const out = {
  videos: perVideo.length, actions: rows.length, participants: inventory.size,
  median_actions_per_video: median(perVideo.map(v => v.actions.length)),
  median_minutes_per_video: round(median(perVideo.map(v => v.minutes))),
  median_distinct_per_video: median(perVideo.map(v => new Set(v.refs).size)),
  median_distinct_per_kitchen: median([...inventory.values()].map(s => s.size)),
  working_set: {}, per_minutes: {}, lru: {},
};

for (const tau of WINDOWS) {
  const ok = perVideo.filter(v => v.actions.length >= tau);
  const sizes = ok.map(v => workingSet(v.actions, tau));
  const rng = mulberry32(tau);
  const shuffled = ok.map(v => { const a = [...v.actions]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return workingSet(a, tau); });
  out.working_set[tau] = { videos: ok.length, median_size: round(median(sizes)), median_size_shuffled: round(median(shuffled)),
                           median_share_of_kitchen: round(median(ok.map((v, i) => sizes[i] / v.kitchen))) };
}
for (const minutes of [1, 5]) {
  const sizes = [];
  for (const v of perVideo) {
    const buckets = new Map();
    for (const a of v.list) { const b = Math.floor((a.t - v.list[0].t) / 60 / minutes); const s = buckets.get(b) ?? new Set(); a.nouns.forEach(n => s.add(n)); buckets.set(b, s); }
    sizes.push(mean([...buckets.values()].map(s => s.size)));
  }
  out.per_minutes[minutes] = round(median(sizes));
}
for (const k of CACHES) {
  const real = perVideo.map(v => lru(v.refs, k));
  const rng = mulberry32(1000 + k);
  const fake = perVideo.map(v => mean(Array.from({ length: SHUFFLES }, () => { const a = [...v.refs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return lru(a, k).miss; })));
  const refs = perVideo.reduce((s, v) => s + v.refs.length, 0);
  out.lru[k] = { miss: round(perVideo.reduce((s, v, i) => s + real[i].miss * v.refs.length, 0) / refs),
                 miss_again: round(perVideo.reduce((s, v, i) => s + real[i].again * v.refs.length, 0) / refs),
                 miss_shuffled: round(perVideo.reduce((s, v, i) => s + fake[i] * v.refs.length, 0) / refs) };
}
fs.mkdirSync(path.dirname(path.resolve(args.out)), { recursive: true });
fs.writeFileSync(args.out, JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
