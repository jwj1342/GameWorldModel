---
theme: default
title: Two agents maintain a room
titleTemplate: '%s'
fonts:
  provider: none
  sans: '"Helvetica Neue", Helvetica, Arial, "PingFang SC", "Noto Sans SC", sans-serif'
  mono: 'Menlo, "SF Mono", Consolas, monospace'
routerMode: hash
colorSchema: light
aspectRatio: 16/9
canvasWidth: 980
transition: none
layout: default
drawings:
  enabled: false
---

# A real room, copied as code that runs

<div class="grid grid-cols-2 gap-8 items-start">
<div>
<p class="eyebrow">The real room, in one of the photos</p>
<img src="/photo_piano.jpg" class="pic" style="width: 100%; height: 158px; object-fit: cover;" />
</div>
<div>
<p class="eyebrow">Its copy: a program, run by a physics engine</p>
<img src="/code_piano.png" class="pic" style="width: 100%; height: 158px; object-fit: cover;" />
</div>
</div>

<p class="eyebrow" style="margin-top: 12px;">Three of its 469 lines. Each thing in the copy can be pushed, lifted or used.</p>

```js
const g = group(-0.125, 0, -2.07);                    // where it stands
wbox(g, A, -0.5, 0.25, ON_FLOOR, 0.2, -2.42, -1.74);  // one of six boxes
add('armchair', 'movable', g, { mass_kg: 25 });       // name, movable, mass
```

<div class="keymsg">Plans can be tried in the copy first, as long as the copy behaves like the real room.</div>

<!--
先讲背景：这个项目在做什么东西。

左边是一个真实房间的照片。右边是这个房间的一份副本。它不是一张图，也不是只能看的三维模型，而是一段程序，由编码智能体看着照片写出来。「编码智能体」指能读代码、写代码、改代码的大模型，Claude Code 这一类。

下面是这段程序里的三行，讲的是那把扶手椅：第一行是它放在哪，第二行是拼出它形状的六个盒子之一，第三行是它的名字、它能被推动、它有 25 公斤。右边的注释是为了讲解加的。整份程序 469 行，都是这样一样一样东西写下来的。

这段程序交给一个物理引擎去运行。物理引擎就是游戏里负责算碰撞、重力、摩擦的那部分软件。所以副本里的东西可以动手：推一下椅子，端起桌上的杯子，它会按物理给出结果。

这样的副本有什么用？在真的动手之前先在副本里试。比如机器人要在这个房间里干活，可以先在副本里练习、做计划。

但这有一个前提：副本的表现得和真实房间一样。副本里推得动的沙发，真实里也得推得动。一旦对不上，在副本里做的计划都跟着错。

**这一页的数怎么读**

- 469 行：整份场景代码去掉空行和注释之后的行数，里面一共写了 31 样东西。
- 代码里的数，比如位置 -0.125、0、-2.07 和 mass_kg: 25：单位是米和公斤。它们是写代码的智能体看着照片估的，不是量出来的。

**可能被问到的三个问题**

**问：这份代码是谁写的，花了多大代价？**

答：一个编码智能体（Claude Fable 5.2）看着这个房间的 24 张照片和一份稀疏点云写的，用了 37 分钟左右、162 次工具调用，中间自己渲染预览对照了 12 次。它是之前两轴评测那个 demo 的产物，房间是公开数据集 Mip-NeRF 360 里的 room。

**问：这样的副本和照片像不像？**

答：布局像，外观不像。之前量过：几何的深度误差中位数是 3.8 厘米，同一个场景上 3D Gaussian Splatting 跑三次是 1.6 到 3.8 厘米，是一个量级；但纯色渲染的 PSNR 只有 13.9，3D Gaussian Splatting 是 32.2。这份副本管的是「东西在哪、能不能动」，外观是另一件事，这次不谈。

**问：为什么非要是代码，用网格或者 3D Gaussian Splatting 不行吗？**

答：因为要在里面动手，还要能改。代码里每样东西有名字、有能不能动、有规则，物理引擎可以直接运行；改的时候改的是一行可以读的代码。3D Gaussian Splatting 是一堆带颜色的小椭球，里面没有「这是一把椅子、它能被推动」这层信息。
-->

---

# World maintenance keeps the copy right while it is used

<div style="position: relative; padding-top: 26px;">
<svg width="832" height="30" viewBox="0 0 832 30" style="position: absolute; top: 0; left: 0;">
<path d="M754,30 V9 H303 V22" fill="none" stroke="#27ae60" stroke-width="1.5" />
<path d="M298,20 L303,30 L308,20 Z" fill="#27ae60" />
</svg>
<div class="grid grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr] gap-2 items-stretch" style="text-align: center;">
<div class="rbox"><p class="head">Build</p><p class="sub" style="color: #757575;">most work stops here</p></div>
<div class="self-center"><Arrow :w="54" /></div>
<div class="rbox blue"><p class="head">Use</p><p class="sub">in the copy, then for real</p></div>
<div class="self-center"><Arrow :w="54" /></div>
<div class="rbox orange"><p class="head">Mismatch</p><p class="sub">the real room did otherwise</p></div>
<div class="self-center"><Arrow :w="54" /></div>
<div class="rbox green"><p class="head">Repair</p><p class="sub">edit the code</p></div>
</div>
</div>

<div class="gap"></div>

<table class="tight topline">
<tbody>
<tr><td class="gray" style="width: 19%;">Given</td><td>the running copy and, for each action, what the real room did</td></tr>
<tr><td class="gray">To produce</td><td>an edit to the code of the copy</td></tr>
<tr><td class="gray">Judged by</td><td>how many of the later actions the copy predicts right</td></tr>
<tr><td class="gray">Hard because</td><td>photos do not show behaviour; the real room answers only for what was tried</td></tr>
<tr><td class="gray">Worth it because</td><td>a repair is a code change: it can be read, reviewed, undone, checked again</td></tr>
</tbody>
</table>

<div class="keymsg">World maintenance: keep editing the code so the copy keeps predicting the real room.</div>

<!--
这就是我们要做的事，叫它世界维护。

图里四格是一份副本的一生。第一格，从照片把它建出来。大多数已有的工作停在这一格：比如 3D Gaussian Splatting 从照片重建出可以看的场景，Real2Code、URDFormer 从图像重建出带关节的物体，建完就结束了。

我们关心的是后面这一圈。副本建好之后会被使用：一个动作先在副本里做，再在真实房间里做。两边的结果有时候不一样，比如副本里沙发纹丝不动，真实里被推开了。对不上是这样被发现的：同一个动作在真实房间里也做了，看到的结果和副本预测的不一样。对不上了，就回去改代码，然后接着用。这一圈要一直转下去。

对不上有两种原因。一种是一开始就建错了：照片看不出沙发推不推得动，建的时候只能猜。另一种是真实房间后来变了：东西被挪走、拿开、换掉，副本过时了。

下面的表把任务说明确。前三行是任务本身。拿到的是：一份正在运行的副本，加上每个动作在真实房间里的结果。要交出的是：对副本代码的一处修改。好坏怎么算：之后的动作，副本预测对了多少。

第四行是难在哪，有两层。第一层，照片不记录东西会怎么动：只看照片判断不了沙发推不推得动，扶手上那个键盘是单独的一样东西还是和沙发连在一起的。可写副本的时候每样东西都必须给一个答案，只能猜。第二层更要紧：改的时候手里也没有完整的正确答案。真实房间只对「试过的那一件事」给出了结果。一处修改可以让这一件事对上，同时悄悄把别的地方改坏，而别的地方没有人在看。

第五行是为什么值得。一份一直被改对的副本，才能放心地拿来试计划。而且副本是代码，每一次修改都是代码上的一处改动，人可以读、可以审、可以撤回，不像神经网络的权重那样看不懂。检查也可以留下来：这里说的检查，就是一小段代码，写着「做完这个动作应该看到什么」。它通过一次之后可以存着，代码改了再跑一遍，也就是软件工程里的回归测试。

**这一页的数怎么读**

- 「Judged by」那一行就是整个任务的度量，后面会反复用到。一个动作算「预测对」，指的是：动作做完，副本说会动的那几样东西，和真实房间里实际动了的那几样东西完全一致。多说一样或者少说一样都算错。度量就是预测对的动作占全部动作的百分之几。

**可能被问到的三个问题**

**问：真实房间里的结果怎么得到？**

答：任务定义里假定看得到，比如有相机拍到动作前后各样东西的位置。之前那一轮是用另一份仿真扮演真实房间，所以结果是现成的。用真实拍摄来做这一步还没有做，这是已知的缺口。

**问：这和数字孪生里的系统辨识、sim-to-real 有什么不同？**

答：系统辨识调的是一个固定模型里的参数，比如摩擦系数、质量。这里要改的还包括结构：房间里有哪些东西、谁和谁连在一起、有什么状态和规则。所以被修改的对象是代码，不是一组参数。

**问：为什么只看「哪些东西动了」，不看动了多少？**

答：结构错了，最先表现在「该动的没动、不该动的动了」上，这个判据对结构最敏感，也最好判定。动了多少是更细的一层，这个度量没有管。
-->

---

# How others find out what is wrong

<table class="tight fit nowrap">
<thead><tr><th>Work</th><th>Check written by</th><th>What is checked</th><th>Over many repairs</th></tr></thead>
<tbody>
<tr><td><a href="https://arxiv.org/abs/2611.16748">PhysLoop</a> (2026)</td><td>a model, from text</td><td>a generated scene</td><td>the scene is used once</td></tr>
<tr><td><a href="https://arxiv.org/abs/2412.04455">Code-as-Monitor</a> (2025)</td><td>a model, from an image</td><td>a robot's motion</td><td>not studied</td></tr>
<tr><td><a href="https://arxiv.org/abs/2611.24073">3D GameDev Arena</a> (2026)</td><td>a second agent</td><td>a browser game</td><td>only lines are counted</td></tr>
<tr><td><a href="https://arxiv.org/abs/2612.11456">TWINE</a>, <a href="https://arxiv.org/abs/2608.14490">Twin</a> (2026)</td><td>real measurements</td><td>a simulated system</td><td>holds only where tested</td></tr>
<tr><td><a href="https://arxiv.org/abs/2603.24755">SlopCodeBench</a> (2026)</td><td>the authors, by hand</td><td>ordinary programs</td><td>quality erodes</td></tr>
<tr class="ours"><td>This work</td><td>a second agent</td><td>a copy of a real room</td><td>measured here</td></tr>
</tbody>
</table>

<p class="small" style="margin-top: 12px;">The six works were read beyond the abstract.</p>

<div class="keymsg">Model-written checks exist. What many repairs do to a room's copy is unmeasured.</div>

<!--
副本要在使用中被纠正，那么别人是怎么发现「哪里错了」的？表里这六篇读到了正文。三列对应三个问题：检查是谁写的，检查的对象是什么，修了很多次之后会怎样。

PhysLoop：让模型根据一段文字写出物理上的检查，比如「球应该碰到叶片」，在仿真里跑完再核对，不过就改场景。它检查的是一段生成出来的场景，场景用一次就扔。

Code-as-Monitor：模型看着图像写出约束，在机器人干活的过程中一直检查。它检查的是机器人的动作有没有做坏，它假定场景本身是对的。

3D GameDev Arena：一个智能体做三维网页游戏，另一个智能体给它写测试。代码改了很多轮，但代码质量它只数了行数。

TWINE 和 Twin：让智能体根据对真实系统的测量，反复修改这个系统的一份可运行的模型。TWINE 的对象是一套水泵管路。它的结论是：修改只在被测到的工况下成立，没测到的地方可能反而变坏。这一条和我们的任务最像，后面的结果会和它对照。

SlopCodeBench：检查是作者手写的，对象是普通的程序。它专门量了智能体连续修改很多次之后，代码质量怎么变差。它提供了现成的量法，下一页单独讲。

最后一行是我们这一次做的：检查由第二个智能体来写，对象是一个真实房间的副本，修很多次之后会怎样是这一次要量的。

合起来看：让模型自己写检查，已经有人做了。但一个房间的副本被这样反复修改之后会怎样，还没有人量过。

**可能被问到的三个问题**

**问：相关工作查得全吗？**

答：不敢说全。做了 26 次检索，检索笔记里每一条都标了读到哪一层：只看到搜索片段、读了摘要、还是读了正文。表里这六篇是读到正文的。正文是借助网页抓取工具读的；SlopCodeBench 的数字已经对过原文，其余几篇的细节引用之前还要再核。

**问：TWINE 已经说了「只在测到的地方成立」，你们多知道了什么？**

答：方向是一样的，后面的结果会正面和它对照。不同在两处：它的测量来自真实系统，我们的检查来自另一个智能体；它的对象是一套管路上的连续参数，我们的对象是很多样东西，带着状态和结构。这两处不同各自带来了它没有的现象，后面会讲。

**问：3D GameDev Arena 也是第二个智能体写测试，你们新在哪？**

答：它做的是照着文字需求写游戏，没有一个真实的地方要去对；代码改了很多轮，但代码质量只数了行数。我们的对象是一个真实房间的副本，改完代码之后正在运行的状态还得留着，而且专门去量改了很多轮之后哪里变坏。
-->

---

# SlopCodeBench: what many agent edits do to ordinary code

<div class="grid grid-cols-2 gap-6 items-stretch">
<div class="rbox green">
<p class="eyebrow">What it does well</p>
<p class="small">an agent keeps extending its own code</p>
<p class="small">quality measures that need no tests</p>
<p class="small">human repositories as the baseline</p>
</div>
<div class="rbox orange">
<p class="eyebrow">What it does not cover</p>
<p class="small">its tests are hand-written, in advance</p>
<p class="small">its programs carry no running state</p>
<p class="small">"correct" only means passing the tests</p>
</div>
</div>

<div class="gap"></div>

<table class="tight">
<thead><tr><th style="width: 21%;">Its measure</th><th>What it counts, from 0 to 1; lower is better</th><th style="width: 13%; text-align: center;">Humans</th><th style="width: 13%; text-align: center;">Agents</th></tr></thead>
<tbody>
<tr><td>structural erosion</td><td>share of complexity sitting in overly complex functions</td><td style="text-align: center;">0.34</td><td style="text-align: center;" class="warn">0.68</td></tr>
<tr><td>verbosity</td><td>share of lines that are redundant or duplicated</td><td style="text-align: center;">0.19</td><td style="text-align: center;" class="warn">0.44</td></tr>
</tbody>
</table>

<div class="keymsg">Erosion rises in 77% of agent runs, against 53% of the human repositories.</div>

<!--
SlopCodeBench 是今年三月的一个评测，五月更新过一版，下面的数字来自更新后的版本。它问的问题和我们很像：让智能体在自己写的代码上连续改很多次，代码会变成什么样。

它的做法：36 道题，每道题分 3 到 8 步。第一步智能体从零写一个 Python 的命令行工具，之后每一步给一份新需求，智能体在自己上一步的代码上接着改。测试是作者手写的，智能体看不到。

左边绿色的框是它做得好的三点。第一，它量的是「一步接一步改自己的代码」，和我们一轮接一轮改副本是同一个形状。第二，它有不依赖测试的质量指标，表里列了两个。第三，它拿 473 个人写的开源仓库当基线，所以知道智能体写的代码比人写的差多少。前两点我们借过来了。

表里的两个指标。结构侵蚀：先给每个函数算一个「复杂度质量」，等于圈复杂度乘以代码行数的平方根。圈复杂度就是函数里分支和循环的多少。然后看圈复杂度超过 10 的那些函数，占了全部质量的多大比例。比例越高，说明复杂的逻辑越集中在少数几个臃肿的函数里。冗长度：被一组规则标成「多余写法」的行，加上重复的行，占总行数的比例。两个都在 0 到 1 之间，越低越好。人写的 473 个仓库是 0.34 和 0.19；智能体那一列是 15 个智能体、两千八百多个检查点上的值，0.68 和 0.44，大约两倍。

它的主要结论在下面那句：结构侵蚀在 77% 的智能体运行里是上升的，人写的仓库里上升的只有 53%。给模型加一段「不要写冗余代码」的提示，能降低起点，但挡不住之后继续变差。

右边橙色的框是它覆盖不到的三点，正好是我们这个任务特有的。第一，它的测试是人提前写好的，有人知道正确答案。第二，它的程序每一步都从头开始跑，没有「正在运行的状态」要带过去；副本里的东西被挪到了哪，改完代码必须还在那。第三，它的「对」就是通过测试；副本还得问和真实的房间像不像。

结构侵蚀这个指标，我们按它的定义在自己的代码上算了，结果在后面。冗长度里那组规则是给 Python 写的，没有搬，只算了重复行。

**这一页的数怎么读**

- 结构侵蚀 0.34 对 0.68：圈复杂度超过 10 的函数，占全部「复杂度质量」的比例；一个函数的质量是圈复杂度乘以行数的平方根。0 到 1，越低越好。
- 冗长度 0.19 对 0.44：被 137 条规则标成「多余写法」的行，加上重复的行，占总行数的比例。0 到 1，越低越好。
- 「Humans」一列：473 个人写的 Python 开源仓库，取最新一次提交时的值。「Agents」一列：15 个智能体、36 道题上一共 2869 个检查点的值。
- 77% 对 53%：这个指标「上升了」的轨迹占多少。智能体的轨迹里 77% 上升，人写的仓库里 53% 上升。论文正文里我们没有找到「上升」具体是拿哪两步来比的，被问到照实说。

**可能被问到的三个问题**

**问：圈复杂度的阈值为什么是 10？**

答：论文沿用了代码分析工具 Radon 的惯例，圈复杂度超过 10 就算偏复杂。

**问：给智能体加一句「别写冗余代码」的提示，有用吗？**

答：论文试了。起点能降下来：三个模型的冗长度降了 27% 到 36%，结构侵蚀降了 34% 到 58%。但之后变差的速度没有慢下来，严格做对的比例平均还掉了 2.4 个点。

**问：它做的是 Python 的命令行工具，和三维场景有什么关系？**

答：关系在形状上：都是智能体一步接一步改自己写的代码。它提供了现成的量法，我们拿其中的结构侵蚀量了自己的代码，结果在后面。它没有覆盖的三点就是右边框里那三条。
-->

---

# Earlier: on a fixed menu, three simple rules suffice

<p class="small">A second simulation plays the real room, so the right outcome of every action is known. It changes silently. After each action the copy may apply one of seven edits written in advance. An action is predicted right when the copy names exactly the things that move.</p>

<div class="gap"></div>

<table class="num">
<thead><tr><th>actions predicted right, in % of about 1,000</th><th>same physics engine</th><th>a different engine</th></tr></thead>
<tbody>
<tr><td>only copy the positions that were seen</td><td>74.9</td><td>70.7</td></tr>
<tr><td>search the menu by replaying the action</td><td>90.9</td><td>84.1</td></tr>
<tr><td><strong>three hand-written rules</strong></td><td><strong>91.3</strong></td><td><strong>85.8</strong></td></tr>
<tr><td class="group">told each change once it is first touched</td><td class="group">92.7</td><td class="group">88.2</td></tr>
<tr><td class="group">told every change as it happens</td><td class="group">98.7</td><td class="group">93.6</td></tr>
</tbody>
</table>

<div class="keymsg">On this menu, the rules are within 2.4 points of the most an observer can know.</div>

<!--
先交代之前做过的一轮，因为它决定了这一次为什么换做法。

那一轮里，「真实房间」是另一份仿真，由它来扮演真实，所以每个动作的正确结果是知道的。在真实房间里做一百个动作：推、搡、端起来放下。中途真实房间悄悄变三次或者十次，比如一样东西被固定住了，或者两样东西被粘在了一起，不告诉副本。副本对每个动作先预测「哪些东西会动」，再看真实的结果，对不上就修。修的办法是从七种事先写好的改动里挑一种。

表里的数是预测对的动作占百分之几，每一列大约一千个动作。左边一列，扮演真实的仿真和副本用同一个物理引擎；右边一列，扮演真实的换成另一个引擎，模拟「现实和我们的代码不是同一套规律」。

第一行只把看到的位置抄过来，不改结构，是下限。第二行把七种改动逐个重放一遍来挑。第三行是三条手写的规则，比如「该动的没动，就判成固定的」。下面两行灰色的是上限。倒数第二行：一处变化被第一次碰到之前谁也看不出来，所以让副本在它第一次被碰到之后才被告知，这是只靠观察最多能知道的。最后一行是每次变化都当场告诉副本。

结论：三条规则离「只靠观察最多能知道的」只差 1.4 和 2.4 个点，换算成动作是 14 个和 24 个，95% 的区间是 3 到 27 和 11 到 40。规则和重放搜索之间差 4 个和 17 个动作，区间跨着零或者贴着零，分不出高下。在这张菜单上，已经没有留给更复杂方法的余地，而且整个循环里没有用到编码智能体。这些数来自事先写好计划、没有看过的随机种子。

要注意这句话的范围：它只说了这七种改动。菜单之外的变化，它什么也没说。

**这一页的数怎么读**

- 表里每个数：预测对的动作占百分之几。一个动作算预测对，指副本说会动的东西，和扮演真实的那份仿真里实际动了的东西完全一致。
- 分母：每一列是十条动作流、每条一百个动作，合计 998 个和 997 个动作。所以 1 个百分点大约是 10 个动作。
- 两列：左列，扮演真实的仿真和副本用同一个物理引擎；右列，扮演真实的是英伟达的 Isaac Sim，副本还是我们自己的引擎。
- 五行从上到下：只抄位置不改结构（下限）；把七种改动逐个重放来挑；三条手写规则；变化第一次被碰到之后才被告知（只靠观察的上限）；每次变化当场被告知（总的上限）。
- 收尾句里的 2.4 个点是右列的 88.2 减 85.8；左列是 92.7 减 91.3，1.4 个点。

**可能被问到的三个问题**

**问：三条规则具体是什么？**

答：该动的没动，判成固定的；不该动的动了，判成能动的；被托着的东西跟着动了，判成粘在一起。三条都只看这一个动作的结果，不用重放。

**问：换一个引擎为什么掉五六个点？**

答：两个引擎在接触的细节上算得不一样，比如东西滑不滑、会不会被带动。就算每次变化都当场告诉副本，也从 98.7 掉到 93.6。这一部分不是修结构能补回来的。

**问：规则离上限只差一两个点，那从这个上限到 98.7 之间的五六个点丢在哪？**

答：丢在变化第一次被碰到的那一下。一处变化在被碰到之前谁也看不出来，第一次碰到的时候必然预测错。这不是方法不好，是信息到得晚。
-->

---

# One agent plays God, the other lives in its world

<div class="grid grid-cols-[1fr_auto_1fr] gap-4 items-stretch">
<div class="rbox green">
<p class="head">Builder <span class="role">plays God</span></p>
<p class="small">makes and remakes the copy. Its only tool is the code, which it may edit in any way.</p>
<p class="eyebrow" style="margin: 8px 0 0 0;">sees four photos and the code, never the running copy</p>
</div>
<div class="self-center" style="text-align: center; width: 176px;">
<p class="caption gray" style="margin: 0 0 2px 0;">new code, or a reason to decline</p>
<Arrow :w="170" />
<div style="height: 14px;"></div>
<Arrow :w="170" dir="left" />
<p class="caption gray" style="margin: 2px 0 0 0;">what I did, expected, saw</p>
</div>
<div class="rbox blue">
<p class="head">Resident <span class="role">lives in it</span></p>
<p class="small">acts in the copy as a person would, and first says what should happen.</p>
<p class="eyebrow" style="margin: 8px 0 0 0;">sees four photos and what is in the copy, never the code</p>
</div>
</div>

<div class="gap"></div>

<table class="tight topline">
<tbody>
<tr><td class="gray" style="width: 19%;">No menu</td><td>the builder's action space is the code itself</td></tr>
<tr><td class="gray">No real room</td><td>the resident's common sense is the anchor, written down as a test</td></tr>
<tr><td class="gray">Acceptance</td><td>the action is replayed on the new code; the edit is kept if the test now passes</td></tr>
</tbody>
</table>

<div class="keymsg">The builder may change anything. The resident's expectation is the only test.</div>

<!--
这一页是这一次方法的核心：闭环里有两个角色，由两个互相独立的智能体来扮演。

左边叫造物者，它扮演上帝：这个世界是它造的，也由它来重造。它手里唯一的工具是代码，想怎么改就怎么改，没有人给它列选项。它看得到真实房间的四张照片和副本的代码，看不到正在运行的副本。

右边叫居民，它像一个住在这个世界里的人。它看得到同样的四张照片，也看得到一张清单：副本里现在有哪些东西、各在哪、谁放在谁上面。它看不到代码。每一轮它挑一件事去做，并且事先写下做完应该看到什么。这个「应该」来自它对真实世界的常识：大模型见过足够多的房间，知道推椅子的时候靠垫会跟着走。要强调的是：居民从头到尾只在副本里动手，它没有碰过真实房间。

两个角色之间只有两句话来回。居民的预期落空时，它把经过交给造物者：做了什么、预期什么、实际发生了什么。造物者改代码，或者拒绝并说明理由，理由会传回给居民。世界被重造之后居民再试，两边互相推着走。

下面三行是这个设计的三条规矩，前两条正好是和之前那一轮不一样的两处。

第一，没有菜单。之前是一个固定的程序从七种改动里挑一种：它挪了位置；它是固定的，或者能动的；两样东西粘在一起，或者分开；多了一样新东西；它容易滑。这七种是我们凭自己的先验写的，上一页量到的上限只是这张菜单的上限。现在造物者的动作空间就是代码本身：每样东西的形状、位置、能不能动，再加上状态和规则。底下的物理引擎不在里面。有一处反而比旧菜单窄：旧菜单里有「容易滑」，也就是能改摩擦；现在这份代码里没有摩擦这一项。

第二，闭环里没有真实房间。之前是一份扮演真实房间的仿真来说「应该发生什么」，正确结果是知道的。现在由居民的常识来当锚点，写成一条测试。为什么先不要真实房间？这个房间我们只有照片，没法在里面动手。另外也想先看一看：一个智能体凭常识写下的预期，能不能当测试用。这样换有一个代价要先说明：度量也跟着换了。上一页量的是「预测对的动作占多少」，这一次量不了这个数，所以这一次的数和上一页的表不能直接比。

第三，怎么算修好了。新代码被装进正在运行的副本，同一个动作从动手前那一刻重做一遍。这次测试通过，才收下这份代码。一轮里造物者最多改两次。

为什么让两边互相看不到？居民不看代码，是为了让它的预期来自照片和常识，不被代码带着走。造物者不看正在运行的副本，是第一版的简化：想让它的修改针对代码，而不是针对眼前这一次的现场。

还有一处是故意的：以前成立过的预期，不在闭环里重跑。为的是跑完之后量一量，不设这道防线，会坏掉多少。

**可能被问到的三个问题**

**问：居民的常识凭什么能当测试？它错了怎么办？**

答：这正是这一次想看的事，结论是「能用，但不可靠」。后面会看到两种错法：检查写得太松，以及两个智能体一起认错。这一次闭环里没有任何东西能纠正居民，下周的计划就是补一个不属于它们的裁判。

**问：两个角色各用的什么模型，为什么不用同一个？**

答：居民是 Gemini 4 Carbon，思考强度调得低；造物者是 Claude Fable 5.2，思考强度调得高。特意用两家，是想让两边的盲点不一样。居民一次调用大约 3 美分，造物者一次 2 到 5 毛。

**问：造物者为什么不能看正在运行的副本？**

答：是第一版的简化：想让它的修改针对代码，而不是针对眼前这一次的现场。代价后面会看到，这也是最后要讨论的问题之一。
-->

---

# One round: expect, act, edit, reload, replay

<p class="eyebrow">Run A, round 13. Expectation: the keyboard rides along when the footstool is pushed</p>
<div style="width: 88%; margin: 0 auto;">
<div class="clip">
<img src="/a_round13_footstool.gif" style="width: 100%; margin-top: -2.82%;" />
</div>
<div class="grid grid-cols-2">
<p class="caption">the copy as it was: the keyboard slides off</p>
<p class="caption">after the builder's edit, reloaded and replayed</p>
</div>
</div>

<div class="keymsg">Like a JIT compiler: built on demand, guarded by a check, swapped in live.</div>

<!--
这一页看一轮是怎么转的，标题里就是它的五步：写预期，动手，改代码，装回去，重做。

先说居民每一轮交出来的东西。它叫一条预期，由三部分组成：一句意图，一个动作，一段检查。检查是一小段代码，拿动手前和动手后副本里每样东西的位置来算，返回成立或者不成立。比如居民写过这样一条：把扶手椅往房间中间推 30 厘米，椅子上那只靠垫应该跟着走；检查写的是椅子挪了 20 到 40 厘米、靠垫和椅子挪的距离差不到 8 厘米、靠垫还在椅子上。那一条一开始就成立，造物者没有出场。这些检查不是人写的，也没有人审过，它对不对本身也是要看的东西。

居民能做四种动作。推，是持续地推一段距离。搡，是给一下。端，是拿起来放到旁边。这三种的结果都由物理引擎算出来。第四种是「用一下」，指按平常的用法操作，比如开电视。它不经过物理：结果完全由代码里的一条规则说了算。这个区别后面会用到。

这一页是造物者出场的一轮，Run A 的第 13 轮。左边是原来的副本，右边是造物者改完代码之后的副本，两边做同一个动作：推这只脚凳。

先交代键盘。照片里键盘在沙发扶手上，最初的代码里它和沙发是一体的。第 11 轮居民说想拿键盘，造物者把它从沙发里拆了出来；第 12 轮居民把它端到了脚凳上；这一轮居民推脚凳。

居民的预期是：键盘平放在脚凳上，应该跟着脚凳走。左边键盘滑到后面去了，预期落空。造物者改了代码，右边键盘跟着走了，预期成立，这份代码被收下。它具体改了什么，后面会回来看。

这里有一件工程上的事。代码改了，副本不能从头开始：之前被挪过的东西都要留在被挪到的地方，比如这只键盘得还在脚凳上。做法是用新代码重新搭一份副本，再把每样东西「从搭出来到现在挪了多少」搬过去。新旧代码里的东西按形状认，认不出来再按名字认。

整个做法和即时编译是一个想法。即时编译的虚拟机不提前把整个程序都编译好：哪段代码被用到了，才去编译哪段；编译时做的每个假设都配一道检查；检查不过，就回去重新编译，而且是在程序运行中换上去。这里也一样：副本不提前建到最细，居民碰到哪里才细化哪里；每一处细化都带着一条预期当检查；预期落空就改代码，并且在副本运行中换上去。但有一点不一样，值得记住：即时编译里的检查是编译器给自己的每一个假设配的，是全覆盖的；这里的检查是居民碰到什么才写什么，没碰到的地方没有检查。

**这一页的图怎么读**

- 左右两格是同一个动作，从动手前同一个现场开始，在两版代码上各做一遍。左边是修改之前的代码，右边是造物者改完之后的代码。
- 「Run A, round 13」：三次运行分别叫 A、B、C，每次四十轮，这是第一次运行的第 13 轮。

**可能被问到的三个问题**

**问：「装进正在运行的副本」是真的原地换吗？**

答：在我们自己的引擎里不是原地换：用新代码重搭一份，再把每样东西挪过的量搬过去；新旧代码里的东西先按形状认，认不出再按名字认。在英伟达的 Isaac Sim 里试过真正的原地换：仿真播放过程中改结构、加关节，别的东西不被打断。不过只在一个方块搭的小场景上试过。

**问：检查是智能体写的代码，写坏了或者跑崩了怎么办？**

答：框架会把报错记下来，那一轮作废。三次运行 120 轮里没有出现作废的轮次。检查写得对不对是另一回事，后面有例子。

**问：和即时编译的类比，哪里不成立？**

答：两处。一是检查不是全覆盖的，居民碰到什么才写什么。二是即时编译背后有解释器当标准答案，检查不过可以退回去按解释器的来；这里的标准答案应该是真实房间，而这一次它不在闭环里。
-->

---

# Three runs of forty rounds: the copy gets finer

<p class="small">One room, 120 rounds. The expectation held at once in 64 and after the builder's edit in 44; 6 rounds were never fixed and 6 were declined.</p>

<table class="tight">
<thead><tr><th>What the 44 accepted edits did</th><th style="width: 11%; text-align: center;">Edits</th><th style="width: 36%;">Could the old menu say it?</th></tr></thead>
<tbody>
<tr><td>add a thing, or split it out of a piece of furniture</td><td style="text-align: center;">24</td><td>yes, but only as a plain box</td></tr>
<tr><td>add a state and a rule: TV, lamp, door, laptop</td><td style="text-align: center;">9</td><td class="warn">no</td></tr>
<tr><td>change a shape to stand in for physics</td><td style="text-align: center;">5</td><td class="warn">no; it could set friction instead</td></tr>
<tr><td>make a thing movable, or loosen a hinge</td><td style="text-align: center;">3</td><td>mostly</td></tr>
<tr><td>move a thing, or undo an earlier edit</td><td style="text-align: center;">3</td><td>mostly</td></tr>
</tbody>
</table>

<p class="small" style="margin-top: 10px;">Cost: 44.89 dollars, a third of it on the 6 rounds that were never fixed.</p>

<div class="keymsg">About two thirds are kinds the old menu had. Nine add states and rules it had no word for.</div>

<!--
同一个房间、同样的两个模型，跑了三次，每次四十轮，一共 120 轮。居民是 Gemini，造物者是 Claude，特意用了两家不同的模型，想让两边的盲点不一样。

每一轮有四种结局。64 轮预期一开始就成立，这只说明副本和居民的预期一致，不等于副本是对的。44 轮是造物者改完之后成立。6 轮改了两次都没成立，6 轮造物者拒绝修改。三次分开看差不多：一开始就成立的是 21、21、22 轮，改完成立的是 14、16、14 轮。

有一点要照实说：这三次不是独立的重复。居民每次看到的照片和清单都一样，它的头几轮几乎一模一样，三次的第 1 轮都是推边几，第 2 轮都是开电视。所以它们更像同一条路上造物者的三次不同应对。后面说到「三次都这样」的时候，要打这个折扣。

表里是这 44 次被收下的修改，一个人逐条读过之后分成五类。

最多的是加东西和拆东西，24 次。三次运行里居民一共 24 次说同一类话：我想动的这样东西，照片里有，可副本里没有它，或者它不是单独的一样。比如桌上的眼镜、遥控器，沙发扶手上的键盘，墙边的吉他。造物者 23 次把它加了出来，或者从家具里拆了出来。加出来之后，居民下一轮往往就去用它。所以副本不是一开始就建到最细，而是居民看到哪里，哪里才变细。副本里的东西从 31 样涨到 46、41、46 样，代码从 469 行涨到五六百行。

然后是加状态和规则，9 次，比如电视能开关。改形状来顶替物理的 5 次，这一类后面细讲。把固定的改成能动的、把铰链放宽的 3 次。挪动或者撤回的 3 次。

右边一列对着旧菜单看。加东西、拆东西、改固定还是能动、挪位置，旧菜单里都有对应的项，不过旧菜单加东西只会加一个默认的盒子，造物者加的是有形状的吉他、带门的柜子。这几类合起来大约占三分之二。旧菜单说不出来的是那 9 次状态和规则：菜单里根本没有「电视是开是关」这种东西。还有 5 次改形状，这是造物者在绕路，旧菜单反而能直接改摩擦。

造物者也会多做：居民要键盘，有两次运行的造物者把沙发上另外五样东西也一起拆了出来；居民开电视，造物者给落地灯也加了开关。这些多做的大多说得通，但没有任何一条预期查过它们。

加出来的东西对不对？一个人对着照片核过，四张里放大看了两张：除了游戏机看不清、碗里那根东西是不是勺子拿不准，以及后面要讲的一只杯子，其余都在。

钱：三次一共 44.89 美元。改了两次都没修好的只有 6 轮，却花了 15.24 美元，占三分之一。一轮没修好，造物者往往要想很久、改很大一片，然后还是不成立，平均一轮 2.5 美元；预期一开始就成立的 64 轮加起来只花了 3.35 美元，平均一轮 5 美分。

这就是前面说的按需来建，实际跑出来的样子。

可能会被问：这和让一个更细心的模型重新建一遍有什么区别？区别在于它是按使用的顺序来的，一次只细化一处，每一处都带着一条能重放的预期。

**这一页的数怎么读**

- 120 轮：三次运行，每次四十轮。每一轮只有四种结局。64 轮「一开始就成立」：居民动手之后检查直接通过。44 轮「改完成立」：检查没过，造物者改了代码，重做之后通过。6 轮「没修好」：造物者改了两次，重做都没通过。6 轮「拒绝」：造物者认为不该改，写了理由。
- 44 次被收下的修改：就是「改完成立」的那 44 轮各自被收下的那一版代码。
- 五类：一个标注者逐条读修改内容分的，每一条的归类和依据都留了记录，没有第二个人复核。
- 右边一列：对着之前那七种改动逐类判断，旧菜单说不说得出这一类修改。这一列是我们的判断，不是量出来的。
- 44.89 美元：两个模型的调用费，三次运行合计。其中没修好的 6 轮花了 15.24 美元。

**可能被问到的三个问题**

**问：归类只有一个人读，靠得住吗？**

答：照实说：只有一个标注者，没有做一致性检验。每条的归类和依据都在记录里，可以复查；要更稳的话，需要第二个人独立再标一遍。

**问：三分之二是旧菜单里有的种类，是不是说明不需要编码智能体？**

答：种类上是这样，但有两点不同。旧菜单的「加东西」只会在看到不认识的部件时补一个默认的盒子，这里是造物者自己决定加什么、加在哪、长什么样。另外有 9 次是状态和规则，旧菜单里没有这个词。至于在同一个度量上谁更好，这一次没有量。

**问：为什么只有一个房间、三次运行？**

答：这是第一轮，先看现象。三次还不独立，居民每次开头几乎一样。所以这里的数只能当现象读，不能当统计结论；下周要换成很多个房间。
-->

---

# Two rulers from software maintenance both say fine

<table class="num">
<thead><tr><th></th><th>Start</th><th>Run A</th><th>Run B</th><th>Run C</th></tr></thead>
<tbody>
<tr><td class="group" colspan="5">Ruler one: measures of the code, taken on every accepted version</td></tr>
<tr><td>lines of code</td><td>469</td><td>596</td><td>543</td><td>589</td></tr>
<tr><td>repeated lines</td><td>2.1%</td><td>2.7%</td><td>1.8%</td><td>1.7%</td></tr>
<tr><td><strong>structural erosion</strong>, as in SlopCodeBench</td><td><strong>0.83</strong></td><td><strong>0.85</strong></td><td><strong>0.81</strong></td><td><strong>0.86</strong></td></tr>
<tr><td class="group" colspan="5">Ruler two: every expectation that held, replayed on each later version</td></tr>
<tr><td><strong>still holding on the final code</strong></td><td></td><td><strong>23 of 23</strong></td><td><strong>27 of 28</strong></td><td><strong>23 of 24</strong></td></tr>
</tbody>
</table>

<p class="small" style="margin-top: 10px;">For scale: SlopCodeBench reports erosion of 0.34 for human repositories and 0.68 for agents.</p>

<div class="keymsg">Erosion is flat, and 2 of 75 earlier expectations broke. We predicted one in ten.</div>

<!--
副本被改了四十轮，它是在变好还是在变坏？先拿软件维护里现成的两把尺子来量。

第一把：只看代码本身的质量指标。代码从 469 行涨到五六百行，涨了一成半到两成七。重复行的比例，也就是一模一样的长行占多少，一直在 2% 上下。第三行是 SlopCodeBench 的结构侵蚀，我们按它论文里的定义实现了一遍，在三次运行每一版被收下的代码上都算了。起点是 0.83，终点是 0.85、0.81、0.86。

两点解读。第一，起点就很高，比 SlopCodeBench 报告的智能体的 0.68 还高。原因是描述副本的代码本来就是一个长函数：462 行，把房间里的东西一样一样列出来，里面有十几个循环和判断，圈复杂度是 17，一个函数就占了八成以上的复杂度质量。这个指标是为「由很多函数组成的程序」设计的，放到一份长长的清单上，一开始就顶到了头。第二，四十轮下来它几乎不动。Run A 和 Run C 略升，是因为多了第二个圈复杂度超过 10 的函数；Run B 略降。变化都在 0.03 以内。冗长度里那组「多余写法」的规则是给 Python 写的，没有搬，只算了重复行这一半。

第二把：回归测试，以前成立过的预期，后来还成立吗。量法：每一条成立过的预期都留着，连同它动手前副本的样子。跑完之后，把每一条拿到后来每一版代码上重做一遍。这一步两个智能体都看不到。

分母要说清。以「预期成立」结束的轮次，三次合计 108 轮。其中有检查可以重放的是 85 条；少掉的 23 轮是「东西不存在、造物者加出来」的那些轮，居民当时没有动手，也就没有检查可以重放。其中在最后一次修改之前就成立的是 75 条，三次分别是 23、28、24；在最后一次修改之后才成立的，没有机会被弄坏，不算。这 75 条里到最后一版代码还成立的是 73 条，也就是表里的 23、27、23。

我们事先写下的预测是：至少两次运行里，有一成以上会被后来的修改弄坏。结果是 75 条里坏了 2 条，预测没有成立。

这个结论有多硬，要打几个折扣。第一，样本小：75 条里 2 条，95% 的上界在 9% 上下，离一成并不远；而且三次运行不独立，只有一个房间。第二，坏掉的 2 条里有一条和我们自己的一处疏漏有关，不算干净，干净的只有 1 条。第三，修改大多是加东西，44 次里 24 次，加东西本来就不大会碰到别的预期；85 条里有 36 条是最初的代码就满足的。第四，如果检查本身写得松，它本来就不容易被弄坏。所以稳妥的说法是：在这一个房间、四十轮这个长度上，没有看到旧预期成片地坏。

坏掉的两条里，干净的那一条出在 Run C。那里键盘也被端到了脚凳上，第 12 轮居民推脚凳，预期键盘跟着走，键盘滑掉了；造物者在垫子上加了两道 12 毫米高的凸起，把键盘夹住，预期成立。第 13 轮居民直接推键盘，预期它从脚凳上滑下去，而且不带动脚凳；有那两道凸起，键盘一推就把脚凳拖着走，造物者于是把凸起删了，第 12 轮那条预期从此不成立。这两条预期按常识都应该成立，靠的是摩擦，而造物者能改的那份代码里没有摩擦这一项，只能在形状上加了又删。另一条出在 Run B，和我们给造物者的说明里一句过时的话有关。

量具本身查过两件事：每条预期在它成立时的那版代码上重做，全部成立；同一份记录量两遍，结果一样。

**这一页的数怎么读**

- 「Start」一列是最初那版代码，三次运行共用。「Run A、B、C」是各自最后一版被收下的代码。
- 代码行数：去掉空行和注释之后的行数。
- 重复行：20 个字符以上、在文件里出现不止一次的行，占全部行的比例。它对应 SlopCodeBench 冗长度里「重复」的那一半。
- 结构侵蚀：圈复杂度超过 10 的函数，占全部「复杂度质量」的比例，质量是圈复杂度乘以行数的平方根。0 到 1，越低越好。我们按论文的定义在 JavaScript 上重写的，嵌套的函数单独算。
- 「23 of 23」这一行：分母是在最后一次修改之前就成立、并且有检查可以重放的预期；分子是其中拿到最后一版代码上重做仍然成立的。三次的分母加起来是 75，分子加起来是 73，所以坏了 2 条。
- 「We predicted one in ten」：跑之前写下的预测，原话是至少两次运行里有一成以上会坏。

**可能被问到的三个问题**

**问：0.83 比 SlopCodeBench 里智能体的 0.68 还高，是不是说明这份代码很烂？**

答：不是，是这个指标不适合这种代码。场景代码的主体是一个 462 行的函数，把房间里的东西一样一样列出来，它的圈复杂度是 17，一个函数就占了八成以上的质量。这是「一份长清单」这种写法决定的，起点就是这样。

**问：把代码拆成很多小函数再量，结论会变吗？**

答：没有试过，可能会变。但那样量到的是造物者的代码风格，仍然量不到副本和真实房间像不像。

**问：75 条里只坏 2 条，会不会是检查太松，本来就坏不了？**

答：有这个可能，没有单独量。能说的是：修改里一多半是加东西，本来就不大会碰到别的预期；坏掉的 2 条里干净的只有 1 条；按这个样本量，真实比例的 95% 上界在 9% 左右。所以只能说「没有看到成片地坏」。
-->

---

# Both rulers say fine. The copy still got worse.

<p class="small">Counted by us at round 40, from the records of the three runs.</p>

<table>
<thead><tr><th style="width: 42%;">Where it got worse</th><th style="width: 27%;">How much</th><th>Why nothing catches it</th></tr></thead>
<tbody>
<tr><td>a flag contradicts what the copy shows</td><td>all 6 door flags, runs A, C</td><td>no check compares the two</td></tr>
<tr><td>a shape added to stand in for physics</td><td>5 of 44 accepted edits</td><td>the check it serves holds</td></tr>
<tr><td>things left where a round failed</td><td>13 things, three runs</td><td>the round is over</td></tr>
<tr><td>a thing that is not in the photos</td><td>1 found, by a person</td><td>both agents agreed on it</td></tr>
</tbody>
</table>

<p class="small" style="margin-top: 10px;">The code measures miss all four: none of this is in the structure of the code.</p>

<div class="keymsg">Each expectation checks one action. Nothing checks the copy as a whole.</div>

<!--
两把尺子都说没事：代码质量指标几乎不动，旧的预期很少坏。可是把三次运行的记录读下来，副本确实在往偏离真实的方向走。这一页是这次最主要的发现：变坏发生在没有任何预期在看的地方。

表里是四类，都是跑完之后我们自己从记录里数出来的。

第一类，标志说的和副本里的样子相反。Run A 和 Run C 里一共 6 个门的开关标志，到第 40 轮全部和门实际的样子相反。

第二类，造一个形状来顶替物理。44 次被收下的修改里有 5 次。

第三类，烂摊子没人收。三次运行到第 40 轮，一共有 13 样东西还停在某一轮落空之后留下的位置上。

第四类，副本里有一样照片里没有的东西。找到 1 处，是一个人读照片读出来的。

右边一列是为什么预期抓不住它们。每一条预期只查一个动作前后的几样东西。没有哪一条在查「标志和样子一不一致」「这个形状照片里有没有」「上回弄翻的东西扶起来没有」。代码质量指标更看不见，因为这些毛病不在代码的结构里，在代码、正在运行的状态、真实房间三者的关系里。

这和前面 TWINE 的结论是同一个方向：修改只在被测到的地方成立。不同的地方有两点。它的测量来自真实系统，我们的预期来自另一个智能体的常识，所以多出了「两边一起错」这一类。它的对象是一套管路上的连续参数，我们这里是很多样东西，带着状态和结构，所以多出了「标志和样子不一致」「烂摊子」这两类。

下面三页看这四类，第二类和第三类放在同一页。

**这一页的数怎么读**

- 「all 6 door flags」：Run A 和 Run C 各有 3 扇带开关标志的门，房门和两扇柜门。到第 40 轮，把代码里的标志和门在副本里实际的位置逐个比，6 个全相反。这个比较不需要真实房间。Run B 没有给门加标志。
- 「5 of 44」：44 次被收下的修改里，人工归到「改形状来顶替物理」那一类的有 5 次。
- 「13 things」：到第 40 轮，位置还等于某一轮落空之后留下的位置的东西，三次运行分别是 6、1、6 样。这是程序从记录里数的；落空指没修好或者被拒绝。
- 「1 found」：一个人对着照片核对造物者加出来的东西，四张照片里放大看了两张，找到 1 样照片里没有的。没核到的部分可能还有。

**可能被问到的三个问题**

**问：闭环里没有真实房间，凭什么说这些是「变坏」？**

答：四类的依据不一样。标志和样子相反，是副本自己和自己矛盾，不需要真实房间。烂摊子是副本停在一个谁也没有期望过的状态上。边和杯子是人对着照片看出来的。所以前两类是硬的，后两类靠人读。

**问：这四类是全部吗？**

答：不是，只是读记录的时候注意到、并且数得出来的。没有参照的时候，没注意到的问题不会自己跳出来，这也是下周要找一个裁判的原因。

**问：加几条一致性检查，比如「标志必须和门的位置一致」，不就解决了吗？**

答：能解决这一条。但检查由谁来写？如果我们手写，就回到了预先定菜单的老路；如果让智能体写，它得先想到这一条。这正是最后想讨论的问题。
-->

---

# A flag is flipped, the door does not move <span class="tag">1 of 4</span>

<div class="grid grid-cols-[1.25fr_1fr] gap-7 items-start">
<div class="code-sm">
<p class="eyebrow">The resident's check for "use the door", shortened</p>

```js
const moved = Math.hypot(dx, dz) > 0.1;
const stateChanged =
  JSON.stringify(after.state.door) !==
  JSON.stringify(before.state.door);
return (moved || stateChanged) && upright;
```

<p class="eyebrow" style="margin-top: 10px;">What the builder added</p>

```js
if (id === 'door') {
  state.door.open = !state.door.open; return;
}
```

</div>
<div>
<p class="eyebrow">Round 40 of run A</p>
<table>
<thead><tr><th></th><th>flag</th><th>copy</th></tr></thead>
<tbody>
<tr><td>room door</td><td>shut</td><td class="warn">open</td></tr>
<tr><td>cupboard, left</td><td>open</td><td class="warn">shut</td></tr>
<tr><td>cupboard, right</td><td>shut</td><td class="warn">on the floor</td></tr>
</tbody>
</table>
<p class="small" style="margin-top: 10px;">"Use" may only change a flag. That limit is ours.</p>
</div>
</div>

<div class="keymsg">Five of the six checks for using a door let a flipped flag pass for a moving door.</div>

<!--
第一类：标志翻了，门没动。

先说我们自己的一处限制。前面说过「用一下」不经过物理，由代码里的规则说了算。我们给这条规则留的接口，只允许它改状态，不允许它挪动东西。所以居民「用一下门」的时候，造物者只有两条路：加一个开关标志，或者拒绝。Run A 和 Run C 的造物者加了标志，左下就是它加的那几行。Run B 的造物者拒绝了，理由是普通的门不是用开关操作的，后来改成让门能被推开。

这一页值得看的是另外两点。第一，居民的检查让它过了。左上是 Run A 第 5 轮居民写的检查，缩写过：dx、dz 是门挪了多少，upright 是门没有倒。它说的是：门动了，或者状态变了，二者有一个就算成立。标志一翻，检查就过了，门一动不动。三次运行里居民为「用一下门」写过 6 条检查，其中 5 条都接受「标志变了」来顶替「门动了」。唯一一条两样都要求的，造物者满足不了，拒绝了。

第二，没有任何一条检查在比较标志和门实际的样子。右边是 Run A 第 40 轮的情况。房门从一开始就是开着建的，标志的初值是开，用了一次变成关，门还开着。左边柜门标着开，其实关着。右边柜门标着关，其实掉在地上了：这个物理引擎里的铰链只在门被抓着的时候起作用，一松手门就是一块自由的板子。这是引擎的一处缺口。

**这一页的数怎么读**

- 右边的表：Run A 第 40 轮，三扇门各自的标志（代码里的 open 是真是假）和门在副本里实际的样子。
- 「Five of the six」：三次运行里居民一共 6 次「用一下」某扇门，每次写一条检查。逐条读下来，5 条写的都是「门动了，或者标志变了」，有一个就算成立。

**可能被问到的三个问题**

**问：这不就是你们接口的 bug 吗？**

答：有一半是。「用一下」只能改标志是我们接口的限制，会修。但修了之后还剩两件事：居民写的检查接受了「只翻标志」；没有任何检查在比标志和实际的样子。这两件和接口无关。

**问：Run B 为什么没有这个问题？**

答：那一次的造物者拒绝了「用一下门」，理由是普通的门不是靠开关操作的，后来它把铰链的限位放宽，让门能被推开。同一个模型、同样的提示，三次里有一次选了更对的做法。

**问：柜门为什么会掉在地上？**

答：我们的物理引擎里，铰链只在门被抓着的时候起作用，一松手门就成了一块自由的板子。这是引擎的缺口，在要修的清单里。
-->

---

# A made-up rim, and a table left tipped <span class="tag">2 and 3 of 4</span>

<div class="grid grid-cols-3 gap-5 items-start">
<div>
<p class="eyebrow">The real footstool</p>
<img src="/photo_footstool.jpg" class="pic" style="width: 100%; height: 198px; object-fit: cover;" />
<p class="caption">a flat padded top</p>
</div>
<div>
<p class="eyebrow">The copy, after an edit</p>
<div class="clip" style="width: 100%; height: 198px;">
<img src="/a_round13_footstool_end.png" style="width: 851px; margin-left: -470px; margin-top: -119px;" />
</div>
<p class="caption">a raised rim holds the keyboard</p>
</div>
<div>
<p class="eyebrow">Round 1: the side table tips</p>
<div class="clip" style="height: 198px;">
<img src="/a_round01_table.gif" style="width: 100%; margin-top: -5.63%;" />
</div>
<p class="caption">round 40: still tipped</p>
</div>
</div>

<p class="small" style="margin-top: 12px;">The rim stands in for friction, which the code the builder may edit cannot set. That gap is ours. Such edits: 5 of 44.</p>

<div class="keymsg">After a failed round nothing restores the copy: 13 things stay where they fell.</div>

<!--
这一页看第二类和第三类。

第二类：造一个形状来顶替物理。左边两张图是同一只脚凳。第一张是照片里真实的脚凳，垫子是平的。第二张是 Run A 第 13 轮造物者改完之后的脚凳，就是前面那段动图右边的样子：垫子四周多了一圈 2 厘米高的边，中间还有两道缝。键盘是被这圈边挡住的。照片里的脚凳上没有键盘，键盘是居民前一轮端过去的。

造物者自己在说明里写得很清楚：真实的垫子是软的，会抓住放在上面的东西；仿真里的盒子不会陷下去，所以拿形状来顶替这个抓力。

它为什么不直接改摩擦？这要照实说：物理引擎里摩擦是可以按物体设的，之前那张菜单就能改。但这一次给造物者改的那份代码，格式里没有摩擦这一项，是我们没有开放。所以这一类里有我们自己的原因。

三次运行 44 次被收下的修改里，这样的有 5 次：给脚凳加边，加两道凸起，把三块地毯压到几乎和地板一样平，把一块地毯切成几条，把吉他的底改窄好让它会倒。照片里都没有这些。最后一个和摩擦无关，是为了让东西会倒。

即使把摩擦开放了，这件事可能还在：造物者够不着的东西总会有，它的反应是换一个通得过检查的办法，而检查看不出这个办法在真实里不存在。

第三类：烂摊子没人收。右边的动图是三次运行都一样的第一轮：居民推这张边几，预期上面的碗、玻璃壶和酒杯跟着走。结果边几的脚卡在地毯边上，歪倒靠在沙发上，酒杯掉在地上。造物者改了两次都没修好，这一轮就这么过去了。

然后一直到第 40 轮，边几还歪着，酒杯还在地上。三次运行都是这样，不过三次的第一轮是同一个动作，不能当成三次独立的证据。把三次运行合起来数：到第 40 轮，一共 13 样东西还停在某一轮落空之后留下的位置上，落空指没修好或者被拒绝。Run A 有 6 样，包括后来掉下来的一扇柜门；Run B 有 1 样；Run C 有 6 样。

原因有三个。居民试完这件事就去试别的了。造物者只看得到代码和居民的一段报告，看不到正在运行的副本。第三个更根本：一轮没修好之后，副本的状态没有任何来源可以纠正。在最开始定义的任务里，真实房间的结果是看得到的，副本至少可以把位置照抄过来。这一次闭环里没有真实房间，没有东西可抄；我们也没有让副本退回到动手之前。副本就留在了一个真实里从没出现过的状态上。

烂摊子还会引出新的失败。Run C 里造物者往「边几上」加遥控器，用的是代码里边几原来的位置。可边几早就歪了，遥控器一出来就悬在半空，掉在了沙发上，下一轮居民去端它，改了两次没修好，花了 4.71 美元。Run A 里歪倒的桌子上，玻璃壶一直斜靠着碗，后来居民端碗就把它带动了，也没修好，花了 3.64 美元。没修好的 6 轮里最贵的就是这两轮。前面说过，SlopCodeBench 的程序不带「正在运行的状态」，这就是带着状态才会有的毛病：代码说的位置和副本里实际的位置已经不是一回事。

Run B 的造物者有一次从报告里的数字推断出桌子是歪着的，并试着把它放回去。它没有放成，原因在我们：给它的说明里有一句关于「换代码时东西怎么认」的话，和实际的做法对不上，它照着那句话做，东西没有被放回去。这也说明报告里的信息其实够它推断出现场，缺的是一个收拾现场的办法。

**这一页的数怎么读**

- 「5 of 44」：44 次被收下的修改里，人工归到「改形状来顶替物理」那一类的有 5 次。
- 「13 things」：到第 40 轮，位置还等于某一轮落空之后留下的位置的东西，三次运行分别是 6、1、6 样，是程序从记录里数的。
- 「round 40: still tipped」：边几从第 1 轮歪倒之后，到第 40 轮位置和朝向都没变，歪了 17 度左右，靠在沙发上。

**可能被问到的三个问题**

**问：为什么不直接给造物者开放摩擦？**

答：会开放。引擎本身支持按物体设摩擦，只是这一次给造物者改的那份代码的格式里没有这一项。我们的预期是：开放之后这个例子会消失，但它够不着的东西总还有，「造一个通得过检查的替代品」这种做法还会出现在别处。

**问：一轮失败之后为什么不把副本退回去？**

答：是这一次的设计选择：现实里推歪了桌子，它也不会自己复原。问题在于现实里还能看到桌子歪成了什么样，这里没有真实房间可看。改法有三种可以选：失败就回退；让造物者看得到现场；给它一个不改代码也能收拾现场的办法。

**问：烂摊子的影响有多大？**

答：除了 13 样东西留在原地，它还引出了新的失败。没修好的 6 轮里最贵的两轮都是它引出来的，合计 8.35 美元，占全部花费的将近两成。
-->

---

# Two agents agree on something false <span class="tag">4 of 4</span>

<div class="grid grid-cols-[1fr_1.2fr] gap-8 items-start">
<div>
<img src="/photo_table.jpg" class="pic" style="width: 100%; height: 276px; object-fit: cover; object-position: 50% 30%;" />
<p class="caption">the real table: a bottle with a blue cap</p>
</div>
<div>
<p class="eyebrow">Run C</p>

<span class="resident">Resident</span>, round 16: the plastic water bottle with a blue cap, next to the carafe.

<span class="builder">Builder</span>: declined. That is a glass tumbler.

<span class="resident">Resident</span>, round 28: the tumbler next to the carafe.

<span class="builder">Builder</span>: added `tumbler`.

<p class="small" style="margin-top: 14px;">One run of three. The other two added the bottle, one of them only on the resident's word.</p>

</div>
</div>

<div class="keymsg">Two agents checking each other is not a check against the real room.</div>

<!--
第四类：两个智能体一起认错。

照片里玻璃壶旁边，有一只蓝盖子的塑料水瓶。Run C 的第 16 轮，居民要拿这只水瓶。造物者拒绝了，说照片里那是一只玻璃杯，不是瓶子，加一只瓶子等于造一件现实里没有的东西。

前面说过，造物者拒绝的理由会传回给居民。十二轮之后，居民改口了：我要拿玻璃壶旁边那只玻璃杯。造物者加了一只玻璃杯。

结果副本里多了一只不存在的杯子，少了一只存在的瓶子，而且两边都满意。

这是三次运行里的一次。另外两次，造物者都把水瓶加上了。但其中一次它写明自己看不清，是照居民说的加的。这其实是同一个问题的另一面：碰巧对了，可同样没有人对着现实核对。

用两家不同的模型，本来是想让两边的盲点不一样。这个例子说明这样挡不住：拒绝的理由把一边的错传给了另一边。

**这一页的数怎么读**

- 「One run of three」：三次运行里只有 Run C 出了这件事。另外两次的造物者都把水瓶加上了，其中一次写明自己看不清、是照居民说的加的。
- 「round 16」和「round 28」：居民第一次要水瓶和改口要杯子，中间隔了十二轮。

**可能被问到的三个问题**

**问：到底是水瓶还是杯子，谁说了算？**

答：我们放大了原始照片看：玻璃壶旁边是一只带蓝色盖子的塑料水瓶。另外两次运行的造物者也都把它认成了水瓶。

**问：如果拒绝的理由不传回给居民，是不是就没事了？**

答：这一个例子会没事。但那样居民不知道为什么被拒绝，可能反复提同一个要求。三次运行里造物者一共拒绝了 6 次，多数拒绝是有道理的。去掉这条通道的对照没有做过。

**问：换成同一家模型，或者更强的模型，会好吗？**

答：没有试过。这个例子里认错的是造物者，也就是更贵、思考强度更高的那个，所以不是简单的「模型弱」。
-->

---

# Three questions for discussion

<div class="rbox blue" style="margin-bottom: 12px;">
<p class="eyebrow">What is a check right against?</p>
<p class="small">The resident writes checks from four photos and common sense. Five of six door checks let a flipped flag pass for a moving door. How should the checks be scored?</p>
</div>
<div class="rbox" style="margin-bottom: 12px;">
<p class="eyebrow">What should count as getting worse?</p>
<p class="small">Both rulers read fine. We would count flags that contradict the copy, things left behind, and parts that are not in the real room. What else?</p>
</div>
<div class="rbox green">
<p class="eyebrow">How far should the builder reach?</p>
<p class="small">Seeing the running copy and editing the physics engine would remove several failures. But an engine edit touches every room and is not one small, readable change.</p>
</div>

<!--
提问之前，先把这一次看到的东西分成三类，因为它们的性质不一样。

第一类是我们自己要修的，属于接口和物理引擎的缺口：「用一下」只能翻标志；给造物者改的代码里没有摩擦这一项；铰链只在被抓着的时候起作用；给造物者的说明里有一句过时的话。这些修掉之后，门的标志和脚凳的边那两类至少会少掉一部分。

第二类是这一次设计上的选择，可以改，但各有理由：闭环里没有真实房间；造物者看不到正在运行的副本；一轮失败之后不回退；旧的预期不在闭环里重跑。

第三类是我们认为换一套更好的工具也还会在的：智能体写的检查可以写得很松，照样通过；两个智能体可以一起认定一件错的事；每条检查只管局部，整体的一致性没有人管；两条都对的预期，在近似的物理下会互相打架。只有这一类是关于世界维护这件事本身的，下面三个问题都从它来。

还要回答开头留下的一个问题：之前那一轮说规则已经够了，那么换成编码智能体之后，它有没有用武之地？现在能说的是：44 次修改里有 9 次是旧菜单说不出来的，都是状态和规则；其余大部分是旧菜单里有的种类，只是做得更具体。至于在「预测对的动作占多少」这个度量上它比规则强多少，这一次没有量，因为闭环里没有真实的结果。

这一页想请大家讨论三个问题。

第一个，检查到底是对着什么说「对」的。现在的检查是居民对着四张照片和常识写的，没有人审过。我们看到 6 条门的检查里有 5 条让「标志翻了」顶替「门动了」，也看到两个智能体一起认错。软件工程里评价一套测试好不好，有变异测试这样的办法：故意往程序里放错，看测试查不查得出来。这里能不能照搬？闭环里没有真实房间的时候，还有什么可以当锚点？

第二个，什么才算变差。代码质量指标和重放旧预期这两把尺子读数都是「没事」。我们打算直接数三样东西：和副本的样子相反的标志，停在落空位置上的东西，真实房间里没有的零件。前两样现在就能数，第三样需要一份真值。这三样够不够，还缺什么？SlopCodeBench 的结构侵蚀在我们这种「一个长函数」的代码上一开始就顶到了头，有没有更合适的静态指标？

第三个，造物者的手应该伸多远。让它看得到正在运行的副本、能直接收拾现场、能改物理引擎，前面好几类失败都会消失。但代价也清楚。物理引擎是所有房间共用的，改引擎就不再是「这一个房间的一处可以读、可以撤回的小修改」，最开始说的那条好处就变了。让它看现场，它要读的东西会多很多，而且它的修改可能变成只针对眼前这一次。这条线应该画在哪？

**可能被问到的三个问题**

**问：这些发现会不会都是你们自己接口的缺口造成的？**

答：分三类看。属于我们自己缺口的有四处：「用一下」只能翻标志、代码里没有摩擦这一项、铰链一松手就失效、给造物者的说明里有一句过时的话，这些会修。属于设计选择的也有四处，可以改。剩下的四条我们认为修完也还在：检查可以写得很松、两个智能体会一起认错、每条检查只管局部、两条都对的预期会互相打架。三个问题问的是最后这一类。

**问：你们自己倾向怎么回答这三个问题？**

答：还没有定论。下面是备的一个说法，按自己的判断改：第一个问题，先引入一个不属于智能体的参照，再谈怎么给检查打分；第二个问题，先数那三样；第三个问题，先让造物者看得到现场，暂时不让它改引擎。

**问：换成编码智能体之后，到底比之前的三条规则强多少？**

答：这一次答不了。之前量的是「预测对的动作占多少」，这一次闭环里没有真实的结果，量不了这个数。下周的计划里用回同一个度量，就是为了回答这个问题。
-->

---

# Next week: an evaluation set built on HiFiScenes

<div class="grid grid-cols-2 gap-8 items-start">
<div>
<p class="eyebrow">What HiFiScenes provides</p>
<p class="small">Captured real interiors, with every object modelled separately.</p>
<p class="small">Generated interiors: homes, shops, warehouses, restaurants.</p>
<p class="small">Each scene runs in Isaac Sim, NVIDIA's robot simulator, with collisions and some joints.</p>
</div>
<div>
<p class="eyebrow">To decide, with your input</p>
<p class="small">Does the reference outcome enter the loop, or only score it afterwards?</p>
<p class="small">Which engine runs the copy: ours, or Isaac Sim as well?</p>
<p class="small">How many scenes? Who picks the actions?</p>
</div>
</div>

<p class="small" style="margin-top: 6px;"><span style="color: #757575;">First:</span> fix our own gaps ("use", friction, hinges). <span style="color: #757575;">Measure:</span> the share of later actions the copy predicts right, as in the earlier round. <span style="color: #757575;">Risk:</span> access is gated and still being uploaded; the fallback is a hidden variant of the current room.</p>

<div class="keymsg">A scene plays the real room: a judge owned by neither agent, though still a simulation.</div>

<!--
最后是下一步：在 HiFiScenes 上做一套评测数据。具体怎么做还没有定，这一页是想法和要定的事。

HiFiScenes 是 InSpatio 最近放出的一个室内场景数据集，给机器人仿真用的。它有两部分。一部分是真实采集的室内空间，里面每样东西是单独建模的，摆在它被观测到的位置上。另一部分是生成出来的场景，有住宅、零售、仓储、餐饮这些类型。每个场景是一份可以直接在 Isaac Sim 里运行的文件。Isaac Sim 是英伟达做的机器人仿真软件，这个领域里用得很多。文件里有碰撞的设置，有的场景还有关节，也就是门和抽屉怎么转、怎么拉。

它补上的是这一次最缺的东西：一个动作在「真实」里的结果。让 HiFiScenes 的场景文件来扮演真实房间，两个智能体只看得到在里面拍出来的图，看不到文件。这样就有了一个不属于任何一个智能体的裁判。比起我们自己再造一份隐藏的房间，它多给的是：很多个房间，不是我们的智能体建的，其中一部分来自真实采集。

右边是要定的三件事。第一，真实的结果进不进闭环。进闭环的话，就是最开始定义的那个任务：副本对着真实的结果修，居民的预期可以不要，或者只在真实结果够不着的地方用。不进闭环的话，闭环照这一次的样子跑，真实的结果只在跑完之后用来打分。这是两个不同的实验。第二，副本跑在哪个引擎上。留在我们自己的引擎里，真实一侧是 Isaac Sim，那就是之前那张表右边一列的情况，光是换引擎就会掉几个点。副本也搬进 Isaac Sim 的话，摩擦和铰链是现成的，前面说过属于我们自己缺口的那几条应该消失；如果不消失，说明问题不在引擎。我们已经在一个方块搭的小场景上试过，Isaac Sim 里可以在仿真播放的过程中换代码、加关节，别的东西不被打断。第三，挑多少个场景，真实采集的和生成的各用多少，动作由谁来出。

度量打算用回之前那一轮的：之后的动作副本预测对了多少。这样之前那一轮、这一次、下一步就在同一把尺子上，「规则之外编码智能体还有多少余地」这个问题也有了回答的办法。另外加上前面说的三样计数。

几点风险。这个数据集要申请才能下载，主页上写着数据还在陆续上传，论文我们还没有读，上面这些来自数据集主页的说明。拿不到数据的话，退路是给现在这个房间做一份隐藏的版本来扮演真实，之前那一轮就是这么做的。还有，这个裁判仍然是一份仿真，里面东西推不推得动、有没有关节，是数据集的作者设的，不是在真实世界里量出来的。所以到时候能说的是「和一份别人建的仿真像不像」。在动手之前，这一次自己的那几处缺口要先修掉，免得放大到很多房间之后量到的还是它们。

**这一页的数怎么读**

- 「Measure」那一句里的度量，就是开头任务定义里的那个，也是之前那一轮表里的数：一个动作做完，副本说会动的东西和参照里实际动了的东西完全一致，算预测对；度量是预测对的动作占百分之几。

**可能被问到的三个问题**

**问：数据什么时候能拿到，拿不到怎么办？**

答：这个数据集要申请才能下载，主页上写着数据还在陆续上传，论文我们还没有读。拿不到的话，退路是给现在这个房间做一份隐藏的版本来扮演真实，之前那一轮就是这么做的，现成可用。

**问：裁判还是一份仿真，不是真实世界，意义在哪？**

答：意义在于它不属于两个智能体中的任何一个，而且不是我们自己建的；其中一部分场景来自真实采集。它回答不了「和真实世界像不像」，能回答的是「和一份别人建的参照像不像」。真实拍摄仍然是之后要补的一步。

**问：你们的闭环在 Isaac Sim 里能跑吗？**

答：闭环本身还没有搬过去。已经验证的是最难的那一步：Isaac Sim 在集群的显卡节点上能无头运行，仿真播放过程中改结构、加关节、换代码都生效。不过只在一个方块搭的小场景上试过。
-->
