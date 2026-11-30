# Zip-NeRF Berlin 客厅

该场景用于 [#99](https://github.com/jwj1342/GameWorldModel/issues/99) 的粒度扫描。使用 Berlin 的客厅及相连餐区，保留 64 张实拍和对应的 COLMAP 位姿。场景包按项目默认规则划分为 56 张训练图和 8 张留出图。

原始数据由 Zip-NeRF 项目发布，官方 SMERF 数据页列有 Berlin 的去畸变照片，并标注数据集采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。准备脚本使用 [Hugging Face 镜像的固定版本](https://huggingface.co/datasets/nvs-bench/zipnerf/tree/c861627c482f241a4e5547e200b926a6bcba128b/berlin)。仓库保存选帧名单、评测标注和手写场景代码。原始照片和点云由运行者按需下载。[Zip-NeRF 项目](https://jonbarron.info/zipnerf/) · [官方数据与许可](https://smerf-3d.github.io/#datasets-and-teacher-checkpoints)

## 准备场景包

在仓库根目录运行，需安装 `curl`、NumPy、Pillow 和 PyYAML：

```sh
python -m gwm.bench.prepare_berlin --cache data/zipnerf/cache --frames configs/bench/berlin.frames.txt --output data/zipnerf/berlin-living-room
python -m gwm.bench.run pack --config configs/bench/berlin.yaml
```

脚本下载列出的 JPEG 和 COLMAP 稀疏模型文件，按选帧过滤相机与三维点轨迹，再输出四分之一分辨率的图像。若已有同版本的原始数据，可以用 `--cache` 指向包含 `images/`、`cameras.bin`、`images.bin` 和 `points3D.bin` 的目录。位姿文件约 374 MB，本地验证也用过该文件的前 128 MiB。已取得该前缀时，可以通过 `--poses` 传入。

## 运行交互测试

安装项目的 Node 依赖后，把 `examples/bench_berlin/` 复制到 `work/berlin-example/`，再执行：

```sh
python -m gwm.bench.run interact --config configs/bench/berlin.yaml --cand work/berlin-example --match anchors
```

结果写到候选副本下。五个目标分别是墙柜中门、电视柜左门、餐边柜右门、客厅门和餐区右窗的右下窗扇。连续清单依次操作五个部件，按反序返回，再检查五个目标是否回位。电视柜开启方式和实物行程根据静态图估计，仍待人工核对。

同一候选、同一连续清单下，原内核的默认条件通过 5/15，持久铰链修复后两种条件均通过 15/15，单步清单通过 5/5。原 `room` 场景的单步清单、默认连续操作和先落稳连续操作分别是 29/30、22/24、19/24，修复前后结果一致。

手写示例用于验证打包与交互。建模过程查看过留出图，示例的渲染结果仅用于诊断。生成流程可用 `python -m gwm.bench.agent prepare --config configs/bench/berlin.yaml --workspace /path/to/isolated-workspace --no-manifest` 准备输入。正式粒度扫描需要在隔离环境下控制仓库和评测数据的访问，并固定模型、输入预算和视角划分，再比较各分解深度。
