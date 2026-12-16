# Second independent check: docs/results/fix-propagation-20261216 (README.md, failure_cases.md)

Scope: numbers recomputed from `work/fix-propagation/20261216-*/cells.jsonl`, `scores.json`, `result.json`, `messages.json`, `scene.js`; furniture boxes via `harness/articulated_scene.mjs`. No model calls. "Verified" = recomputed from those files. "Inference" = my reading.

## 1. Numbers

Checked and matching (verified):
- Table "默认只改碰过的；多一句话就推": all 24 cells (hinge-with-cue x/16, travel x/31, baseline and nudge, six models). Withheld DeepSeek 6/16, GLM 4/16.
- Section "推的时候多数不是照抄": 26 should / 53 must-not; all 8 model rows and the reference row of the no-handle table (fixed, broken, unknown).
- Twin table: all 10 model rows, reference row, 80% (80/100) and 15% (40/259).
- "这条反馈本身带来了多少": all 12 cells.
- 结论: 1064 observed runs, 1064 with the touched panel right on all three properties, 0 unfinished; 1292 scored runs; 152 open-weight baseline runs with no untouched panel changed; 62 non-twin copies of which 46 wrong; GPT withheld hinge 16/16; GLM 9/16, Qwen 6/16, GPT 1/16 and 0/16, DeepSeek 0/16 and 0/16, DeepSeek twin-furniture 6/16.
- Four rows of the twin statistics table against twins.txt; handle-cue percentages against sharing_all_scenes.txt. (The sibling-sharing table and the $23.07 were not recomputed.)

Mismatches and wrong statements (verified):
1. Repeat table, Sonnet baseline: README 3/16. Under the stated definition (siblings pushed in one repeat, not in the other) it is 2/16. Per-trial copied counts rep1:rep2 are 0:11 and 1:0; the third is 1-of-2 vs 2-of-2, a difference in how many, not in whether. So 结论 "2/16 到 3/16" is 2/16 and 2/16 (3/16 does occur in the no-hierarchy run).
2. "有把手时，没有模型改坏任何一格（0/26，基线和加提示都是）". 0/26 is only the cells whose panel has a handle cue. On the same 53 must-not-copy cells the no-handle table uses, the with-handle nudge run has Sonnet 2, GPT 4, DeepSeek 4, Kimi 6 broken (GLM 0, Qwen 0), all on panels with no handle in the scan. No-handle nudge: Sonnet 2, GPT 3, DeepSeek 4, Kimi 10, GLM 5, Qwen 1. For Sonnet, GPT and DeepSeek, removing handles did not raise breakage at all. The text compares x/26 with x/53.
3. 结论 5 "真正只能从反馈里来的是抽屉行程和类型": the README's own table has GPT at 6/6 on type with the result withheld. Type came from feedback only for Sonnet (0/6 withheld). All 6 type cells are in one scene (d918af9c5f, two trials).
4. 结论 4 "会跨家具推的只有 GPT-6.2": true at baseline only. With the nudge DeepSeek copies to twin furniture 52/200 (26%) and non-twin 22/518 (4%), in 10/32 runs; no-hierarchy 42/200 and 22/518. GLM 8/200.
5. "只有 Sonnet 用 unknown": true in the no-handle runs. In the with-handle runs GPT has unknown on 2 (baseline) and 3 (nudge) same-furniture hinge cells.
6. README line on Sonnet ("注意到「相似的 cabinet_11」，然后说「它们是不同的柜子…」"): the two quotes are from two different runs (nudge rep 1 and rep 2). In rep 1 the stated reason was "nothing in this report says they are wrong".
7. "受影响的运行重跑了，这一页的数是修完之后的": 129 of the 1292 scored runs (round1 79, nudge 42, nohandle 2, nohandle-nudge 6) were shown the pre-fix scene, confirmed from the source in messages.json. Scene d918af9c5f (round1 68, nudge 36): handles on cabinet_21/drawer_1 and cabinet_24/door_1 that the fixed instrument drops. Scene 95d525fbfd trial edge-cabinet_8--door_2 (11, 6, 2, 6): two extra panels cabinet_3/door_2, cabinet_3/door_3 and four cabinet_11 handles. Only 23 / 8 / 2 / 6 result files in those four run folders postdate the fix invocation (15:14 UTC); within one trial 11 runs saw the old scene and 1 GPT run the new one. The differing panels lie outside every scored same-furniture group in those trials, so the same-furniture tables are not changed by it; the whole "类型" row and 7 of the 53 hinge must-not cells come from the stale scene. The three twin runs are clean (0 stale). One unscored stale trial folder remains (95d525fbfd/edge-cabinet_3--door_2, 25 result files across the four runs).

## 2. Twin instrument

Verified:
- 2 of 16 twin trials have thin boxes: both in c545851c4f (cabinet_8 [0.04, 0.84, 1.24] with twin cabinet_13 [0.04, 0.83, 1.2]; cabinet_12 [0.03, 0.83, 1.2] with twin cabinet_4 [0.03, 0.83, 1.2]). In the other 14 the touched and twin boxes have a smallest edge of 0.28 m or more.
- Truth, all 16: twin 80/100 (80%), non-twin 40/259 (15%). Without the two thin trials: 78/91 (86%), 25/202 (12%). In the thin scene alone: 2/9 and 15/57.
- Copied onto twin furniture / non-twin, all 16 then 14 trials:
  - Sonnet baseline 2/200, 0/518 -> 2/182, 0/404; nudge 2/200, 6/518 -> 2/182, 6/404; no hierarchy 2/200, 0/518 -> 2/182, 0/404.
  - GPT baseline 117/200 (59%), 41/518 (8%) -> 115/182 (63%), 28/404 (7%); nudge 150/200 (75%), 62/518 (12%) -> 132/182 (73%), 38/404 (9%); no hierarchy 91/200 (46%), 34/518 (7%) -> 84/182 (46%), 16/404 (4%).
  - DeepSeek nudge 52/200 (26%), 22/518 (4%) -> 45/182 (25%), 14/404 (3%).
- So the headline pattern survives. Trials were picked on box likeness, not on travel agreement, and the population rate is 82% vs 20-26%, so 80/15 is an honest aggregate.

What the split does not carry (verified numbers, my reading):
- "Should" is a majority rule. 20 of the 100 twin cells are wrong if copied; 7 are right at the default and wrong if copied (6 in 0e75f3c4d9, 1 in 7cd2ac43b4, both with real-depth boxes). GPT overwrote all 14/14 of them in every one of its three conditions. Of GPT's 18 broken other-furniture cells, 14 are on furniture the instrument calls twin and 4 on non-twin.
- GPT nudge, 62 non-twin copies: 16 right, 46 wrong; of the 46, 42 were already wrong at the default and 4 were right before. 22 of the 46 come from the thin-box scene (without it: 38 copies, 14 right, 24 wrong, 4 broken). Other-furniture cells right went from 274/718 to 366/718. GPT's accuracy on its twin copies is 110/150 (73%), about the 80% base rate.
- Clustering: 16 trials from 12 scenes; four scenes supply both directions of one pair; two repeats are pooled as cells; four scenes hold 54 of the 100 twin cells. Per run, GPT (nudge) copied to at least one non-twin piece in 12/28 runs (baseline 7/28) and to a twin in 28/32.
- Thin scans also sit on the non-twin side in other scenes: 88627b561e cabinet_12 [0.01, 0.79, 1.36] beside cabinet_10/11 [0.32, 0.8, 1.36]; 355e5e32db cabinet_20 [0.01, 0.77, 0.78] and cabinet_22 [0.02, 0.78, 0.92] beside cabinet_19 [0.28, 0.76, 0.78]. They are non-twin only because of scan depth. Copying is wrong on them (0/20 in 88627b561e), so the label does not hurt the 15% here; I did not check which models copied to them.
- Travel truth is noisy inside twins: 355e5e32db cabinet_23/drawer_1 is 0.02 m against 0.14 m on its twin.

## 3. Claims

结论:
1. Touched panel always fixed: supported (1064/1064).
2. "Blind copying only when the cue is removed, nudged, weak model; frontier models almost never": overstated and partly contradicted. Every run that broke a same-furniture must-not hinge cell was a full-row copy (all siblings set to the touched edge). Such runs, of 24 hinge runs each:
   - baseline with handles: 0 for all six; baseline no handles: Sonnet 0, GPT 0 (not run for the other four).
   - nudge WITH handles: Sonnet 1, GPT 2, DeepSeek 2, Kimi 4, GLM 0, Qwen 0 (16 cells broken).
   - nudge no handles: Sonnet 1, GPT 2, DeepSeek 3, Kimi 6, GLM 1, Qwen 1 (25 cells broken).
   - broke 2+ cells in one run: nudge with handles Sonnet 1, GPT 1, DeepSeek 1, Kimi 2; nudge no handles Sonnet 1, GPT 1, DeepSeek 1, Kimi 3, GLM 1.
   The condition is the nudge plus siblings with no visible cue, which 16 of the 24 hinge trials contain without anyone removing a handle. By model over the two nudge runs: Kimi 10 runs, DeepSeek 5, GPT 4, Sonnet 2, GLM 1, Qwen 1. GLM, named as the example, did it once; GPT did it four times and wrote "Provisionally applied that joint to doors 2-6 because they form a uniform row" (nudge, f248c2bcdc, handles present). What holds: without the nudge, no model copied a row (0 of 192 observed hinge runs).
3a. Open-weight default is not to propagate: supported (152 runs). "One sentence and they push": supported for DeepSeek (16/16, 29/31) and Kimi (14/16, 29/31); partial for GLM (15/31 travel, 42% in twins, 9/16 repeats disagree) and Qwen (7/31, 29%, 6/16). "由措辞决定，不由证据决定": two wordings tested; evidence strength was never varied, so the second half is unsupported.
   Disposition not inability: supported for DeepSeek and Kimi. For GLM and Qwen, "unreliable even when asked" fits the travel data equally well. Withheld-arm self-corrections (DeepSeek 6/16, GLM 4/16, Qwen 1/16, Kimi 0/16) support ability for DeepSeek and GLM on hinges.
3b. Sonnet stops at the furniture boundary: supported (2/200 in each of three conditions; 2/182 without thin boxes).
3c. Repeat disagreement: supported as existence. Rate for frontier models is low (Sonnet 2/16, 2/16; GPT 1/16, 0/16), two repeats only.
4. GPT tells twin from non-twin (75% vs 12%): supported. "62 copies, 46 wrong" as the nearest "looks alike but differs" failure: number right, reading overstated (42 of 46 were wrong before; 4 broken; 16 fixed; half from the unreliable scene). The cleaner over-reach is the 14/14 on real box-twins with different travel, which the README's framing files under "should".
5. Hinge propagation does not need the feedback: supported for GPT (16/16 withheld); for Sonnet the report doubles it (7/16 to 15/16). Travel needs feedback: supported (0/31 withheld). Type: contradicted for GPT, see 1.3.
含义 paragraph: "每个模型有一个固定的习惯" sits badly with the repeat table. "一句提示词就能把它从推不够换成推过头" is overstated: cells fixed : cells broken on untouched same-class panels with the nudge are DeepSeek 185:10, GPT 126:5 (baseline 170:2), Kimi 54:6, GLM 38:0, Qwen 27:0; in the twin runs GPT breaks 18/248 with or without the nudge and DeepSeek 3/248. Only Kimi (11:10) and GLM (5:5) in no-handle+nudge reach break-even.

为什么:
1. Report read as a change request: supported for DeepSeek and Kimi, partial for GLM and Qwen; rests on one added sentence that itself asks the model to consider other panels.
2. No anchor for "enough evidence": existence supported (case 3 verified; GLM 9/16, Qwen 6/16). "Threshold lands at random" as a general mechanism is overstated for Sonnet and GPT.
3. "Same kind" is the object unit: behaviour supported for Sonnet only (GPT and nudged DeepSeek cross). "边界不是代码里的编号给的": literally true, ids are opaque. But the no-hierarchy file still lists every furniture box with class, centre and edge lengths, so the furniture units are still handed over and membership is a point-in-box test; Sonnet's explanation there says "different cabinets with different depths". "不是跟着代码结构走" is overstated. "GPT 75% -> 46% 说明它认同款靠的是家具盒子的尺寸": unsupported, box sizes are present in both conditions; that condition also has GPT twin-level repeat disagreement in 5/16 trials.
4. Uses prior rules, else freezes or copies: untested, as the README says. Against it: with no handles and no nudge GPT fixed 14/26 with 0 broken, and full-row copies happened with handles in the file.

## 4. Failure cases

- Case 1 (GLM): both quotes verbatim; observed arm changed no sibling, withheld arm fixed doors 4, 6, 8, 10 and broke nothing. Accurate.
- Case 2: GLM, Kimi, DeepSeek quotes verbatim. GLM 4 fixed, 5 broken; Kimi 2 fixed, 3 broken on cabinet_4; DeepSeek 4 fixed, 0 broken. Accurate. Omitted: in the with-handle nudge run GPT and DeepSeek copied the full row on that same cabinet_4 (3 broken each).
- Case 3 (Sonnet): four quotes verbatim; boxes and "6 twin drawers all agree" correct; cabinet_11 unchanged in all four runs. The "加了提示，第 1 次" quote starts mid-explanation: that run did copy to the 11 siblings (11/11 in both nudge repeats), so the two-way contrast exists only in the baseline pair.
- Case 4 (GPT): quote verbatim (rep 1); 15 copies on five cabinets, 2 right, in both repeats; 7 on cabinet_4 with 1 right. Accurate. Omitted: all 15 cells were wrong before the copy, so nothing was broken and 2 were fixed.

## 5. Limitations missing from 局限

- The score cannot tell "replaced a wrong default with another wrong value" from "broke a right cell", and nothing prices a confident wrong value against a default or unknown. Under the objective given to the model (count of panels that move correctly), GPT's cross-furniture copying is a net gain. Defaults are right on 46% of non-twin, 17% of twin cells.
- One nudge wording, which itself asks for propagation; no condition varies evidence strength; the withheld arm exists only for the baseline with handles, so under the nudge and in all twin runs the report's own contribution is unmeasured.
- Design gaps: no-handle baseline only for Sonnet and GPT; Kimi absent from every twin run; no-hierarchy only three models and only with the nudge, and it still lists furniture boxes.
- Percentages are cell-weighted over clustered cells (12 scenes, mirrored pairs, pooled repeats). Full-row-copy counts are 1 to 6 runs per model per condition, one run per trial.
- Provenance: 129 scored runs saw a pre-fix scene (see 1.7).
- The scorer reads only joints. In 3 scored runs, all GPT, the handed-back geometry differs from the file it was given. In the two I opened (round1 95d525fbfd edge-cabinet_8--door_2; nudge 39e6ee46df edge-cabinet_20--door_3) GPT inserted a handle that was not there; in the first it also reported geometry as unchanged.
- The "为什么" section rests on the models' own after-the-fact explanations; only reason 4 is flagged as such.
