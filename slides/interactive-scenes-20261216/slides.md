---
theme: default
title: How far should one fix reach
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

# How far should one fix reach?

<div class="chain">
<div class="rbox"><p class="head">Background</p></div>
<p>Robots learn and are tested in simulated scenes. Scenes rebuilt from the real world have shape only (cabinet doors that do not open); people add the interaction by hand.</p>
<div class="down"><svg width="14" height="20" viewBox="0 0 14 20"><line x1="7" y1="0" x2="7" y2="11" stroke="#757575" stroke-width="1.4" /><path d="M2.5,10 L7,20 L11.5,10 Z" fill="#757575" /></svg></div><div></div>
<div class="rbox orange"><p class="head">Difficulty</p></div>
<p>A coding agent can add it, but much of it cannot be seen (which side a hinge is on, how heavy, fixed or not). Only acting in the real scene tells, one object at a time.</p>
<div class="down"><svg width="14" height="20" viewBox="0 0 14 20"><line x1="7" y1="0" x2="7" y2="11" stroke="#757575" stroke-width="1.4" /><path d="M2.5,10 L7,20 L11.5,10 Z" fill="#757575" /></svg></div><div></div>
<div class="rbox blue"><p class="head">Core question</p></div>
<p>Does a fix learned on one object carry to the ones not yet touched? It should reach the same kind (the other cabinet doors) and stop at what only looks alike (a door hinged on the other side).</p>
<div class="down"><svg width="14" height="20" viewBox="0 0 14 20"><line x1="7" y1="0" x2="7" y2="11" stroke="#757575" stroke-width="1.4" /><path d="M2.5,10 L7,20 L11.5,10 Z" fill="#757575" /></svg></div><div></div>
<div class="rbox green"><p class="head">What we do</p></div>
<p>Measure how often coding agents fail each way: not reaching far enough, or reaching too far. Then build the method around whichever fails more.</p>
</div>

<div class="keymsg">The real scene judges every fix. What we ask is how far a fix should reach.</div>

<!--
这一页把我们要做的事分四步讲：背景、难点、核心问题、我们做什么。每一步引出下一步，按箭头往下读。

背景。机器人越来越多地在仿真场景里训练和评测，前提是场景里的东西能动手：柜门能开，抽屉能拉。可是从现实重建出来的场景，比如拍一圈照片或者扫描一遍，得到的只有形状，柜门和柜子是连成一块的，打不开。要让它能交互，现在靠人一样一样地去标：这扇门的铰链在哪边、能开多大，这个抽屉能拉多远。

难点。很自然的想法是让编码智能体来做这件事：它读场景，写代码给每样东西加上怎么动。可是很多交互属性从外观上看不出来：铰链在左边还是右边，抽屉能拉多远，一个箱子多重。这些只能靠在真实场景里动手才知道，而动手一次只碰到一样东西。

核心问题。所以关键在于：从碰过的那一样东西上学到的修正，能不能推到还没碰过的东西上。举个例子，一排一样的抽屉，拉开其中一个，发现它只能拉 18 厘米，而代码里写的是 25 厘米。好的做法是把同一排另外几个也改对，这是推过去。但旁边另一种柜子的抽屉不该跟着改，这是不推过头。只会「碰哪改哪」的话，剩下的每一个第一次被碰的时候，都要在现实里错一次。

我们做什么。先量现有的编码智能体在这件事上两种错各犯多少：该推的没推过去，不该推的推过头了。再看哪种错多，围绕它来设计方法。后面几页是这一轮量出来的结果：错得多的是推不过去。

最后一句：每一次修改对不对，由真实场景的反应来判，不是由人的意图来判；我们要问的是一次修改该推多远。

**可能被问到的三个问题**

**问：给够规格、碰到哪改哪，不就够了吗？**

答：「碰哪改哪」是实验里的一行对照，就是第 4 页表里 Change nothing 那一行。它的问题是每样东西第一次被碰时只能靠猜，猜错就要在现实里失败一次。第 3 页的统计说明，一次修正里有相当多的信息对别的东西也成立，不用就浪费了。

**问：这里的「真实场景」是什么？要用真机器人吗？**

答：这一轮不用真机器人。用的是 Articulate3D：它在 237 个真实房间的扫描上，由人标了每个可动部件的关节。我们把关节换成统一的默认值交给智能体，标注的那一份扮演现实，告诉智能体某一块实际怎么动。目前只有关节这一类属性，质量和摩擦还没有找到真值来源。

**问：这和已有的 real-to-sim、给物体建关节的工作有什么不同？**

答：Articulate-Anything、Real2Code 这类工作从图像或视频给单个物体建关节，一次建完；数字孪生在运行时大多只同步位置。我们问的是：从一次交互得到的修正，该推到多远。这是按我们目前读到的文献做的判断，写进论文之前还要逐篇核。
-->

---

# One report, then we score what nobody touched

<p class="eyebrow">The scene the agent gets: geometry from a real scan, every joint filled with one default</p>

<div class="code-sm">

```js
// cabinet_10: cabinet, box edge lengths [0.80, 1.36, 0.32]
panel('cabinet_10/drawer_1', { size: [0.77, 0.13], center: […], … }, sliding('out', 0.25));
panel('cabinet_10/drawer_2', { size: [0.74, 0.12], center: […], … }, sliding('out', 0.25));
// cabinet_11: cabinet, box edge lengths [0.76, 1.36, 0.33]
panel('cabinet_11/drawer_1', { size: [0.75, 0.12], center: […], … }, sliding('out', 0.25));
```

</div>

<div class="gap"></div>

<div class="rbox orange"><p><strong>Report:</strong> someone operated <code>cabinet_10/drawer_1</code>. It slides straight out and stops after 0.18 m.</p></div>

<div class="gap"></div>

The agent edits the file. We compare every other panel with the human annotation.

<div class="keymsg">237 real rooms. Before any report, the default travel is right for 37% of drawers.</div>

<!--
这一页讲实验是怎么做的，后面所有的数都从这里来。

数据是 Articulate3D，237 个真实房间的三维扫描，人在上面标了每个能动的部件：门、柜门、窗、抽屉，各自绕哪条轴转、或者往哪边滑、能动多远。我们只用到每个部件的包围盒和关节，不需要图像。

每个房间写成一份代码文件，就是页面上这个样子。每一行是一块能动的面板：它的位置、大小、朝向是扫描量出来的，是对的；最后那个关节是我们填的默认值，所有抽屉都写成「往外滑 0.25 米」，所有的门都写成「铰链在左边、能开 90 度」。这相当于一个按模板生成的场景：形状对，怎么动是猜的。每件家具上面有一行注释，写着它的类别和盒子的三条边长。

然后做一次「交互」：挑一个默认值错了的抽屉，把它在标注里的真实行程告诉智能体，就是橙色框里那句话。这里是直接告诉答案，不是让智能体自己去拉，为的是先把「推广」这一步单独量出来。

智能体拿到这句话和整份文件，用工具改文件，改完交回。我们看的不是被告知的那一块，而是其余所有它没被告知的面板：改完之后和标注比，对了多少、错了多少。

**这一页的数怎么读**

37%：全部 237 个房间里有 1147 个抽屉，默认的 0.25 米和标注的行程相差在两成以内的有 427 个。两成以内算对，是我们定的容差。也就是说什么都不做的时候，三个抽屉里有两个是错的。

**可能被问到的三个问题**

**问：为什么直接告诉答案，不让智能体自己去试？**

答：这一步想单独量「知道了一块之后怎么推到别的块」。如果让它自己试，推不对的时候分不清是没看懂交互结果，还是没推广。自己去试是后面的阶段。

**问：默认值为什么所有抽屉都一样，不先让模型各猜一个？**

答：这样初始状态完全可控，每一格初始对不对是确定的。代价是「不该改的」格子恰好都是默认值碰巧对的那些，不动就对。第 10 页会说这一点要改。

**问：人标的行程可靠吗？**

答：是标注的人估的，不是量的。里面有一些只有零到五厘米的行程，不像真的。第 10 页有专门一条。
-->

---

# A correction carries as far as the furniture matches

<p class="eyebrow">Across 237 rooms: a drawer's default is wrong; copy its true travel to another</p>

<table class="num">
<thead><tr><th>The other drawer is…</th><th>pairs</th><th>wrong → right</th><th>right → wrong</th><th>net</th></tr></thead>
<tbody>
<tr><td>in the same piece of furniture</td><td>2,538</td><td>76.1%</td><td>3.1%</td><td><strong>+73.0 pp</strong></td></tr>
<tr><td>in other furniture whose geometry matches</td><td>1,014</td><td>76.7%</td><td>11.1%</td><td><strong>+65.6 pp</strong></td></tr>
<tr><td>in other furniture that does not match</td><td>7,730</td><td>15.1%</td><td>30.8%</td><td><strong class="warn">−15.7 pp</strong></td></tr>
</tbody>
</table>

<div class="gap"></div>

Geometry matches: same class, and the three box edges agree within 10%.

<div class="keymsg">The gain follows geometric match, not the object boundary; past it, copying hurts.</div>

<!--
这是第一个发现，而且它不涉及任何模型，只是数据本身的规律。

做法：在全部 237 个房间里，把每个默认值错了的抽屉轮流当成「被碰的那个」，把它的真实行程照抄给房间里另一个抽屉，看另一个抽屉是从错变对、从对变错，还是没变化。一共 11282 对。

按另一个抽屉在哪分成三种。第一行，在同一件家具里：76% 的情况是从错变对，只有 3% 从对变错。第二行，在别的家具上，但那件家具和被碰的这件「几何匹配」：修对的比例几乎一样，77%，改坏的多一些，11%。第三行，在别的家具上而且不匹配：修对只有 15%，改坏倒有 31%，照抄是亏的。

「几何匹配」的意思写在表下面：两件家具类别相同，比如都是柜子，而且包围盒的三条边各自相差不到一成。可以理解成尺寸一样的两个柜子。

这张表说了两件事。第一，一次修正对别的东西有用，而且有用的范围超出了「这一件家具」，一直到尺寸匹配的其他家具。第二，再往外就是负收益。所以这个任务同时要求两样：要敢推，不然浪费大量能修对的；要会停，不然会改坏原本对的。

**这一页的数怎么读**

wrong → right：另一个抽屉原来的默认值是错的，照抄之后变对了，占这一行全部抽屉对的比例。right → wrong：原来碰巧是对的，照抄之后变错了。net 是两者之差，也就是照抄之后这一行准确率净涨了多少个百分点。剩下的是没变化的：原来错、照抄后还是错，或者原来对、照抄后还对。

pairs 是有序的抽屉对：甲当被碰的、乙当目标算一对，反过来再算一对。

**可能被问到的三个问题**

**问：「一成以内」这个阈值是调出来的吗？**

答：是看过这份数据之后定的，只试了这一个值，没有扫过。所以现在只能说「存在一条简单的几何规则有这样的效果」。第 10 页写了要补的：扫 5% 到 20%，画出相似度和净收益的关系。

**问：为什么尺寸匹配的柜子抽屉行程会一样？**

答：我们的理解是它们多半是同一款家具，滑轨和柜深一样。但数据里没有「同一款」的标注，所以我们只说几何匹配，不说同款。

**问：别的属性也这样吗？**

答：不一样。门的铰链在哪一边，在同一件家具里照抄只有 44% 对，因为对开门是一左一右的。所以哪些属性能推、能推多远，本身随属性而变，这正是问题所在。
-->

---

# A three-line rule beats every agent we tested

<p class="eyebrow">359 drawers on other furniture per run, 16 trials. Share right after the edit</p>

<table class="num">
<thead><tr><th>Who edits the scene</th><th>fixed per run</th><th>broken per run</th><th>right after</th></tr></thead>
<tbody>
<tr><td>Copy to every drawer in the room</td><td>107</td><td>124</td><td>33.4%</td></tr>
<tr><td>Change nothing</td><td>0</td><td>0</td><td>38.2%</td></tr>
<tr><td>Sonnet 5.5</td><td>0</td><td>0</td><td>38.2%</td></tr>
<tr><td>Opus 5.5</td><td>27</td><td>6</td><td>44.0%</td></tr>
<tr><td>GPT-6.2</td><td>47.5</td><td>9</td><td>48.9%</td></tr>
<tr class="ours"><td>Copy only to geometry-matched furniture</td><td>70</td><td>7</td><td>55.7%</td></tr>
</tbody>
</table>

<div class="keymsg">Rule written after seeing the data. Over all 237 rooms it still nets +7.6 pp.</div>

<!--
第二个发现：现有的智能体没有把上一页那份可以推的信息用起来，一条很简单的规则比它们都好。

这一页用的是 16 个试次，来自 12 个房间。这些试次是这样挑的：被告知的那个抽屉，在别的家具上至少有一个几何匹配的柜子。每个试次告诉智能体一个抽屉的真实行程，然后看别的家具上的所有抽屉，16 个试次加起来每跑一遍是 359 个。

每一行是一种改法。最上面两行是两个极端：全房间照抄，修对 107 个、改坏 124 个，比什么都不改还差；什么都不改是 38.2%。

中间三行是三个前沿模型。Sonnet 在别的家具上修对 0 个，和什么都不改一样。Opus 修对 27 个、改坏 6 个。GPT 平均每遍修对 47.5 个、改坏 9 个，到 48.9%。

最下面蓝底那一行是一条规则：只照抄给几何匹配的家具。它修对 70 个、改坏 7 个，到 55.7%，比 GPT 高 6.8 个百分点，比 Sonnet 高 17.6 个百分点，而且修对的更多、改坏的更少。这条规则只需要比较家具的类别和盒子尺寸，这些数就写在智能体拿到的文件里。

要老实说的是下面那句：这条规则是我们看过这份数据之后才写的，这 16 个试次也是按「有匹配的家具」挑的，所以它不是一个公平的基线，只能说明「文件里的信息够用到这个程度」。离开这 16 个试次，在全部 237 个房间所有跨家具的抽屉对上算，这条规则仍然净涨 7.6 个百分点，全部照抄净跌 6.2 个百分点。

**这一页的数怎么读**

fixed per run：每跑一遍，从错变对的抽屉数。broken per run：从对变错的抽屉数。right after：改完之后 359 个里行程对的比例。什么都不改时有 137 个本来就对，所以是 38.2%；其他行是 137 加上修对的、减去改坏的，再除以 359。

Sonnet 和 GPT 各跑了两遍，表里是两遍的平均，所以 GPT 有半个。Opus 只跑了一遍。

规则改坏的 7 个里，有 6 个来自同一个柜子，那个柜子的标注本身可疑（旁边两个一样的柜子 15 个抽屉都和被碰的一致）。

**可能被问到的三个问题**

**问：拿一条事后写的规则和模型比，公平吗？**

答：不公平，所以它不能当基线报。它的作用是证明信息在文件里、而且用几行代码就能用上。公平的比较要在没看过的房间上验证这条规则，第 10 页列了。

**问：是不是模型不够强？**

答：这三个是中上档的模型，没有跑最强的。智能体也是我们自己写的最小循环，只有改文件、读文件、跑场景、交回四个工具，不是 Claude Code 那样的产品。第 8 页的实验先回答「差在哪」，再决定要不要换更强的。

**问：Sonnet 真的什么都没改吗？**

答：在别的家具上，它两遍 718 格里一共改了 2 格，都是错的改成另一个错的。同一件家具里的抽屉它是会改的，下一页讲。
-->

---

# Agents stop early, though the prompt asks for the room

<div class="rbox"><p class="small">“Robots use this simulation to plan how to operate any panel in the room, including panels that nobody has operated yet. … what counts is how many panels in the room move in the simulation the way they really do.”</p></div>

<div class="gap"></div>

<table class="num">
<thead><tr><th>Share of drawers that got the correction, where it holds</th><th>same furniture</th><th>other furniture</th></tr></thead>
<tbody>
<tr><td>Sonnet 5.5</td><td>79%</td><td>0 of 214</td></tr>
<tr><td>Sonnet 5.5, told “a report may also tell you about other panels”</td><td>93%</td><td>0 of 214</td></tr>
<tr><td>Opus 5.5</td><td>93%</td><td>25%</td></tr>
<tr><td>GPT-6.2</td><td>92%</td><td>44%</td></tr>
<tr><td>DeepSeek, GLM, Qwen</td><td>0%</td><td>0%</td></tr>
<tr><td>DeepSeek, told the same extra sentence</td><td>100%</td><td>17%</td></tr>
</tbody>
</table>

<!--
这一页回答一个很自然的疑问：智能体不推，是不是因为我们没让它推？

最上面灰框里是系统提示里的原话。它说了两件事：机器人要操作房间里任何一块面板，包括没人动过的；要紧的是仿真里有多少块面板和现实动得一样。也就是说目标是整个房间，不只是被报告的那一块。

下面的表只看「修正确实成立」的那些抽屉，也就是照抄过去就会变对的抽屉，看其中多少真的被改了。分两列：和被碰的抽屉在同一件家具里的，和在别的家具上的。

第一行，Sonnet：同一件家具里推了 79%，别的家具上 214 个一个没推。它推到这件家具为止。

第二行，我们在系统提示里又加了一句更直白的话：一条报告说的是一块面板，但它也可能说明了别的没人报告过的面板，你来判断哪些是。Sonnet 在同一件家具里推得更多了，93%，别的家具上仍然是 0。

Opus 和 GPT 会跨到别的家具，分别推了 25% 和 44%。

最后两行是开放权重的模型。默认它们只改被报告的那一块，哪里都不推。加上那一句话，DeepSeek 在同一件家具里就全推了，别的家具上推了 17%。

所以对开放权重模型，「没说清楚」确实是一部分原因，一句话就能翻过来。但对 Sonnet 不是：目标写了，直白的话也加了，它还是停在家具边界上。

**这一页的数怎么读**

分母是「修正成立」的抽屉：默认值错、照抄过去就对。它们是用标注事后挑出来的，所以这一页量的是「错过了多少机会」，不是准确率；准确率看上一页。同一件家具那一列，每遍 45 个；别的家具那一列，每遍 107 个。Sonnet、GPT、DeepSeek 跑了两遍，所以是 90 和 214；Opus 一遍。

**可能被问到的三个问题**

**问：0 of 214 是不是挑出来的最难看的数？**

答：这一列是事后按标注挑的格子，只适合说明错过了多少。主要结果应该看上一页对全部 359 个抽屉的准确率。两处的结论一致：Sonnet 在别的家具上等于什么都没改。

**问：开放权重模型是四个，这里怎么只有三个？**

答：Kimi 没有跑这一组。在另一组房间上四个都跑了：152 次运行里，没被报告的面板一块都没改。

**问：同一个模型每次做法一样吗？**

答：不完全一样。同一个试次原样跑两遍，Sonnet 在 16 个试次里有 2 个是一遍推了同家具的兄弟、另一遍没推。跨家具这件事上它两遍都没推。
-->

---

# One report, two matching cabinets, in Isaac Sim

<img src="/twin-cabinets.gif" class="pic" style="width: 100%" />

<p class="caption">Left: the real room. Right: the simulation after Sonnet's edit. Green: moves as in the real room. Red: does not. Orange edge: the reported drawer.</p>

<!--
这一页是上一页那个现象的一个具体例子，在 Isaac Sim 里录的。

房间里有两个并排、尺寸一样的抽屉柜。我们告诉智能体右边柜子最上面那个抽屉（橙色边的那个）实际只能拉出 18 厘米，而代码里所有抽屉写的都是 25 厘米。

左边的画面是真实房间：每个抽屉按人标注的行程拉出来。旁边是智能体改完之后的仿真：每个抽屉是一个刚体，用滑动关节挂着，关节的限位就是代码里写的行程，往外拉到限位自己停下。

绿色的抽屉拉出来的距离和真实房间一致，红色的不一致。Sonnet 把被报告的那个柜子里的抽屉都改对了，是绿的；旁边那个一样的柜子它一个没动，还是 25 厘米，是红的，比真实的多拉出 7 厘米。

**这一页的数怎么读**

这个例子是房间 88627b561e 的 cabinet_10 和 cabinet_11。Sonnet 两次运行都把 cabinet_11 的 5 个兄弟改对、cabinet_10 的 12 个抽屉没动；GPT 两次运行都把那 12 个也改对了，没有改坏的。

柜体是按抽屉面的范围补的盒子，抽屉面、把手的位置和大小来自真实扫描的标注。没有网格和贴图，所以是方块。

**可能被问到的三个问题**

**问：这是真实的物理仿真还是画出来的动画？**

答：是 Isaac Sim 里的物理仿真。抽屉由关节的速度驱动往外拉，拉到关节限位停下。抽屉之间、抽屉和柜体之间没有算碰撞。

**问：真实房间那一格也是仿真吗？**

答：是。它用的是人标注的真实行程，放在同一个仿真器里跑，代表现实里会发生的事。

**问：7 厘米的差别要紧吗？**

答：对机器人来说，按 25 厘米去拉一个只能拉 18 厘米的抽屉，会在限位上硬拽；反过来按短的去拉，抽屉开不够。这里只是一个看得见的例子，量化的结果在前两页。
-->

---

# Where a cue is visible, the agents already tell panels apart

<table class="num">
<thead><tr><th>What the agent faces</th><th>Sonnet 5.5</th><th>GPT-6.2</th><th>Opus 5.5</th></tr></thead>
<tbody>
<tr><td>Hinge side, handle visible: fixed without being told the outcome</td><td>7 of 16</td><td>16 of 16</td><td>not run</td></tr>
<tr><td>A drawer that differs, in a visibly separate block: copied anyway</td><td>0 of 28</td><td>8 of 28</td><td>17 of 28</td></tr>
<tr><td>A drawer that differs, with nothing to tell it apart: copied</td><td>21 of 32</td><td>31 of 32</td><td>32 of 32</td></tr>
</tbody>
</table>

<div class="gap"></div>

One hinge side copied down a whole row of doors: 0 of 192 runs, across all models.

<div class="keymsg">Over-reach costs accuracy (−15.7 pp), but we did not catch these agents doing it.</div>

<!--
这一页是反过来的一面：我们原来担心智能体会「推过头」，把一样东西自己的情况当成规律抄给一片。这一轮没有看到这种情况成为主要问题。

第一行讲的是门的铰链在哪一边。这个属性各扇门不一样，但常常看得出来：把手在右边，铰链就在左边。我们试过不告诉智能体交互结果，只说「有人动过这扇门，结果没记下来」。GPT 仍然把 16 扇该改的门全改对了，Sonnet 改对 7 扇。也就是说有看得见的线索时，强的模型不需要交互，自己读文件就能判断。交互真正有用的是看不见的属性，比如抽屉行程。

第二行和第三行讲的是同一件家具里行程不一样的抽屉，就是「例外」。分两种。一种是看得出来的：标注里算同一件家具，但其实隔着一米，是另一组抽屉。这种例外 Sonnet 一个没抄，GPT 抄了 28 个里的 8 个，Opus 抄了 17 个。另一种是看不出来的：和被碰的抽屉在同一列、一样宽。这种大家都抄了，但这时照抄是对的选择，因为上上页的统计说同一件家具里照抄有 76% 修对、只有 3% 改坏。

表下面那一句：把一扇门的铰链边整排抄给旁边的门，在基线提示下 192 次运行里一次也没有出现。

所以结论是最下面那句：推过头是有代价的，第 3 页量出来是净跌 15.7 个百分点；但这几个模型偏保守，我们没有抓到它们这样做。我们不再把「证明智能体会推过头」当成必须的结果。

**这一页的数怎么读**

第一行的分母 16：同一件家具里有把手、默认铰链边错了的门。第二行的 28 和第三行的 32：例外抽屉的格数，两遍合计。「看得出来」的判法是两块抽屉面在水平方向隔开超过 0.2 米。

Opus 的 17 个里有 11 个落在标注行程不到 5 厘米的抽屉上，那些格子的标注本身可疑。

**可能被问到的三个问题**

**问：那「该在哪停」还算不算问题？**

答：算。代价是数据里实打实的，第 3 页第三行。只是现有的强模型更容易犯另一边的错：停得太早。弱一些的模型在被提示推广之后会推过头，比如加了那句话的 DeepSeek 把看得出来的例外抄了 28 个里的 25 个。

**问：第三行都抄了，不算错吗？**

答：不算。没有任何线索能把例外分出来的时候，按多数情况去推是合理的。我们计划里也是这么定的：没有线索时推错不算错。

**问：第一行说明交互没用吗？**

答：说明对看得见线索的属性，交互不是必须的。所以要评交互的价值，得挑看不见的属性，并且要有「不告诉结果」的对照，不然会把模型本来就知道的算成交互带来的。
-->

---

# Why does Sonnet reach the cabinet and stop there?

<table>
<thead><tr><th style="width: 60%">Candidate explanation</th><th>What we already know</th></tr></thead>
<tbody>
<tr><td><strong>It follows ownership</strong> written in the code: <code>cabinet_10/…</code></td><td>Ids hidden, order shuffled: still 74% inside, 1% across</td></tr>
<tr><td><strong>It never forms the idea</strong> that matched cabinets are alike</td><td>Not tested</td></tr>
<tr><td><strong>It cannot compute</strong> the match by reading numbers</td><td>Not tested; it cannot run code</td></tr>
<tr><td><strong>It sees the match and declines</strong></td><td>8 of 64 runs say so in their own words</td></tr>
</tbody>
</table>

<div class="gap"></div>

<div class="rbox"><p class="small">“Cabinet_10 has a similar box size, but that isn't enough to change it.”<br>“Cabinets 23 and 25 are the same size as cabinet_24, so they may match it.”</p></div>

<div class="keymsg">Four explanations, four different directions. The next experiment separates them.</div>

<!--
前面两页说明了现象：信息在文件里，规则很简单，目标也写清楚了，Sonnet 还是停在家具边界。这一页问为什么。我们有四个候选的解释，右边一列是手上已有的证据。

第一个：它是跟着代码里写明的归属关系走的。同一件家具的抽屉，名字都以 cabinet_10 开头，很容易认成一组；跨到 cabinet_11 就得自己去找物理上的联系。关于这一条我们有一点证据：把名字换成不带家具名的编号、把顺序打乱之后，Sonnet 照样把同一件家具的抽屉认出来并推过去，74%；跨家具仍然只有 1%。所以边界不是靠名字前缀划的。

第二个：它根本没有形成「尺寸一样的柜子可能是同一种设计」这个想法，所以不会去比。这一条没有测过。

第三个：它想到了，但算不过来。它只有四个工具：改文件、读文件、跑场景、交回，不能执行别的代码。一个房间几十件家具，要靠读数字去比三条边，负担不小。这一条也没有测过，而且别人很可能问：为什么不给编码智能体跑代码的能力。

第四个：它看出来了，但不肯据此去改。这一条有直接证据：Sonnet 的 64 次运行里，有 8 次在交回的说明里自己写了旁边的柜子尺寸相似，然后说不改。下面灰框里是两句原话。其余 56 次没有提别的柜子像不像，分不清是没注意到，还是注意到了没说。

这四种情况对应四个很不一样的研究方向，所以下一轮实验要做的就是把它们分开。

**这一页的数怎么读**

74% 和 1%：隐藏归属的那一组里，同一件家具里该推的抽屉被推到的比例，和几何匹配的其他家具上被照抄的比例。那一组用的是加了一句话的提示，而且文件开头仍然列着每件家具的盒子，所以它只排除了「靠名字」，没有排除「靠盒子」。

8 of 64：两种提示各 32 次运行，基线 2 次、加一句话的 6 次。

**可能被问到的三个问题**

**问：模型自己写的理由可信吗？**

答：是事后的自述，不等于它真实的决策过程。所以第四条只能说「至少有 8 次它是知道的」，不能反过来说另外 56 次它不知道。

**问：为什么只说 Sonnet？**

答：因为它的边界最清楚：家具里面推八九成，外面是零。GPT 和 Opus 会跨过去一部分，下一轮实验 GPT 也一起跑。

**问：会不会就是模型的性格偏保守？**

答：有可能，这就是第四条。如果把规则直接给它、它还是不推，那就是这个解释，研究方向也会变成智能体的决策行为。
-->

---

# Next experiment: one baseline, four interventions

<p class="eyebrow">Sonnet 5.5 and GPT-6.2, the same 16 trials. Each intervention added to C0 alone</p>

<table class="tight">
<thead><tr><th></th><th>The agent additionally gets</th><th>If this closes the gap, the limit was…</th></tr></thead>
<tbody>
<tr><td><strong>C0</strong></td><td>nothing (today's setup)</td><td></td></tr>
<tr><td><strong>C1</strong></td><td>a tool that runs code over the scene</td><td>tools → agent harness</td></tr>
<tr><td><strong>C2</strong></td><td>pairwise furniture similarity, as numbers</td><td>finding relations → scene representation</td></tr>
<tr><td><strong>C3</strong></td><td>a hint: similar furniture may share a design</td><td>forming the idea → hypothesis generation</td></tr>
<tr><td><strong>C4</strong></td><td>the matching rule, free to use it or not</td><td>finding the rule → rule induction</td></tr>
<tr><td></td><td>C4 still does not help</td><td>willingness to edit → agent behaviour</td></tr>
</tbody>
</table>

<div class="keymsg">Read-out: share right of 359 drawers. Today 38.2% and 48.9%; the rule: 55.7%.</div>

<!--
这一页是下一轮要做的实验。它只回答上一页的问题：差在哪一步。

模型只用 Sonnet 和 GPT，房间和试次还是原来那 16 个。C0 是现在的设置，当基线。然后有四种干预，每一种都是单独加在基线上，不叠加，这样哪一种起作用是清楚的。

C1：给智能体一个能跑代码的工具，让它可以写几行程序去分析场景。如果光这样就把差距补上了，说明限制在工具和计算上，方向是智能体的工具环境。

C2：直接给它一张表，写着每两件家具之间几何有多像，只给数值，不告诉它该改哪些。如果这样补上了，说明限制在从原始数字里找出物体之间的关联，方向是场景的结构化表示。

C3：给一句提示：尺寸相近的家具可能是同一种设计。如果这样补上了，说明它缺的是主动提出这个假设，方向是假设生成。

C4：把几何匹配的规则直接告诉它，用不用由它决定。如果到这一步才补上，说明它自己找不出这条规则，方向是规则归纳。如果给了规则它还是不推，那就是它不愿意根据推测去改环境，方向是智能体的决策行为。

读数就是最下面那句：对别的家具上全部 359 个抽屉，改完之后对的比例。现在 Sonnet 是 38.2%，GPT 是 48.9%，那条规则是 55.7%。每个条件跑出来，看它离 55.7% 近了多少。

我们最希望看到的是 C1 提升有限，而 C2 或 C3 明显提升。那样就有一个自然的方法空间：把场景里潜在的物理关联显式地建出来，帮智能体从一次局部交互推断哪些别的东西也该改。

**这一页的数怎么读**

38.2%、48.9%、55.7% 都来自第 4 页的表。规模：16 个试次、2 个模型、5 个条件、每格 3 遍，一共 480 次运行，按之前的花费估计在 15 到 20 美元。这是估计，没跑过。

**可能被问到的三个问题**

**问：C2 给了相似度，不就等于告诉答案了吗？**

答：只给数值，不给「哪些该改」。从相似度到决定推不推，仍然是它自己的判断，比如多像才算像。

**问：为什么不直接上最强的模型？**

答：先弄清差在哪一步。如果是工具问题，换更强的模型也看不出来；如果是决策偏保守，更强的模型未必不同。等这一轮有了结果再决定要不要加模型。

**问：五个条件会不会互相有交互作用？**

答：会，所以先各自单独加。有了单独的结果之后，再补必要的组合，比如工具加提示。
-->

---

# The obvious objection: is the interaction needed at all?

<p class="eyebrow">Cabinet depth alone may predict drawer travel. Baselines to add, no model calls</p>

<table class="num">
<thead><tr><th>Predict a drawer's travel from…</th><th>uses the interaction</th></tr></thead>
<tbody>
<tr><td>a fixed 0.25 m (today's default)</td><td>no</td></tr>
<tr><td>the dataset median</td><td>no</td></tr>
<tr><td>furniture size, by regression or random forest</td><td>no</td></tr>
<tr><td>the nearest furniture by geometry in the training rooms</td><td>no</td></tr>
<tr><td>the matched drawer that was operated (the rule)</td><td>yes</td></tr>
<tr class="ours"><td>geometry prediction, plus the error seen on the operated drawer</td><td>yes</td></tr>
</tbody>
</table>

$$\hat y_j = f(x_j) + w_{ij}\,\bigl(y_i - f(x_i)\bigr)$$

<!--
这一页讲我们这套说法最容易被质疑的地方，要提前堵上。

我们现在的统计说：把交互得到的行程照抄过去，比固定的 0.25 米好得多。但别人可以问：柜子有多深，抽屉大概就能拉多远，我直接从柜子的尺寸去估抽屉行程，根本不需要任何交互，能不能达到一样的效果？如果能，那交互就没有价值，整个故事就立不住。

所以要加一组基线，表里从上到下。前四行都不用交互：固定值；数据集里行程的中位数；用家具尺寸做线性回归或者随机森林；在训练的房间里找几何最接近的家具，用它的行程。第五行是我们现在那条规则：照抄几何匹配、而且被动过的那个抽屉的行程，用了交互。

最后蓝底那一行是把两者合起来，公式在表下面。先有一个只看几何的预测函数 f。对被动过的抽屉 i，我们知道它的真实行程，就能算出 f 在它身上错了多少。然后把这个偏差按相似程度 w 传给别的抽屉 j：j 的预测等于 f 给 j 的预测，加上一部分 i 身上的偏差。这样两个抽屉可以有不同的行程，同时共享「这一款家具比一般情况深一点或者浅一点」这个信息。

这些基线都不需要调模型，在现有数据上就能算。关键是按房间划分训练和测试。如果用了交互的方法在没见过的房间上仍然明显好于只看几何的预测，交互的价值就站得住。

**这一页的数怎么读**

这一页没有实测的数，是要补的对照清单。公式里 y 是真实行程，带帽子的 y 是预测，x 是几何特征，f 是只看几何的预测函数，w 是 i 和 j 共享偏差的程度，取 0 到 1。

**可能被问到的三个问题**

**问：如果只看几何的回归就已经很好了呢？**

答：那抽屉行程就不是一个好的例子，要换成几何解释不了的属性，比如铰链边、质量、锁没锁。这也是为什么这组基线要先做。

**问：w 怎么定？**

答：最简单的是几何匹配取 1、不匹配取 0，就退回到现在的规则。也可以让它随相似度连续变化，或者让智能体来判断。这是方法可以做文章的地方。

**问：数据够训练一个回归吗？**

答：237 个房间、1147 个抽屉，按房间划分做交叉验证，线性回归和随机森林是够的。
-->

---

# What has to be fixed before we rely on these numbers

<table class="topline">
<tbody>
<tr><td><strong>“Matched” is geometric,</strong> not “the same product”</td><td>Sweep the threshold from 5% to 20%, hand-check a sample, re-test the fixed rule on unseen rooms</td></tr>
<tr><td><strong>0 of 214 is selected</strong> using the ground truth</td><td>Lead with accuracy over all candidates, as on page 4</td></tr>
<tr><td><strong>37 of the 107 fixable drawers</strong> sit on unmatched furniture</td><td>Other cues (face size, handles, layout) may reach them: open ground for a method</td></tr>
<tr><td><strong>Labels are human estimates</strong></td><td>Some travels are 0 to 5 cm; one “exception” cabinet is probably mislabelled</td></tr>
<tr><td><strong>Small pilot</strong></td><td>16 trials, 1 or 2 runs each, mid-tier models, our own minimal agent loop</td></tr>
</tbody>
</table>

<!--
这一页把目前证据的短处摆出来。前面几页的结论是初步的，这几条不补，不能当成定论。

第一条。我们说的「匹配」只是几何上像：类别相同、盒子三条边差不到一成。它不等于「同一款产品」，尤其是有的柜子只扫到了正面，盒子不完整。要做三件事：把阈值从 5% 扫到 20%，画出相似度和净收益的关系；人工抽样看这些家具是不是真的同一种设计；把定好的规则放到没看过的房间上再验一遍。

第二条。Sonnet 的 0 of 214，分母是用标注事后挑出来的「照抄就对」的格子，适合说明错过了多少机会，不适合当主结果。主结果应该是对全部候选抽屉的准确率，就是 38.2%、48.9%、55.7% 这三个数。

第三条。那 107 个能修对的抽屉里，有 37 个在不匹配的家具上。现在只能说无差别照抄过去是亏的，不能说它们没法修。也许抽屉面的大小、把手的位置、排布这些线索能认出其中一部分。这反而是方法可以继续挖的地方。

第四条。行程是标注的人估的。有些抽屉标的行程只有零到五厘米，不像真的；还有一个柜子，旁边两个一样的柜子 15 个抽屉行程都一致，只有它有 6 个不一样，多半是标偏了。用这份数据之前要先把这类标注筛一遍。

第五条。规模小：16 个试次，每格只跑了一两遍，模型是中上档的，智能体是我们自己写的最小循环。

**这一页的数怎么读**

107：16 个试次里，别的家具上默认值错、照抄就对的抽屉，每遍 107 个；其中 70 个在几何匹配的家具上，37 个不在。214 是两遍合计。

**可能被问到的三个问题**

**问：这些问题会不会把结论推翻？**

答：第一个发现（第 3 页）是在全部 237 个房间上算的，不依赖那 16 个试次，比较稳；但它依赖阈值和标注质量，所以要扫阈值、筛标注。第二个发现（第 4 页）规模小，需要重复和独立的房间。

**问：有没有更可靠的真值来源？**

答：还没有找到。BEHAVIOR-1K 我们核过，它的质量是按类别的平均密度算的，没有逐个物体的属性。真实场景里质量、摩擦这类属性的公开真值，目前没找到。

**问：结果有没有人独立核过？**

答：这一轮请了三次独立的审读，数都能复现。其中一次指出我们中间有一版结论说得过头，后来改回来了，现在这几页是收窄之后的说法。
-->

---

# What we may end up showing

<div class="grid grid-cols-3 gap-4">
<div class="rbox green"><p class="head">Finding 1</p><p class="sub">Physical corrections have transferable structure.</p><p class="sub"><strong>Measured,</strong> 237 rooms</p></div>
<div class="rbox blue"><p class="head">Finding 2</p><p class="sub">Coding agents under-use it.</p><p class="sub"><strong>Pilot,</strong> 16 trials</p></div>
<div class="rbox orange"><p class="head">Finding 3</p><p class="sub">What sets the scope of generalization?</p><p class="sub"><strong>Next experiment</strong></p></div>
</div>

<div class="gap"></div>
<div class="gap"></div>

**For discussion**

1. Are Findings 1 and 2 enough to commit to this direction?
2. Which of C1 to C4 would change your mind about where the limit is?
3. Drawers and hinges only so far. Which property should come next?

<!--
最后一页把前面的内容收成三个可能做到的发现，再提三个想请大家讨论的问题。

第一个发现，物理修正有可以迁移的结构：一次局部的交互对别的没碰过的东西也有信息，而且适用的范围可以越过物体实例的边界。这是第 3 页，在 237 个房间上量过。

第二个发现，编码智能体没有把这份信息用足：它们能把被碰的那个改对，但用不上场景里跨物体的关联。这是第 4 页和第 5 页，目前是 16 个试次的小规模结果。

第三个还不是发现，是一个问题：泛化的范围是由什么决定的。是物理上的相似、代码的结构、工具的能力，还是归纳的能力。这要靠第 8 页的实验来回答。它有了有意思的结果，就可以在上面提方法。

想请大家讨论的三个问题。

第一，前两个发现够不够让我们在这个方向上继续投入。

第二，第 8 页的四种干预里，哪一种的结果最能改变你对「差在哪」的判断。也就是说，如果只能先跑两个，跑哪两个。

第三，目前只有抽屉行程和铰链边两种属性。下一个该加什么属性。我们自己的想法是加看不见、而且每个物体可能不一样的属性，比如质量、摩擦、里面装没装东西，但这类属性还没有真值来源。

如果讨论到这件事最后怎么命名，合作者建议过一个题目：Where Should a Correction Stop? Selective Generalization in Agentic Real-to-Sim Calibration。页面上没有放。

**这一页的数怎么读**

237 rooms：第一个发现是在全部房间的抽屉对上统计的。16 trials：第二个发现来自 12 个房间里的 16 个试次。

**可能被问到的三个问题**

**问：这和第 1 页讲的「一次修改该推多远」是一回事吗？**

答：是同一个问题，收得更窄了。原来设想两种错都要量，量下来主要的错是推不过去；推过头有代价，但现有的强模型不太犯。

**问：方法会是什么样子？**

答：现在不定。要看第 8 页的结果落在哪一格。如果是关联提取的问题，方法是在场景里显式建出物体之间的物理关联；如果是决策偏保守，方法是让推测以仿真用得上的方式写进场景，比如带上不确定性。

**问：这三个发现现在各自有多扎实？**

答：第一个最稳，是全部 237 个房间的统计，但依赖匹配的阈值和标注质量。第二个是 16 个试次的小规模结果，那条规则还是看过数据之后写的。第三个还没有做。
-->
