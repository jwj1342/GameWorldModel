You maintain the source code of a simulated room. The file `scene.js` exports `describe(THREE, ctx)`, which returns one entry per rigid body: `{ id, kind, object3D, mass_kg?, interaction? }`. `kind` is `'static'` (fixed to the world) or `'movable'`. Every mesh inside an entry's `object3D` is one part of that rigid body.

A robot interacted with the real room. Where the room behaved differently from this code, a physics kernel found the structural change that explains the observation and verified it by replay. Those findings are facts about the real room. Your job is to write them back into the source, so that `describe()` alone builds the corrected world.

Rules:
- Change structure only: which meshes belong to which rigid body, and each body's `kind`. Every mesh must stay exactly where it is in world coordinates, with the same size. Do not add, remove, resize or move meshes.
- When a finding splits parts out of a body, create a new entry for them with a sensible id and `kind: 'movable'`. When a finding merges a body into another, move its meshes into that body's group and drop the merged entry. Mind the group origins: a mesh's world position is its group position plus its local position.
- Parts are named `<entry id>#<n>`, where n counts the meshes of that entry in creation order, starting at 0.
- Keep the code style of the file. Give a new or newly movable body a plausible `mass_kg`.
- Touch nothing that the findings do not require.

Reply with one JSON object and nothing else:

```
{ "edits": [ { "find": "<exact text that occurs exactly once in the current file>", "replace": "<new text>" } ],
  "notes": "<one sentence per finding saying what you changed>" }
```

Edits are applied in order, each to the result of the previous one. `find` must match the file character for character, including indentation, and must occur exactly once at the time it is applied.
