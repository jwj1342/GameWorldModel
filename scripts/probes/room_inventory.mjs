// room_inventory.mjs — 列出场景里每个物体的 kind、网格数、交互声明、落稳后压在谁上面、刚体质量。
//   node scripts/probes/room_inventory.mjs --cand DIR
import { initRapier } from '../../kernel/physics.js';
import { loadCandidate } from '../../harness/bench_interact.mjs';
import { below } from '../../harness/bench_sequence.mjs';
import { parseArgs } from '../../harness/common.mjs';
import { buildWorld, settle } from './room_faults.mjs';
import * as THREE from 'three';

const args = parseArgs(process.argv.slice(2));
await initRapier();
const candidate = await loadCandidate(args.cand);
const described = candidate.module.describe(THREE, { material: () => new THREE.MeshStandardMaterial() });
const declared = new Map(described.map(d => [d.id, d]));
const world = buildWorld(candidate);
const before = new Map(world.registry.map(e => [e.id, e.group.position.clone()]));
settle(world);
for (const e of world.registry) {
  const size = new THREE.Box3().setFromObject(e.group).getSize(new THREE.Vector3());
  const d = declared.get(e.id);
  const under = e.kind === 'object' ? below(world, e) : { under: '-', gap: null };
  console.log([e.id.padEnd(18), e.kind.padEnd(7), `meshes=${e.colliders.length}`.padEnd(10),
    `size=${size.toArray().map(v => v.toFixed(2)).join('x')}`.padEnd(22),
    `declared_kg=${d.mass_kg ?? '-'}`.padEnd(18), `body_kg=${e.body.mass().toFixed(3)}`.padEnd(16),
    `grab=${JSON.stringify(d.interaction?.grab ?? 'free')}`.padEnd(14),
    `under=${under.under}`.padEnd(24), `settle_shift=${e.group.position.distanceTo(before.get(e.id)).toFixed(3)}`].join(' '));
}
const door = described.find(d => d.interaction?.grab === 'hinge');
console.log(JSON.stringify(door?.interaction));
