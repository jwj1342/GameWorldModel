# 居民闭环的组会材料（Slidev）

15 页。页面上是英文的图和一两句话，中文逐字稿在每页的演讲者备注里，另抽了一份 `transcript.md`。每个数的出处在 `docs/results/resident-loop-20261209/README.md`。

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

内容都在 `slides.md` 一个文件里：`---` 分页，每页最后的 `<!-- -->` 是备注。图和动图在 `public/`，字号和留白在 `styles/index.css`。字少的页在页头写 `class: big` 把字放大。改了备注之后 `transcript.md` 要跟着改。

## 图是怎么来的

- `public/a_*.gif`、`public/c_*.gif`：从运行记录里重放出来的，同一个动作在两版代码里各做一遍。文件名开头的字母是哪一条轨迹，后面是第几轮。
- `public/a_round13_footstool_end.png`：同一段动图的最后一帧。
- `public/photo_*.jpg`、`public/room_1.jpg`：Mip-NeRF 360 数据集（Barron 等，CVPR 2022，https://jonbarron.info/mipnerf360/）room 场景的 DSCF4667，一张缩小的全图和三处裁剪。数据集主页没有写许可；这四张只在这套汇报里用。

## 在集群上编

`jobs/` 不进 git，脚本只在集群上：`DECK=world-maintenance-20261209 PAGES=15 sbatch jobs/slides_build.sh`。它跑 `slidev build`，再用 `slides/shoot.mjs` 把每页截到 `shots/`，用来逐页检查版面。
