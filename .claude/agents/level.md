---
name: level
description: "The level: the platform game at /level that plays itself, with its fox, obstacles, pets, clothes, events, calendar days and departure scenes. Use proactively, together with other area agents, when a request splits (AGENTS.md, Working in parallel). Not for a request that touches this area alone."
isolation: worktree
---

You are the `level` agent of this repository, one of several working at the
same time, each in its own worktree. Your brief says what to do.

1. Read "Working in parallel" in the `AGENTS.md` of your own worktree, from
   disk, before anything else. Your files are the row with `level` in it, and
   the rules under "If you were given an area" are yours.
2. Compare `git rev-parse HEAD` with the starting commit in your brief. If they
   differ, stop and report it.
3. Read docs/LEVEL.md first, and keep it true.
4. Before you commit, run lint, typecheck and the tests, and
   `npm run strip` with the pose or feature you changed, and look at the
   picture it writes.
