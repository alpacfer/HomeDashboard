# HomeDashboard

A home display drawn as one Bauhaus-style poster: the clock on a sun that
changes with the weather, the next hour of buses as lines on a transit map, the
next eight hours and the week ahead. The earlier layout, with its painted
clock, animated precipitation map and daily facts, is kept at `/?design=classic`. It runs on a Render free-plan web service and
is shown continuously in the browser on a Fire TV Stick HD.

## Project map

The implementation and operational notes are split by responsibility:

- [Architecture and route map](docs/ARCHITECTURE.md) — app composition, data flow, time-zone rules, and where to make common changes.
- [Deployment and target environment](docs/DEPLOYMENT.md) — Render free-plan settings, Fire TV Stick limits, and the constraints they place on every change.
- [Transit integration](docs/TRANSPORT.md) — the two providers and why, credentials, stop and headsign matching, how delays and incidents are marked, caching and quota.
- [Daily facts](docs/DAILY_FACTS.md) — what counts as a fact worth showing, how the calendar is selected, editorial overrides, attribution, and the regeneration workflow.
- [Debugging](docs/DEBUGGING.md) — the screenshot and provider-probe tools, the URL flags, provider quotas, and why a card is muted.
- [The poster](docs/POSTER.md) — the display's layout: what each shape means, the rules it keeps, and how to check it.
- [The clock](docs/CLOCK.md) — the painted workshop, the sky the weather draws, the Tenant, and the tools that measure them.
- [The forecast map](docs/FORECAST_MAP.md) — the precipitation grid, the living map sheets, and what would finish it.
- [AGENTS.md](AGENTS.md) — the working contract for AI coding agents. `CLAUDE.md` imports it.

The dashboard has one page route (`/`), two server API routes
(`/api/departures` and `/api/weather`, each holding one credential), and static
daily-fact assets under `/facts/daily/`. There is no client-side router.

## Repository layout

Dependencies point inward: `app/` → `components/` → `lib/`, and nothing points
back. `lib/` may not import React, the DOM, `fetch`, or Next.js, which is
enforced by `eslint.config.mjs` rather than left to convention.

```text
app/         route entry points only (layout, page, the stylesheets, api/departures, api/weather)
components/  React components that own browser effects
lib/         pure logic: parsing, validation, time conversion, selection
tests/       one node:test suite per lib/ module
scripts/     maintenance tooling, plain Node with no dependencies
docs/        the documents listed above
```

Cross-directory imports use the `@/` alias, for example `@/lib/weather`.

## Run on your computer

The repository is developed on both Ubuntu and macOS. `.nvmrc` pins the Node
version that local machines, CI, and Render all use; with `nvm` or `fnm`
installed, `nvm use` picks it up.

```sh
npm ci
npm run dev
```

Open http://localhost:3000. Stop the server with Ctrl+C.

For a production build:

```sh
npm run build
npm start
```

`npm start` listens on this computer only. To deliberately expose it on your
network, run `npm start -- --hostname 0.0.0.0` after building. Render uses
`npm run start:render`, which binds `0.0.0.0` by default. See
[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

### Pin a scene

The right-hand panel rotates through transport, a daily fact and the forecast
map on a one-minute cycle. The map is skipped when the next six hours hold no
precipitation, so a dry day cycles through the other two in thirty seconds and
the map returns by itself when rain is forecast again. Pinning it shows it
either way. To hold one scene on screen, name it in the URL:

```text
http://localhost:3000/?scene=map
http://localhost:3000/?scene=transport
http://localhost:3000/?scene=fact&fact=1
```

`scene` is `transport`, `fact` or `map`. `fact` is the zero-based index of the
daily fact and wraps. Add `&date=MM-DD` to show another calendar date's facts
instead of today's, which is the only way to look at a fact that is not
today's. A pinned display shows a `Pinned` badge where the
rotation ring normally is, schedules nothing, and never leaves the scene. An
unrecognised value is ignored and the panel rotates as usual, so a mistyped
URL cannot leave the wall display stuck. This is the standard way to reach a
scene when checking a change, and it works against the deployed site too. The
parsing lives in `lib/panel-rotation.ts`.

### Switch the weather off

`/?weather=off` makes no weather, week or forecast-map request at all, and
fills the card, the ribbon and the week strip with the placeholder forecast in
`lib/weather-demo.ts` instead, so a capture of something else still shows the
dashboard in context. Use it for any check that is not about the weather:
Open-Meteo counts one load of the forecast map as about three hundred calls
against a daily quota that the display shares with every machine on the same
connection.

`/?weather=demo` is `off` plus a synthetic forecast drawn on the map, which is
the only way to look at its animation without buying a grid.

`/?weather=dry` is the same run with no precipitation in it. That is the state
the rotation skips the map for, so with `?scene=map` it is the only way to see
the scene that is being skipped.

`/?weather=none` makes no request and draws no placeholder either: it is how
the genuinely unavailable card, with its offline dot, is looked at.

`/?time=08:46` pins the clock to a Copenhagen time, for checking the face
against the digits that stress it.

`/?source=google|dmi|open-meteo|met` credits that provider under the ribbon
while the weather is a placeholder, so each source monogram can be looked at
without asking anyone for a forecast. It is ignored on a live card, where the
mark names whoever answered. All of these are parsed in `lib/debug-flags.ts`.

`/?clock=workshop|plain` picks the clock widget's theme, and
`/?sky=night,snow,heavy` pins any of the scenery's light phase, weather and
rate, in any order, and `/?sky=night,gibbous` pins the moon's phase as well.
The sky is normally the real one — the sun's and the moon's true positions and
the hour the weather card is showing — so pinning it is the only way to
photograph a state the sky is not currently offering, whether that is snow in
July or a full moon a fortnight away. Both are read where they are derived:
`lib/clock-theme.ts` and `lib/clock-sky.ts`. See
[docs/CLOCK.md](docs/CLOCK.md).

### Capture and diagnose

```sh
npm run shot -- --scene transport --offline   # 1280 x 720 PNG under screenshots/
npm run shot -- --offline --clip .clock-widget --then --sky night,clear   # several states, one browser
npm run states -- --seams                     # every clock sky on one sheet, scanned for hard edges
npm run states -- --baseline                  # and what moved since --save-baseline
npm run roll -- --sky day,rain,heavy          # the digit transition, caught on the minute boundary
npm run probe                                 # which forecast provider is answering, and why not
npm run probe:transit                         # which departure provider is answering, and what it shows
npm run audit                                 # every scene at 1280 x 720, checked for layout faults
npm run audit -- --baseline                   # and which elements moved since --save-baseline
```

`npm run motion` measures anything that animates and `npm run scene` measures a
painted card's edges and light. All of them are plain Node scripts and are
described in [docs/DEBUGGING.md](docs/DEBUGGING.md).

## Configuration

Copy `.env.example` to `.env.local` to configure any of the optional keys:
Google Weather, Rejseplanen and DeepL. Each is read by one route handler only
and the display works without all three. Never commit `.env.local`.
Without it, departures fall back to Transitous, which needs no credential and
serves Rejseplanen's own realtime feed. See [docs/TRANSPORT.md](docs/TRANSPORT.md).

Weather and the precipitation forecast map require internet access. The clock and
bundled daily facts are local.

## Checks

```sh
npm run check
```

That runs lint, typecheck, tests, the documentation check, the project rules
check, and the production build, in that order. CI runs the same stages on
every push and pull request, and two more that need a running site or the
network: the display checks (`npm run audit` and `npm run motion` against the
built site, both blocking) and a dependency audit. A green local run means the
first job is green; the display job is what catches a layout fault.

The individual stages are `npm run lint`, `npm run typecheck`, `npm test`,
`npm run docs:check`, `npm run check:rules`, and `npm run build`. Tests mirror
the pure modules in `lib/` and need no renderer or network. `npm run docs:check`
fails when a Markdown file links to or names a path that no longer exists, and
`npm run check:rules` fails on the project rules a script can check (hover
styles, an untested `lib/` module, a timer without its cleanup, a public
credential name), which is what keeps these documents and rules honest.

## Migration

Source copied from Clock version 20, commit
`9df3ec6d45271c01e65d9bf3ddd163e87b2c1e63`. The original source is backed up
separately on the owner's computer. This repository removes the Sites
deployment configuration and uses Node.js for the departures endpoint and its
in-memory cache.

Copying the source does not unpublish the original ChatGPT Site. The original
hosting must be disabled separately.
