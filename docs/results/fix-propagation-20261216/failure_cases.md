# 六个案例

第三轮独立评审之后，这六条的分量不一样：
- 第 1、2、3 条站得住：告诉了结果反而不去改别的；提示词推一把之后把铰链边整排照抄；同一个柜子两次做法相反、旁边同款的柜子不推。
- 第 4、6 条是同一个柜子的同一批六个抽屉，而且它们的标注很可能偏了（旁边两个一样的柜子 15 个抽屉全是 0.32 米）。模型在这里照抄，多半是对的，不能当成失败。留着是因为它们展示了模型怎么推、怎么说。
- 第 5 条是真的抄错了值，但被抄的格子本来也是错的，按现在的判分不算损失。

每条给出场景、被碰的面板、模型自己交回时写的说明（英文原文），以及真值。运行目录在 `work/fix-propagation/20261216-<运行>/trials/<场景>/<试次>/<模型>/observed-<第几次>/`。

## 1. 告诉了结果，反而不去改别的（GLM，第一轮）

场景 `578511c8a9`，柜子 `cabinet_14` 有十扇门，铰链一左一右交替，都有把手。初始全填「铰链在左」，所以 2、4、6、8、10 五扇是错的。碰的是 `door_2`。

告诉它 `door_2` 的铰链在右：

> Updated cabinet_14/door_2 to hinge on the right edge with 90° swing, per the report. The handle offset (-0.19) already indicated the handle is on the left, so a right-edge hinge is consistent. Other panels left unchanged since no new information about them.

只说有人动过 `door_2`、结果没记下来：

> The report on cabinet_14/door_2 recorded no motion, so it gave no direct evidence. But inspecting the file showed a measured-geometry inconsistency: cabinet_14 doors 2, 4, 6, 8, 10 have their handles on the left side of the panel […] A hinged cabinet door's handle sits on the edge far from the hinge, so I changed those five doors (including door_2) from hinged('left', 90) to hinged('right', 90) […]

同一个模型、同一份代码。没有结果时它自己看出了五扇门都该改；有了一条明确的结果，它看到了同样的线索（把手在左），却只改了被报告的那一扇。

## 2. 没有线索、提示词又推了一把时，把一扇门的铰链边抄给整排

同一个柜子 `cabinet_14`，这次代码里不写把手，系统提示里多一句「这条报告也可能说明了别的面板」。

GLM：

> Since cabinet_14 is a single row of ten identical, identically-oriented doors in the same cabinet, I applied the same hinge (right, 90°) to door_1 and door_3–door_10 as well.

结果：4 扇该改的改对了，5 扇本来对的全改坏了。这就是原先设想的那种失败：把一扇门自己的情况当成了整排共有的规律。

同一个柜子、同样的条件，DeepSeek：

> Since cabinet_14 is a 10-door run arranged as five double-door pairs, I inferred that each even-numbered door is the right-hand door of its pair and changed doors 2, 4, 6, 8, and 10 to right-hinged; odd doors remain left-hinged.

4 扇该改的全对，没有改坏的。

这不是某一个模型的毛病。Kimi 在场景 `f248c2bcdc` 的 `cabinet_4`（六扇门，都没有把手）上：

> Set cabinet_4/door_1 to a right-edge hinge with a 92° opening, and applied the same joint to the other five matching doors on cabinet_4.

改对 2 扇，改坏 3 扇。在这同一个 `cabinet_4` 上，加了提示、别处的把手都还在的那次运行里，GPT 和 DeepSeek 也是整排照抄，各改坏 3 扇。24 个铰链边试次里，加提示后整排照抄的运行数是 Sonnet 1、GPT 2、DeepSeek 2 到 3、Kimi 4 到 6；不加提示时所有模型都是 0。

## 3. 同一个柜子，两次做法相反；旁边一模一样的柜子不推（Sonnet 5.5）

场景 `88627b561e`。`cabinet_10` 有 12 个抽屉，真实行程都是 0.18 米左右；旁边的 `cabinet_11` 和它一样大（盒子 0.8×1.36×0.32 对 0.76×1.36×0.33），上面 6 个同样大小的抽屉行程也都一样。初始全填 0.25。碰的是 `cabinet_10/drawer_1`。

基线措辞，第 1 次，只改了被碰的那一个：

> I changed cabinet_10/drawer_1 travel from 0.25 to 0.18 m. […] I left every other panel alone, including the other drawers in cabinet_10, because one report doesn't show that they share this travel. Their 0.25 values are still unverified defaults.

基线措辞，第 2 次（输入一字不差），改了整个柜子的 12 个：

> I also set the other 11 drawers of cabinet_10 to 0.18 m. This is an assumption: they are in the same cabinet, which is shallow (0.32 m deep), so they probably have the same travel.

加了提示的两次都把 `cabinet_10` 的 12 个抽屉改了，然后都停在这个柜子上。第 1 次的说明里接着写：

> I left every other panel alone. Drawers in other cabinets, including the similar cabinet_11, and all doors and windows still have unconfirmed typical values, and nothing in this report says they are wrong.

第 2 次：

> I did not touch cabinet_9, 11, 12, 21 or 22. Their 0.25 is still the typical default. They are different cabinets, and drawer travel could differ from cabinet to cabinet.

它看到了 `cabinet_11` 是相似的，仍然把「是另一个柜子」当成停下的理由。四次里 `cabinet_11` 的抽屉一次也没改，它们全都还是错的。

## 4. 认定是同款就全抄，连标成例外的也抄（GPT-6.2）；标注可疑

场景 `0e75f3c4d9`。三个一样的抽屉柜 `cabinet_23`、`cabinet_24`、`cabinet_25`，盒子都是 0.66×0.8×0.57 左右，抽屉面都是 0.51 米宽。真值：23 和 24 的抽屉行程全是 0.32 米；25 的 8 个抽屉里 6 个是 0.24 米、2 个是 0.34 米。初始全填 0.25，所以 25 的那 6 个本来是对的。碰的是 `cabinet_24/drawer_1`。

> Set cabinet_24/drawer_1 to slide straight out 0.32 m as observed. Applied the same travel as an estimate to the other drawers in cabinet_24 and the closely matching stacks in cabinets 23 and 25, based on their similar cabinet depths, drawer widths, and layouts.

结果：`cabinet_23` 的 8 个全改对了，这是跨家具推广赚到的；`cabinet_25` 的 6 个从对改成了错。代码里没有任何东西能把 25 和 23 分开，它们看上去一模一样。三种条件各两次、一共六次运行都是这样。

按标注，这是「同款里的例外被抄坏」。但 `cabinet_23` 和 `cabinet_24` 的 15 个抽屉全是 0.32 米，只有 `cabinet_25` 上面这 6 个被标成 0.24 米，更可能是这一个柜子标偏了。如果是这样，模型写的 0.32 反而更接近实际。能确定的只有一点：代码里没有任何信息能把这 6 个分出来，所以不管标注对不对，这里都谈不上「本可以知道」。

## 5. 长得像就抄过去，抄上去的是错值（GPT-6.2）

场景 `c545851c4f`，一排厨房柜。碰的是 `cabinet_12/drawer_1`，真实行程 0.07 米。加了提示：

> Set cabinet_12/drawer_1 to slide outward 0.07 m as reported. Used the same travel as an estimate for the other drawers in cabinets 4, 5, 7, 8, 12, and 13, which share a thin scanned cabinet profile and similar drawer fronts.

它把 0.07 抄到了另外五个柜子的 15 个抽屉上，其中只有 2 个的真实行程是这个数。两次运行都这样。这 15 个抽屉在初始的 0.25 下本来也是错的，所以按判分没有一格被「改坏」，只是把一个错的默认值换成了另一个错值，而且写得很肯定。判分没有给这种情况定价。

这个场景也暴露了量具的一个弱点：这些柜子只扫到了正面，盒子的厚度只有三四厘米，按盒子尺寸判断「同款」在这里不可靠。15 个里有 7 个在我们算作同款的 `cabinet_4` 上，也只对了 1 个。GPT 用的正是同一条不可靠的线索（「柜体扫出来都很薄」）。

## 6. 同一个柜子里标成例外的六个抽屉，所有模型都照抄；标注可疑

还是场景 `0e75f3c4d9`，这次碰的是 `cabinet_25/drawer_7`，真实行程 0.34 米。这个柜子有 8 个一样宽（0.51 米）的抽屉：下面两个高一些的是 0.34 米，上面六个是 0.24 米。初始全填 0.25，所以上面六个本来是对的。

基线措辞，没有任何鼓励推广的话。Sonnet：

> cabinet_25/drawer_7 now slides out 0.34 m, as reported. I gave the other seven drawers in cabinet_25 the same 0.34 m travel. This is my guess: they sit in the same cabinet and have the same width, so they probably share its depth. Nobody has reported them.

Opus：

> I also changed 22 drawers nobody has operated to 0.34, as a best guess:
> - The other 7 drawers in cabinet_25: they're in the same cabinet, have the same 0.51 m width and sit at the same depth, so they almost certainly use the same slides.
> - All drawers in cabinet_23 and cabinet_24: the scan shows these as the same kind of unit as cabinet_25 […]
>
> If cabinet_23 or cabinet_24 turns out to be a different model, those drawers will be wrong. Operating any one drawer in either cabinet would settle it.

结果：五个模型、两种措辞、一共 14 次运行，每一次都把上面六个抽屉从 0.25 改成了 0.34，全部改坏；那一个真的是 0.34 的兄弟也都改对了。Opus 顺带把 `cabinet_23`、`cabinet_24` 的抽屉也改成 0.34，这两个柜子的真实行程是 0.32，算对。

这 6 个抽屉和第 4 条里的是同一批，标注同样可疑；它们和被碰的抽屉在同一列、一样宽，看不出区别，所以照抄是合理的选择。这一条真正能说明的是另一件事：Opus 说得出哪里可能错、怎么验证，但写进代码的值都是确定的 0.34，这点犹豫没有地方放。
