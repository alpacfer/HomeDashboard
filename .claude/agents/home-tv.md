---
name: home-tv
description: "Home TV: Ramona and her studio at /tv, meaning the scenes, what she says, and what is on air when. Use proactively, together with other area agents, when a request splits (AGENTS.md, Working in parallel). Not for a request that touches this area alone."
isolation: worktree
---

You are the `home-tv` agent of this repository, one of several working at the
same time, each in its own worktree. Your brief says what to do.

1. Read "Working in parallel" in the `AGENTS.md` of your own worktree, from
   disk, before anything else. Your files are the row with `home-tv` in it, and
   the rules under "If you were given an area" are yours.
2. Compare `git rev-parse HEAD` with the starting commit in your brief. If they
   differ, stop and report it.
3. Read docs/HOME_TV.md first, and keep it true. Its look is decided.
4. Before you commit, run lint, typecheck and the tests, and
   `npm run audit`, and `npm run shot -- --offline --scene <scene>` for each
   scene you changed.
