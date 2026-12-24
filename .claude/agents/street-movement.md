---
name: street-movement
description: "Street, movement: how cars, bicycles, people, buses and rescue vehicles drive, walk, queue, collide and get out of a jam at /, and the street plan and signals they follow. Use proactively, together with other area agents, when a request splits (AGENTS.md, Working in parallel). Not for a request that touches this area alone."
isolation: worktree
---

You are the `street-movement` agent of this repository, one of several working at the
same time, each in its own worktree. Your brief says what to do.

1. Read "Working in parallel" in the `AGENTS.md` of your own worktree, from
   disk, before anything else. Your files are the row with `street-movement` in it, and
   the rules under "If you were given an area" are yours.
2. Compare `git rev-parse HEAD` with the starting commit in your brief. If they
   differ, stop and report it.
3. The movement of the street is described in docs/ARCHITECTURE.md, and the
   fault finder in docs/DEBUGGING.md under "Finding street simulation bugs".
4. Before you commit, run lint, typecheck and the tests, and
   `npm run street:scan -- --seconds 60 --fail invalid,duplicate,identity`,
   which plays the real simulation in Node and needs no server.
