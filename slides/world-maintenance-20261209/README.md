# 居民闭环的组会材料（Slidev）

15 页。页面上是英文的图和一两句话，中文逐字稿在每页的演讲者备注里，另抽了一份 `transcript.md`。这一轮的数出自 `docs/results/resident-loop-20261209/README.md`，之前那一轮（第 6 页）的数出自 `docs/results/maintenance-instrument-20261205/README.md`。

顺序是：前两页讲任务（副本是什么；世界维护的定义、难在哪、为什么值得），两页讲别人做到了哪（其中一页单讲 SlopCodeBench），一页讲之前那一轮的结果，两页讲这一轮的做法（两个角色：一个扮演上帝造世界，一个住在里面带着预期去试；再用一段动图走一遍一轮的五步），然后是结果（副本被改成了什么样、两把尺子都说没事）、哪里变坏了（一页总的加三页例子）、三个讨论的问题、下周的计划。`transcript.md` 开头有一段「主线和讲法」。

每一页的备注分三段：讲稿；「这一页的数怎么读」，把页面上出现的每个数和指标量的是什么、怎么算的说清楚（没有数的页没有这一段）；「可能被问到的三个问题」，各配一段备好的回答。改了页面上的数，这两段要跟着改。

这一套先做成过 24 页（提交 45caaad），后来压成 15 页：被并掉的几页（居民写的一条完整预期、坏掉的那一条预期的动图、钱花在哪的表、「我们要修的和换了工具也还在的」三栏）内容都收进了相邻页的备注，要找原来的页面看那个提交。

## 在自己电脑上

要 Node 22.22 以上。

```
cd slides/world-maintenance-20261209
npm install
npm run dev        # 边改边看，浏览器自动刷新
```

放映时方向键翻页。带备注的演讲者视图在地址后面加 `/#/presenter/1`，它和放映的窗口同步翻页。

要一份不依赖 Node 的静态站点：`npm run build`，生成 `dist/`，在那个目录里 `python3 -m http.server 8000` 再打开 `http://localhost:8000`。直接双击 `index.html` 打不开，浏览器不让本地文件加载脚本。

## 改内容

内容都在 `slides.md` 一个文件里：`---` 分页，每页最后的 `<!-- -->` 是备注。图和动图在 `public/`。改了备注之后 `transcript.md` 要跟着改。

## 样子是怎么定的

照 Overleaf 上那套 Jacquenetta 主题搬的：白底、一圈粗黑边框、Helvetica、右下角加粗的页码。边框和页码在 `slide-bottom.vue`，其余都在 `styles/index.css`。页面里用到的几个类：

- `eyebrow`：图上方、栏上方的灰色小标签。
- `caption`：图下面居中的说明。
- `keymsg`：每页收尾的那一句，左边一条橙色竖线，写成一行。
- `rbox`（可加 `blue`、`green`、`orange`）：示意图里细边浅底的圆角框；框之间的箭头是 `<Arrow :w="54" />`。
- 表格默认是三线表；`class="num"` 把数字列居中，`tr class="ours"` 是浅蓝底的「我们」那一行，`td class="group"` 是灰色的分组行，`warn` 把字标成橙色。
- `clip`：裁图用的外框。动图顶上那条英文标签是这样裁掉的。
- `sub`：示意图框里的第二行小字。标题里的 `<span class="tag">` 是标题后面灰色的「第几类」。`table class="topline"` 给没有表头的表顶上加一条线。`code-sm` 包住的代码用小一号的字。

## 图是怎么来的

- `public/a_*.gif`、`public/c_*.gif`（`c_round12_two_codes.gif` 在 15 页版里没有用到，留着备用）：从运行记录里重放出来的，同一个动作在两版代码里各做一遍。文件名开头的字母是哪一条轨迹，后面是第几轮。
- `public/a_round13_footstool_end.png`：同一段动图的最后一帧。
- `public/photo_*.jpg`、`public/room_1.jpg`：Mip-NeRF 360 数据集（Barron 等，CVPR 2022，https://jonbarron.info/mipnerf360/）room 场景的两张照片：DSCF4667（一张缩小的全图和三处裁剪）和 DSCF4699（`photo_piano.jpg`）。数据集主页没有写许可；这几张只在这套汇报里用。
- `public/code_piano.png`：我们的场景代码按 DSCF4699 的机位渲染出来的样子，来自 `docs/results/bench-room-20261125/renders/`。

## 在集群上编

`jobs/` 不进 git，脚本只在集群上：`DECK=world-maintenance-20261209 PAGES=15 sbatch jobs/slides_build.sh`。它跑 `slidev build`，再用 `slides/shoot.mjs` 把每页截到 `shots/`，用来逐页检查版面。
