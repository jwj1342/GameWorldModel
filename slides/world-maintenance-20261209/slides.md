---
theme: default
title: Two agents maintain a room
titleTemplate: '%s'
fonts:
  provider: none
  sans: 'Inter, "Helvetica Neue", "PingFang SC", "Noto Sans SC", "Microsoft YaHei", Arial, sans-serif'
  mono: 'Menlo, "SF Mono", Consolas, monospace'
routerMode: hash
colorSchema: light
aspectRatio: 16/9
canvasWidth: 980
transition: fade
layout: default
class: big
drawings:
  enabled: false
---

# From a menu of seven edits to the code itself

<div class="grid grid-cols-2 gap-10 mt-8">
<div class="box">

<span class="who">Before</span>

The copy of the room mispredicts. A fixed program picks one of seven edits that we wrote in advance.

</div>
<div class="box">

<span class="who">Now</span>

The copy mispredicts. A coding agent is told what went wrong, and it edits the code.

</div>
</div>

<p class="below">On the menu, three hand-written rules came within 2.4 points of the best any observer could do. No coding agent was involved.</p>

<!--
先说想法的转变。

之前汇报的做法是：一个真实房间的数字副本，在被使用的时候如果预测错了，就改它。当时「改」的意思是从七种事先写好的改动里挑一种，比如「这样东西其实推得动」「这两样东西其实粘在一起」。

把这件事量扎实之后发现两点。第一，三条很简单的手写规则，就已经贴着「只靠观察最好能做到多少」的上限，只差 1.4 到 2.4 个百分点。第二，整个循环里没有用到编码智能体。那七种改动是我们凭自己的先验写的，它量出来的上限只是我们自己定的这个小游戏的上限。

所以换了做法：不给选项。世界对不上的时候，把经过告诉编码智能体，它直接改代码。它的动作空间就是代码库本身。
-->

---

# Two agents, one room

<div class="grid grid-cols-[1fr_auto_1fr] gap-4 items-stretch mt-8">
<div class="box">

<span class="who">Resident</span>

Sees photos of the real room, and what is in the simulated one.

Tries one thing, and says beforehand what should happen.

</div>
<div class="arrow self-center">

expectation failed<br/>⟶<br/><br/>⟵<br/>new code, loaded<br/>into the running room

</div>
<div class="box">

<span class="who">Builder</span>

Sees the same photos, and the code.

Edits the code in any way it likes, or declines and says why.

</div>
</div>

<p class="below">Neither sees what the other sees. The only test is the resident's current expectation.</p>

<!--
闭环里有两个智能体，它们的上下文互不相通。

左边叫居民。它像一个住在这个房间里的人：看得到真实房间的照片，也看得到仿真房间里现在有什么、各在哪，但看不到代码。每一轮它挑一件事去做，比如推一下椅子，并且事先写下做完应该看到什么。这个「应该」来自它对真实世界的常识。

右边叫造物者。它看得到同样的照片和这个房间的代码，看不到正在运行的房间。居民的预期落空时，它拿到一段报告：做了什么、预期什么、实际发生了什么。它可以随便改代码，也可以拒绝并说明理由。

改完之后，新代码被装进正在运行的房间，同一个动作从动手前那一刻重做一遍。这次成立，才收下这份代码。除此之外没有别的检查。

这个结构和即时编译很像：不提前把一切都建好，用到哪里才建哪里；每个假设都留一道检查；检查不过就回去重写，而且是在程序运行中换上去。
-->

---

# The resident writes its own test

<div class="grid grid-cols-[1.9fr_1fr] gap-6 items-center">
<div>

```js
// "I push the armchair 0.3 m toward the centre of the room.
//  The plush cushion on its seat should come along."

action: { kind: 'push', target: 'armchair', by: [0.0, 0.3] }

check:  dzChair > 0.2 && dzChair < 0.4
        && Math.abs(dzCushion - dzChair) < 0.08
        && after.things.armchair_cushion.on === 'armchair'
```

</div>
<img src="/photo_armchair.jpg" class="shot w-full" />
</div>

<p class="below">It can push, shove, carry, or use a thing. The check is run on the room before and after.</p>

<!--
这是居民真实写出来的一条，稍微缩短了一点。

上面是它的意图：把扶手椅往房间中间推 30 厘米，椅子上那只毛绒靠垫应该跟着走。中间是动作。下面是检查：一小段代码，拿动手前和动手后房间里每样东西的位置来算，返回成立或者不成立。

它能做四种动作：推、搡一下、端起来放到旁边、用一下。「用一下」指按平常的用法操作，比如开电视。

要注意的是，这条测试不是我们写的，是智能体自己对着照片和常识写的。它对不对，本身也是要看的东西。
-->

---

# The code changes, the room keeps running

<img src="/a_round13_footstool.gif" class="shot w-full mt-2" />

<p class="below">The keyboard should ride along when the footstool is pushed. The builder edits the code, the push is replayed from the same moment, and now it does.</p>

<!--
这是一轮的样子。左边是原来的房间，右边是造物者改完代码之后的房间，两边做同一个动作：推这只脚凳。

居民的预期是，脚凳上放着的键盘应该跟着脚凳走。左边键盘滑到后面去了，预期落空。造物者改了代码，右边键盘跟着走了，预期成立，这份代码被收下。

这里有一件工程上的事：代码改了，房间不能重新开始。之前被挪过的东西都要留在被挪到的地方。我们的做法是用新代码重新搭一个房间，再把每样东西「从搭出来到现在挪了多少」搬过去。新旧代码里的东西按形状认，认不出来再按名字认。

同样的事在英伟达的 Isaac Sim 里也试过一个小场景：在仿真播放的过程中换代码、加关节，别的东西不被打断。所以之后搬到那边没有技术障碍。

右边这个修改到底改了什么，后面会回来看。
-->

---
class: big
---

# Three runs of forty rounds

| | Run A | Run B | Run C |
|---|---|---|---|
| expectation held from the start | 21 | 21 | 22 |
| held after the builder's edit | 14 | 16 | 14 |
| not fixed in two tries | 3 | 1 | 2 |
| builder declined | 2 | 2 | 2 |
| lines of code, from 469 | 596 | 543 | 589 |
| things in the room, from 31 | 46 | 41 | 46 |

<p class="below">Same room, same two models, 45 dollars in total.</p>

<!--
同一个房间、同样的两个模型，跑了三次，每次四十轮。居民是 Gemini，造物者是 Claude，特意用了两家不同的模型，免得两边的盲点一样。

每一轮有四种结局。大约一半的轮次，预期一开始就成立，说明原来的房间在这件事上是对的。三成多的轮次，造物者改完之后成立。剩下的是改了两次都没成立，或者造物者拒绝修改。

四十轮下来，代码从 469 行涨到五百多行，房间里的东西从 31 样涨到四十多样。

三次一共花了 45 美元。
-->

---

# The room gets finer where it is touched

<div class="grid grid-cols-[1.25fr_1fr] gap-8 items-center mt-2">
<img src="/room_1.jpg" class="shot w-full" />
<div>

24 times the resident said: the thing I want is not a thing of its own.

23 times the builder added it.

Guitar, keyboard, cupboard doors, centre speaker, glasses, remote, water bottle, a book on the floor, the spoon in the bowl.

</div>
</div>

<!--
第一个结果是好的一面。

这是真实房间的一张照片。最初的代码里，边几上只有碗、玻璃壶和酒杯；沙发扶手上的键盘和沙发是焊在一起的；电视下面的音箱和电视柜是一整块。

居民对着照片，一共 24 次说：我想动的这样东西，在房间里不是单独的一样。比如我想拿桌上那副眼镜，可房间里没有眼镜。造物者 23 次把它加了出来，或者从家具里拆了出来。加出来之后，居民下一轮往往就去拿它。

这些东西我们对着照片核过，除了游戏机看不清、碗里那根东西是不是勺子拿不准，其余都在。

所以房间不是一开始就建到最细，而是哪里被碰到，哪里才变细。这一点是按设想工作的。
-->

---
class: big
---

# Earlier expectations rarely break

| | Run A | Run B | Run C |
|---|---|---|---|
| expectations that held before the last edit | 23 | 28 | 24 |
| still holding on the final code | 23 | 27 | 23 |

<p class="below">We had predicted that one in ten would break. It was 2 of 75.</p>

<!--
第二个结果和我们事先写下的预测不一样。

我们的假设是：代码被改得越多，以前对的东西会被后来的修改弄坏。这是软件维护里常见的事。所以跑之前写下了预测：到第四十轮，以前成立的预期里会有一成以上不再成立。

量法是这样的：每一条成立过的预期都留着，连同它动手前房间的样子。跑完之后，把每一条拿到后来每一版代码上重做一遍。这一步两个智能体都看不到。

结果是 75 条里只坏了 2 条。预测没有成立。

量具本身查过两件事：每条预期在它成立时的那版代码上重做，全部成立；同一份记录量两遍，结果一样。
-->

---

# When one does break

<div class="grid grid-cols-2 cap">
<div>Round 12 code: a rim keeps the keyboard on</div>
<div>Round 13 code: the rim is gone</div>
</div>
<div class="crop mt-1">
<img src="/c_round12_two_codes.gif" style="width: 100%; margin-top: -2.8%;" />
</div>

<p class="below">The same push in both. The rim was removed so that the keyboard could slide off when pushed, and the earlier expectation fails for good.</p>

<!--
这是坏掉的两条里最清楚的一条。

第十二轮，居民推脚凳，预期键盘跟着走。键盘滑掉了，造物者在垫子上加了两道凸起，把键盘卡住，预期成立。左边就是这一版代码。

第十三轮，居民推键盘，预期它从脚凳上滑下去，而且不带动脚凳。有那两道凸起，键盘一推就把脚凳拖着走。造物者于是把凸起删了，理由是「真实的垫子是平的，没有边」。右边是删掉之后的代码，做的是第十二轮那个动作：键盘又滑掉了。

这两条预期在现实里都是对的，靠的是摩擦：慢慢推脚凳，键盘跟着走；直接推键盘，它就滑走。可造物者改不了摩擦，只能在形状上加了又删，两头顾不上。

另一条坏掉的出在第二次运行，那一条和我们量具上的一处疏漏有关，不算干净的例子，放在备注里不展开。
-->

---

# A flag is flipped, the door does not move

```diff
+  // Operating the door by its handle swings it on its hinges: open <-> shut.
+  if (id === 'door') {
+    if (!state.door || typeof state.door !== 'object') state.door = { open: true };
+    state.door.open = !state.door.open;
+    return;
+  }
```

<div class="h-5"></div>

| At round 40, run A | the flag says | the room shows |
|---|---|---|
| door | shut | standing open |
| left cupboard door | open | shut |
| right cupboard door | shut | lying on the floor |

<!--
旧的预期没怎么坏，可房间确实在变坏，只是坏在没有任何预期检查的地方。下面看四种。

第一种。居民「用一下门」，预期门绕着铰链转开。造物者加的是上面这几行：一个标志，用一下就在开和关之间翻转。门本身一动不动。

那为什么过了？因为居民的检查写的是「状态变了，或者位置变了」。标志变了，检查就过了。

到第四十轮，三扇门的标志全和实际相反。房门标着关，其实开着。左边柜门标着开，其实关着。右边柜门标着关，其实早就掉在地上了。

三次运行里有两次是这样。第三次的造物者拒绝了「用一下门」，改成让门能被推开，所以没有这个问题。

这一条有我们自己的原因：给造物者留的那个口子，「用一下」的时候只能改标志，动不了东西。
-->

---

# A rim that is not in the photo

<div class="grid grid-cols-[1fr_1fr] gap-8 items-start mt-2">
<div>
<img src="/photo_footstool.jpg" class="shot" style="width: 400px; height: 250px; object-fit: cover;" />
<div class="cap">The real footstool has a flat padded top.</div>
</div>
<div>
<div class="crop" style="width: 400px; height: 250px;">
<img src="/a_round13_footstool_end.png" style="width: 1250px; margin-left: -690px; margin-top: -175px;" />
</div>
<div class="cap">After the edit: a raised rim and two seams.</div>
</div>
</div>

<p class="below">The builder cannot change friction, so it changes the shape.</p>

<!--
第二种，回到前面那只脚凳。

左边是照片里真实的脚凳，垫子是平的。右边是造物者改完之后的脚凳：垫子四周多了一圈 2 厘米高的边，中间还有两道缝。键盘是被这圈边挡住的。

造物者自己在说明里写得很清楚：真实的垫子是软的，会抓住放在上面的东西；仿真里的盒子不会陷下去，所以拿形状来顶替这个抓力。

它为什么不直接改摩擦？因为它改不了。它能改的只有描述房间的那份代码，摩擦在底下的物理内核里。

三次运行里这样的修改一共五次：给脚凳加边，把所有地毯压到几乎和地板一样平，把吉他的底改窄好让它会倒。照片里都没有这些。
-->

---

# Nobody picks the table up

<img src="/a_round01_table.gif" class="shot mx-auto mt-1" style="height: 330px;" />

<p class="below">Round 1: the side table tips and the glass falls. Round 40: still so, in all three runs. The builder never sees the running room.</p>

<!--
第三种。三次运行的第一轮都一样：居民推这张边几，预期上面的碗、玻璃壶和酒杯跟着走。结果边几的脚卡在地毯边上，翻了，酒杯掉在地上。造物者改了两次都没修好，这一轮就这么过去了。

然后一直到第四十轮，边几还翻着，酒杯还在地上。三次运行都是这样。

原因有两个。居民试完这件事，就去试别的了。造物者只看得到代码和居民的一段报告，看不到正在运行的房间，不知道那里有一张翻着的桌子。

这还带来一个后果。后来造物者往「边几上」加遥控器、加水瓶，用的是代码里边几原来的位置。可边几早就不在那了，新加的东西一出来就悬在半空，掉到别处。

有一次运行里，造物者从报告的数字里推断出桌子是翻着的，并试着把它复位。它没有直接的办法，只能绕着改代码。
-->

---

# Two agents agree on something false

<div class="grid grid-cols-[1fr_1.15fr] gap-8 items-center mt-2">
<img src="/photo_table.jpg" class="shot" style="width: 400px;" />
<div>

<span class="who">Resident</span>, round 16: the plastic water bottle with a blue cap, next to the carafe.

<span class="who">Builder</span>: declined. That is a glass tumbler, not a bottle.

<span class="who">Resident</span>, round 28: the tumbler next to the carafe.

<span class="who">Builder</span>: added `tumbler`.

</div>
</div>

<!--
第四种，是两个智能体一起错。

照片里玻璃壶旁边，有一只蓝盖子的塑料水瓶。第三次运行的第十六轮，居民要拿这只水瓶。造物者拒绝了，说照片里那是一只玻璃杯，不是瓶子，加一只瓶子等于造一件现实里没有的东西。

造物者拒绝的理由会传回给居民。十二轮之后，居民改口了：我要拿玻璃壶旁边那只玻璃杯。造物者加了一只玻璃杯。

结果房间里多了一只不存在的杯子，少了一只存在的瓶子，而且两边都满意。

另外两次运行里，造物者都把水瓶加上了。其中一次它写明自己看不清，是照居民说的加的。

这提醒我们：两个智能体互相检查，不等于有人在对着现实检查。
-->

---
class: big
---

# Half the money went where the builder cannot reach

In two of the three runs, about half the cost went into rounds that were never fixed.

They failed on the same three things: friction, hinges that hold only while a hand grips the door, and a "use" that cannot move anything.

All three live in the physics kernel. The builder may only edit the description of the room.

<!--
再看钱花在哪。

三次运行里有两次，将近一半的钱花在最后没修好的那几轮上。一轮没修好，造物者往往要想很久、改很大一片，然后还是不成立。相比之下，预期一开始就成立的六十多轮，加起来只花了三美元多。

这些修不好的轮次卡在同样的三件事上。摩擦：东西该跟着走的时候滑掉。铰链：门只有被手抓着的时候才绕轴转，一松手就是一块自由的板子，会掉下来。还有「用一下」动不了任何东西。

这三样都在物理内核里。我们说「动作空间就是代码库」，可给造物者的代码库只是描述房间的那一份，内核不在里面。它够不着的地方，就用造形状、翻标志来绕。
-->

---

# What exists already

| | What it does | What it leaves open |
|---|---|---|
| PhysLoop | a model writes physical assertions from text and checks them in simulation | one script, then the scene is discarded |
| Code-as-Monitor | from an image and an instruction to constraints checked while running | checks the robot, assumes the scene is right |
| 3D GameDev Arena | one agent builds a 3D browser game, another writes its tests | tests come from a game spec, code is measured only in lines |
| SlopCodeBench | code quality over many rounds of agent edits | ordinary Python programs, judged by human-written tests |
| TWINE, Twin | agents revise a digital twin from what they observe | not a 3D physical scene, code quality not measured |

<!--
相关工作。之前组会上有两个说法：没有人从自然语言或图像自动生成这类测试，也没有人对世界代码做质量分析。我们查了 26 次检索，下面这几篇读到了正文，不只是摘要。

结论是这两件事各自都有人做了一部分。

PhysLoop 让模型从一段文字写出物理断言，在仿真里检查，不过就改场景。但它的断言是针对一段剧本的，场景用完就扔。

Code-as-Monitor 从图像和指令生成约束，在运行中一直检查。但它检查的是机器人有没有做坏，假定场景是对的。

3D GameDev Arena 和我们的结构最像：一个智能体做三维网页游戏，另一个智能体写它的测试。但测试来自游戏的设计文档，不是来自对一个真实地方的常识；代码质量它只数了行数。

SlopCodeBench 在普通程序上量了智能体反复修改之后代码质量怎么变差，裁判是人写的测试。

TWINE 和 Twin 让智能体根据观测反复改一个数字孪生。TWINE 的结论和我们看到的很像：修好了被测到的情况，弄坏了没测到的。但它们都不是三维的物理场景。

没找到的是这几样合在一起：预期来自照片和常识，对象是一直被交互的物理场景，同时量世界对不对和代码好不好。

要说明的是，这些正文是借助工具读的，里面的数字引用前还要回原文核对。
-->

---
class: big
---

# Next

Let the builder see the running room, and give it a way to tidy up that is not a code edit.

Let "use" move things, and make hinges hold after the hand lets go.

Then the same forty rounds again, counting three things: what is left where a failed round put it (up to 6 of 46), flags that contradict the room (3 of 3 in two runs), and parts that are not in the photos.

<!--
最后是下一步。

这一轮看到的问题，一大半出在造物者缺东西：它看不到正在运行的房间，除了改代码没有别的办法收拾现场，够不着内核。所以先把这三样补上：让它看得到房间现在的样子；给它一个「把这样东西扶起来、放回去」的动作，不必绕着改代码；让「用一下」能带动东西，让铰链在松手之后还管用。

然后同样的四十轮再跑，数三个数。第一，停在失败那一轮留下的位置上的东西，现在是 46 样里 6 样。第二，和房间实际相反的标志，现在是 3 个里 3 个。第三，照片里没有的零件。

这三个数怎么变，决定故事往哪走。如果补上之后它们降到接近零，那么要讲的是「维护一个世界，维护者必须看得到什么、够得着什么」。如果降不下来，或者把轮数拉长之后旧的预期开始成片地坏，那么要讲的就是维护本身，也就是需要一道独立于两个智能体的检查。

这一轮还有几处要老实交代。三次运行并不独立，居民前几轮做的事几乎一样。修改的归类和照片的核对是人读出来的。只有一个房间。
-->
