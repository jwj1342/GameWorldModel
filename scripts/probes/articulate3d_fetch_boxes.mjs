// 下载 Articulate3D 每个场景的 *_parts.json，只留每个部件的包围盒和朝向，丢掉网格面的下标（那部分离了 ScanNet++ 的网格没用，
// 占了文件的绝大部分）。写成 <场景>_boxes.json。数据是 CC-BY 4.0，来源 Hugging Face 上的 INSAIT-Institute/Articulate3D。
//   NODE_USE_ENV_PROXY=1 node scripts/probes/articulate3d_fetch_boxes.mjs work/data/articulate3d work/data/articulate3d_parts
import { existsSync, readdirSync, writeFileSync } from 'node:fs';

const [articDir, outDir] = process.argv.slice(2);
const scenes = readdirSync(articDir).filter(f => f.endsWith('_artic.json')).map(f => f.slice(0, -'_artic.json'.length));
const todo = scenes.filter(s => !existsSync(`${outDir}/${s}_boxes.json`));
console.log(`${scenes.length} scenes, ${todo.length} to fetch`);

async function fetchOne(scene) {
  const response = await fetch(`https://huggingface.co/datasets/INSAIT-Institute/Articulate3D/resolve/main/${scene}_parts.json`);
  if (!response.ok) throw new Error(`${scene}: HTTP ${response.status}`);
  const { data } = await response.json();
  const parts = data.annotations.map(a => ({ pid: a.partId, objectId: a.objectId, label: a.label, obb: a.obb, dominantNormal: a.dominantNormal }));
  writeFileSync(`${outDir}/${scene}_boxes.json`, JSON.stringify({ scene, parts }));
}

const queue = [...todo];
await Promise.all(Array.from({ length: 4 }, async () => {
  while (queue.length) await fetchOne(queue.shift());
}));
console.log('done');
