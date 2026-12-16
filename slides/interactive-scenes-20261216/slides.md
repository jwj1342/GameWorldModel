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

背景。机器人越来越多地在仿真场景里训练和评测，前提是场景里的东西能动手：柜门能开，杯子能拿起来。可是从现实重建出来的场景，比如拍一圈照片或者扫描一遍，得到的只有形状，柜门和柜子是连成一块的，打不开。要让它能交互，现在靠人一样一样地去标：这扇门的铰链在哪边、能开多大，这个杯子多重。BEHAVIOR-1K 这样的数据集，作者写明了所有场景和物体都是人工清理、标注过的。

难点。很自然的想法是让编码智能体来做这件事：它读场景，写代码给每样东西加上关节、质量、能不能动。可是很多交互属性从外观上看不出来：铰链在左边还是右边，一个箱子多重，一个摆件是不是粘在桌上。我们上次那个房间是从 24 张照片建出来的，几何很准，但居民后来想单独去动的东西里，有 23 样在第一版里不是单独的物体，对着照片看它们基本都真实存在。这些只能靠在真实场景里动手才知道，而动手一次只碰到一样东西。

核心问题。所以关键在于：从碰过的那一样东西上学到的修正，能不能推到还没碰过的东西上。举个例子，厨房里有十二扇同款柜门，打开其中一扇，发现铰链在左边。好的做法是把另外十一扇也改对，这是推过去。但如果其中有一扇其实铰链在右边，它长得一样，却不该跟着改，这是不推过头。只会「碰哪改哪」的话，另外十一扇每一扇第一次被碰的时候，都要在现实里错一次。

我们做什么。先量现有的编码智能体在这件事上两种错各犯多少：该推的没推过去，不该推的推过头了。再看哪种错多，围绕它来设计方法。我们之前的运行里看到的多是推过头：给电视加开关的时候，顺手给落地灯也加了；碰了沙发上的一样东西，另外五样也被拆开了。但那是读记录看到的，还没有按这一页的定义量过。

最后一句：每一次修改对不对，由真实场景的反应来判，不是由人的意图来判；我们要问的是一次修改该推多远。实验里的「真实场景」，先用 BEHAVIOR-1K 原始的、标好属性的场景在 Isaac 里扮演。

**可能被问到的三个问题**

**问：给够规格、碰到哪改哪，不就够了吗？**

答：「碰哪改哪」会作为实验里的一行对照。它的问题是每样东西第一次被碰时只能靠猜，猜错就要在现实里失败一次；而在副本里先试的意义，就在于第一次就预测对。如果量出来智能体的推广和「碰哪改哪」差不多，就说明这个问题不存在，我们会停下来。

**问：这里的「真实场景」是什么？要用真机器人吗？**

答：第一步不用。用 BEHAVIOR-1K 这类已经标好铰链、质量、摩擦的场景：把这些属性剥掉，交给智能体；原始那一份放在 Isaac 里扮演现实。智能体每做一个动作，就拿原始场景里的结果当答案。真实拍摄的数据之后再补。

**问：这和已有的 real-to-sim、给物体建关节的工作有什么不同？**

答：Articulate-Anything、Real2Code 这类工作从图像或视频给单个物体建关节，一次建完；数字孪生在运行时大多只同步位置。我们问的是：从一次交互得到的修正，该推到多远，包括推不过去和推过头两种错。这是按我们目前读到的文献做的判断，写进论文之前还要逐篇核。
-->
