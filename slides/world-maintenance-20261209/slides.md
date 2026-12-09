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
-->
---


# World maintenance keeps the copy right while it is used

<div style="position: relative; padding-top: 26px;">
<svg width="832" height="30" viewBox="0 0 832 30" style="position: absolute; top: 0; left: 0;">
<path d="M754,30 V9 H303 V22" fill="none" stroke="#27ae60" stroke-width="1.5" />
<path d="M298,20 L303,30 L308,20 Z" fill="#27ae60" />
</svg>
<div class="grid grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr] gap-2 items-stretch" style="text-align: center;">
<div class="rbox"><p class="head">Build</p><p class="sub">from photos</p></div>
<div class="self-center"><Arrow :w="54" /></div>
<div class="rbox blue"><p class="head">Use</p><p class="sub">in the copy, then for real</p></div>
<div class="self-center"><Arrow :w="54" /></div>
<div class="rbox orange"><p class="head">Mismatch</p><p class="sub">the real room did otherwise</p></div>
<div class="self-center"><Arrow :w="54" /></div>
<div class="rbox green"><p class="head">Repair</p><p class="sub">edit the code</p></div>
</div>
<div class="grid grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr] gap-2" style="margin-top: 8px;">
<div><div class="brace"></div><p class="caption gray">most work stops here</p></div>
<div style="width: 54px;"></div>
<div style="grid-column: 3 / 8;"><div class="brace green"></div><p class="caption" style="color: #1f8a4c;">this project</p></div>
</div>
</div>

<p class="small" style="margin-top: 10px;">They disagree because the copy was built wrong, or the real room has changed since.</p>

<table class="tight topline">
<tbody>
<tr><td class="gray" style="width: 16%;">Given</td><td>the running copy and, for each action, what the real room did</td></tr>
<tr><td class="gray">To produce</td><td>an edit to the code of the copy</td></tr>
<tr><td class="gray">Judged by</td><td>how many of the later actions the copy predicts right</td></tr>
</tbody>
</table>

<div class="keymsg">World maintenance: keep editing the code so the copy keeps predicting the real room.</div>

<!--
这就是我们要做的事，叫它世界维护。

图里四格是一份副本的一生。第一格，从照片把它建出来。大多数已有的工作停在这一格：比如 3D Gaussian Splatting 从照片重建出可以看的场景，Real2Code、URDFormer 从图像重建出带关节的物体，建完就结束了。

我们关心的是后面这一圈。副本建好之后会被使用：一个动作先在副本里做，再在真实房间里做。两边的结果有时候不一样，比如副本里沙发纹丝不动，真实里被推开了。对不上是这样被发现的：同一个动作在真实房间里也做了，看到的结果和副本预测的不一样。对不上了，就回去改代码，然后接着用。这一圈要一直转下去。

对不上有两种原因。一种是一开始就建错了：照片看不出沙发推不推得动，建的时候只能猜。另一种是真实房间后来变了：东西被挪走、拿开、换掉，副本过时了。

把任务说得再明确一点，就是下面三行。拿到的是：一份正在运行的副本，加上每个动作在真实房间里的结果。要交出的是：对副本代码的一处修改。好坏怎么算：之后的动作，副本预测对了多少。
-->
---


# Why it is hard, and what it buys

<div class="grid grid-cols-[1fr_1.08fr] gap-9 items-start">
<div>
<p class="eyebrow">Why it is hard</p>
<img src="/room_1.jpg" class="pic" style="width: 100%; height: 148px; object-fit: cover; object-position: 50% 60%;" />
<p class="small" style="margin-top: 8px;">Photos do not show behaviour. Does the sofa slide? Is the keyboard part of it?</p>
<p class="small">The real room answers only for what was tried. A repair can fit that and quietly break the rest.</p>
</div>
<div>
<p class="eyebrow">What it buys</p>

A copy that is kept right can be trusted for trying plans.

It is code: every repair is a change that can be read, reviewed and undone.

A check, a few lines saying what an action should do, can be kept and run again on later versions.

</div>
</div>

<div class="keymsg">The copy starts as a guess and gets corrected only where it is tried.</div>

<!--
这一页讲两件事：这件事难在哪，做成了有什么好处。

先说难在哪，有两层。第一层，照片不记录东西会怎么动。左边是那个房间的一张照片。只看照片，判断不了沙发推不推得动；扶手上那个键盘是单独的一样东西，还是和沙发连在一起的。可是写副本的时候每样东西都必须给一个答案，所以只能猜。

第二层更要紧：改的时候手里也没有完整的正确答案。真实房间只对「试过的那一件事」给出了结果。一处修改可以让这一件事对上，同时悄悄把别的地方改坏，而别的地方没有人在看。

再说好处。第一，一份一直被改对的副本，才能放心地拿来试计划。第二，副本是代码，所以每一次修改都是代码上的一处改动，人可以读、可以审、可以撤回，不像神经网络的权重那样看不懂。第三，检查可以留下来。这里说的检查，就是一小段代码，写着「做完这个动作应该看到什么」。它通过一次之后可以存着，代码改了再跑一遍。这就是软件工程里的回归测试。

所以：副本一开始只是一个猜测，而且只在被试到的地方才得到纠正。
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
-->
---

# This round changes two things

<table class="tight">
<thead><tr><th style="width: 27%;"></th><th style="width: 34%;">Earlier round</th><th>This round</th></tr></thead>
<tbody>
<tr><td><strong>Who repairs the copy</strong></td><td>a fixed program picks one of seven edits</td><td>a coding agent edits the code freely</td></tr>
<tr><td><strong>Who says what should happen</strong></td><td>a second simulation that plays the real room</td><td class="warn">a second agent, from four photos and common sense</td></tr>
</tbody>
</table>

<div class="gap"></div>

<p class="small"><span style="color: #757575;">The seven edits:</span> it moved; it is fixed, or it can move; two things are attached, or apart; a new thing arrived; it slides easily.</p>

<p class="small"><span style="color: #757575;">The code:</span> each thing's shape and place, whether it can move, its states and rules. The physics engine underneath is not part of it.</p>

<div class="keymsg">The first change opens up the edits. The second takes the real room out of the loop.</div>

<!--
所以这一次换了做法，而且同时换了两样，要分开说。

第一样：谁来修。之前是一个固定的程序从七种改动里挑一种，下面灰色小字列了是哪七种。这七种是我们凭自己的先验写的，上一页量到的上限只是这张菜单的上限。现在不给选项：副本对不上的时候，把经过告诉一个编码智能体，它直接改代码。它能改的是描述副本的那份代码：每样东西的形状、位置、能不能动，再加上状态和规则。底下的物理引擎不在里面。有一处反而比旧菜单窄：旧菜单里有「容易滑」，也就是能改摩擦；现在这份代码里没有摩擦这一项。

第二样：谁来说「应该发生什么」。之前是一份扮演真实房间的仿真，正确结果是知道的。现在闭环里没有真实房间，「应该发生什么」由第二个智能体来说，它凭的是这个房间的四张照片和常识。

为什么先不要真实房间？这个房间我们只有照片，没法在里面动手。另外也想先看一看：一个智能体凭常识写下的预期，能不能当测试用。

这样换有一个代价要先说明：度量也跟着换了。上一页量的是「预测对的动作占多少」，这一次量不了这个数，因为没有真实的结果可比。所以这一次的数和上一页的表不能直接比。
-->

---

# Two agents, one copy

<div class="grid grid-cols-[1fr_auto_1fr] gap-4 items-center">
<div class="rbox blue">
<p class="head">Resident</p>
<p class="small">acts in the copy, after saying what should happen</p>
<p class="eyebrow" style="margin: 8px 0 0 0;">sees four photos and a list of what is in the copy</p>
</div>
<div style="text-align: center;">
<p class="caption gray" style="margin: 0 0 2px 0;">what I did, expected, saw</p>
<Arrow :w="170" />
<div style="height: 14px;"></div>
<Arrow :w="170" dir="left" />
<p class="caption gray" style="margin: 2px 0 0 0;">new code, or why it declined</p>
</div>
<div class="rbox green">
<p class="head">Builder</p>
<p class="small">edits the code as it likes, or declines and says why</p>
<p class="eyebrow" style="margin: 8px 0 0 0;">sees the photos and the code</p>
</div>
</div>

<div class="gap"></div>

<p class="small">After an edit, the same action is replayed from the moment before it. The edit is kept if the expectation now holds; the builder gets two tries. Earlier expectations are not run again.</p>

<div class="keymsg">No real room in the loop. The only test is the resident's current expectation.</div>

<!--
闭环里有两个智能体。

左边叫居民。它像一个住在这个房间里的人。它看得到真实房间的四张照片，也看得到一张清单：副本里现在有哪些东西、各在哪、谁放在谁上面。它看不到代码。每一轮它挑一件事去做，并且事先写下做完应该看到什么。要强调的是：居民从头到尾只在副本里动手，它没有碰过真实房间。「应该看到什么」来自它对着照片的常识。

右边叫造物者。它看得到同样的四张照片和副本的代码，看不到正在运行的副本。居民的预期落空时，它拿到一段报告：做了什么、预期什么、实际发生了什么。它可以随便改代码，也可以拒绝并说明理由，理由会传回给居民。

对回前面那一圈：居民对应「使用」和「发现对不上」，造物者对应「修」。

改完之后，新代码被装进正在运行的副本，同一个动作从动手前那一刻重做一遍。这次成立，才收下这份代码。一轮里造物者最多改两次。

为什么让两边互相看不到？居民不看代码，是为了让它的预期来自照片和常识，不被代码带着走。造物者不看正在运行的副本，是第一版的简化：想让它的修改针对代码，而不是针对眼前这一次的现场。

还有一处是故意的：以前成立过的预期，不在闭环里重跑。为的是跑完之后量一量，不设这道防线，会坏掉多少。
-->

---

# An expectation: an intent, an action and a check

<div class="grid grid-cols-[1.75fr_1fr] gap-7 items-start">
<div>
<p class="eyebrow">One round, as the resident wrote it (shortened)</p>

```js
// "I push the armchair 0.3 m toward the centre of the room.
//  The plush cushion on its seat should come along."
action: { kind: 'push', target: 'armchair', by: [0.0, 0.3] }

check:  dzChair > 0.2 && dzChair < 0.4
        && Math.abs(dzCushion - dzChair) < 0.08
        && after.things.armchair_cushion.on === 'armchair'
```

<p class="small" style="margin-top: 10px;">dz: metres moved. Push, shove and carry go through physics. "Use" does not: a rule in the code decides what happens.</p>

</div>
<div>
<img src="/photo_armchair.jpg" class="pic" style="width: 100%; height: 252px; object-fit: cover; object-position: 50% 35%;" />
<p class="caption">the real armchair, in one of the four photos</p>
</div>
</div>

<div class="keymsg">The check is written by an agent and reviewed by nobody.</div>

<!--
居民每一轮交出来的东西叫一条预期，由三部分组成：一句意图，一个动作，一段检查。下面都用「预期」这个词。

这是居民真实写出来的一条，稍微缩短了。最上面是意图：把扶手椅往房间中间推 30 厘米，椅子上那只毛绒靠垫应该跟着走。中间是动作。下面是检查，一小段代码，拿动手前和动手后副本里每样东西的位置来算，返回成立或者不成立。念成人话是：椅子挪了 20 到 40 厘米；靠垫和椅子挪的距离差不到 8 厘米；靠垫还在椅子上。dz 就是一样东西沿着房间长的方向挪了多少，单位是米。

这一条在 Run A 的第 6 轮，一开始就成立，造物者没有出场。

居民能做四种动作。推，是持续地推一段距离。搡，是给一下。端，是拿起来放到旁边。这三种的结果都由物理引擎算出来。第四种是「用一下」，指按平常的用法操作，比如开电视。它不经过物理：结果完全由代码里的一条规则说了算。这个区别后面会用到。

要注意的是，这条检查不是人写的，也没有人审过。它对不对，本身也是要看的东西。
-->

---

# One round: the builder edits, the action is replayed

<p class="eyebrow">Run A, round 13. Expectation: the keyboard rides along when the footstool is pushed</p>
<div style="width: 88%; margin: 0 auto;">
<div class="clip">
<img src="/a_round13_footstool.gif" style="width: 100%; margin-top: -2.82%;" />
</div>
<div class="grid grid-cols-2">
<p class="caption">the copy as it was</p>
<p class="caption">after the builder's edit</p>
</div>
</div>

<div class="keymsg">New code goes into the running copy. It is kept only if the replay now holds.</div>

<!--
这是造物者出场的一轮，Run A 的第 13 轮。左边是原来的副本，右边是造物者改完代码之后的副本，两边做同一个动作：推这只脚凳。

先交代键盘。照片里键盘在沙发扶手上，最初的代码里它和沙发是一体的。第 11 轮居民说想拿键盘，造物者把它从沙发里拆了出来；第 12 轮居民把它端到了脚凳上；这一轮居民推脚凳。

居民的预期是：键盘平放在脚凳上，应该跟着脚凳走。左边键盘滑到后面去了，预期落空。造物者改了代码，右边键盘跟着走了，预期成立，这份代码被收下。它具体改了什么，后面会回来看。

这里有一件工程上的事。代码改了，副本不能从头开始：之前被挪过的东西都要留在被挪到的地方，比如这只键盘得还在脚凳上。做法是用新代码重新搭一份副本，再把每样东西「从搭出来到现在挪了多少」搬过去。新旧代码里的东西按形状认，认不出来再按名字认。
-->

---

# Three runs of forty rounds

<p class="small">One room. Resident: Gemini. Builder: Claude. Every round ends in one of four ways.</p>

<table class="num">
<thead><tr><th></th><th>Run A</th><th>Run B</th><th>Run C</th></tr></thead>
<tbody>
<tr><td>the expectation held at once</td><td>21</td><td>21</td><td>22</td></tr>
<tr><td>it held after the builder's edit</td><td>14</td><td>16</td><td>14</td></tr>
<tr><td>not fixed in two tries</td><td>3</td><td>1</td><td>2</td></tr>
<tr><td>the builder declined</td><td>2</td><td>2</td><td>2</td></tr>
<tr class="rule"><td class="group">cost of both models, in dollars</td><td class="group">16.69</td><td class="group">14.99</td><td class="group">13.21</td></tr>
</tbody>
</table>

<p class="small" style="margin-top: 10px;">The runs are not independent: the resident starts the same way each time.</p>

<div class="keymsg">About half held at once, a third after an edit. Six rounds were never fixed.</div>

<!--
同一个房间、同样的两个模型，跑了三次，每次四十轮。居民是 Gemini，造物者是 Claude，特意用了两家不同的模型，想让两边的盲点不一样。

每一轮有四种结局。大约一半的轮次，预期一开始就成立。这只说明副本和居民的预期一致，不等于副本是对的。三成多的轮次，造物者改完之后成立。剩下的是改了两次都没成立，三次合起来 6 轮；或者造物者拒绝修改，也是 6 轮。

最后一行是花费，两个模型加起来，三次一共 44.89 美元。

有一点要照实说：这三次不是独立的重复。居民每次看到的照片和清单都一样，它的头几轮几乎一模一样，三次的第 1 轮都是推边几，第 2 轮都是开电视。所以它们更像同一条路上造物者的三次不同应对。后面说到「三次都这样」的时候，要打这个折扣。
-->

---

# The copy gets finer where the resident looks

<p class="small">24 times the resident asked for a thing that is in the photos but not in the copy: glasses, a remote, a keyboard, a guitar. The builder added it 23 times.</p>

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

<div class="keymsg">About two thirds are kinds the old menu had. Nine add states and rules it had no word for.</div>

<!--
这一页回答两个问题：副本被改成了什么样；放开让智能体随便改代码，它实际做了哪些改动。

先看居民提了什么。三次运行里一开始没成立的有 56 轮，其中 24 轮居民说的是同一类话：我想动的这样东西，照片里有，可副本里没有它，或者它不是单独的一样。比如桌上的眼镜、遥控器，沙发扶手上的键盘，墙边的吉他。造物者 23 次把它加了出来，或者从家具里拆了出来。加出来之后，居民下一轮往往就去用它。

再看表：三次运行一共 44 次被收下的修改，一个人逐条读过之后分成五类。最多的是加东西和拆东西，24 次。然后是加状态和规则，9 次，比如电视能开关。改形状来顶替物理的 5 次，这一类后面细讲。把固定的改成能动的、把铰链放宽的 3 次。挪动或者撤回的 3 次。

右边一列对着旧菜单看。加东西、拆东西、改固定还是能动、挪位置，旧菜单里都有对应的项，不过旧菜单加东西只会加一个默认的盒子，造物者加的是有形状的吉他、带门的柜子。这几类合起来大约占三分之二。旧菜单说不出来的是那 9 次状态和规则：菜单里根本没有「电视是开是关」这种东西。还有 5 次改形状，这是造物者在绕路，旧菜单反而能直接改摩擦。

几个数要对上。副本里的东西从 31 样涨到 46、41、46 样，合计多了 40 样，比 23 次多。原因是一次修改可以加好几样，而且造物者会多做：居民要键盘，有两次运行的造物者把沙发上另外五样东西也一起拆了出来；居民开电视，造物者给落地灯也加了开关。这些多做的大多说得通，但没有任何一条预期查过它们。

加出来的东西对不对？一个人对着照片核过，四张里放大看了两张：除了游戏机看不清、碗里那根东西是不是勺子拿不准，以及后面要讲的一只杯子，其余都在。

这个做法和即时编译的想法很像：不提前把一切都建好，用到哪里才建哪里，每个假设配一道检查，检查不过就回去重写，而且是在运行中换上去。但有一点不一样：即时编译里的检查是编译器给自己的每一个假设配的，是全覆盖的；这里的检查是居民碰到什么才写什么。

可能会被问：这和让一个更细心的模型重新建一遍有什么区别？区别在于它是按使用的顺序来的，一次只细化一处，每一处都带着一条能重放的预期。
-->

---

# Ruler one: code measures hardly move

<p class="small">Better or worse? First, measures of the code itself, on every accepted version.</p>

<table class="num">
<thead><tr><th></th><th>Start</th><th>Run A</th><th>Run B</th><th>Run C</th></tr></thead>
<tbody>
<tr><td>lines of code</td><td>469</td><td>596</td><td>543</td><td>589</td></tr>
<tr><td>things in the copy</td><td>31</td><td>46</td><td>41</td><td>46</td></tr>
<tr><td>if and switch statements</td><td>4</td><td>13</td><td>6</td><td>12</td></tr>
<tr><td>repeated lines</td><td>2.1%</td><td>2.7%</td><td>1.8%</td><td>1.7%</td></tr>
<tr><td><strong>structural erosion</strong>, as in SlopCodeBench</td><td><strong>0.83</strong></td><td><strong>0.85</strong></td><td><strong>0.81</strong></td><td><strong>0.86</strong></td></tr>
</tbody>
</table>

<p class="small" style="margin-top: 10px;">For scale: SlopCodeBench reports 0.34 for human repositories and 0.68 for agents.</p>

<div class="keymsg">Erosion is high before any edit, since one long function holds the room, and flat after.</div>

<!--
副本被改了四十轮，它是在变好还是在变坏？先拿软件维护里现成的两把尺子来量。这一页是第一把：只看代码本身的质量指标。

前四行是简单的计数。代码从 469 行涨到五六百行，涨了一成半到两成七。副本里的东西从 31 样涨到四十多样。分支语句从 4 个涨到 6 到 13 个。重复行的比例，也就是一模一样的长行占多少，一直在 2% 上下。

最后一行是 SlopCodeBench 的结构侵蚀，我们按它论文里的定义实现了一遍，在三次运行每一版被收下的代码上都算了。起点是 0.83，终点是 0.85、0.81、0.86。

两点解读。第一，起点就很高，比 SlopCodeBench 报告的智能体的 0.68 还高。原因是描述副本的代码本来就是一个长函数：462 行，把房间里的东西一样一样列出来，里面有十几个循环和判断，圈复杂度是 17，一个函数就占了八成以上的复杂度质量。这个指标是为「由很多函数组成的程序」设计的，放到一份长长的清单上，一开始就顶到了头。

第二，四十轮下来它几乎不动。Run A 和 Run C 略升，是因为多了第二个圈复杂度超过 10 的函数；Run B 略降。变化都在 0.03 以内。

所以按代码质量这把尺子，四十轮没有量出什么变化。冗长度里那组「多余写法」的规则是给 Python 写的，没有搬，只算了重复行这一半。
-->

---

# Ruler two: earlier expectations rarely break

<p class="small">After the run, every expectation that held is replayed on each later version of the code, from the copy as it stood just before. Neither agent sees this.</p>

<table class="num">
<thead><tr><th></th><th>Run A</th><th>Run B</th><th>Run C</th></tr></thead>
<tbody>
<tr><td>rounds that ended with the expectation holding</td><td>35</td><td>37</td><td>36</td></tr>
<tr><td>of these, with a check that can be replayed</td><td>26</td><td>32</td><td>27</td></tr>
<tr><td>of these, holding before the last accepted edit</td><td>23</td><td>28</td><td>24</td></tr>
<tr><td><strong>still holding on the final code</strong></td><td><strong>23</strong></td><td><strong>27</strong></td><td><strong>23</strong></td></tr>
</tbody>
</table>

<p class="small" style="margin-top: 10px;">A round in which the builder added a missing thing has no check to replay.</p>

<div class="keymsg">We predicted more than one in ten would break. It was 2 of 75, in one room.</div>

<!--
第二把尺子是回归测试：以前成立过的预期，后来还成立吗。

量法：每一条成立过的预期都留着，连同它动手前副本的样子。跑完之后，把每一条拿到后来每一版代码上重做一遍。这一步两个智能体都看不到。

表从上往下是一步步筛。第一行：以「预期成立」结束的轮次，三次是 35、37、36，合计 108 轮。第二行：其中有检查可以重放的，85 条。少掉的 23 轮是「东西不存在、造物者加出来」的那些轮，居民当时没有动手，也就没有检查可以重放。第三行：其中在最后一次修改之前就成立的，75 条；在最后一次修改之后才成立的，没有机会被弄坏，不算。第四行：这 75 条里到最后一版代码还成立的，73 条。

我们事先写下的预测是：至少两次运行里，有一成以上会被后来的修改弄坏。结果是 75 条里坏了 2 条，预测没有成立。

这个结论有多硬，要打几个折扣。第一，样本小：75 条里 2 条，95% 的上界在 9% 上下，离一成并不远；而且三次运行不独立，只有一个房间。第二，坏掉的 2 条里有一条和我们自己的一处疏漏有关，不算干净，干净的只有 1 条。第三，修改大多是加东西，44 次里 24 次，加东西本来就不大会碰到别的预期；85 条里有 36 条是最初的代码就满足的。第四，如果检查本身写得松，它本来就不容易被弄坏。所以稳妥的说法是：在这一个房间、四十轮这个长度上，没有看到旧预期成片地坏。

量具本身查过两件事：每条预期在它成立时的那版代码上重做，全部成立；同一份记录量两遍，结果一样。
-->

---

# When one does break

<p class="eyebrow">Run C. The push of the footstool from round 12, replayed on two versions of the code</p>
<div style="width: 88%; margin: 0 auto;">
<div class="clip">
<img src="/c_round12_two_codes.gif" style="width: 100%; margin-top: -2.82%;" />
</div>
<div class="grid grid-cols-2">
<p class="caption">code of round 12: two ridges hold it</p>
<p class="caption">code of round 13: <span class="warn">the ridges are gone</span></p>
</div>
</div>

<div class="keymsg">Round 13 needed the keyboard to slide off. By common sense both should hold.</div>

<!--
这是坏掉的那一条干净的例子，出在 Run C，和前面看过的 Run A 不是同一次运行。

Run C 里也有同样的故事：键盘被端到了脚凳上，第 12 轮居民推脚凳，预期键盘跟着走，键盘滑掉了。这一次的造物者在垫子上加了两道 12 毫米高的凸起，把键盘夹住，预期成立。左边就是这一版代码。

第 13 轮，居民直接推键盘，预期它从脚凳上滑下去，而且不带动脚凳。有那两道凸起，键盘一推就把脚凳拖着走。造物者于是把凸起删了，理由是「真实的垫子是平的，没有边」。右边是删掉之后的代码，做的是第 12 轮那个动作：键盘又滑掉了。

这两条预期，按常识都应该成立，靠的是摩擦：慢慢推脚凳，键盘跟着走；直接推键盘，它就滑走。没有人在真实房间里试过，这是常识判断。

造物者为什么不直接改摩擦？因为它能改的那份代码里没有摩擦这一项。它只能在形状上加了又删，两头顾不上。

另一条坏掉的出在 Run B 的第 27 轮，和我们给造物者的说明里一句过时的话有关，后面会提到。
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

下面四页各看一类。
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
-->

---

# A rim that is not in the photo <span class="tag">2 of 4</span>

<div class="grid grid-cols-2 gap-8 items-start">
<div>
<p class="eyebrow">The real footstool</p>
<img src="/photo_footstool.jpg" class="pic" style="width: 100%; height: 252px; object-fit: cover;" />
<p class="caption">a flat padded top</p>
</div>
<div>
<p class="eyebrow">Run A, after the builder's edit in round 13</p>
<div class="clip" style="width: 100%; height: 252px;">
<img src="/a_round13_footstool_end.png" style="width: 1290px; margin-left: -712px; margin-top: -180px;" />
</div>
<p class="caption">a raised rim and two seams</p>
</div>
</div>

<div class="keymsg">The code it may edit has no field for friction, so the builder changes the shape.</div>

<!--
第二类：造一个形状来顶替物理。回到 Run A 第 13 轮，前面看过动图的那一轮。

左边是照片里真实的脚凳，垫子是平的。右边是造物者改完之后的脚凳：垫子四周多了一圈 2 厘米高的边，中间还有两道缝。键盘是被这圈边挡住的。照片里的脚凳上没有键盘，键盘是居民前一轮端过去的。

造物者自己在说明里写得很清楚：真实的垫子是软的，会抓住放在上面的东西；仿真里的盒子不会陷下去，所以拿形状来顶替这个抓力。

它为什么不直接改摩擦？这要照实说：物理引擎里摩擦是可以按物体设的，之前那张菜单就能改。但这一次给造物者改的那份代码，格式里没有摩擦这一项，是我们没有开放。所以这一类里有我们自己的原因。

三次运行 44 次被收下的修改里，这样的有 5 次：给脚凳加边，加两道凸起，把三块地毯压到几乎和地板一样平，把一块地毯切成几条，把吉他的底改窄好让它会倒。照片里都没有这些。其中两道凸起下一轮就被删了。最后一个和摩擦无关，是为了让东西会倒。

即使把摩擦开放了，这件事可能还在：造物者够不着的东西总会有，它的反应是换一个通得过检查的办法，而检查看不出这个办法在真实里不存在。
-->

---

# Nobody puts the table back <span class="tag">3 of 4</span>

<div class="grid grid-cols-[1.12fr_1fr] gap-8 items-start">
<div>
<div class="clip">
<img src="/a_round01_table.gif" style="width: 100%; margin-top: -5.63%;" />
</div>
<p class="caption">round 1 of run A</p>
</div>
<div>
<p class="eyebrow">Round 1</p>

The side table tips against the sofa and the glass falls. The builder tries twice and fails.

<p class="eyebrow" style="margin-top: 14px;">Round 40</p>

Still tipped. All three runs begin with this same push.

<p class="small" style="margin-top: 14px;">In all, 13 things are still where a failed round left them.</p>

</div>
</div>

<div class="keymsg">After a failed round nothing restores the copy: no real room to copy from, no rollback.</div>

<!--
第三类：烂摊子没人收。

三次运行的第一轮都一样：居民推这张边几，预期上面的碗、玻璃壶和酒杯跟着走。结果边几的脚卡在地毯边上，歪倒靠在沙发上，酒杯掉在地上。造物者改了两次都没修好，这一轮就这么过去了。

然后一直到第 40 轮，边几还歪着，酒杯还在地上。三次运行都是这样，不过三次的第一轮是同一个动作，不能当成三次独立的证据。

把三次运行合起来数：到第 40 轮，一共 13 样东西还停在某一轮落空之后留下的位置上，落空指没修好或者被拒绝。Run A 有 6 样，包括第 18 轮掉下来的柜门；Run B 有 1 样；Run C 有 6 样。

原因有三个。居民试完这件事就去试别的了。造物者只看得到代码和居民的一段报告，看不到正在运行的副本。第三个更根本：一轮没修好之后，副本的状态没有任何来源可以纠正。在最开始定义的任务里，真实房间的结果是看得到的，副本至少可以把位置照抄过来。这一次闭环里没有真实房间，没有东西可抄；我们也没有让副本退回到动手之前。副本就留在了一个真实里从没出现过的状态上。

这还带来一个后果。Run C 里造物者往「边几上」加遥控器，用的是代码里边几原来的位置。可边几早就歪了，遥控器一出来就悬在半空，掉在了沙发上，下一轮居民去端它就出了问题。前面说过，SlopCodeBench 的程序不带「正在运行的状态」，这就是带着状态才会有的毛病：代码说的位置和副本里实际的位置已经不是一回事。

Run B 的造物者有一次从报告里的数字推断出桌子是歪着的，并试着把它放回去。它没有放成，原因在我们：给它的说明里有一句关于「换代码时东西怎么认」的话，和实际的做法对不上，它照着那句话做，东西没有被放回去。这也说明报告里的信息其实够它推断出现场，缺的是一个收拾现场的办法。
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
-->

---

# Six unfixed rounds took a third of the money

<p class="small">Cost of both models, in dollars. The three runs cost 44.89 in all; these six rounds, 15.24.</p>

<table class="tight">
<thead><tr><th style="width: 24%;">Rounds not fixed</th><th>What went wrong</th><th style="width: 11%; text-align: center;">Dollars</th></tr></thead>
<tbody>
<tr><td>round 1 of each run</td><td>the side table, pushed, tips against the sofa</td><td style="text-align: center;">4.02</td></tr>
<tr><td>run A, round 18</td><td>a cupboard door falls once the hand lets go</td><td style="text-align: center;">2.87</td></tr>
<tr><td>run A, round 38</td><td>the carafe, left lying against the bowl, is dragged along</td><td style="text-align: center;">3.64</td></tr>
<tr><td>run C, round 27</td><td>the remote had appeared in mid-air and dropped elsewhere</td><td style="text-align: center;">4.71</td></tr>
</tbody>
</table>

<p class="small" style="margin-top: 10px;">For comparison: the 64 rounds that held at once cost 3.35 together.</p>

<div class="keymsg">A round that fails costs about fifty times a round that holds at once.</div>

<!--
再看钱花在哪。

三次运行一共 44.89 美元。改了两次都没修好的只有 6 轮，表里按起因分成四行，合计 15.24 美元，占三分之一。Run A 和 Run C 各自将近一半的钱花在这几轮上；Run B 只有第 1 轮没修好，它的钱主要花在几次很长、最后被收下的修改上。

一轮没修好，造物者往往要想很久、改很大一片，然后还是不成立，平均一轮 2.5 美元。相比之下，预期一开始就成立的 64 轮，加起来只花了 3.35 美元，平均一轮 5 美分。

看这四行的起因。第一行，三次的第 1 轮都是推边几，桌脚卡在地毯边上歪倒。第二行，柜门的铰链一松手就不起作用，门掉了。这两行和物理引擎有关。第三行和第四行则是前面那类毛病的后果：一个是歪倒的桌子上，玻璃壶一直斜靠着碗，端碗就把它带动了；一个是遥控器一出来就悬空掉到了别处。也就是说，没人收的烂摊子后来又让别的轮次失败，而且是最贵的两轮。
-->

---

# What is ours to fix, and what would remain

<div class="grid grid-cols-3 gap-4 items-stretch">
<div class="rbox">
<p class="eyebrow">Ours to fix</p>
<p class="small">"use" can only flip a flag</p>
<p class="small">the code has no friction field</p>
<p class="small">hinges hold only while gripped</p>
<p class="small">one stale line in the builder's prompt</p>
</div>
<div class="rbox blue">
<p class="eyebrow">Choices of this round</p>
<p class="small">no real room in the loop</p>
<p class="small">the builder never sees the running copy</p>
<p class="small">no rollback after a failed round</p>
<p class="small">old expectations are not run again</p>
</div>
<div class="rbox orange">
<p class="eyebrow">Likely to remain</p>
<p class="small">an agent's check can be loose and pass</p>
<p class="small">two agents can agree on an error</p>
<p class="small">every check is local: nothing checks the whole</p>
<p class="small">two right expectations can conflict</p>
</div>
</div>

<div class="keymsg">The last column is about world maintenance itself, and is what we want to discuss.</div>

<!--
在讨论之前，把这一次看到的东西分成三类，因为它们的性质不一样。

左边一栏是我们自己要修的，属于接口和物理引擎的缺口。「用一下」只能翻标志。给造物者改的代码里没有摩擦这一项。铰链只在被抓着的时候起作用。给造物者的说明里有一句过时的话。这些修掉之后，前面有几页的样子会变：门的标志那一页、脚凳的边那一页，至少会少掉一部分。

中间一栏是这一次设计上的选择，可以改，但各有理由。闭环里没有真实房间。造物者看不到正在运行的副本。一轮失败之后不回退。旧的预期不在闭环里重跑。

右边一栏是我们认为换一套更好的工具也还会在的。智能体写的检查可以写得很松，照样通过。两个智能体可以一起认定一件错的事。每条检查只管局部，整体的一致性没有人管。两条都对的预期，在近似的物理下会互相打架。

只有右边这一栏是关于世界维护这件事本身的，也是想请大家讨论的。

还要回答开头留下的一个问题：之前那一轮说规则已经够了，那么换成编码智能体之后，它有没有用武之地？现在能说的是：44 次修改里有 9 次是旧菜单说不出来的，都是状态和规则；其余大部分是旧菜单里有的种类，只是做得更具体。至于在「预测对的动作占多少」这个度量上它比规则强多少，这一次没有量，因为闭环里没有真实的结果。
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
这一页想请大家讨论三个问题。

第一个，检查到底是对着什么说「对」的。现在的检查是居民对着四张照片和常识写的，没有人审过。我们看到 6 条门的检查里有 5 条让「标志翻了」顶替「门动了」，也看到两个智能体一起认错。软件工程里评价一套测试好不好，有变异测试这样的办法：故意往程序里放错，看测试查不查得出来。这里能不能照搬？闭环里没有真实房间的时候，还有什么可以当锚点？

第二个，什么才算变差。代码质量指标和重放旧预期这两把尺子读数都是「没事」。我们打算直接数三样东西：和副本的样子相反的标志，停在落空位置上的东西，真实房间里没有的零件。前两样现在就能数，第三样需要一份真值。这三样够不够，还缺什么？SlopCodeBench 的结构侵蚀在我们这种「一个长函数」的代码上一开始就顶到了头，有没有更合适的静态指标？

第三个，造物者的手应该伸多远。让它看得到正在运行的副本、能直接收拾现场、能改物理引擎，前面好几类失败都会消失。但代价也清楚。物理引擎是所有房间共用的，改引擎就不再是「这一个房间的一处可以读、可以撤回的小修改」，最开始说的那条好处就变了。让它看现场，它要读的东西会多很多，而且它的修改可能变成只针对眼前这一次。这条线应该画在哪？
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

<p class="small" style="margin-top: 6px;"><span style="color: #757575;">Measure:</span> the share of later actions the copy predicts right, as in the earlier round. <span style="color: #757575;">Risk:</span> access is gated and still being uploaded; the fallback is a hidden variant of the current room.</p>

<div class="keymsg">A scene plays the real room: a judge owned by neither agent, though still a simulation.</div>

<!--
最后是下一步：在 HiFiScenes 上做一套评测数据。具体怎么做还没有定，这一页是想法和要定的事。

HiFiScenes 是 InSpatio 最近放出的一个室内场景数据集，给机器人仿真用的。它有两部分。一部分是真实采集的室内空间，里面每样东西是单独建模的，摆在它被观测到的位置上。另一部分是生成出来的场景，有住宅、零售、仓储、餐饮这些类型。每个场景是一份可以直接在 Isaac Sim 里运行的文件。Isaac Sim 是英伟达做的机器人仿真软件，这个领域里用得很多。文件里有碰撞的设置，有的场景还有关节，也就是门和抽屉怎么转、怎么拉。

它补上的是这一次最缺的东西：一个动作在「真实」里的结果。让 HiFiScenes 的场景文件来扮演真实房间，两个智能体只看得到在里面拍出来的图，看不到文件。这样就有了一个不属于任何一个智能体的裁判。比起我们自己再造一份隐藏的房间，它多给的是：很多个房间，不是我们的智能体建的，其中一部分来自真实采集。

右边是要定的三件事。第一，真实的结果进不进闭环。进闭环的话，就是最开始定义的那个任务：副本对着真实的结果修，居民的预期可以不要，或者只在真实结果够不着的地方用。不进闭环的话，闭环照这一次的样子跑，真实的结果只在跑完之后用来打分。这是两个不同的实验。第二，副本跑在哪个引擎上。留在我们自己的引擎里，真实一侧是 Isaac Sim，那就是之前那张表右边一列的情况，光是换引擎就会掉几个点。副本也搬进 Isaac Sim 的话，摩擦和铰链是现成的，前面归到「我们要修的」那几条应该消失；如果不消失，说明问题不在引擎。我们已经在一个方块搭的小场景上试过，Isaac Sim 里可以在仿真播放的过程中换代码、加关节，别的东西不被打断。第三，挑多少个场景，真实采集的和生成的各用多少，动作由谁来出。

度量打算用回之前那一轮的：之后的动作副本预测对了多少。这样之前那一轮、这一次、下一步就在同一把尺子上，「规则之外编码智能体还有多少余地」这个问题也有了回答的办法。另外加上前面说的三样计数。

几点风险。这个数据集要申请才能下载，主页上写着数据还在陆续上传，论文我们还没有读，上面这些来自数据集主页的说明。拿不到数据的话，退路是给现在这个房间做一份隐藏的版本来扮演真实，之前那一轮就是这么做的。还有，这个裁判仍然是一份仿真，里面东西推不推得动、有没有关节，是数据集的作者设的，不是在真实世界里量出来的。所以到时候能说的是「和一份别人建的仿真像不像」。在动手之前，这一次自己的那几处缺口要先修掉，免得放大到很多房间之后量到的还是它们。
-->
