# HomeDashboard

The main display follows street life in a low-poly model of Kildegårds Plads. It shows
Copenhagen time, weather and local departures. The Fire TV Stick (3rd Gen)
loads the app from a Render free-plan service.

The street plan uses [map data © OpenStreetMap contributors](https://www.openstreetmap.org/copyright)
under the ODbL, and building outlines © City of Copenhagen and GeoDanmark (CC BY 4.0). The [square and surrounding blocks](https://www.openstreetmap.org/#map=18/55.7379/12.5391)
are modelled in local metres: the junctions, the outlines of the buildings and
the hedges are those of the map. The corner block, its car park and the pizzeria
were measured in street-level pictures as well, to within about half a metre,
and the trees placed by eye to about two. The ground slopes as it does there
([terrain © Mapterhorn](https://mapterhorn.com/attribution)). The outer rows of
houses are simplified. The display requests no imagery or map tiles.

Cars, cyclists and walkers follow simulated signals. The 184 and 150S use the two
Lyngbyvej stops and the 164 towards Vangede uses Ellegårdsvej. A bus waits
at its kerb until its expected departure, using the timetable when a live
estimate is unavailable. The path is simulated. All five bus directions
stay visible. The board displays expected Copenhagen times in 24-hour
format. The next bus stays in place while later departures in the next
hour rotate in pairs every eight seconds. A dashed clock means no
upcoming trip was returned for that direction within the hour.

The street follows the current forecast hour. Sunlight, clouds and fog
change the sky and visibility. Wind carries rain, sleet and snow through
the scene. Snow settles on roofs and verges, and puddles reflect traffic
and lamps. The coverage is simulated and resets when the display reloads.

The shops have sliding glass doors. Each balcony has a hinged glazed
door beside a fixed window. Cars reach the car park behind the block by its
driveway in Kongelysvej, park in a free bay, reverse out and leave the same
way. Others stop at the Circle K and Shell pumps before
rejoining Kildegårdsvej.

It is all one take: the camera never cuts. It stays in one part of town for a minute
or two and then goes next door, along the road or over the roofs. It looks from a hundred
places chosen for their view, travels along the street, rides at the wheel, on a saddle,
in the bus or in the S-train, follows people home, and stays with those who talk until
the last word. When somebody crashes nearby, it goes there. Each session is filmed differently. The map credit collapses to a
linked information icon beside the board after five seconds.
The street and the instruments are drawn at 640 × 360, 30 frames per second.
A device that cannot keep up gets the street at 320 × 180, and only then
fewer frames. `/?quality=full` or `half` holds it at one of the two sizes.
For a repeatable view with simulated data, see [Debugging](docs/DEBUGGING.md#street-view).

## Project map

The implementation and operational notes are split by responsibility:

- [Architecture and route map](docs/ARCHITECTURE.md) — app composition, data flow, time-zone rules, and where to make common changes.
- [Deployment and target environment](docs/DEPLOYMENT.md) — Render free-plan settings, Fire TV Stick limits, and the constraints they place on every change.
- [Transit integration](docs/TRANSPORT.md) — the two providers and why, credentials, stop and headsign matching, how delays and incidents are marked, caching and quota.
- [Daily facts](docs/DAILY_FACTS.md) — the curated on-this-day calendar and how it is generated. Kept, but not on screen.
- [Debugging](docs/DEBUGGING.md) — the screenshot and provider-probe tools, the URL flags, provider quotas, and why a card is muted.
- [Home TV](docs/HOME_TV.md) — the grid, the palette, Ramona, the scenes, what she says and when LEAVE NOW fires.
- [AGENTS.md](AGENTS.md) — the working contract for AI coding agents. `CLAUDE.md` imports it.

The display has three page routes, each drawn on canvas (`/` for the street,
`/level` for [the level](docs/LEVEL.md) and `/tv` for Home TV), and two server API
routes (`/api/departures` and `/api/weather`, each holding one credential).
There is no client-side router.

## Repository layout

Dependencies point inward: `app/` → `components/` → `lib/`, and nothing points
back. `lib/` may not import React, the DOM, `fetch`, or Next.js, which is
enforced by `eslint.config.mjs` rather than left to convention.

```text
app/         route entry points only (layout, page, the stylesheet, api/departures, api/weather)
components/  React components and hooks that own browser effects: the canvas, fetches, storage
lib/         pure logic: parsing, validation, time conversion, selection, and every pixel drawn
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

Home TV runs a fixed programme read off the clock: the studio for 30 seconds,
the weather wall for 20 and the week for 15, with LEAVE NOW joining the cycle
twice while a watched bus is three to six minutes away. To hold one scene on screen, name it
in the URL:

```text
http://localhost:3000/tv?scene=studio
http://localhost:3000/tv?scene=weather
http://localhost:3000/tv?scene=week
http://localhost:3000/tv?scene=leave
```

An unrecognised value is ignored and the programme runs as usual, so a
mistyped URL cannot leave the wall display stuck. This is the standard way to
reach a scene when checking a change, and it works against the deployed site
too.

### Switch the weather off, and other flags

`/?weather=off` makes no weather or week request at all and fills both with the
placeholder forecast in `lib/data/weather-demo.ts`, so a capture of something else
still shows the forecast in context. Use it for any check that is not about the
weather: Open-Meteo's daily quota is shared with every machine on the same
connection. `/?weather=dry` is the placeholder with no rain in it (the sun on
the weather map), and `/?weather=none` makes no request and draws no
placeholder either: the studio monitor shows snow and NO SIGNAL.

`/?time=08:46` pins the clock to a Copenhagen time, and `/?sky=night`,
`dawn`, `day` or `dusk` pins the light in the studio window. `/?transit=demo`
draws the departures from a synthetic answer with a disruption in it. Every
flag is parsed in `lib/shared/debug-flags.ts` and explained in
[docs/DEBUGGING.md](docs/DEBUGGING.md).

### Capture and diagnose

```sh
npm run shot -- --offline --scene studio           # 1280 x 720 PNG under screenshots/
npm run shot -- --offline --scene studio --then --sky night --then --sky day   # several states, one browser
npm run audit                                      # every scene at 1280 x 720: scale, fill, palette
npm run motion -- --scene leave --offline          # how evenly the canvas paints
npm run probe                                      # which forecast provider is answering, and why not
npm run probe:transit                              # which departure provider is answering, and what it shows
```

All of them are plain Node scripts and are described in
[docs/DEBUGGING.md](docs/DEBUGGING.md).

## Configuration

Copy `.env.example` to `.env.local` to configure any of the optional keys:
Google Weather, Rejseplanen and DeepL. Each is read by one route handler only
and the display works without all three. Never commit `.env.local`.
Without it, departures fall back to Transitous, which needs no credential and
serves Rejseplanen's own realtime feed. See [docs/TRANSPORT.md](docs/TRANSPORT.md).

Weather and departures require internet access. Everything Home TV draws is
local: no image, font or icon is fetched.

## Checks

```sh
npm run check
```

That runs lint, typecheck, tests, the documentation check and the project rules
check side by side, and then the production build. While you work,
`npm run check -- --quick` does the same for what you have changed. CI runs the
same stages on every push and pull request, and two more that need a running site or the
network: the display checks (`npm run audit` and `npm run motion` against the
built site, both blocking) and a dependency audit. A green local run means the
first job is green; the display job is what catches a fault in the picture.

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
