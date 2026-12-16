# 这周组会的材料（Slidev）：一次修改该推多远

现在只有 1 页：背景、难点、核心问题、我们做什么，四格往下递进。页面上是英文的一两句话，例子放在括号里；中文讲稿和「可能被问到的三个问题」在这一页的演讲者备注里，另抽了一份 `transcript.md`。故事线和 [`../../docs/fix-propagation.md`](../../docs/fix-propagation.md) 一致。

## 在自己电脑上

要 Node 22.22 以上：

```
cd slides/interactive-scenes-20261216
npm install
npm run dev
```

放映时方向键翻页；演讲者视图在地址后面加 `/#/presenter/1`。要静态站点就 `npm run build`，在 `dist/` 里起一个 `python3 -m http.server` 再打开。

## 改内容

内容都在 `slides.md`：`---` 分页，每页最后的 `<!-- -->` 是备注，备注里不能出现两个连着的减号。改了备注之后 `transcript.md` 要跟着改。

## 样子

照 Overleaf 上那套 Jacquenetta 主题搬的：白底、一圈粗黑边框、Helvetica、右下角加粗的页码。边框和页码在 `slide-bottom.vue`，其余在 `styles/index.css`。页面里能用的类：

- `eyebrow`：图上方、栏上方的灰色小标签；`caption`：图下面居中的说明。
- `keymsg`：每页收尾的那一句，左边一条橙色竖线，写成一行。
- `rbox`（可加 `blue`、`green`、`orange`）：细边浅底的圆角框；框之间的横箭头是 `<Arrow :w="54" />`。
- `chain`：往下递进的一条链，左列是格子名（用 `rbox`），右列是那一格的话，两格之间放一个向下的小箭头。
- 表格默认是三线表；`class="num"` 把数字列居中，`tr class="ours"` 是浅蓝底的那一行，`td class="group"` 是灰色的分组行，`warn` 把字标成橙色；`table class="topline"` 给没有表头的表顶上加一条线，`tight` 字小一号。
- `clip`：裁图用的外框；`code-sm` 包住的代码用小一号的字。

## 在集群上编

`DECK=interactive-scenes-20261216 PAGES=1 sbatch jobs/slides_build.sh`（`jobs/` 不进 git），它跑 `slidev build` 再用 `slides/shoot.mjs` 把每页截到 `shots/`。上一套（12-09 的「世界维护」）在 `legacy` 分支上。
