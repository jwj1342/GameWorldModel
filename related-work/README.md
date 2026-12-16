# 相关工作

`index.csv` 是我们引用过的工作的逐篇索引。`pdf/` 放论文原文，只在本地，不进 git，丢了可以按索引从 arXiv 重新下载。

原来这里有一份按类别写的定位（写于 2026-09，针对的是已经冻结的视频管线）和一份 2026-10-23 的专题调研 `coding-agent-scene-programs.md`，都移到了 `legacy` 分支，要看用 `git show legacy:related-work/README.md`。现在这条线要核的相关工作列在 [`../docs/fix-propagation.md`](../docs/fix-propagation.md) 的「相关工作」一节，核过以后登记进 `index.csv`。

`index.csv` 每行一篇，各列的意思：

- `name`、`title`、`year`、`arxiv`、`url`：简称、标题、年份、arXiv 编号和链接。标题和年份取自 arXiv。
- `cited_in`：在哪里引用过。`slides` 是汇报，`paper` 是论文 bib，`storyline` 是本地的故事线文档，`issue99` 是 #99，`routes`、`survey`、`agent-survey`、`readme` 指的是已经移到 `legacy` 分支上的几份文档。
- `readme_section`：旧定位 README（在 `legacy` 分支上）里的哪一节。
- `bibkey`：在 `paper/main.bib` 里的键。
- `match`：编号是怎么来的。`原有编号` 是来源里本来就写了编号；`标题精确匹配` 是按标题在 arXiv 上查到的；`名字自动匹配（待核）` 是只按名字找到的，用之前要核；`未找到`、`多个候选` 要手动补；`产品或网页`、`网页` 本来就没有论文。带日期的 `读过原文…`、`读过摘要` 写明了读到哪一层、哪天读的。
- `pdf`：`pdf/` 里的文件名，格式是「编号-简称.pdf」。

新加一篇：把 PDF 按这个格式放进 `pdf/`，在 `index.csv` 里加一行，写明读到哪一层。
