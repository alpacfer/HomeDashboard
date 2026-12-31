# AGENTS.md

Instructions for AI coding agents working in this repository. Human-facing
documentation lives in [README.md](README.md) and [docs/](docs/).

## What this is

A Next.js wall display with three pages, each one canvas. They share the data
hooks and the pixel layer, and nothing else:

| Page | Shows | Code |
| --- | --- | --- |
| `/` | **The street: what the TV shows.** Kildegårds Plads in 3D, drawn by the graphics chip at 1280 x 720 with smooth edges, 30 frames a second and never under, 60 where the chip has time for it. Without WebGL 2, and with reduced motion, the processor draws it at 640 x 360 | `lib/street/`, `components/street-dashboard.tsx` |
| `/level` | A platform game that plays itself | `lib/level/`, `components/level-game.tsx` |
| `/tv` | Home TV: Ramona, a small EarthBound-style anchor, 160 x 90, eight frames a second | `lib/tv/`, `components/home-tv.tsx` |

It is deployed to a **Render free-plan web service** and shown in the **Silk
browser on a Fire TV Stick (3rd Gen)**, running 24/7 without a reload.

Both ends are resource-constrained, and that decides most design questions.
**Read [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) before adding a dependency, an
animation, a polling loop, or any server-side work.** The short version:

- Client JavaScript is the scarce resource. No client dependency beyond React
  and Next.js: no UI framework, no runtime CSS-in-JS, no state library, no
  date library, no icon set, no map library.
- Every timer and listener must be torn down in effect cleanup. A leak
  invisible in a five-minute dev session kills the display overnight.
- No `:hover`, tooltips, or focus-only affordances. There is no pointer.
- The server does almost nothing on purpose. Do not move browser fetches to it.

Home TV's look is decided, and it is easy to drift from: **chunky pixels with care
in them, small cute characters, and text that reads from the sofa.** A 160 x 90
grid at eight times, a palette of shaded ramps, one outline, dots for eyes;
detail comes from shading, highlights and props, never from smaller pixels.
Words are set in the 5 x 7 font. On-screen text is English.

Where to read before changing something:

| If you are changing | Read first |
| --- | --- |
| Anything on screen, a timer, a fetch, a dependency | [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) |
| What Home TV draws, says or puts on air | [docs/HOME_TV.md](docs/HOME_TV.md) |
| Where a piece of code belongs, or the data flow | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| Departures, stop names, headsigns, disruptions | [docs/TRANSPORT.md](docs/TRANSPORT.md) |
| The daily facts (kept, not on screen) | [docs/DAILY_FACTS.md](docs/DAILY_FACTS.md) |
| The level at `/level`: what it shows, how it is generated | [docs/LEVEL.md](docs/LEVEL.md) |
| What people in the street think and say, and their bubbles | [docs/TALK.md](docs/TALK.md) |
| The way to the Lidl: map data, tiles, heights | [docs/TOWN.md](docs/TOWN.md) |
| The S-train and Vangede station | [docs/RAILWAY.md](docs/RAILWAY.md) |
| How to see, measure or diagnose any of it | [docs/DEBUGGING.md](docs/DEBUGGING.md) |

`npm run shot`, `audit` and `motion` open `/tv` unless given `--url`; for the
street pass `--url /`. Where the rest of this file says "the display" about a
scene or Ramona, it was written about Home TV.

## Working in parallel

**Before the first edit, decide whether the request splits, and say which in one
line.** Alejandro asked for this once, for every request: do not ask whether to
split, and do not wait to be told.

- **`Split: <areas>`** when it has parts in two or more areas of the table and
  each can be finished and checked without the others. Follow `/split`
  (`.claude/commands/split.md`): one area agent each, launched together, at most
  four.
- **`Alone: <why>`** for everything else: one area, one file, a small fix in
  each of several, a rename across all of them, parts that wait for each other's
  result, work mostly in shared files. A brief, a worktree and a review cost
  more than a small change does.

If the parts need the same shared file changed first, do that alone, commit it,
and split the rest. Reading is not writing: `Explore` agents need no area.

| Area | Agent | Files |
| --- | --- | --- |
| Street: movement | `street-movement` | `lib/street/physics.ts`, `lib/street/agents.ts`, `lib/street/traffic.ts`, `lib/street/services.ts`, `lib/street/events.ts`, `lib/street/chassis.ts`, `lib/street/plan.ts`, `lib/street/platform.ts`, `lib/street/pizza.ts`, `lib/street/people.ts`, `lib/street/who.ts`, `lib/street/trains.ts` |
| Street: picture | `street-picture` | `lib/street/render.ts`, `lib/street/weather.ts`, `lib/street/camera.ts`, `lib/street/gpu.ts`, `components/street-gpu.ts`, `components/street-gpu.worker.ts`, `components/street-supply.worker.ts` |
| Street: page, instruments, pacing | `street-page` | `lib/street/street.ts`, `lib/street/talk.ts`, `lib/street/film.ts`, `lib/street/pace.ts`, `lib/street/reel.ts`, `lib/street/perf.ts`, `components/street-dashboard.tsx`, `components/street-crew.ts`, `components/street-plates.worker.ts`, `components/street-screen.ts`, `components/street-screen.worker.ts`, `components/street-show.ts`, `components/street-perf.ts`, `components/street-played.ts`, `components/street-drawn.ts`, `components/street-inputs.ts`, `app/page.tsx` |
| The level | `level` | `lib/level/`, `components/level-game.tsx`, `app/level/`, `docs/LEVEL.md` |
| Home TV | `home-tv` | `lib/tv/`, `components/home-tv.tsx`, `app/tv/`, `docs/HOME_TV.md` |
| Data | `data` | `lib/data/`, `app/api/`, `components/use-departures.ts`, `components/use-forecast.ts`, `components/use-week.ts`, `components/use-provider-chain.ts`, `components/open-meteo-lockout.ts`, `components/refresh-triggers.ts`, `components/device-storage.ts`, `tests/compact-transit.test.mjs`, `docs/TRANSPORT.md`, `docs/DAILY_FACTS.md` |
| Shared: the lead's, or one agent's when its brief says so | none | `lib/shared/`, `lib/street/model.ts`, `lib/street/land.ts`, `lib/street/town.ts`, `components/keep-awake.tsx`, `components/use-reduced-motion.ts`, `app/layout.tsx`, `app/globals.css`, `scripts/`, `tests/browser-tools.test.mjs`, `tests/engine-tools.test.mjs`, `tests/street-tools.test.mjs`, `tests/fixtures/`, `tests/helpers/`, and everything the table does not name |

A module stands for its parts too: `lib/street/render.ts` is also everything in a
folder `render/` beside it. A test belongs with the module it is named after.
Only a new module at the top of `lib/street/` or `components/` needs a row, in the
same change; `npm run check:rules` fails until it has one.

**If you were given an area:**

- **Read this section again from the `AGENTS.md` of your own worktree.** The copy
  you were handed is the lead's, and may be older.
- **Write only your row's files**, and a shared file only if your brief gives it
  to you. The guard hooks refuse another area's. When one of those has to change,
  leave it and put the change in your report, as a patch if you can.
- **Tests go in your own modules' files**, never in another area's, and none is
  deleted without the report saying so.
- **Speeds measured while others work mean nothing.** Say what should be faster;
  the lead measures alone at the end.
- **Finish with a commit on your own branch**, and report the commit, everything
  that now looks or moves differently (above all what stopped), what you ran
  with its result, what other files need, and what you did not check.

**In any worktree:**

- A new one is cut from local `HEAD` (`worktree.baseRef` in
  `.claude/settings.json`), so it holds nothing that is uncommitted.
- Nothing to install. Lint, typecheck and tests work at once; `npm run dev` and
  `npm run build` first clone `node_modules` from the main folder
  (`scripts/ensure-deps.mjs`), in seconds.
- Your own server: `npm run dev -- --port 0` in the background, stopped when
  done. The tools find it by themselves; never pass a port. The preview tool
  serves the main folder, not your worktree.
- `guard-bash.mjs` does not expand variables, so it refuses `rm -r "$DIR/x"` even
  on a temp folder. Write the path out, or use a new folder name each time.
- In the desktop app a worktree session runs the hooks, commands and area agents
  of the main folder. A change to `.claude/` or `scripts/hooks/` works once the
  main folder has it.
- `npm run worktrees` says who is working where, on which port, and which
  worktrees hold nothing `main` lacks.

## Commands

```sh
npm ci            # install; use this, not npm install, unless changing deps
npm run dev       # dev server; port 3000, or `-- --port 0` for any free one in a worktree
npm run check     # lint, typecheck, test, docs and rules side by side, then build. Run before delivering.
npm run check -- --quick               # the same for your uncommitted work alone, without the build
npm test          # every test, the dearest file first; says nothing about what passes
npm test -- --changed                  # only the tests your uncommitted work can reach
npm test -- street-weather lamps       # only the files with this in their name; --times for the dearest
npm run shot -- --offline --scene studio        # screenshot the running display, 1280 x 720, headless Chrome
npm run shot -- --offline --scene studio --then --sky night --then --sky day   # several states, one browser
npm run audit                          # every scene at 1280 x 720: scale, fill, palette, console
npm run motion -- --scene leave --offline        # how evenly the canvas paints
npm run strip -- --pose vault          # the level frame by frame, as one PNG; no browser, no server
npm run same                           # does every page still draw what it did at the last commit? with a picture of what differs
npm run bench -- --against HEAD        # the street's cost a frame, now and at the last commit, side by side
npm run street:profile                 # where a frame's time goes, by function; --lines span for one line by line
npm run street:look -- --at 42 --pixel 312,205   # what is there and which line of code made it; also --who, --ask; no server
npm run street:motion                  # how people and cars move: trembling, sliding, sudden stops; seconds, no server
npm run street:film -- --town --every 3 # what the camera tells in ten minutes: every shot, and pictures of it; no server
npm run street:take                    # is the camera still one take: cuts, knocks, walls gone through, empty pictures, lines not read; no server
npm run street:views -- crossing       # finds places worth looking from, the best on one sheet; --vistas for those there are; no server
npm run street:trips                   # who goes to the Lidl and home again, by what, and where they park; about a minute, no server
npm run street:models -- signals       # the street's models near, far and turned, as one PNG; no server
npm run street:device                  # would a device 10 to 30 times slower keep 30 a second, and how sharp; no server
npm run bench:page                     # the page in a Chrome slowed 20 times; needs a built site
npm run probe                          # ask every forecast provider as the browser would
npm run probe:transit                  # ask every departure provider as the route would
npm run facts:generate                 # rebuild the facts calendar from the local cache, seconds
npm run street:details -- bin bench     # the small things of gardens and pavements, near and plain, on one sheet; no server
npm run town:build                     # the town west of the square from the kept map data, seconds; --draw plan.png
npm run town:homes                     # the houses somebody lives in who comes and goes, off the same map; after town:build
npm run street:above -- "[-90,-125,40,10]" # the street from straight above, to lay beside an aerial picture; no server
npm run town:view -- "[-806,-650,2,-833,-641,3]"   # the town from any place, as one PNG; no server
npm run facts:stats                    # the calendar by the numbers; every figure in DAILY_FACTS.md
npm run worktrees                      # every checkout: branch, server, uncommitted and unmerged work
npm run agents:sync                    # rewrite the Codex copies of .claude/ after editing it
npm run agents:merged -- <start> <branch> <branch>   # after joining agents' branches: two writers, strays, lost tests
npm run agents:rehearse                # example requests and the decision expected; `--run` asks real sessions and costs money
```

## Debugging tools

**Read [docs/DEBUGGING.md](docs/DEBUGGING.md) before investigating anything on
screen.** It explains what each tool is for and why it exists; this is the
index and the two rules that are not negotiable.

| Tool | Reach for it when |
| --- | --- |
| `npm run audit` | **After any change to what is drawn**, before a screenshot. Nine states in ~25 s, as text: a fractional scale, a canvas that does not fill the screen, an unpainted pixel, a colour off the palette, a console error. `node scripts/audit-ui.mjs --json` for the findings as data. Exits 1 on an error. |
| `npm run motion` | **After any change that animates something**, and again with `--reduced-motion`. A screenshot cannot show whether the canvas paints evenly or holds still when asked to. Exits 1 on a fault. |
| `npm run bench` | **After any change to the street meant to make it faster**, with `--against HEAD`: every part of a frame now and at that commit, and the garbage. Nothing to save beforehand. `--only rain` for one sky, `--slow` for the slowest frames. Exits 1 if a single sampled frame differs. |
| `npm run street:profile` | **Before making the street faster**: which functions and lines the time goes to, `--worst 0.05` for the slowest frames alone, `--garbage` for who throws memory away. |
| `npm run street:device` | **After making the street faster, to see whether a viewer gets anything of it.** Pictures a second and the share of the time at 640 x 360, on devices 10 to 30 times slower than this computer; `--against HEAD` for before and after. Plays the page's own pacing in Node. A minute or more: run it alone. |
| `npm run street:look` | **Something on the street looks wrong, or somebody does.** Stops at a second: who is in the picture, what is at a `--pixel` and which line built it, all that is known of `--who`, any `--ask`. About 3 s, no server. |
| `npm run street:take` | **After any change to the camera, or to what stands or drives in its way.** Seven streets of twenty minutes: whether it cut, jerked or went through anything, how often there was nothing to see, and whether every line could be read. About a minute, no server; `--against HEAD` for before and after. Exits 1 on a cut or a wall. |
| `npm run same` | **After moving code about, and after any change that should not be seen.** Plays the three pages in Node and sets them against `HEAD`, or `--against <ref>`: names the first frame that differs, and writes how it was, how it is and which pixels changed to `screenshots/same/`. About 20 s; `--only street` for one page. Exits 1 on a difference. |
| `npm run strip` | **After any change to how the fox moves or how anything in the level is drawn.** Consecutive frames of one move as a PNG, played in Node: `--pose vault`, `--feature wall`, `--sprites`; `--gallery` for every asset stood on flat ground, `--full` for whole frames. Needs no server. |
| `npm run shot` | The picture, once the two above are clean. `--scene` and `--time` to fix the moment; `--then` for several states in one browser (about 5 s each, not 35). |
| `npm run probe` | The studio monitor shows no signal, or its dot is blinking. |
| `npm run probe:transit` | The ticker shows dashes or says the bus times are off the air. |

Two rules:

- **Never spend the display's quota from a development machine.** Open-Meteo
  allows ten thousand calls a day per IP address and the Fire TV shares this
  address; a day of screenshots against the old forecast map once spent the
  whole quota and left the display on a stale forecast. So: `--offline`
  (`?weather=off`) for every capture that is not about the weather, `--demo`
  or `--dry` when it is, and `npm run probe` once, never in a loop. The
  arithmetic is in `lib/data/open-meteo-quota.ts`; a `429` locks Open-Meteo out for
  every hook until the limit it names resets. Google's tier is monthly, so a
  spent one stays spent until the first of the month.
- **Do not screenshot through the browser pane.** Its crop is unsupported, and
  Home TV draws nothing while its page is hidden, so a hidden pane shows a stale
  frame. The dev server must be running for any of these. In the main folder
  start it with the preview tool, never a bare `npm run dev` in Bash; if one is
  already running there, from another session, it serves this working tree, so
  use it (`homedashboard-attach`) and do not stop to ask about the port. In a
  worktree, see "Working in parallel".

Three habits that save the most time with these tools:

- **`npm run <tool> -- --help` prints every flag.** Read that rather than
  slicing `docs/DEBUGGING.md` for a flag name; the doc is for why, the header
  is for what.
- **One command for several states.** `npm run shot -- <base> --then <changes>
  --then <changes>` captures each in the same browser. A shell loop of
  `npm run shot` launches a Chrome per state and has timed out the Bash tool
  four times.
- **A one-off browser measurement imports `scripts/lib/browser.mjs`.** It finds
  Chrome, waits for the server, builds the URL from the same flags and cleans
  up after itself. Never spawn Chrome by hand from a scratch script, and fold
  anything measured twice into `scripts/`.

The URL flags these tools set — `?scene=`, `?weather=off|demo|dry|none`,
`?transit=demo|stale|expired|down`, `?time=`, `?sky=`, `?source=` — are listed
with what each one is for in [docs/DEBUGGING.md](docs/DEBUGGING.md#url-flags).
Weather failures are logged as one `[weather] every provider failed: ...` line
naming each provider and its reason.

`npm start` binds `127.0.0.1` and is local-only. Render uses
`npm run start:render`, which binds `0.0.0.0`.

## Layout

Dependencies point inward: `app/` → `components/` → `lib/`. Nothing points back.

| Directory | Holds |
| --- | --- |
| `app/` | Route entry points and the stylesheet only: `layout.tsx`, `page.tsx`, `globals.css`, Home TV's page `app/tv/page.tsx`, and the two routes `app/api/departures/route.ts` and `app/api/weather/route.ts`. |
| `components/` | React components and hooks that own browser effects: the canvas and its timer, fetches, storage, wake lock. |
| `lib/` | Pure logic, and every pixel the pages draw. One folder a page, `street/`, `level/` and `tv/`, standing on `data/` (providers, forecasts, buses, facts, storage) and `shared/` (pixels, palette, light, clock, debug flags). |
| `tests/` | `node:test` suites, flat, named after what they test: `tests/street-weather.test.mjs`. |
| `scripts/` | Maintenance and debugging tooling, and the Claude Code hooks in `scripts/hooks/`. Plain Node, no dependencies. |

`lib/` may not import React, the DOM, `fetch`, or Next.js. This is enforced by
`eslint.config.mjs`, so lint will tell you before review does. That includes
the drawing: `lib/tv/scenes.ts` paints into a plain typed array, and only
`components/home-tv.tsx` touches the canvas. The programs of the graphics chip are
text in `lib/street/gpu/shaders/`, and only `components/street-gpu/` speaks WebGL.

A page's folder never imports another page's, and `lib/data/` and `lib/shared/`
never import a page. What two pages need moves down to one of those two.

Cross-directory imports use the `@/` alias (`@/lib/data/weather`). Relative
imports are for siblings, and for a module's own folder of parts.

## Files stay small

**No source file is longer than 700 lines, and there are no exceptions.** A file
past that is one nobody reads whole and two agents cannot work in at once. Lint
refuses it as you write, `npm run check:rules` names the files past 600, and
`tests/limits.test.mjs` fails if anything is let off. Aim for 150 to 400.

- **Look for the file that already holds the subject**, then add to it. The
  header of each large module says what is where.
- **No such file? Make one**, named after the subject, with its test. A new
  subject is a new file, not a new section at the bottom of an old one.
- **Near the limit? Split first, in a commit of its own**, then make your
  change. Divide by subject, never by line count: `helpers.ts` and `part-2.ts`
  are the same big file with a door in it.
- **A module that outgrows its file keeps its path as the way in.**
  `lib/street/model.ts` says what is where and re-exports what others use; the
  parts are in `lib/street/model/`. Everyone outside imports the way in, the
  parts import each other, and no part imports the way in.
- **Prove a split changed nothing**: `npm run same`. It plays all three pages and
  sets them against the last commit.
- **No two modules import each other**, however far round. Move what they share
  into a third.

## Rules

**New logic goes in `lib/` with a test unless it genuinely needs the browser.**
That is what keeps the suite fast and renderer-free, and it is why every scene
can be drawn and checked in a test. When you add a component, ask what part of
it is a pure function and move that part out first.

**Validate every external response at the boundary** before it reaches React
state, and add a fixture test for the malformed case. `validWeatherHours`
(`lib/data/weather.ts`), `validTransitData` (`lib/data/transit.ts`) and
`validDailyFacts` (`lib/data/daily-facts.ts`) are the pattern to copy.

**Use `Europe/Copenhagen` in every formatter.** Never rely on the device's time
zone. Dates, hours, departures, and daily-fact keys are Copenhagen-local unless
an API contract explicitly says otherwise.

**Draw with the palette.** Every colour on screen is in `PALETTE` in
`lib/shared/tv-art.ts`, and `npm run audit` fails any other. Nothing antialiases:
shapes, text and sprites land on whole pixels. The street is the exception: light, haze
and smooth edges give it every colour there is, and only what is written over it
keeps to this. Layout that is not the canvas
belongs in `app/globals.css`, not in inline styles.

**Keep secrets server-side.** `REJSEPLANEN_ACCESS_ID` and `DEEPL_API_KEY` are
read only by `app/api/departures/route.ts`, and `GOOGLE_WEATHER_API_KEY` only
by `app/api/weather/route.ts`. Anything prefixed `NEXT_PUBLIC_` ships to the
browser and must never hold a credential. Never commit `.env.local`.

**Scripts stay in Node, not shell.** The repository is worked on from both
Ubuntu and macOS, where `sed`, `date`, and friends differ. Everything in
`scripts/` is Node and stays that way: those are the tools npm runs, on two
operating systems, in CI.

**Every fetch gets its own AbortController and a deadline.** A shared signal
stays aborted once it fires, and a request that never settles leaves a
`pending` flag set for good. Both end all refreshing on a display nobody
reloads. Copy the pattern in `components/use-departures.ts`.

**Anything read back from device storage goes through a validator in `lib/`.**
Storage is an input like a provider: a previous build may have written a
different shape. See `components/device-storage.ts`.

**Never spend the display's quota from a development machine.** The Fire TV and
this machine share one Open-Meteo quota and one Google Cloud project. The
arithmetic and the flags are under "Debugging tools" above.

## Rules that are enforced for you

These run without being asked, so a violation is reported before review:

- `eslint.config.mjs`: no file over 700 lines; `lib/` purity; no page's folder
  imports another's; `components/` never imports `app/`;
  every `Intl.DateTimeFormat` names a `timeZone`; no `toLocale*String`.
- `scripts/check-rules.mjs` (in `npm run check` and CI): no `:hover` or
  `cursor` in the CSS; a tiling layer's travel equals its tile, and no
  keyframe scales a shape negative or under 0.15 unless that frame is also at
  opacity 0 (both for the next stylesheet that animates; Home TV animates in
  its canvas); every `lib/` module has a test; every timer, listener and
  animation frame in a component has its teardown; every fetch has an
  `AbortController` armed on a timer; no `NEXT_PUBLIC_` credential names;
  Render's start script exists; hooks exist; no comment turns off the size or
  import limits; no stylesheet over 700 lines; no two modules import each other;
  the guarded files match the list below; the Codex copies of the agent configuration match `.claude/`; every
  file in `lib/`, `components/`, `app/` and `tests/` has exactly one row in the
  ownership table, every path in it exists, and every area has its agent in
  `.claude/agents/`, in a worktree of its own.
- `.claude/settings.json` hooks: `scripts/hooks/split-reminder.mjs` puts the
  decision to split beside every request; `scripts/hooks/guard-generated.mjs`
  refuses edits to generated files and names the regenerating command, and
  refuses an area agent another area's files, as the next one does in the shell;
  `scripts/hooks/guard-bash.mjs` refuses the shell commands that throw work
  away (a forced push, `git reset --hard`, `git checkout --`, `git restore`,
  `git clean`, `rm -r` outside the temp directory, `screenshots/`, `.next/`
  and `node_modules/`) and any `sed -i`, redirect, `tee`, `cp` or `mv` aimed
  at a generated file; `scripts/hooks/lint-changed.mjs` lints each written
  file and, before a turn
  or a subagent ends, lints and typechecks everything changed, runs the tests when `lib/` or
  `tests/` changed, and runs `check:rules` and `docs:check` whenever anything
  they cover changed — including a stylesheet, which eslint cannot read. A
  failure keeps the turn open with the output shown.

When one of these fires, fix the cause. Do not disable the rule, and do not
work around a hook by editing through Bash, unless Alejandro asked for exactly
that edit.

**Documentation is checked.** `npm run docs:check` fails when a Markdown file
links to or names a path that does not exist. If you move a file, fix the docs
in the same change.

## Do not touch without being asked

- `public/facts/daily/*.json` — 366 dated files and an index, all generated. Change
  `data/daily-fact-overrides.json` and run `npm run facts:generate` instead.
  See [docs/DAILY_FACTS.md](docs/DAILY_FACTS.md).
- `lib/street/town/map.ts` — the houses, hedges, trees and heights between the square
  and the Lidl, written by `npm run town:build`. Change `scripts/build-town.mjs` and what
  is beside it instead. See [docs/TOWN.md](docs/TOWN.md).
- `lib/data/transit.ts` stop names and `lib/data/transitous.ts` headsigns — these match
  a live provider's exact strings and fail closed when wrong. The two providers
  do not use the same destination strings; `docs/TRANSPORT.md` has the table.
- `render.yaml` — must stay in step with the live Render dashboard, which is
  the source of truth. Change the dashboard first.
- `package-lock.json` — written by npm. Change `package.json` and run
  `npm install`.
- `.codex/hooks.json` and `.agents/skills/source-command-*/SKILL.md` — the
  Codex copies of `.claude/settings.json` and `.claude/commands/*.md`, written
  by `npm run agents:sync`. Edit the `.claude/` original and rerun it.

`scripts/hooks/guard-generated.mjs` refuses an edit to each of these and names
the command instead, and `npm run check:rules` keeps its list and this one in
step. The two transit entries are the exception: those files are mostly
ordinary logic, so the hook leaves them alone and this rule is the only thing
guarding the strings.

## Visual confirmation

For every requested change that affects rendered behaviour, run the display
and capture a screenshot of the relevant state before delivering. Show that
screenshot in the final response.

Run `npm run audit` first: it is faster than a capture, it covers every scene
at once, and a screenshot that looks right can still be scaled by a fraction or
carry a colour off the palette. Then take the picture with `npm run shot` (see
Debugging tools above). To reach a scene without waiting for the cycle, pin it
with `--scene studio`, `weather`, `week` or `leave`, fix the moment with
`--time HH:MM` and the window with `--sky`, and pass `--offline` unless the
weather is the subject, or `--demo` when it is. When the change has several
states, capture them in one command with `--then`, one file each. Check the
reduced-motion path (`--reduced-motion`) when animation is touched. **Test at
1280 x 720**, the Fire TV's actual and only supported resolution, which is the
script's default.

For documentation-only, test-only, or backend-only changes with no meaningful
rendered state, say in the final response that no relevant screenshot was
available rather than showing an unrelated screen.

## Delivering

The `/deliver` command walks this list.

1. Implement the change.
2. Run `npm run check`.
3. Capture and show the relevant visual state when the UI changed.
4. Link the changed files and report verification results honestly. If a check
   failed or was skipped, say so.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
