// tests.mjs — 流跑完以后用的常识检查。在看到任何规则之前写好，之后不改。
// 每条是从初始世界出发的一串动作，加一个只用 in / on 和「变没变」表达的断言（字段名是模型自己起的，这里不能引用）。
// s[i] 是做完前 i 个动作后的世界。
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const changed = (a, b) => Object.keys(a).filter(id => !eq(a[id], b[id]));
const A = (verb, ...args) => ({ verb, args });

export const TESTS = [
  { name: 'open_close_fridge_roundtrip', actions: [A('open', 'fridge'), A('close', 'fridge')], check: s => eq(s[0], s[2]) && !eq(s[0], s[1]) },
  { name: 'lamp_on_changes_only_lamp', actions: [A('turn_on', 'lamp')], check: s => eq(changed(s[0], s[1]), ['lamp']) },
  { name: 'lamp_on_twice_idempotent', actions: [A('turn_on', 'lamp'), A('turn_on', 'lamp')], check: s => eq(s[1], s[2]) },
  { name: 'lamp_on_off_roundtrip', actions: [A('turn_on', 'lamp'), A('turn_off', 'lamp')], check: s => eq(s[0], s[2]) },
  { name: 'take_book_goes_to_hand', actions: [A('take', 'book')], check: s => s[1].book.in === 'hand' && s[1].book.on == null },
  { name: 'take_then_put_on_counter', actions: [A('take', 'book'), A('put_on', 'book', 'counter')], check: s => s[2].book.on === 'counter' && s[2].book.in == null },
  { name: 'fridge_into_mug_impossible', actions: [A('put_in', 'fridge', 'mug_2')], check: s => eq(s[0], s[1]) },
  { name: 'sponge_cannot_cut_bread', actions: [A('cut_with', 'bread', 'sponge')], check: s => eq(s[0].bread, s[1].bread) },
  { name: 'knife_cuts_bread', actions: [A('take', 'knife'), A('cut_with', 'bread', 'knife')], check: s => !eq(s[1].bread, s[2].bread) },
  { name: 'lighter_lights_candle', actions: [A('open', 'drawer'), A('take', 'lighter'), A('light_with', 'candle', 'lighter')], check: s => !eq(s[2].candle, s[3].candle) },
  { name: 'sponge_cannot_light_candle', actions: [A('light_with', 'candle', 'sponge')], check: s => eq(s[0].candle, s[1].candle) },
  { name: 'pour_empty_mug_changes_nothing', actions: [A('pour_into', 'mug_2', 'glass')], check: s => eq(s[0], s[1]) },
  { name: 'faucet_off_fills_nothing', actions: [A('take', 'mug_2'), A('hold_under', 'mug_2', 'faucet')], check: s => eq(s[1], s[2]) },
  { name: 'faucet_on_fills_mug', actions: [A('take', 'mug_2'), A('turn_on', 'faucet'), A('hold_under', 'mug_2', 'faucet')], check: s => !eq(s[2].mug_2, s[3].mug_2) },
  { name: 'pour_full_mug_into_glass', actions: [A('take', 'mug_2'), A('turn_on', 'faucet'), A('hold_under', 'mug_2', 'faucet'), A('pour_into', 'mug_2', 'glass')],
    check: s => !eq(s[3].mug_2, s[4].mug_2) && !eq(s[3].glass, s[4].glass) },
  { name: 'dropped_glass_leaves_hand', actions: [A('take', 'glass'), A('drop', 'glass')], check: s => s[2].glass.in !== 'hand' && !eq(s[1].glass, s[2].glass) },
  { name: 'open_drawer_changes_only_drawer', actions: [A('open', 'drawer')], check: s => eq(changed(s[0], s[1]), ['drawer']) },
];
