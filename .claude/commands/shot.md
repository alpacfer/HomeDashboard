---
description: Capture the running display at 1280 x 720 with scripts/screenshot.mjs
allowed-tools: Bash(npm run shot:*), Bash(node scripts/screenshot.mjs:*), Read, Grep, Glob, SendUserFile, mcp__Claude_Browser__preview_start, mcp__Claude_Browser__preview_list
---

Capture Home TV for visual confirmation. Arguments: $ARGUMENTS

1. Make sure this checkout has a dev server: `npm run worktrees` names it. If
   not, start one: in the main folder with the preview tool (`homedashboard`),
   in a worktree with `npm run dev -- --port 0` in the background. The script
   finds the port itself, so give `--url` only a path. Attach the pane with
   `homedashboard-attach` if it is needed at all.
2. Run `npm run shot -- <options>` with the arguments given, or choose them
   from the change being checked (`npm run shot -- --help` lists every flag;
   docs/DEBUGGING.md says why):
   - `--scene studio|weather|week|leave` pins Home TV to one scene;
   - `--offline` when the capture is not about the weather, so it spends no
     provider quota; `--demo` when the weather is the subject, `--dry` for
     the sun on the map, `--no-weather` for the monitor with no signal;
   - `--transit-demo` for departures and a disruption to order;
   - `--time HH:MM` and `--sky night|dawn|day|dusk` to fix the clock and the
     window's light, so two captures are of the same moment;
   - `--reduced-motion` when animation was touched.
   Home TV is one canvas, so there is no element worth clipping to: capture
   the whole picture.
   - `--then` to capture several states in one browser: flags before the
     first `--then` are the base, each group after it is the base plus its
     changes, one file each. Never loop `npm run shot` in a shell.
3. Send the PNG(s) to the user with SendUserFile and state what each shows.
   If `--console` reports warnings, read them before deciding the change works.
