---
name: "source-command-split"
description: "Share a request out among parallel area agents, then join and check their work. Use it unasked, before the first edit, whenever a request has independent parts in two or more areas of the ownership table in AGENTS.md."
---

# source-command-split

Use this skill when the user asks to run the migrated source command `split`.

## Command Template

You are the lead. The rule for when to split, the areas and what every agent
must do are in `AGENTS.md`, "Working in parallel". Request: $ARGUMENTS (empty:
the one you are working on)

**Before**

1. Read enough code to name, for each part, its area, its files and how it will
   be checked. If one area is left, or one part needs another's result, do the
   work alone.
2. On `main`, make a branch first. Commit what the parts build on: agents start
   from your `HEAD` and see nothing uncommitted. Note the commit.
3. A shared file has one writer. Change it yourself now and commit, or give it
   to one agent by name in its brief.
4. `npm run worktrees`. Leave out files another session has uncommitted or
   unmerged work in, and say so.
5. For a change in speed, save the old numbers now, with nothing else running.

**The briefs.** One area agent for each part, at most the number `AGENTS.md`
allows, all launched in one message. Each brief holds:

- Goal: what Alejandro asked for in this part, in their words, and why.
- Starting commit.
- Files: the area's row, and any shared file this agent alone may write.
- What others are doing at the same time, in a line each.
- Done: what can be seen or measured when it works, and what must stay the same.
- Checks to run.
- Report: as `AGENTS.md` lists it.

If the area agents are not on offer (the desktop app reads them from the main
folder, which may be on an older commit), use `general-purpose` with
`isolation: "worktree"`, and open the brief with "You are the `<area>` agent:
read `.claude/agents/<area>.md` in your worktree and follow it". No hook knows
its area then, so step 3 below is what catches a stray file.

An agent that cannot have a worktree of its own (Codex has none for its
subagents) is not launched. Do the parts one after another instead.

**While they work**, write in none of their files and measure nothing.

**After**

1. Read every diff in full, `git diff <start>...<branch>`, and not only the
   report. Look for what the report leaves out: something that stopped moving, a
   test that went away, a cache with one more thing it depends on. An agent once
   froze the handlebars in the view from the bicycle with every test green.
2. Merge the branches into yours, one at a time. Never push.
3. `npm run agents:merged -- <start> <branch> <branch>`: files with two writers,
   branches outside their area, and tests a merge lost or brought back.
4. Make the changes the reports asked for in files nobody owned.
5. `npm run check` once, in the joined tree. If no picture was meant to change,
   `npm run same -- --save` at the start and `--compare` now. Then `/deliver` for
   what is on screen.
6. With every agent finished, measure speed yourself, old and new side by side.
7. Remove only your own agents' worktrees, `git worktree remove <path>`, once
   merged. Tell Alejandro who did what, what you changed after reading it, and
   what was not checked.
