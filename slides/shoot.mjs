// 把 Slidev 编出来的静态站点逐页截图，用来检查版面。node slides/shoot.mjs DIST 页数 输出目录
import path from 'node:path';
import { chromium } from 'playwright';
import { chromiumArgs, serveDir } from '../harness/common.mjs';
const [dist, pages, out] = process.argv.slice(2);
const { server, url } = await serveDir(dist);
const browser = await chromium.launch({ headless: true, args: chromiumArgs(), timeout: 90000 });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
for (let i = 1; i <= Number(pages); i++) {
  await page.goto(`${url}/#/${i}`, { waitUntil: 'load', timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(out, `${String(i).padStart(2, '0')}.png`) });
}
await browser.close(); server.close();
console.log(`shot ${pages} pages`);
