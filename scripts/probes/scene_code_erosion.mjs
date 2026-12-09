// 拿 SlopCodeBench（arXiv 2603.24755）的结构侵蚀去量场景代码。
// 它的定义：每个函数的质量 = 圈复杂度 × √行数；侵蚀度 = 圈复杂度超过 10 的函数占全部质量的比例。
// 它的工具是给 Python 写的，这里按定义在 JS 上重写：嵌套的函数单独算，不计进外层函数的圈复杂度。
//   node scripts/probes/scene_code_erosion.mjs <scene.js> ...
// 每个文件一行：文件、函数个数、圈复杂度超过 10 的函数个数、最大的圈复杂度、圈复杂度最大的那个函数的行数、侵蚀度。
import { readFileSync } from 'node:fs';
import { parse } from 'acorn';

const FUNCTIONS = new Set(['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression']);
const DECISIONS = new Set(['IfStatement', 'ConditionalExpression', 'ForStatement', 'ForInStatement', 'ForOfStatement',
  'WhileStatement', 'DoWhileStatement', 'CatchClause', 'LogicalExpression']);

function callables(source) {
  const lines = source.split('\n');
  const sloc = node => lines.slice(node.loc.start.line - 1, node.loc.end.line)
    .filter(line => line.trim() && !line.trim().startsWith('//')).length;
  const found = [];
  const visit = (node, owner) => {
    if (typeof node.type !== 'string') return;
    if (FUNCTIONS.has(node.type)) { owner = { cc: 1, sloc: sloc(node) }; found.push(owner); }
    else if (owner && (DECISIONS.has(node.type) || (node.type === 'SwitchCase' && node.test))) owner.cc += 1;
    for (const value of Object.values(node)) for (const child of [value].flat()) if (child && typeof child === 'object') visit(child, owner);
  };
  visit(parse(source, { ecmaVersion: 'latest', sourceType: 'module', locations: true }), null);
  return found;
}

console.log(['file', 'callables', 'over_10', 'max_cc', 'sloc_of_max', 'erosion'].join('\t'));
for (const file of process.argv.slice(2)) {
  const found = callables(readFileSync(file, 'utf8'));
  const mass = c => c.cc * Math.sqrt(c.sloc);
  const total = found.reduce((sum, c) => sum + mass(c), 0);
  const eroded = found.filter(c => c.cc > 10).reduce((sum, c) => sum + mass(c), 0);
  const top = found.reduce((a, b) => (b.cc > a.cc ? b : a));
  console.log([file, found.length, found.filter(c => c.cc > 10).length, top.cc, top.sloc, (eroded / total).toFixed(3)].join('\t'));
}
