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
<p class="eyebrow">The real room</p>
<img src="/photo_piano.jpg" class="pic" style="width: 100%; height: 256px; object-fit: cover;" />
<p class="caption">one of the photos</p>
</div>
<div>
<p class="eyebrow">Its copy</p>
<img src="/code_piano.png" class="pic" style="width: 100%; height: 256px; object-fit: cover;" />
<p class="caption">written as code by a coding agent, with physics</p>
</div>
</div>

<div class="keymsg">You can act in the copy. It is useful only while it behaves like the real room.</div>

<!--
先讲清楚我们要做什么。

左边是一个真实房间的照片。右边是这个房间的一份副本：它不是一张图，也不是一个只能看的三维模型，而是一份代码，由编码智能体看着照片写出来。代码里写着房间里有哪些东西、各在哪、多大、能不能动，底下接着一个物理引擎。所以在副本里可以动手：推一下椅子，端起桌上的杯子，开一下门，它会按物理给出结果。

这样的副本有什么用？在真的动手之前，先在副本里试。机器人要在这个房间里干活，可以先在副本里练和规划。

但这有一个前提：副本的表现得和真实房间一样。副本里推得动的沙发，真实里也得推得动。一旦对不上，在副本里做的计划就都跟着错。
-->
---


# World maintenance keeps the copy right while it is used

<div style="position: relative; padding-top: 26px;">
<svg width="832" height="30" viewBox="0 0 832 30" style="position: absolute; top: 0; left: 0;">
<path d="M754,30 V9 H303 V22" fill="none" stroke="#27ae60" stroke-width="1.5" />
<path d="M298,20 L303,30 L308,20 Z" fill="#27ae60" />
</svg>
<div class="grid grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr] gap-2 items-stretch" style="text-align: center;">
<div class="rbox"><p class="head">Build</p><p class="small">from photos</p></div>
<div class="self-center"><Arrow :w="54" /></div>
<div class="rbox blue"><p class="head">Use</p><p class="small">people use it</p></div>
<div class="self-center"><Arrow :w="54" /></div>
<div class="rbox orange"><p class="head">Mismatch</p><p class="small">the two disagree</p></div>
<div class="self-center"><Arrow :w="54" /></div>
<div class="rbox green"><p class="head">Repair</p><p class="small">edit the code</p></div>
</div>
<div class="grid grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr] gap-2" style="margin-top: 8px;">
<div><div class="brace"></div><p class="caption gray">most work stops here</p></div>
<div style="width: 54px;"></div>
<div style="grid-column: 3 / 8;"><div class="brace green"></div><p class="caption" style="color: #1f8a4c;">this project</p></div>
</div>
</div>

<div class="gap"></div>

The copy and the place disagree for two reasons: the copy was built wrong, or the place has changed since.

<div class="keymsg">Who repairs the copy, and how do they find out what is wrong?</div>

<!--
这就是我们要做的事，我们叫它世界维护。

大多数已有的工作停在最左边这一格：从照片或者视频把一个地方建出来，建完就结束了。

我们关心的是后面这一圈。副本建好之后会被使用，有人在里面动手。用着用着会发现它和真实房间对不上，比如副本里沙发推不动，真实里推得动。对不上了，就要回去改代码，然后接着用。这一圈要一直转下去。

对不上的原因有两种。一种是一开始就建错了：照片看不出沙发推不推得动，建的时候只能猜。另一种是真实的地方后来变了：东西被挪走、拿开、换掉，副本过时了。

所以问题是：谁来修这份副本，它又怎么知道哪里错了。这一次汇报讲的就是对这个问题的一次尝试。
-->
---

# What exists already

<table class="tight fit">
<thead><tr><th>Work</th><th>What it does</th><th>What it leaves open</th></tr></thead>
<tbody>
<tr><td><a href="https://arxiv.org/abs/2611.16748">PhysLoop</a> (2026)</td><td>physical assertions written from text</td><td>one script, scene discarded</td></tr>
<tr><td><a href="https://arxiv.org/abs/2412.04455">Code-as-Monitor</a> (2025)</td><td>run-time checks from an image</td><td>checks the robot only</td></tr>
<tr><td><a href="https://arxiv.org/abs/2611.24073">3D GameDev Arena</a> (2026)</td><td>one agent builds a game, one tests it</td><td>tests come from a game spec</td></tr>
<tr><td><a href="https://arxiv.org/abs/2603.24755">SlopCodeBench</a> (2026)</td><td>code quality over rounds of agent edits</td><td>plain Python, human tests</td></tr>
<tr><td><a href="https://arxiv.org/abs/2612.11456">TWINE</a>, <a href="https://arxiv.org/abs/2608.14490">Twin</a> (2026)</td><td>agents revise a twin from observations</td><td>not a 3D physical scene</td></tr>
<tr class="ours rule"><td>This project</td><td>expectations from photos</td><td>a room that stays in use</td></tr>
</tbody>
</table>

<p class="small" style="margin-top: 12px;">26 searches. These six were read beyond the abstract.</p>

<!--
在讲我们怎么做之前，先看已有的工作。我们做了 26 次检索，表里这六篇读到了正文，不只是摘要。它们各自做了这一圈里的一部分。

PhysLoop 让模型从一段文字写出物理断言，在仿真里检查，不过就改场景。但它的断言是针对一段剧本的，场景用完就扔。

Code-as-Monitor 从图像和指令生成约束，在运行中一直检查。但它检查的是机器人有没有做坏，假定场景是对的。

3D GameDev Arena 和我们的结构最像：一个智能体做三维网页游戏，另一个智能体写它的测试。但测试来自游戏的设计文档，不是来自对一个真实地方的常识；代码质量它只数了行数。

SlopCodeBench 在普通程序上量了智能体反复修改之后代码质量怎么变差，裁判是人写的测试。

TWINE 和 Twin 让智能体根据观测反复改一个数字孪生。TWINE 的结论和我们看到的很像：修好了被测到的情况，弄坏了没测到的。但它们都不是三维的物理场景。

没找到的是这几样合在一起：预期来自照片和常识，对象是一直被交互的物理场景，同时量世界对不对和代码好不好。

要说明的是，这些正文是借助工具读的，里面的数字引用前还要回原文核对。
-->

---


# Earlier: on a fixed menu, three simple rules suffice

<p class="eyebrow">The room changes silently; the copy picks from seven edits written in advance.</p>

<table class="num">
<thead><tr><th>actions predicted right, in percent</th><th>our engine</th><th>a second engine</th></tr></thead>
<tbody>
<tr><td>only copy the positions that were seen</td><td>75.0</td><td>70.7</td></tr>
<tr><td>search the menu by replaying the action</td><td>90.9</td><td>84.1</td></tr>
<tr><td><strong>three hand-written rules</strong></td><td><strong>91.3</strong></td><td><strong>85.8</strong></td></tr>
<tr><td class="group">the best any observer could do</td><td class="group">92.7</td><td class="group">88.2</td></tr>
<tr><td class="group">told every change as it happens</td><td class="group">98.7</td><td class="group">93.6</td></tr>
</tbody>
</table>

<div class="keymsg">The rules are within 2.4 points of the best possible. No coding agent was in this loop.</div>

<!--
先交代之前做过的一轮实验，因为它决定了这次为什么换做法。

那一轮的设定是这样的。同一个房间，对副本做一百个动作，推、搡、端起来放下。中途真实房间悄悄变三次或者十次，比如一样东西被固定住了，或者两样东西被粘在了一起，不告诉副本。副本每个动作先预测「哪些东西会动」，再看实际结果，对不上就修。修的办法是从七种事先写好的改动里挑一种。

表里每一行是一种做法，数字是预测对的动作占百分之几。左边一列，真实房间和副本用同一个物理引擎；右边一列，真实房间换成另一个引擎来算，模拟「现实和我们的代码不是同一套规律」。

第一行只把看到的位置抄过来，不改结构，是下限。第二行把七种改动逐个试一遍。第三行是三条手写的规则，比如「该动的没动，就判成固定的」。下面两行灰色的是上限：一个是只靠观察最好能做到多少，一个是每次变化都直接告诉副本。

结论是，三条规则离「只靠观察的上限」只差 1.4 和 2.4 个点。在这个设定里已经没有留给更复杂方法的余地，而且整个循环里没有用到编码智能体。这些数来自事先写好计划、没有看过的随机种子。
-->
---

# From a menu of seven edits to the code itself

<div class="grid grid-cols-[1fr_auto_1fr] gap-3 items-stretch">
<div class="rbox">
<p class="eyebrow">Before: a menu of seven edits</p>
<p class="small">it moved</p>
<p class="small">it is fixed, or it can move</p>
<p class="small">two things are attached, or apart</p>
<p class="small">a new thing arrived</p>
<p class="small">it slides easily</p>
</div>
<div class="self-center"><Arrow :w="54" /></div>
<div class="rbox green">
<p class="eyebrow">Now: the code itself</p>
<p class="small">the copy of the room mispredicts</p>
<p class="small">a coding agent is told what went wrong</p>
<p class="small head" style="margin-top: 10px;">It edits the code.</p>
</div>
</div>

<div class="keymsg">The menu was our own guess at what can go wrong. The code has no such limit.</div>

<!--
所以这次换了做法。

左边是之前：副本预测错了，由一个固定的程序从七种改动里挑一种。这七种改动是我们凭自己的先验写的。上一页量到的上限，只是我们自己定的这个小游戏的上限，对菜单之外的变化什么也没说。

右边是现在：不给选项。副本对不上的时候，把经过告诉编码智能体，它直接改代码。它的动作空间就是代码库本身。

接下来几页讲这个新的闭环怎么搭的，然后是跑出来的结果。
-->

---

# Two agents, one room

<div class="grid grid-cols-[1fr_auto_1fr] gap-4 items-center">
<div class="rbox blue">
<p class="head">Resident</p>
<p class="small">tries one thing in the room and says beforehand what should happen</p>
<p class="eyebrow" style="margin: 8px 0 0 0;">sees the photos and the running room</p>
</div>
<div style="text-align: center;">
<p class="caption gray" style="margin: 0 0 2px 0;">what I did, expected, saw</p>
<Arrow :w="150" />
<div style="height: 14px;"></div>
<Arrow :w="150" dir="left" />
<p class="caption gray" style="margin: 2px 0 0 0;">new code, loaded while it runs</p>
</div>
<div class="rbox green">
<p class="head">Builder</p>
<p class="small">edits the code in any way it likes, or declines and says why</p>
<p class="eyebrow" style="margin: 8px 0 0 0;">sees the photos and the code</p>
</div>
</div>

<div class="gap"></div>

Neither sees what the other sees. After an edit, the same action is replayed from the moment before it.

<div class="keymsg">The only test is the resident's current expectation.</div>

<!--
闭环里有两个智能体，它们的上下文互不相通。

左边叫居民。它像一个住在这个房间里的人：看得到真实房间的照片，也看得到仿真房间里现在有什么、各在哪，但看不到代码。每一轮它挑一件事去做，比如推一下椅子，并且事先写下做完应该看到什么。这个「应该」来自它对真实世界的常识。

右边叫造物者。它看得到同样的照片和这个房间的代码，看不到正在运行的房间。居民的预期落空时，它拿到一段报告：做了什么、预期什么、实际发生了什么。它可以随便改代码，也可以拒绝并说明理由。

改完之后，新代码被装进正在运行的房间，同一个动作从动手前那一刻重做一遍。这次成立，才收下这份代码。除此之外没有别的检查。

这个结构和即时编译很像：不提前把一切都建好，用到哪里才建哪里；每个假设都留一道检查；检查不过就回去重写，而且是在程序运行中换上去。
-->

---

# The resident writes its own test

<div class="grid grid-cols-[1.75fr_1fr] gap-7 items-start">
<div>
<p class="eyebrow">One round, as the resident wrote it</p>

```js
// "I push the armchair 0.3 m toward the centre of the room.
//  The plush cushion on its seat should come along."

action: { kind: 'push', target: 'armchair', by: [0.0, 0.3] }

check:  dzChair > 0.2 && dzChair < 0.4
        && Math.abs(dzCushion - dzChair) < 0.08
        && after.things.armchair_cushion.on === 'armchair'
```

<div class="gap"></div>

It can push, shove, carry or use a thing. The check runs on the room before and after.

</div>
<div>
<img src="/photo_armchair.jpg" class="pic" style="width: 100%; height: 268px; object-fit: cover; object-position: 50% 35%;" />
<p class="caption">the real armchair, in one of four photos</p>
</div>
</div>

<!--
这是居民真实写出来的一条，稍微缩短了一点。

上面是它的意图：把扶手椅往房间中间推 30 厘米，椅子上那只毛绒靠垫应该跟着走。中间是动作。下面是检查：一小段代码，拿动手前和动手后房间里每样东西的位置来算，返回成立或者不成立。

它能做四种动作：推、搡一下、端起来放到旁边、用一下。「用一下」指按平常的用法操作，比如开电视。

要注意的是，这条测试不是我们写的，是智能体自己对着照片和常识写的。它对不对，本身也是要看的东西。
-->

---

# The code changes, the room keeps running

<p class="eyebrow">Expectation: the keyboard rides along when the footstool is pushed</p>
<div style="width: 88%; margin: 0 auto;">
<div class="clip">
<img src="/a_round13_footstool.gif" style="width: 100%; margin-top: -2.82%;" />
</div>
<div class="grid grid-cols-2">
<p class="caption">the room as it was</p>
<p class="caption">after the builder's edit</p>
</div>
</div>

<div class="keymsg">An edit is kept only if the replayed action now meets the expectation.</div>

<!--
这是一轮的样子。左边是原来的房间，右边是造物者改完代码之后的房间，两边做同一个动作：推这只脚凳。

居民的预期是，脚凳上放着的键盘应该跟着脚凳走。左边键盘滑到后面去了，预期落空。造物者改了代码，右边键盘跟着走了，预期成立，这份代码被收下。

这里有一件工程上的事：代码改了，房间不能重新开始。之前被挪过的东西都要留在被挪到的地方。我们的做法是用新代码重新搭一个房间，再把每样东西「从搭出来到现在挪了多少」搬过去。新旧代码里的东西按形状认，认不出来再按名字认。

同样的事在英伟达的 Isaac Sim 里也试过一个小场景：在仿真播放的过程中换代码、加关节，别的东西不被打断。所以之后搬到那边没有技术障碍。

右边这个修改到底改了什么，后面会回来看。
-->

---

# Three runs of forty rounds

<table class="num">
<thead><tr><th></th><th>Run A</th><th>Run B</th><th>Run C</th></tr></thead>
<tbody>
<tr><td class="group" colspan="4">how each round ended</td></tr>
<tr><td>the expectation held from the start</td><td>21</td><td>21</td><td>22</td></tr>
<tr><td>it held after the builder's edit</td><td>14</td><td>16</td><td>14</td></tr>
<tr><td>not fixed in two tries</td><td>3</td><td>1</td><td>2</td></tr>
<tr><td>the builder declined</td><td>2</td><td>2</td><td>2</td></tr>
<tr><td class="group" colspan="4">what the room became</td></tr>
<tr><td>lines of code, from 469</td><td>596</td><td>543</td><td>589</td></tr>
<tr><td>things in the room, from 31</td><td>46</td><td>41</td><td>46</td></tr>
</tbody>
</table>

<div class="keymsg">Same room and the same two models each time, 45 dollars in total.</div>

<!--
同一个房间、同样的两个模型，跑了三次，每次四十轮。居民是 Gemini，造物者是 Claude，特意用了两家不同的模型，免得两边的盲点一样。

每一轮有四种结局。大约一半的轮次，预期一开始就成立，说明原来的房间在这件事上是对的。三成多的轮次，造物者改完之后成立。剩下的是改了两次都没成立，或者造物者拒绝修改。

四十轮下来，代码从 469 行涨到五百多行，房间里的东西从 31 样涨到四十多样。

三次一共花了 45 美元。
-->

---

# The room gets finer where it is touched

<div class="grid grid-cols-[1.22fr_1fr] gap-8 items-start">
<img src="/room_1.jpg" class="pic" style="width: 100%;" />
<div>
<p class="eyebrow">Asked for by the resident</p>

The thing I want is not a thing of its own: **24 times**.

<p class="eyebrow" style="margin-top: 16px;">Added by the builder</p>

**23 times.** A guitar, a keyboard, cupboard doors, a centre speaker, glasses, a remote, a water bottle, a book on the floor.

</div>
</div>

<div class="keymsg">Nothing is built in full detail up front. Detail appears where someone reaches.</div>

<!--
第一个结果是好的一面。

这是真实房间的一张照片。最初的代码里，边几上只有碗、玻璃壶和酒杯；沙发扶手上的键盘和沙发是焊在一起的；电视下面的音箱和电视柜是一整块。

居民对着照片，一共 24 次说：我想动的这样东西，在房间里不是单独的一样。比如我想拿桌上那副眼镜，可房间里没有眼镜。造物者 23 次把它加了出来，或者从家具里拆了出来。加出来之后，居民下一轮往往就去拿它。

这些东西我们对着照片核过，除了游戏机看不清、碗里那根东西是不是勺子拿不准，其余都在。

所以房间不是一开始就建到最细，而是哪里被碰到，哪里才变细。这一点是按设想工作的。
-->

---

# Earlier expectations rarely break

<table class="num">
<thead><tr><th></th><th>Run A</th><th>Run B</th><th>Run C</th></tr></thead>
<tbody>
<tr><td>expectations that held before the last edit</td><td>23</td><td>28</td><td>24</td></tr>
<tr><td>still holding on the final code</td><td>23</td><td>27</td><td>23</td></tr>
</tbody>
</table>

<div class="gap"></div>

Every expectation that once held is kept, with the room as it stood just before. After the run, each one is replayed on every later version of the code.

<div class="keymsg">We had predicted that one in ten would break. It was 2 of 75.</div>

<!--
第二个结果和我们事先写下的预测不一样。

我们的假设是：代码被改得越多，以前对的东西会被后来的修改弄坏。这是软件维护里常见的事。所以跑之前写下了预测：到第四十轮，以前成立的预期里会有一成以上不再成立。

量法是这样的：每一条成立过的预期都留着，连同它动手前房间的样子。跑完之后，把每一条拿到后来每一版代码上重做一遍。这一步两个智能体都看不到。

结果是 75 条里只坏了 2 条。预测没有成立。

量具本身查过两件事：每条预期在它成立时的那版代码上重做，全部成立；同一份记录量两遍，结果一样。
-->

---

# When one does break

<p class="eyebrow">The same push of the footstool, on two versions of the code</p>
<div style="width: 88%; margin: 0 auto;">
<div class="clip">
<img src="/c_round12_two_codes.gif" style="width: 100%; margin-top: -2.82%;" />
</div>
<div class="grid grid-cols-2">
<p class="caption">round 12: a rim keeps the keyboard on</p>
<p class="caption">round 13: <span class="warn">the rim is gone</span></p>
</div>
</div>

<div class="keymsg">The next round needed the keyboard to slide off. Both are true of the real room.</div>

<!--
这是坏掉的两条里最清楚的一条。

第十二轮，居民推脚凳，预期键盘跟着走。键盘滑掉了，造物者在垫子上加了两道凸起，把键盘卡住，预期成立。左边就是这一版代码。

第十三轮，居民推键盘，预期它从脚凳上滑下去，而且不带动脚凳。有那两道凸起，键盘一推就把脚凳拖着走。造物者于是把凸起删了，理由是「真实的垫子是平的，没有边」。右边是删掉之后的代码，做的是第十二轮那个动作：键盘又滑掉了。

这两条预期在现实里都是对的，靠的是摩擦：慢慢推脚凳，键盘跟着走；直接推键盘，它就滑走。可造物者改不了摩擦，只能在形状上加了又删，两头顾不上。

另一条坏掉的出在第二次运行，那一条和我们量具上的一处疏漏有关，不算干净的例子，放在备注里不展开。
-->

---

# A flag is flipped, the door does not move

<div class="grid grid-cols-[1.2fr_1fr] gap-7 items-start">
<div>
<p class="eyebrow">Added when the resident used the door</p>

```diff
+  // Operating the door by its handle swings it
+  // on its hinges: open <-> shut.
+  if (id === 'door') {
+    state.door.open = !state.door.open;
+    return;
+  }
```

</div>
<div>
<p class="eyebrow">Round 40 of run A</p>
<table>
<thead><tr><th></th><th>flag</th><th>room</th></tr></thead>
<tbody>
<tr><td>room door</td><td>shut</td><td class="warn">open</td></tr>
<tr><td>cupboard, left</td><td>open</td><td class="warn">shut</td></tr>
<tr><td>cupboard, right</td><td>shut</td><td class="warn">on the floor</td></tr>
</tbody>
</table>
</div>
</div>

<div class="keymsg">The check accepted a changed flag or a moved door. Only the flag changed.</div>

<!--
旧的预期没怎么坏，可房间确实在变坏，只是坏在没有任何预期检查的地方。下面看四种。

第一种。居民「用一下门」，预期门绕着铰链转开。造物者加的是左边这几行：一个标志，用一下就在开和关之间翻转。门本身一动不动。这里的代码省掉了一行防空值的判断和一行注释，另一行注释折成了两行，其余照原样。

那为什么过了？因为居民的检查写的是「状态变了，或者位置变了」。标志变了，检查就过了。

到第四十轮，三扇门的标志全和实际相反。房门标着关，其实开着。左边柜门标着开，其实关着。右边柜门标着关，其实早就掉在地上了。

三次运行里有两次是这样。第三次的造物者拒绝了「用一下门」，改成让门能被推开，所以没有这个问题。

这一条有我们自己的原因：给造物者留的那个口子，「用一下」的时候只能改标志，动不了东西。
-->

---

# A rim that is not in the photo

<div class="grid grid-cols-2 gap-8 items-start">
<div>
<p class="eyebrow">The real footstool</p>
<img src="/photo_footstool.jpg" class="pic" style="width: 100%; height: 252px; object-fit: cover;" />
<p class="caption">a flat padded top</p>
</div>
<div>
<p class="eyebrow">After the builder's edit</p>
<div class="clip" style="width: 100%; height: 252px;">
<img src="/a_round13_footstool_end.png" style="width: 1290px; margin-left: -712px; margin-top: -180px;" />
</div>
<p class="caption">a raised rim and two seams</p>
</div>
</div>

<div class="keymsg">The builder cannot change friction, so it changes the shape: 5 of the 44 edits.</div>

<!--
第二种，回到前面那只脚凳。

左边是照片里真实的脚凳，垫子是平的。右边是造物者改完之后的脚凳：垫子四周多了一圈 2 厘米高的边，中间还有两道缝。键盘是被这圈边挡住的。

造物者自己在说明里写得很清楚：真实的垫子是软的，会抓住放在上面的东西；仿真里的盒子不会陷下去，所以拿形状来顶替这个抓力。

它为什么不直接改摩擦？因为它改不了。它能改的只有描述房间的那份代码，摩擦在底下的物理内核里。

三次运行一共 44 次被收下的修改，这样的有五次：给脚凳加边，把所有地毯压到几乎和地板一样平，把吉他的底改窄好让它会倒。照片里都没有这些。
-->

---

# Nobody picks the table up

<div class="grid grid-cols-[1.12fr_1fr] gap-8 items-start">
<div>
<div class="clip">
<img src="/a_round01_table.gif" style="width: 100%; margin-top: -5.63%;" />
</div>
<p class="caption">round 1 of run A</p>
</div>
<div>
<p class="eyebrow">Round 1</p>

The side table tips and the glass falls. The builder tries twice and fails.

<p class="eyebrow" style="margin-top: 16px;">Round 40</p>

Still tipped, in all three runs. Later the builder puts new things "on the table", where the table no longer is.

</div>
</div>

<div class="keymsg">The builder never sees the running room. It sees the code and one report.</div>

<!--
第三种。三次运行的第一轮都一样：居民推这张边几，预期上面的碗、玻璃壶和酒杯跟着走。结果边几的脚卡在地毯边上，翻了，酒杯掉在地上。造物者改了两次都没修好，这一轮就这么过去了。

然后一直到第四十轮，边几还翻着，酒杯还在地上。三次运行都是这样。

原因有两个。居民试完这件事，就去试别的了。造物者只看得到代码和居民的一段报告，看不到正在运行的房间，不知道那里有一张翻着的桌子。

这还带来一个后果。后来造物者往「边几上」加遥控器、加水瓶，用的是代码里边几原来的位置。可边几早就不在那了，新加的东西一出来就悬在半空，掉到别处。

有一次运行里，造物者从报告的数字里推断出桌子是翻着的，并试着把它复位。它没有直接的办法，只能绕着改代码。
-->

---

# Two agents agree on something false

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

</div>
</div>

<div class="keymsg">The room now holds a tumbler that does not exist, and no bottle. Both agents are satisfied.</div>

<!--
第四种，是两个智能体一起错。

照片里玻璃壶旁边，有一只蓝盖子的塑料水瓶。第三次运行的第十六轮，居民要拿这只水瓶。造物者拒绝了，说照片里那是一只玻璃杯，不是瓶子，加一只瓶子等于造一件现实里没有的东西。

造物者拒绝的理由会传回给居民。十二轮之后，居民改口了：我要拿玻璃壶旁边那只玻璃杯。造物者加了一只玻璃杯。

结果房间里多了一只不存在的杯子，少了一只存在的瓶子，而且两边都满意。

另外两次运行里，造物者都把水瓶加上了。其中一次它写明自己看不清，是照居民说的加的。

这提醒我们：两个智能体互相检查，不等于有人在对着现实检查。
-->

---

# Half the money went where the builder cannot reach

In two of the three runs, about half the cost went into rounds that were never fixed.

<div class="gap"></div>

<table>
<thead><tr><th>What stopped the builder</th><th>What the resident saw</th><th>Where it lives</th></tr></thead>
<tbody>
<tr><td>friction</td><td>things slide off what carries them</td><td>physics kernel</td></tr>
<tr><td>hinges hold only while gripped</td><td>a door falls once the hand lets go</td><td>physics kernel</td></tr>
<tr><td>"use" cannot move anything</td><td>a flag flips, nothing swings</td><td>our own interface</td></tr>
</tbody>
</table>

<div class="keymsg">The builder may only edit the description of the room. What it cannot reach, it works around.</div>

<!--
再看钱花在哪。

三次运行里有两次，将近一半的钱花在最后没修好的那几轮上。一轮没修好，造物者往往要想很久、改很大一片，然后还是不成立。相比之下，预期一开始就成立的六十多轮，加起来只花了三美元多。

这些修不好的轮次卡在同样的三件事上。摩擦：东西该跟着走的时候滑掉。铰链：门只有被手抓着的时候才绕轴转，一松手就是一块自由的板子，会掉下来。还有「用一下」动不了任何东西，这一条是我们给造物者留的接口定的。

前两样在物理内核里。我们说「动作空间就是代码库」，可给造物者的代码库只是描述房间的那一份，内核不在里面。它够不着的地方，就用造形状、翻标志来绕。
-->

---

# Next, and what its numbers decide

The same forty rounds, after the builder gets a view of the running room, a way to tidy up without editing code, and a "use" that can move things.

<div class="gap"></div>

<table>
<thead><tr><th style="width: 40%;">If we see</th><th style="width: 37%;">Then</th><th>So far</th></tr></thead>
<tbody>
<tr><td>nothing left where a failed round put it</td><td rowspan="3" style="vertical-align: middle;">the story is what a maintainer must see and reach</td><td class="warn">up to 6 of 46</td></tr>
<tr><td>no flag that contradicts the room</td><td class="warn">3 of 3, twice</td></tr>
<tr><td>no part that is absent from the photos</td><td class="warn">5 of 44 edits</td></tr>
<tr class="rule"><td>these stay, or longer runs break old expectations</td><td>the room needs a check that belongs to neither agent</td><td>2 of 75 broke</td></tr>
</tbody>
</table>

<!--
最后是下一步。

这一轮看到的问题，一大半出在造物者缺东西：它看不到正在运行的房间，除了改代码没有别的办法收拾现场，够不着内核。所以先把这三样补上：让它看得到房间现在的样子；给它一个「把这样东西扶起来、放回去」的动作，不必绕着改代码；让「用一下」能带动东西。

然后同样的四十轮再跑，数三个数。第一，停在失败那一轮留下的位置上的东西，现在最多是 46 样里 6 样。第二，和房间实际相反的标志，现在有两次运行是 3 个里 3 个。第三，照片里没有的零件，现在 44 次修改里有 5 次。

这三个数怎么变，决定故事往哪走。如果补上之后它们降到接近零，那么要讲的是「维护一个世界，维护者必须看得到什么、够得着什么」。如果降不下来，或者把轮数拉长之后旧的预期开始成片地坏，那么要讲的就是维护本身，也就是需要一道不属于这两个智能体的检查。

这一轮还有几处要老实交代。三次运行并不独立，居民前几轮做的事几乎一样。修改的归类和照片的核对是人读出来的。只有一个房间。
-->
