// 从一套汇报的 slides.md 里抽出每页的标题和演讲者备注，写成 transcript.md。
//   node slides/transcript.mjs slides/<名字>
import fs from 'node:fs';

const deck = process.argv[2];
const source = fs.readFileSync(`${deck}/slides.md`, 'utf8');
const pages = source.split(/\n---\n/).slice(1);        // 第一段是头部配置
const title = source.match(/^title: (.*)$/m)[1];
const out = [`# ${title}：逐字稿`, '', '配合 slides.md 编出来的页讲。页面上只留一两句话，解释都在这里；同样的内容也在每页的演讲者备注里。', ''];
pages.forEach((page, i) => {
  const heading = page.match(/^# (.*)$/m)[1];
  const notes = [...page.matchAll(/<!--([\s\S]*?)-->/g)].at(-1)[1].trim();
  out.push(`## 第 ${i + 1} 页　${heading}`, '', notes, '');
});
fs.writeFileSync(`${deck}/transcript.md`, out.join('\n'));
console.log(`${pages.length} pages`);
