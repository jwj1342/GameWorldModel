// 看一眼编出来的站点里演讲者视图能不能打开。node slides/shoot_presenter.mjs DIST 输出文件
import { chromium } from 'playwright';
import { chromiumArgs, serveDir } from '../harness/common.mjs';
const [dist, out] = process.argv.slice(2);
const { server, url } = await serveDir(dist);
const browser = await chromium.launch({ headless: true, args: chromiumArgs(), timeout: 90000 });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto(`${url}/#/presenter/4`, { waitUntil: 'load', timeout: 60000 });
await page.waitForTimeout(2500);
await page.screenshot({ path: out });
console.log(await page.evaluate(() => location.hash));
await browser.close(); server.close();
