# Deployment and target environment

Two constrained environments bracket this project, and together they decide most
design questions. Read this before adding a dependency, an animation, a polling
loop, or anything that runs on the server.

```text
  Render free-plan web service  ──HTTPS──>  Fire TV Stick (3rd Gen), Silk
  512 MB RAM, shared CPU                    720p output, weak GPU, old Chromium
  sleeps when idle                          runs 24/7, never reloaded by hand
```

## The rules that follow from it

1. **The server does almost nothing.** Two routes run server-side, and each
   only because a credential must not reach the browser: `/api/departures`
   holds `REJSEPLANEN_ACCESS_ID` (and `DEEPL_API_KEY`), and `/api/weather`
   holds `GOOGLE_WEATHER_API_KEY`. Everything else is static or fetched by the
   browser directly. Do not move the forecast fetches to the server to "clean
   things up": that trades free browser requests for paid instance memory. The keyless forecast providers stay in the browser because they send
   `Access-Control-Allow-Origin: *`. The older `dmigw.govcloud.dk` DMI host
   still works but requires a key; switching to it would force a proxy route
   and is not worth it.
2. **Client JavaScript is the scarce resource, not server CPU.** The Fire TV
   Stick decodes and executes every byte on a slow core. The display ships no
   client dependency beyond React and Next.js: Home TV draws its own pixels
   (`lib/shared/pixel.ts`), sets its own bitmap fonts, and loads no web font, icon
   set or map library. Leaflet and `lucide-react` left with the old dashboard
   and should stay gone. No UI framework, no runtime CSS-in-JS, no state
   library, no date library: `Intl` covers this display.
3. **Long-lived means leaks matter.** The display runs for weeks without a
   reload. Every `setInterval`, `setTimeout` and event listener must be torn
   down in its effect cleanup. A leak that is invisible in a
   five-minute dev session will exhaust the stick's memory overnight.
4. **Animation budget is small, and it is one slow core.** The street at `/` is
   drawn by the graphics chip, through WebGL 2 and nothing else: 1280 x 720, four samples a
   pixel, 30 pictures a second, or 60 where the chip has time for them. The page only works out where everybody is, 15 to 30
   times a second (`Moments` in `lib/street/gpu/pacing.ts`), and a worker with the chip
   fills in the pictures between (`lib/street/gpu/timeline.ts`). It begins at 30 and times
   every eighth picture as it plays (`components/street-gpu/gauge.ts`). A chip that is busy for more
   than 72 % of the time it has gets a smaller picture before one is late, in steps of a sixteenth
   of 1280 x 720 down to 640 x 360, and never fewer than 30 a second. The rest is for the browser, which lays
   the picture on the screen with the same chip: when that comes too late the television shows
   pictures unevenly, and the page never hears of it. It goes back up only when the
   larger one would take less than 62 % (`Ladder`, in `lib/street/gpu/pacing.ts`). The map of
   shadows is drawn anew over some six pictures, behind the one in use (`components/street-gpu/maps.ts`). Four things
   cost the stick and not a desktop: every order to draw, some hundredths of a millisecond each, so
   there are at most sixty in a list; every pixel that is painted twice, also by the
   browser, which is why what is written over the street is three narrow canvases and not one over
   all of it (`lib/street/gpu/glass.ts`); corners of what nobody can see
   (`lib/street/gpu/far.ts`, `lib/street/gpu/shower.ts`); and whatever is sent to the chip in
   the middle of a picture. In its programs a loop that is not equally long for every pixel once took
   7 % of a rainy picture. Where there is no WebGL 2, and with reduced motion, the
   processor draws the street at 640 x 360 with up to four workers
   (`components/street-crew.ts`, `components/street-screen.worker.ts`): 33 ms for
   simulation, drawing and hand-over together, or else 320 x 180 and then a lower rate
   (`StreetCadence` in `lib/street/pace.ts`). Measure
   with `npm run bench -- --against HEAD`, `npm run street:device` for what a slower
   device would make of it, and `npm run bench:page` for the whole
   page in a slowed-down Chrome. Garbage counts as work: what a frame throws
   away is collected later, in the middle of another frame. So does anything
   done only now and then: planning, baking and parsing all land inside one
   frame and are seen as a freeze. Home TV at `/tv` paints one 160 x 90 canvas
   eight times a second (`FRAME_MS` in `lib/tv/scenes.ts`). See
   [HOME_TV.md](HOME_TV.md).
5. **Nothing may depend on interaction.** There is no pointer and no keyboard.
   `:hover` states, tooltips, and focus-only affordances are invisible to the
   only user this display has.

## Provider limits

Six external providers stand behind the display. DMI, Open-Meteo and MET Norway
are asked straight from the browser; Google goes through `/api/weather` and
Rejseplanen and Transitous through `/api/departures`, because a key or a
required `User-Agent` cannot travel in a browser request. Each has a limit worth
respecting for a display that runs unattended for weeks. Google's is the only
one that is metered in money rather than in refusals. The one that matters
most is Open-Meteo's, because it is counted **per client IP address**: the Fire
TV, the machines the project is developed on and every screenshot session share
the home connection's quota. See [DEBUGGING.md](DEBUGGING.md) for the day it ran
out and what now prevents that.

| Provider | Documented limit | What the code does about it |
| --- | --- | --- |
| Google Weather API | 10,000 calls a month free against the Weather Usage SKU, then $0.15 per 1,000. Counted per Google Cloud project, not per address. A page is a call: `hours` caps `pageSize` at 24, `days` at 10. | Asked first for the hours and the week through `/api/weather`, which holds `GOOGLE_WEATHER_API_KEY`. One page each, sized so a second page is never needed: about 2,920 calls a month for the hours and 730 for the week, roughly a third of the tier. The route caches each kind for less than the asking hook's refresh interval, so reloads, `npm run audit` and `npm run shot` do not each buy a call. Set a daily cap in the Cloud console: the key cannot be IP-restricted, because Render's free plan has no static outbound address. |
| DMI forecast EDR | 500 requests per 5 seconds, shared across all callers. Over it, `429 Server is busy` rather than a queue. | Asked first every refresh, and skipped for an hour after it fails so a long outage does not cost a request each time. |
| Open-Meteo `dmi_seamless` | 10,000 weighted calls a day, 5,000 an hour, 600 a minute, **per client IP address**: every coordinate in a request is a call (`lib/data/open-meteo-quota.ts`). | The second opinion, used only when DMI does not answer. Carries the same DMI Harmonie run. Not asked at all while a `429` from any Open-Meteo request on the device says the quota is spent: the lockout in `components/open-meteo-lockout.ts` lasts until the limit it names resets, midnight UTC for the daily one, and is shared with the week. |
| MET Norway Locationforecast | 20 requests a second per application; honour the `Expires` header; coordinates truncated to four decimals; identification by `Origin` for browser clients. | The third opinion for the hours and the second for the week, on its own model and its own quota, so both DMI routes can be down without the display going stale. Fetched with the browser's HTTP cache enabled so `Expires` is respected, and one URL serves both. |
| Open-Meteo daily forecast | The same per-address quota; one coordinate, so one call. MET Norway behind it. | The week. Fetched hourly from `components/use-week.ts`, about 24 calls a day, with the same backoff and keep-the-last-good-answer behaviour as the hours. |
| Rejseplanen | 50,000 calls/month for free non-commercial access. | Set `REJSEPLANEN_ACCESS_ID` on Render. The route prefers it from 05:00 to 22:00 Copenhagen time. See [TRANSPORT.md](TRANSPORT.md). |
| Transitous | A public MOTIS instance; no documented limit, but it asks every client to identify itself with a `User-Agent`. | The keyless fallback behind Rejseplanen, asked from the same route with its own deadline and the project's name in the header. Its realtime coverage is thinner, which the board says with one word. See [TRANSPORT.md](TRANSPORT.md). |

The hours refresh every 15 minutes and retry a failure with jittered
exponential backoff from 20 seconds to a 5-minute ceiling. The last good answer
is also kept in device storage and restored on load, so a reload shows a
forecast at once. The last good forecast stays on screen throughout, whichever
provider supplied it.

**DMI answering `429` is normal, not an outage, and it is why there are two
providers.** The limit is shared, so a busy moment upstream is enough to trigger
it. During DMI's supercomputer maintenance it answered `429` to every request
for hours and the display had no forecast at all, which is not an acceptable
failure mode for a screen nobody reloads. `lib/data/forecast-sources.ts` therefore
asks DMI first and falls back to Open-Meteo's `dmi_seamless`, which is the same
Harmonie run: values were checked field by field against a direct DMI capture
and match. Both parsers return the identical `WeatherHour`, so which provider
answered never changes what the display says, only the credit line.

Any change to the weather fetch must keep five properties: **there is always
more than one provider**, a failed request never clears the forecast already on
screen, retries back off rather than spin, no code path can issue requests
faster than the refresh interval, and a provider that has said its quota is
spent is not asked again by anything on the device before that quota resets.

**Do not poll DMI while developing.** Repeated probing during this integration
saturated the shared limit and locked the endpoint out for minutes at a time,
which is both self-defeating and rude to every other caller. Work against
`tests/fixtures/dmi-harmonie-hourly.json`, a real captured response of the DMI
Harmonie run, and take one live request only to confirm the finished change. If
a live payload is needed, fetch it once and save it: never put a retry loop on
this API. Read the API documentation before probing it, too. Three requests were
spent guessing the native-CRS `bbox` format for cube queries when the answer was
in DMI's own EDR documentation all along.

DMI free data is licensed **CC BY 4.0 and attribution is mandatory**. The
credit is kept in the page rather than drawn on the screen, which is for the
forecast: a link beside the canvas (`.tv-credit` in `components/home-tv.tsx`)
whose text is the provider's full credit and whose target is its terms, naming
whichever provider actually answered. Do not remove it.

## Render

The service was created through the Render dashboard, so **the dashboard is the
source of truth**, not this file. `render.yaml` in the repository root records
the intended configuration for reference and for rebuilding the service, but
Render only applies it to services created from a Blueprint. Change one, check
the other.

| Setting | Value | Why |
| --- | --- | --- |
| Instance type | Free | 512 MB RAM, shared CPU. |
| Build command | `npm ci && npm run build` | `npm ci` for a lockfile-exact install. |
| Start command | `npm run start:render` | Binds `0.0.0.0` so Render's proxy can reach it. |
| Node version | from `.nvmrc` | Same version as local and CI. |
| Health check path | `/` | The one static route. |
| Environment | `REJSEPLANEN_ACCESS_ID`, `GOOGLE_WEATHER_API_KEY`, `DEEPL_API_KEY`, `SITE_URL` | Set in the dashboard. Never committed. `.env.example` says which route reads each. |

**`npm start` will not work on Render.** It binds `127.0.0.1`, which is
deliberate for local use and fatal behind Render's proxy. Use
`npm run start:render`, which binds `0.0.0.0` and honours Render's `PORT`.

### Sleeping and cold starts

A free web service sleeps after roughly 15 minutes with no inbound request, and
the next request pays a cold start of tens of seconds. In practice the
display prevents this itself: `components/use-departures.ts` polls
`/api/departures` every 120 seconds, so the service stays awake for as long as
the TV is showing it. Cold starts are therefore only visible after the TV has
been off.

Do not add an external uptime pinger to avoid that. Free instance hours are
capped per account per month, and pinging a display nobody is watching spends
them for nothing.

### Build memory

The build runs on the free plan too, and Next.js builds are the most
memory-hungry step in the project. If a build starts failing with an
out-of-memory kill rather than a compile error, the cause is usually a newly
added dependency rather than the application code.

## Fire TV Stick (3rd Gen)

| Property | Value | How to confirm |
| --- | --- | --- |
| Model | Silk calls it AFTSS, Fire OS 7 (Android 9) | Fire TV: Settings, My Fire TV, About. |
| Processor | MediaTek MT8695D, four cores at 1.7 GHz | Published specification. |
| Graphics | PowerVR GE8300, OpenGL ES 3.2 | Published specification. |
| Memory | 1 GB, **not confirmed** from a source | About, or `navigator.deviceMemory` in Silk. |
| Output resolution | 1280 x 720 as this project uses it; the stick can put out 1080p | Fire TV display settings. |
| Browser | Amazon Silk 138.16.11 on Chromium 138, December 2026 | `/?perf=1`. |
| What the page gets | 960 x 481 at a pixel ratio of 2, four cores, WebGL 2, OffscreenCanvas | `/?perf=1`. |
| Speed | One core is 27 to 35 times slower than an Apple M5 at the street | `/?perf=1` beside `npm run bench`. |
| Input | Remote only. No pointer, no hover, no keyboard. | — |

These were read off the television itself with `/?perf=1`
([DEBUGGING.md](DEBUGGING.md#measuring-the-fire-tv)), on a rainy 31 December 2026:

| | The processor draws | The graphics chip draws |
| --- | --- | --- |
| Pictures a second | 13.6 of the 30 it aimed for | 30.0, the longest gap 34 ms |
| Size | 640 x 360 | 1280 x 720, four samples a pixel |
| Work of the page | 55 ms a picture, 275 the worst | 21 ms a moment, 40 the worst, 15 a second |
| A picture in the worker | | 1.7 ms |

The chip takes 27.8 ms for a picture of 1280 x 720, 18.5 for 960 x 540 and 12.4 for
640 x 360, and 1.9 more when it draws the shadows anew. So about 7 ms of each go to corners
and orders whatever the size, and 20 to the pixels of the full one. For 60 a second it would
have to be under 16.

That was before the drawing was made lighter the same day. The same frame drawn by the
processor in Chrome, where time goes by the sums there are to do, takes less than half in rain and
about 38 % less on a clear day. A desktop's graphics chip gains only some 5 % in rain, since the sums are
not what it waits for. What the television gains nobody has read off it yet: `/?perf=1` says so.

The only supported viewport is 1280 x 720 (16:9), which every canvas divides
exactly: Home TV's 160 x 90 by eight, and the 640 x 360 of what is written over the street by
two. The street itself has every pixel of it. Legibility at TV viewing distance is a separate
question from correctness: check the real screen, not just a resized desktop
window.

Televisions may also crop the outer few percent of the picture. The canvas
fills the screen edge to edge, and every scene keeps its text at least two grid
pixels (sixteen screen pixels, about 2% across and 2.2% down) from each edge.
If the TV crops more than that, set its picture size to "Just Scan" or "Screen
Fit", which shows the HDMI picture without cropping, rather than shrinking the
canvas: a border round the picture made it look unfinished.

Two browser APIs are best-effort rather than guaranteed on Silk:

- **Screen Wake Lock**, used by `components/keep-awake.tsx`. It already retries
  and degrades quietly. Verify on the device whether the screen actually stays
  on, or whether the Fire TV's own sleep timer has to be disabled instead.
- **`localStorage`**, used by `components/use-forecast.ts` and
  `components/use-week.ts` to keep the last good forecast
  (`home-dashboard:forecast-*`, read back through validators in `lib/`), and
  by the Open-Meteo lockout. A failure there must never break the display.

## Verifying a change against this environment

Local checks catch correctness, not fitness for the target. Before delivering
anything that touches the UI or dependencies:

1. Run `npm run check`.
2. Read the route table `npm run build` prints. Client JS growth is the number
   that matters for the Fire TV, and a jump means a dependency landed in the
   browser bundle.
3. Run `npm run audit` at exactly 1280 x 720, not just at the browser's default
   window size: it fails a fractional scale and a canvas that does not fill the
   screen.
4. For anything long-running, leave it open and confirm timers and listeners
   are cleaned up.
