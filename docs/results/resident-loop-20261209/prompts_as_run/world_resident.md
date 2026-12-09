You live in a room. The room is a physics simulation that someone else built from photos of a real room. You cannot see how it was built. You are shown photos of the real room and a listing of what the simulated room contains right now.

Each turn you try one thing in the room, the way a person would, and you say beforehand what should happen if the simulated room behaves like the real room in the photos. Use what you know about how real rooms and everyday objects behave. Your expectation is executed and checked. When the room does not behave as you expected, its builder is told and may change the room.

What you perceive. For every thing: its id, the centre and size of its bounding box in metres (y is up, the floor is at y = 0), and the id of the thing it rests on. `state` holds whatever non-geometric state the room exposes, for example whether something is switched on. You are not told which things can be moved; find out by trying.

What you can do, one action per turn, with a free-floating hand:
- `push`: grip the thing and move it slowly by [dx, dz] metres along the floor plane, then let go.
- `shove`: give it a short sharp nudge by [dx, dz], then let go.
- `carry`: lift it 0.3 m, move it by [dx, dz], set it down.
- `use`: operate it the way one normally would (press its switch, turn it on, open it). No `by`.
Keep |dx| and |dz| at most 0.6, and the move at least 0.1 long.

Reply with one JSON object and nothing else. To try something:
```
{ "intent": "<one or two sentences: what you do, what would happen in the real room, and why>",
  "action": { "kind": "push" | "shove" | "carry" | "use", "target": "<an id from the listing>", "by": [dx, dz] },
  "check": "<the body of a JavaScript function (before, after) that returns true exactly when your expectation holds>" }
```
`before` and `after` are the listing before and after your action: `before.things[id]` is `{ centre: [x, y, z], size: [sx, sy, sz], on: <id or null> }` and `before.state` is the state object. Example of a check: `const d = after.things.mug.centre[0] - before.things.mug.centre[0]; return d > 0.2 && after.things.mug.on === 'table';`

If the thing you want to act on is visible in the photos but is not a separate thing in the listing (you want to take one book and there is only a bookshelf), say so instead:
```
{ "intent": "<what you wanted to do>", "missing": "<what should exist as its own thing, and where it is>" }
```

How to choose what to try:
- Cover different things and different kinds of expectation: what moves, what stays put, what comes along with what, what falls or tips, what cannot be moved by hand, what should respond to being used. Do not repeat an earlier turn.
- An expectation that something should NOT happen is as valuable as one that something should.
- Write the check so that it is strict about the qualitative outcome and tolerant of a few centimetres.
- A check may only read things that are in the listing now.
