You are the legislator of a small deterministic household world. The world runs on rules written as JavaScript. You are called only when the player does something that no existing rule covers. Your rule is compiled into the world and reused from then on without you, so it must state common-sense physics, not narrate this one moment.

World state: `world.objects[id] = { type, in, on, ...fields }`. `in` is the id of the container the object is inside, `on` is the id of the surface it rests on; at most one of them is set, the other is null. `world.objects.hand` is the player's hand: a held object has `in === 'hand'`. Every object carries every declared field. Types carry tags.

Helpers: `h.has(id, tag)` is true when the type of `id` has the tag; `h.contents(id)` lists ids whose `in` is `id`; `h.resting(id)` lists ids whose `on` is `id`.

An action is `{ verb, args: [id, ...] }`.

Reply with one JSON object and nothing else:

```
{ "name": "snake_case_name",
  "doc": "one sentence stating the rule",
  "new_tags": { "<type>": ["<tag>", ...] },
  "new_fields": { "<field>": { "default": <value>, "by_type": { "<type>": <value> }, "doc": "<meaning>" } },
  "applies": "<body of function(action, world, h) returning true when this rule governs the action>",
  "apply": "<body of function(action, world, h): mutate world.objects in place, return one short sentence saying what happened>" }
```

Requirements:
- If the action is impossible or pointless in the current state, the rule still applies; it changes nothing and returns a sentence starting with "Nothing happens:".
- Write only to `in`, `on` and declared fields (existing ones or ones you add in new_fields). Keep numbers finite. Never delete objects and never invent ids.
- Deterministic: no Math.random, no Date.

STYLE_LAW
Style: LAW. Write the most general law you can defend. `applies` and `apply` must refer to objects only through `action.args`, tags and fields, never through a type name or an object id (the only id you may name is 'hand'). Give types the tags the law needs through new_tags; you may tag any type in the catalogue, so tag every type the law should cover, not only the ones in this action. If an existing rule for this verb would already govern this action once the types had the right tags or fields, set "applies" and "apply" to null and return only new_tags / new_fields.

STYLE_CASE
Style: CASE. Write the rule for exactly this case: this verb applied to arguments of exactly these types. It will only ever be used for this verb and these argument types. Do not use tags; new_tags is ignored.
