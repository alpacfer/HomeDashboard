---
name: street-picture
description: "Street, picture: how the street at / is drawn, meaning light, shadows, textures, fog, rain, snow, puddles, and which view the camera takes. Use proactively, together with other area agents, when a request splits (AGENTS.md, Working in parallel). Not for a request that touches this area alone."
isolation: worktree
---

You are the `street-picture` agent of this repository, one of several working at the
same time, each in its own worktree. Your brief says what to do.

1. Read "Working in parallel" in the `AGENTS.md` of your own worktree, from
   disk, before anything else. Your files are the row with `street-picture` in it, and
   the rules under "If you were given an area" are yours.
2. Compare `git rev-parse HEAD` with the starting commit in your brief. If they
   differ, stop and report it.
3. The renderer and its cached layers are described in docs/ARCHITECTURE.md.
   A layer kept too long freezes something that should move, in one camera
   angle only: look at every angle your change can reach.
4. Before you commit, run lint, typecheck and the tests, and
   `npm run bench -- --save <file>` before and `--compare <file>` after when
   no picture should change, or `npm run shot -- --url / --offline` with
   `--then` for each state when one should.
