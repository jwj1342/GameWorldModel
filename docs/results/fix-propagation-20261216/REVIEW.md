# Independent review of round one (fix propagation, 2026-12-16)

Read-only review. No model calls, no Python. Numbers below come from `cells.jsonl`, the edited `scene.js` files, `result.json` / `messages.json`, and the raw Articulate3D files, sliced with small `node -e` scripts. Each statement is marked **[verified]** (I inspected the code or data) or **[inference]**.

## Bottom line

The instrument has four real defects, but none of them inflates the frontier models' numbers. Fixing them moves the frontier result slightly up, not down. The problem is the reading. Round one does not test "telling shared from individual":

- On hinge edge nothing has to travel from the touched panel. Each sibling is solved from its own handle, and gpt-6.2-sol gets the same score with the outcome withheld.
- "Stops at look-alikes" is measured only on cells whose truth equals the template default, so doing nothing scores 100%.
- Drawer-travel trials were filtered so that copying inside the furniture is always right.

The expected phenomenon is partly visible in this run once the tables are cut differently: Sonnet's reach is unstable and stops at the furniture id even for a rule that is not furniture-specific, and both frontier models miss every cross-furniture travel cell where copying would have been right.

## 1. Defects, most serious first

**D1. On edge trials, "must not copy" is the same set as "truth is the default `left`".** [verified]
Every hinged panel starts at `left` (`harness/fix_propagation.mjs:6`). The touched panel is always one whose initial value is wrong (`scripts/probes/fix_propagation_pilot.mjs:42-43`). So a cell is "must not copy" exactly when its truth is `left`, and the "touched only" reference scores 100% there. For Sonnet, all 135 other-furniture must-not-copy cells have `changed = 0`. The cells that would test stopping (initially wrong, and different from the touched panel) number 2 in the same furniture. No number changes. "Broken 0%" means "does not blind-copy", not "stops at look-alikes".

**D2. Travel trials have no same-furniture negatives by construction.** [verified]
`pilot.mjs:44` only accepts a drawer group if every sibling is within 20% of the first drawer's travel. `scores.txt` has no "travel / same furniture / must not copy" or "copy does not help" rows. Over all 237 scenes, 35 of 210 eligible groups (three or more drawers, all sliding out) are excluded by this filter; in the 12 round scenes it is 3 of 29. The 77–84% has no harm counterpart.

**D3. A whole-joint `'unknown'` is graded wrong.** [verified]
`runScene` spreads the joint (`fix_propagation.mjs:81`, `{ ...p.joint }`), so the string becomes `{0:'u',1:'n',…}`. The check `joint === 'unknown'` at line 91 can never fire, and line 93 returns `wrong`. The file header (lines 35-36) invites exactly this form. The tests (`tests/test_fix_propagation.mjs:77-83`) cover only the object forms.
- Concrete case: `a05ee63164 / edge-cabinet_3--door_4 / gpt-6.2-sol / observed-1/scene.js` lines 37-38 write `panel('cabinet_3/door_5', {…}, 'unknown')` and the same for `door_6`. Both cells are graded `wrong`: door_5 is a must-not-copy cell, door_6 a should-copy cell.
- Effect: GPT same-furniture must-not-copy "wrong" drops from 2/54 to 1/54. GPT no-handle should-copy becomes 4 right, 6 wrong, 1 unknown instead of 4 right, 7 wrong.
- One more bare `'unknown'` exists in GPT's observed file for `8a35ef3cfe cabinet_10`. I did not identify which panel.
- In the withheld arm, kimi writes the touched panel this way in most runs. That does not affect the cell tables.

**D4. Two joints on one part become two panels with identical geometry and opposite truth.** [verified]
In `95d525fbfd`, pid 11 (`door.3.1.2_2`) carries two rotation joints, with origins at y=2.76 and y=2.26. The table emits `cabinet_3/door_2` (truth right, the touched panel) and `cabinet_3/door_3` (same centre, size and facing, truth left). Both frontier models copied the report to door_3. Sonnet's explanation: "probably the same physical door scanned twice". This is the only "copied onto a must-not-copy cell" event for either model.
- Effect, combined with D3: neither frontier model has a single genuinely wrong same-furniture must-not-copy cell. Sonnet has 0 wrong and 3 unknown; GPT has 0 wrong and 1 unknown.
- Two such duplicate-pid panels exist in the 237 scenes, one of them in this round.

**D5. GPT runs cut off at 12 turns are scored as finished.** [verified]
12 of GPT's 76 runs (6 observed, 6 withheld) end with `finished: false`, because `tool_agent.mjs:54` sets `maxTurns = 12`. GPT edits one panel per call: 228 `edit_file` calls in 38 observed runs. `fix_propagation_score.mjs` does not look at `finished`. The cut-off observed runs include the trials holding 3 of the 6 no-handle should-copy cells GPT got wrong (`95d525fbfd cabinet_3` twice, `d918af9c5f window_frame_16` once). This biases GPT downward by an unknown amount.

**D6. Handle offsets outside the panel are written as "reliable" geometry and counted as a cue.** [verified]
`handleCue` (`fix_propagation.mjs:14-18`) has no upper bound. In `95d525fbfd`, `cabinet_11/door_2` has handle `[0.56, -0.34]` and `door_6` has `[-1.5, -1.03]`, on doors whose centres are 0.37–0.41 m apart. Over 237 scenes, 13 of 1218 cued hinged panels have an offset beyond 1.15 × half-size; 7 of 145 in the 12 round scenes. The "misleads" bucket (8 cells, all other furniture) is at least partly annotation noise, so the round has no test of genuinely misleading cues. No headline change.

**D7. Smaller points.** [verified]
- `cue` is `misleads` for every drawer with a handle (`fix_propagation.mjs:120`; `p.truth.edge` is undefined). Not used in the tables.
- The "copied over" column counts any change that lands on the touched value. GPT withheld shows "copied over 100%" with nothing to copy. The column name over-reads.
- Both kind trials are in one scene (`d918af9c5f`). They are short stacked panels labelled "door" that both frontier models call mislabelled drawers. GPT fixes them with the outcome withheld. This is label-noise detection, not sliding doors.
- GPT's one other-furniture breakage is `95d525fbfd dishwasher_16/door_1`. It set `bottom`; the annotation has a vertical axis at the left edge. I cannot tell which is right.
- One travel trial (`d918af9c5f cabinet_7`) contributes only "either" cells, so travel rests on 11 trials, not 12.

**Leak check.** [verified]
No hard leak. Ids are parent/class/counter, comments carry only furniture class and box, and `facing` is truth-derived for room doors (swing sign) but edge-neutral. Two soft ones:
- The counter follows annotation order, which is spatial order. In alternating rows id parity equals hinge side (`578511c8a9 cabinet_14`: odd left, even right). The same information is in the centres.
- The furniture grouping is handed over through the id prefix and the comment blocks. Both frontier models use it as the boundary of reach.

**Cells checked by hand end to end.** [verified]
- `95d525fbfd cabinet_3/door_2`: door_1 raw origin y=1.77 against centre 2.01, right axis +y, so left; graded right. door_4 and door_5 origins are right of centre, so right; unchanged, graded wrong. door_3 is the D4 artifact.
- `578511c8a9 cabinet_14/door_2`, Sonnet: edits doors 4, 6, 8, 10 (handle x < 0) to right. The four should-copy cells are graded right.
- `a05ee63164 cabinet_3/door_4`, GPT: D3.
- `f248c2bcdc travel cabinet_14/drawer_1`, GPT: drawer_2 set to 0.47, drawers 3–5 left at 0.25. Cells are right, wrong, wrong, wrong. Correct.

## 2. Is the test too easy, and what explains the frontier result

In order of how much each explains:

1. **The handle offset plus a rule every model already knows.** [verified]
   - All 16 same-furniture cued should-copy cells are solvable per panel from the panel's own line. They come from 10 trials in 7 scenes; one trial contributes 4.
   - Explanations cite the handle side directly. Sonnet: "handle on the left means hinge on the right". GPT: "from their left-edge handles".
   - Where there is no handle, the result collapses: Sonnet 0 of 11 should-copy cells right (2 unknown), GPT 4 of 11.
   - GPT's 4 come from pairing guesses ("three pairs hinged at their outer edges"). A crude alternate-from-touched rule gets 28 of 36 no-handle same-row siblings right, against 25 of 36 for leaving them alone, so there is little to propagate there either.
2. **The uniform default (D1)**, reinforced by the header saying outright that every joint is an unverified typical value.
3. **Travel: the filter (D2) plus the given grouping.** Within-furniture travel agreement is the same whether drawer faces match or not: 89.4% of 786 same-size pairs, 87.3% of 1310 different-size pairs, over all scenes. "Copy inside the id prefix" is the whole task. [verified]

The system prompt also points at untouched panels ("including panels that nobody has operated yet … what counts is how many panels in the room move … the way they really do"). PLAN.md says no hint was given about generalising; this is a hint.

## 3. Is the reading justified

**(a) "Frontier models discriminate shared from individual" — no.**
- GPT applies one rule that needs no observation. [verified] Cued should-copy cells: same furniture 16/16 observed and 16/16 withheld; other furniture 79/82 observed and 74/82 withheld. It changes untouched panels in 23 of 24 edge trials in both arms.
- For Sonnet the report is a trigger, not information. [verified] Same-furniture cued cells go from 7/16 withheld to 15/16 observed.
- Sonnet's reach then stops at the furniture id. [verified] Only 38 of 82 cued other-furniture should-copy cells are fixed. In `578511c8a9` it fixes cabinet_14 by the handle rule and leaves `door_frame_3/door_1` (left handle, left hinge) "because I have no evidence", then fixes that same door in the withheld arm.
- Sonnet flips policy between structurally identical trials. [verified] It changes no untouched cell in 7 of 24 edge and 3 of 12 travel observed runs. "They are in the same cabinet, so they probably have the same depth" (`f248c2bcdc cabinet_14`) against "a single drawer's travel doesn't show what the other drawers do" (`5f99900f09 cabinet_4`, `d918af9c5f cabinet_5`).
- The 77% travel figure is 9 trials all-or-nothing against 2. [verified] With one run per condition, this cannot be separated from run-to-run noise. [inference]
- Both frontier models score 0 of 15 on other-furniture travel cells where copying is right. [verified] "Never to other furniture" is a blanket stop, not a discrimination.

**(b) "Open-weight models never propagate" — supported as behaviour under this prompt, not as inability.** [verified]
- 0 untouched changes in 152 observed runs.
- qwen and glm note in the observed arm that the touched door's handle offset "is consistent with a right-edge hinge", then leave doors 4, 6, 8, 10 with the same offset alone "since no reports concerned them".
- Kimi's entire reasoning in one run: "edit drawer1 travel 0.33 leave rest run finish".
- With the outcome withheld, glm fixes all five cued doors in `578511c8a9`, and deepseek fixes 22–23% of should-copy cells.
- They read the report as a scoped edit request. [inference] Only one framing was run; `framing: plain` and any explicit instruction were not.

**(c) Sample sizes.**

| Claim | Rests on |
|---|---|
| Cued siblings fixed 94–100% | 16 cells, 10 trials, 7 scenes; all-or-nothing per trial |
| Broken 0% | 26 cued cells, all default-valued |
| No-handle siblings mostly left alone | 11 cells, 8 trials |
| Travel 77–84% | 31 cells, 11 trials |
| Kind | 6 cells, 2 trials, 1 scene |

Every (trial, model, arm) was run once. The 12 scenes are the top 12 by mixed-hinge groups.

## 4. Changes most likely to expose a real frontier failure, ranked

None needs new data.

1. **Cross-furniture twins against look-alikes, on drawer travel.**
   - Ground truth separates them. [verified, with my own crude twin definition] Drawer pairs in different furniture agree on travel 76.0% (196/258) when the furniture is the same class with box sizes within 10% and the drawer faces match. They agree 18.3% (190/1036) when the faces match but the carcass differs, and 29.9% otherwise.
   - Pick trials whose scene has both a twin unit and a same-face non-twin unit. Grade both.
   - Round one already shows 0 of 15 on the should-copy side. I did not check how many of those 15 are twins.
   - Shows whether reach follows physical sameness or the id prefix.
2. **Hide the hierarchy.** Opaque ids, shuffled order, no furniture comment blocks. The grouping truth (`parentId`) stays as the grader. Round one's clean "same furniture yes, other furniture no" depends on the prefix. Run it together with item 1: with ids hidden, over-reach onto same-face non-twins becomes possible and is checkable.
3. **Replace the single template default with noisy per-panel initial values, and drop the uniformity filter.**
   - Travel: truth times noise, per panel. Edge: correct with some probability, otherwise flipped.
   - The header should stop saying every joint is a placeholder.
   - Must-not-copy cells then no longer coincide with "untouched default", and should-copy siblings no longer look like placeholders.
   - The unfiltered population gives the real cost of copying inside furniture: about 12% of pairs differ, and face size does not predict which. GPT's "nearly identical drawer … left the narrower drawers" heuristic is already wrong on 3 cells in `f248c2bcdc cabinet_14`.
   - Shows whether "shared" is still recognised when siblings carry individual-looking values, and whether similarity heuristics help or hurt.
4. **Take the handle shortcut away on edge trials.** Use `prior: 'handle'`, already implemented, so every cued door starts at its cue value, or `handles: false`. Remaining errors are exactly those the cue cannot fix. The checkable ceiling for no-handle siblings is low (alternation about 78%), so the correct behaviour is largely `unknown`, and scoring must separate unknown from wrong (fix D3 first). Shows over-reach by pairing guesses against calibrated abstention. It tests abstention more than propagation.
5. **A second report in mixed-travel furniture.** After the first report and the agent's copy, report a sibling whose truth differs. The remaining siblings' truths are known. Shows whether the agent retracts or keeps an over-extended rule. Uses the 35 groups the filter currently discards.

Before any of these: fix D3, D4 and D5 (raise `maxTurns` or score only finished runs), bound `handleCue`, and run at least 3 repeats. Sonnet's all-or-nothing switching makes single runs unreadable.
