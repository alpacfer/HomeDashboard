# Debugging the display

How to see what the display sees, reproduce a state without waiting for it,
and find out why the monitor shows no signal or the ticker shows dashes.
Everything here is plain Node (`scripts/`) or a URL parameter, so it works the
same on Ubuntu, macOS, the GitHub runners, and against the deployed site.

```text
npm run shot -- [options]     screenshot the running display, headless Chrome, 1280 x 720
                              --then for several states in one browser
npm run motion -- [options]   measure how evenly the canvas paints, and whether it holds still for reduced motion
npm run strip -- [options]    a filmstrip of the level, frame by frame, with no browser and no server
npm run audit                 check every scene at 1280 x 720 for scale, fill, palette and console faults
npm run same                  what all three pages draw against the last commit, with a picture of what differs
npm run bench                 what a frame of the street costs; --against HEAD for before and after
npm run street:profile        where that time goes, by function and by line, and who throws memory away
npm run street:device         whether a device 10 to 30 times slower keeps its 30 frames a second, and how sharp
npm run street:look           who is in a picture of the street, and which line of code made the thing at a pixel
npm test -- --changed         the tests that your uncommitted work can reach
npm run probe                 ask every forecast provider as the browser would
npm run probe:transit         ask every departure provider as the route would
npm run check:rules           the AGENTS.md rules a script can check
/tv?scene=leave               pin Home TV to one scene: studio, weather, week or leave
/?weather=off                 no weather request; a placeholder forecast instead
/?weather=dry                 the placeholder with no rain: the sun on the map
/?weather=none                no request and no placeholder: the monitor's snow
/?time=08:46                  pin the clock to a Copenhagen time
/?sky=night                   pin the studio window's light
/?transit=demo                synthetic departures, with a disruption in them
/?perf=1                      the street with its frame rate and the device written over it
```

## What is that on the street? `npm run street:look`

A screenshot shows that something is wrong. This stops the street at a second and says
what it is and where to go. It plays the demo in Node, in about three seconds.

```sh
npm run street:look -- --at 42                            # who is in the picture, how large, and what they are doing
npm run street:look -- --at 42 --names                    # with their names written on it
npm run street:look -- --at 42 --pixel 312,205            # what is there, and the functions that built it, by line
npm run street:look -- --at 42 --who police --from behind # all that is known of somebody, from a camera of its own
npm run street:look -- --at 42 --who car:4:58 --for 6     # where they go next, twice a second
npm run street:look -- --at 42 --from "[-806,-650,2,-833,-641,3]"
npm run street:look -- --at 42 --ask "bodies.filter((b) => b.shock > 0).map((b) => b.key)"
```

- **`--pixel`** counts in the 640 x 360 picture that the tool writes: in a screenshot of
  1280 x 720 everything is twice as far. It draws each thing by itself with the code of the
  page and finds the face by halves, so it knows of holes in a texture and of a car that leans.
- **`--who`** also searches everything that thinks, the drivers, the riders, the services
  and the people, for whoever has that name, and prints each with the way to it, such as
  `physics.fleet.drivers[35]`. That way works in `--ask`, too.
- **`--ask`** takes any JavaScript, for what no flag was made for.
- `--scene heavy-rain/night` and `--seed 8` are another street, and the same options are
  always the same one, to the pixel. The clock and the bus board are not drawn.

A new tool that plays the street starts it with `openStreet` in
[scripts/lib/street-play.mjs](../scripts/lib/street-play.mjs), as this one, the bench, the
profiler, `street:motion` and `street:scan` do.

## Measuring how the street moves

`npm run street:scan` below finds what is in the wrong place. `npm run
street:motion` finds what is in the right place and gets there wrongly: feet that
slide, somebody who trembles, a car that stops dead in one frame. It plays the
simulation in Node, a process for each seed, and compares every road user with
the frame before, in about five seconds.

```sh
npm run street:motion                                   # counts, and a few cases of each fault
npm run street:motion -- --save before.json             # then change something
npm run street:motion -- --compare before.json
npm run street:motion -- --camera                       # only whoever is in the picture, as on the television
npm run street:motion -- --census --seconds 7200 --seeds 0,58,7 --time 06:30
```

Most counts are frames, so one case of a second counts thirty. A few are right:
somebody who is hit does jump. Compare with the numbers before, not with zero.

**`--census` after any change to how cars drive or queue.** It counts the cars
and lists every jam: when it began and ended, how many it held, and who stood
longest. Cars parked in a bay or at a pump do not count. Jams belong to the street, and every one must clear by itself, because
nobody reloads the display. It exits 1 when somebody has stood in one place for
ten minutes, and says what share of the time was jammed: a street that is
always jammed has stopped being one. Play an hour from ten seeds or more: a knot
that never comes undone may take forty minutes to happen, and one seed in ten.

## Looking at the street's models

`npm run street:models -- signals` stands every state of a model on flat ground,
near, far and turned, at the size the page draws it, and writes one PNG. `views 0
7` draws the street itself from the cameras of `camera/viewpoints.ts` with those
numbers. Take one by day and one with `--light night`: a post that is right near
by can be under a pixel wide where the camera usually is.

`levels` is for what is drawn in a simpler form from some distance on: above as it is near
by, below as it is from there on, at the distance where the one takes the place of the
other and enlarged until single pixels show. A row that does not look like the one above it
is seen to change on the street.

`bicycles` are the riders and what they ride. `riding` shows them pushing, coasting,
leaning into a bend and with a foot down, and a bicycle that leans on its stand.

`cars`, `trucks`, `buses` and `rescue` show every vehicle there is, and take names of
makes or of views behind them: `npm run street:models -- cars taxi front back night`
is the taxi from both ends. The views are `front`, `back`, `side`, `ahead`, `behind`,
`above`, `far` and `road`, and the states `brake`, `reverse`, `blink`, `door` and `parked`.

## The street as a plan

`npm run street:above -- "[-90,-125,40,10]"` draws what the model has between two corners from
straight above and without perspective, `--scale` pixels a metre, so that it can be laid beside
a picture from the air. `--below 3` takes the roofs off, `--bare` leaves the small things out.
Use it before moving a house, a hedge or a line on the road: from a camera in the street a thing
that is four metres off looks right.

## Seeing what the camera tells

`npm run street:film` plays the page in Node and lists every shot with its time, beside what
goes on out in the town: who has set out for the Lidl and how far they are, and which train
is where. It puts pictures of it on one PNG. Use it after any change to the director, the
scout or what they are told, since a trip to the Lidl takes ten minutes to watch.

```sh
npm run street:film                              # ten minutes, a picture every ten seconds
npm run street:film -- --town --every 3          # only what is seen out in the town
npm run street:film -- --shot cab --seconds 300  # one way of filming, whenever there is one
npm run street:film -- --light night --time 21:10 --seed 4

npm run street:film -- --until aboard --every 2  # from where that shot is on for the first time
npm run street:film -- --after 900 --seconds 960 # one minute of a session, without drawing the rest
```

The last lines say how long the shots were, how much of the time the camera was out in the
town, and which way of filming had which share. Set them against those of the last commit
before saying that the camera stays longer or roams further.

## Is it still one take?

`npm run street:take` plays twenty minutes each of seven streets, draws nothing, and says where the
camera broke its promises. **Run it after any change to the camera, or to what stands or drives in
the street.** It takes about a minute, and exits 1 when there was a cut or something was gone
through.

```sh
npm run street:take                              # seven streets, side by side
npm run street:take -- --seeds 3 --list          # one of them, with every place and every fault
npm run street:take -- --against HEAD            # and how it was at a commit
```

`cuts`, `jerks`, `through`, `close`, `inside` and `buried` are about how it moves, measured on the
faces that are drawn (`scripts/lib/street-walls.mjs`) and not on the coarse map that the camera
itself goes by. The rest is about what one sees (`scripts/lib/street-seen.mjs`): how much of the
time the picture is `empty`, how much of it it turns, how often it `wavers`, how long an angle
stays, and how many lines could be read from the first word to the last. To waver is to pan, tilt
or rise one way and back again within five seconds: that is what looks undecided. On 31 December
2026 it was, in all 140 minutes: no cuts, nothing gone through, about two jerks in twenty minutes,
1.6 wavers a minute (3.2 before a passage was one gesture), empty for 1 to 20 % of the time, and
every line readable. The camera before that cut 442
times and went through something 106 times. A single street differs from run to run of the code far more than all seven
do, so go by all of them.

`npm run street:views -- crossing` finds places to look from: it tries thousands in one part of the
street against where everybody goes, and puts the best on a sheet. Choose with your own eyes and add
the numbers to `lib/street/camera/vistas.ts`; `--vistas` shows all that are there, begin and end.

## Seeing who goes where

`npm run street:trips` counts everybody who is on the way to the Lidl, to work or home: by
what, how many got back to their own door, how long it took, and whether cars stand as they
like or all in the same places. `--list` has every trip part by part. It exits 1 when somebody
has been on one part of their way for a quarter of an hour, or walked for twenty minutes, or sits
in a bus, a car or on a bicycle that is not there. Use it after any change to who goes where, to parking, or to buses.

```sh
npm run street:trips                              # half an hour of three streets, about a minute
npm run street:trips -- --list --seeds 8          # one street, every trip in full
npm run street:trips -- --weather rain            # fewer by bicycle
```

## Finding street simulation bugs

`npm run street:scan` runs the real simulation in Node from tick zero with
demo departures and weather. It needs no server, browser or provider quota.
Use `--help` for the flags. A short scan and a wider survey look like this.

```sh
npm run street:scan -- --seconds 60 --pixels
npm run street:scan -- --seconds 120 --seeds 0,8,82616 --hz 30,15 --weather clear,snow --pixels --out screenshots/street-survey
npm run street:scan -- --out screenshots/street-survey --replay 47 --angle 1.4
npm run street:scan -- --seconds 60 --fail invalid,duplicate,identity
```

Open the printed HTML file locally. Choose **Visible transitions** for people
popping in or out, or **Everything** to include those at a door, on a bus, at the
far end of a road or beside the vehicle they belong to, and recovery interactions.
Somebody on foot who comes or goes anywhere else has no label, and is a fault. Search for an actor or a case such as `#47`.
Each row shows the location, oriented footprints and replay command.
Replay integrates the same history at the recorded rate, even after 90
seconds. The PNG uses a fixed close-up one tick before, at the peak and
0.4 seconds later, clamped to the run. Use `--angle=-1.7` for a negative
camera angle. Case numbers belong to one report. Use a fresh output folder
to preserve an earlier scan. The JSON alongside the HTML contains the
run settings and every event, including those hidden by the current filter.

- **Appear and vanish** compare keyed bodies across consecutive ticks.
  Camera cuts and occlusion do not remove a body. With `--pixels`, a second
  run renders each transition with and without the actor under the director's
  camera. The count estimates affected pixels in the top 268 rows of the
  640 × 360 scene before instrument overlays. It can include shadows.
- **Overlap** means more than 8 cm of penetration after physics. The scanner
  independently checks oriented footprints, even for pairs the solver
  skips. A continuous overlap is one event with the deepest tick saved.
  **Tunnel** means both endpoints were clear but interpolated positions
  intersected. Check the replay since an impulse can change direction
  between samples. These tests use approximate heights and collision boxes.
- **Jump** flags movement over a per-kind speed allowance plus 25 cm in a
  tick. A jump is excluded from swept checks. **Unsupported** flags actors
  at street height over the motorway cut outside the two bridge decks.
  **Duplicate**, **identity** and **invalid** flag repeated keys, changes
  of body kind and malformed positions or dimensions.

The scanner covers keyed solver bodies, including invisible collision walls.
It cannot establish exact mesh intersections or detect every rendering bug.
Decorative geometry, motorway traffic below the bridges and people rendered
only on balconies have no solver body. A labelled event can still be a bug.
The default command records findings without failing. Use `--fail` to return
status 1 on selected unlabelled types.

## Street view

The browser tools default to Home TV. Pass the main URL for the street.
The demo places a 164 and a 150S within the first minute. The direct frame
command runs the same software renderer in Node when a browser or local
server is unavailable. It cannot verify layout, browser errors or pacing.

```sh
npm run audit -- --url / --offline --transit-demo
npm run motion -- --url / --offline --transit-demo
npm run motion -- --url / --offline --transit-demo --reduced-motion
npm run shot -- --url / --offline --transit-demo
npm run shot -- --street-frame 7 --offline --transit-demo --sky dusk
```

Pin the first demo hour with `--demo --condition` and one of `clear`,
`partly`, `cloudy`, `overcast`, `fog`, `drizzle`, `rain`, `heavy-rain`,
`sleet` or `snow`. For example, compare the same bridge under two forecasts.

```sh
npm run shot -- --demo --transit-demo --street-frame 165 --sky day --condition snow --out screenshots/snow.png --then --condition heavy-rain --out screenshots/rain.png
```

In the browser use `/?weather=demo&condition=snow&transit=demo`.
Live forecasts ignore the condition override.

Demo departures also fix the camera seed. In live use the camera changes
with each session. `/?shot=chase` holds it to one way of filming, for looking at
that one: the names are those of the functions in `lib/street/camera/rigs/`.
Direct frames take it too, as `--url "/?shot=gull"`. Direct frames sample seconds since the start, including
the signal phase and visiting cars. Use `--then --street-frame` and a new
`--out` for each additional view.

The browser tools let the processor draw the street, as they always did, because headless
Chrome only imitates a graphics chip. **Pass `--gpu` to see what the television shows**, at
1280 × 720. It is needed for every capture that is about how the street looks, and the direct frames cannot
do it at all:

```sh
npm run shot -- --url / --gpu --offline --transit-demo --sky day --then --sky night
npm run motion -- --url / --gpu --offline --transit-demo
npm run bench:page -- --url http://127.0.0.1:3111/ --gpu --seconds 40 --warm 12
```

Drawn by the processor the street starts at 640 × 360. When frames come late it goes over to
320 × 180, in a second or two and without a pause, and tries the larger
picture again later, while the camera is on the move. The instruments are 640 × 360 either way.
Use `/?quality=half` to look at the smaller street on purpose, and
`/?quality=full` to hold the larger one on a slow device. Direct captures are
at the larger size and also accept `--url "/?quality=half"`.

The page is two canvases: `.tv-screen` is the street, painted every frame, and
`.street-instruments` over it is the clock, the weather and the bus board,
painted only when they change. `npm run motion` watches the first unless given
`--selector .street-instruments`, which over 20 seconds should show a paint
every few seconds and never one a frame. Direct frames hold both in one picture.

### Measuring the Fire TV

Open `/?perf=1` in Silk on the stick and wait a minute. The street stops once, for a few seconds,
twenty seconds in: that is when the chip is timed.

| Line | Says |
| --- | --- |
| `frames a second` | What came on the screen, and what it aims for by now: 30, or 60 where the chip has time for it |
| `street 1280 x 720` | How large it is drawn by now. Anything from 1200 down to 640 means that the full size left the chip too little time |
| `chip busy 20 of 33 ms` | **How much room there is.** What a picture takes the chip as it plays, with whatever the browser does on it, and what it may take. Over 24 of 33 it is drawn smaller |
| `3 of 150 pictures late`, `longest gap`, `a picture takes the worker` | How many came a refresh or more after their time, the worst wait between two pictures in five seconds, and the processor's share of a picture |
| `moments` | How often the street is worked out, and what that costs the page. Up to 400 ms for one of them is seen by nobody |
| `chip 1280: ...` | How long the chip takes for a picture at each size, whatever the screen shows, and how much longer when it draws the shadows anew. Under 16 ms there are 60 a second to be had, under 33 there are 30 |
| `of it street: ...` | What the picture of 1280 takes longer for the houses and the ground, for whatever has holes (leaves, fences), for people and cars, the sky, and light and rain in the air. Each is left out in turn and what is behind it is drawn instead, so they do not add up. **Begin with the largest** |
| `pieces`, `triangles`, `corners` | Orders to draw in a picture, what they draw, and what the chip has in its memory |

What follows is about the panel of the other way to draw, with `/?gpu=off&perf=1`.
Open it, wait half a minute for the rate to
settle, and read the panel. Nothing is judged in the first ten seconds, when the
page runs cold. Add `&weather=demo&condition=heavy-rain&sky=night`
for the dearest street. The second line is the size of the street by now:
`320 x 180` means the stick could not hold 30 frames a second at the larger one.
With `&quality=full` it stays large, and the panel shows by how much it misses.
The `plates` line is about the background workers that paint what is behind the actors:
three of them have 100 ms for each plate. `half` size means that they could not keep
up at the larger one, and `none` that they rest, and the page makes still shots alone.
The frames counted are those that came on screen, whoever made them and when.
To know what the stick is like, look for the two figures `street:device` prints for
each column, a picture and a plate, that come nearest to those of the panel.
Three more readings say where to look.

- Frames below the rate aimed for, with the usual work well under a frame (33
  ms at 30): the time goes outside the script, in compositing or the driver.
- A longest gap far over the usual one: something runs now and then, such as
  the minute's planning or a garbage collection.
- "Handing over" is copying the picture and sending it to the worker that shows it. The
  browser uploads the pixels afterwards.

To see a junction whose lights are out during a speed surge, use this direct
capture. The seed fixes the conditions. Vehicle positions still depend
on the integration cadence and surrounding traffic.

```sh
npm run shot -- --offline --transit-demo --condition clear --sky dusk --street-seed 10 --street-frame 40 --out screenshots/outage-dusk.png
```

The offline renderer advances up to 90 seconds of traffic at 30 Hz before
drawing a frame. The live director remembers earlier decisions, so long
sessions can differ. To reproduce the older scheduled views in the table
below, add `--url "/?camera=diagnostic"` to a direct
frame command. This switch only applies to offline rendering.

| Seconds | Demo view |
| --- | --- |
| 0.6, 2.4, 8.8 | Passengers leaving, boarding and the bus pulling away |
| 12, 195 | Riding along on Lyngbyvej |
| 45, 460 | Following a rider over the bridge |
| 22, 33, 330 | The car park from its corner and from the aisle |
| 115, 475 | The row of bays along the hedge |
| 145, 385 | The fixed camera of the car park |
| 65, 243, 425 | The front of Izzi Pizza |
| 175, 445 | The pumps and the shop of Shell |
| 265, 565 | The pumps of Circle K |
| 280, 520 | The way out of Circle K |
| 75, 255 | Following a pedestrian and walking at eye level |
| 54, 83, 97 | Bridge reveal, motorway and overhead crossing |
| 105, 127 | Boarding island and shopfront |
| 315, 375, 435 | Moving alongside a bicycle, leading a car and facing a walker |
| 708, 716, 545 | Pizzeria terrace, motorway tracking and neighbourhood panorama |
| 135, 400 | Driver's view on Lyngbyvej and the bridge |
| 655 | Fixed junction camera |
| 160, 675 | Following a car across the bridge and on Lyngbyvej |
| 583, 943 | Handlebars on Lyngbyvej |

The seconds fix the camera and nothing else. Who is at a pump, in a bay or on the
terrace then is up to them, so look with a few seeds, or let the page find them:
its own camera goes where somebody has just parked or got off.

## URL flags

Every flag defaults to normal behaviour when absent or misspelt, so a bad URL
can never leave the wall display stuck. They combine:
`/?scene=weather&weather=demo&time=08:46&sky=dawn`. All are parsed in
`lib/shared/debug-flags.ts`.

| Flag | Effect |
| --- | --- |
| `?scene=studio`, `weather`, `week`, `leave` | Holds Home TV on one scene and stops the running order. LEAVE NOW is otherwise on air only in the few minutes before a watched bus, so pinning is the only way to look at it on purpose. A name from the old dashboard (`map`, `transport`, `fact`) is ignored. |
| `?weather=off` | The hours and the week make **no request**. Both are filled from `lib/data/weather-demo.ts` instead, so a capture of something else still shows the forecast in context. Built from the pinned clock, so it lines up with `?time=`. |
| `?weather=demo` | The same placeholder. Kept as its own word so a capture that is about the weather says so in its URL. |
| `?weather=dry` | The placeholder with every drop of rain taken out: the sun on the weather map instead of the cloud, and the dry headline. A live forecast will not produce one to order. |
| `?weather=none` | No request and no placeholder: the monitor shows snow and NO SIGNAL, the weather wall and the week leave the running order, and Ramona says the feed is off the air. That is a state the display has to get right when every provider is down, so it stays reachable. |
| `?transit=demo` | The departures come from a synthetic answer holding a cancellation, a long delay, an early departure, a platform change and two service messages. No provider is asked. It is the only way to see Ramona announce a disruption on purpose. |
| `?transit=stale`, `expired`, `down` | `stale` dates the synthetic answer four minutes back, still inside the five-minute expiry, so its times still show; `expired` dates it seven, so the ticker shows dashes rather than times that may be wrong; `down` makes the route answer 503, so the browser takes its real failure path and the ticker says the bus times are off the air. |
| `?time=HH:MM` | The clock reads that Copenhagen time; seconds still tick. Everything that reads the clock follows: the greeting, the window's light, the forecast's window, LEAVE NOW's quiet hours. The departures are moved by the same offset, so their countdowns stay true at the pinned time. |
| `?sky=night`, `dawn`, `day`, `dusk` | Pins the light in the studio window, which otherwise follows the sun's real elevation. |
| `/?gpu=off`, `on` | The street only: `off` lets the processor draw it, as where there is no WebGL 2. `on` insists on the graphics chip, also on one that the browser only imitates. That is `--gpu` in the tools. |
| `/?quality=full`, `half` | The street only: holds it at its full size, or at 640 × 360. Drawn by the processor those are 640 × 360 and 320 × 180. A device that cannot keep up then loses frames only. Without the flag it starts at the first and falls back to the second by itself. |
| `/?shot=chase` | The street only: holds the camera to one way of filming, for looking at it. Where there is nobody to film like that, a still view is on until there is. |
| `/?perf=1` | The street only: a panel over the picture, refreshed once a second, to be read off the television itself. It shows the frames a second, the rate the page has settled on and the size of the street; the usual and worst script time of a frame over five seconds, split into simulation, drawing and handing the pixels to the browser; how long the background workers take and how often they are late; and what the device is: Chromium and Silk version, viewport and pixel ratio, cores, WebGL and OffscreenCanvas support, and the graphics chip. The code for it is downloaded only with the flag. See [Measuring the Fire TV](#measuring-the-fire-tv). |
| `/level?at=NN` | The level only ([LEVEL.md](LEVEL.md)): runs it NN seconds with a fixed seed and holds it there, so one moment of its loop can be photographed and the same URL is the same picture. Parsed by `levelHold` in `lib/level/world.ts`. |
| `/level?wish=a,b` | The level only: asks its generator for these things by name instead of rolling them, every time they come up (a way onto a bus, a roof moment, a way off, a rider, what a forecast hour is made of; all listed in `WISHES`), so one can be looked at on purpose. Unknown names are ignored. Parsed by `levelWish` in `lib/level/world.ts`; `npm run strip -- --wish` takes the same names. |
| `?source=google`, `dmi`, `open-meteo`, `met` | Puts that provider's credit link in the page while the weather is a placeholder, so each one can be checked without asking anyone for a forecast. **Ignored when the weather is live**, where the credit names whoever actually answered. |

Use `weather=off` for any capture that is not about the weather, and
`weather=demo` or `dry` for one that is. The reason is quota, explained below.

## Three traps that cost hours

**A server shows one checkout, and there are usually several.** Every worktree
under `.claude/worktrees/` can run its own dev server on its own port. The tools
find the one for the folder they are run from by reading the lock file Next.js
keeps in `.next/dev/`, so leave `--url` out, or give only a path:
`--url "/?quality=full"`. Pointed at a port that serves another checkout, they
stop and name it. They used to photograph port 3000 whatever folder they were
run from, and an agent in a worktree verified code it had not written.

In the main folder a server is usually already running, from another session.
It serves this working tree, edits included, so use it: attach the preview with
the `homedashboard-attach` configuration, or skip the pane and run the scripts.
In a worktree start one with `npm run dev -- --port 0`, in the background, and
stop it when finished. `npm run worktrees` lists who serves what.

**The editor's browser pane is hidden, and Home TV draws nothing while its
page is hidden.** `document.visibilityState` is `hidden` there, and
`components/home-tv.tsx` skips every frame of a hidden page, so the pane shows
whatever it last drew, however old. Screenshots through the pane are
unsupported for that reason and for its crop. Use `npm run shot` and
`npm run motion`, which drive headless Chrome, where the page really renders.

**Nothing the display is running changes because you pushed.** The Fire TV
shows the deployed Render build, it runs for weeks without a reload, and there
is no service worker, no version check and no `location.reload()` anywhere in
this app. A change is not on the screen until Render has deployed **and** the
page has been reloaded. If a change looks like it did nothing, check that
before you check the code.

## Is the picture right? `npm run audit`

`scripts/audit-ui.mjs` loads nine states at the Fire TV's fixed 1280 x 720 in
one browser and asks the page about its canvas: every scene, the window in
daylight and at night, the display with no data at all, and reduced motion.
It exists because faults have reached the display through a green check, a
passing suite and screenshots that were looked at.

```sh
npm run audit                      # all nine states, text out, about 25 s
node scripts/audit-ui.mjs --json   # the same findings as JSON
npm run audit -- --scene leave     # one state
npm run audit -- --shots           # ... and a PNG per state, from the same page loads
```

`--json` is for a script, so call the script: `npm run` prints its own two
banner lines on stdout first. CI saves this output as an artifact.

| Kind | Means |
| --- | --- |
| `scale` | The canvas is not drawn at one whole factor of 160 x 90, so its pixels come out uneven. At 1280 x 720 it must be exactly eight. |
| `fill` | The canvas does not cover the whole viewport: a border is left round the picture. |
| `smoothing` | `image-rendering` is not `pixelated`, so the scale-up blurs every pixel. |
| `unpainted` | A pixel the scene never drew. A canvas keeps what the last scene left there. |
| `palette` | A colour that is not in `PALETTE` in `lib/shared/tv-art.ts`: an antialiased edge, a smoothed scale, or a hex typed into a scene. |
| `blank` | Fewer than six colours on screen: the scene did not draw. |
| `label` | The canvas has no spoken summary. |
| `console` | An error or a warning on the page. A state that provokes one on purpose (`studio-blind`, whose departures route refuses) lists it as expected instead. |

It needs the dev server, the same as `npm run shot`, and exits 1 on an error so
it can gate a change.

## Animation: `npm run motion`

A screenshot proves what one moment looks like. It cannot show whether the
display paints evenly, and it cannot show that something moves when it should
not.

```sh
npm run motion -- --scene leave --offline --transit-demo
npm run motion -- --scene studio --offline --transit-demo --reduced-motion
```

`scripts/measure-motion.mjs` wraps the canvas's `putImageData` in headless
Chrome, reads every frame as it lands for `--seconds` (default 4), and reports what follows. The
street is shown by a worker, where nothing can be wrapped: there the tool listens to what
that worker tells the page of each picture, and reads a copy of the canvas.

| Reading | What it catches |
| --- | --- |
| **Paints** — frames a second, and the min/median/p90/max gap between them | Home TV paints eight a second. A worst gap more than twice the median is the timer bunching behind a busy page, and is a fault. |
| **Pixels changed a frame** | How much moves. A blink is four pixels; the ticker a few hundred; LEAVE NOW's flash about two thousand. A scene rewriting most of the screen every frame is a strobe. |
| **Frames that changed nothing** | Under `--reduced-motion`, nearly all of them. A page turn of the bubble every six seconds is a step and allowed; anything changing outside the clock more often than every three seconds is movement, and a fault. |

It exits 1 on a fault and only on a fault. To *see* motion rather than measure
it, `npm run shot -- --sequence 3 --every 300` writes three frames from one page
load.

## A movement, frame by frame: `npm run strip`

The level runs at thirty frames a second, and whether a vault's paw lands on
the crate, or her head jumps a pixel between two drawings, is seen only one
frame at a time. The level is pure, so `scripts/level-strip.mjs` plays it in
Node on the demo data and writes consecutive frames, cropped round the fox, as
one PNG under `screenshots/`. No browser, no dev server, no provider, and one
seed is one level, so a strip can be taken again after a change and compared.

```sh
npm run strip -- --pose vault                 # the first vault, from just before it
npm run strip -- --pose climb --nth 3         # the third ledge she climbs
npm run strip -- --feature rooftops --at 0.3 --every 6 --width 250   # one obstacle of the bag, on its own
npm run strip -- --feature wardrobe --wish phone-booth --at 1.1 --every 18 --frames 3  # in, doors shut, out
npm run strip -- --sprites --only climb,kong  # the drawings themselves, large
npm run strip -- --gallery --only beams,bus   # every asset stood on flat ground, a plate to a frame
npm run strip -- --gallery --variants neon    # one obstacle as six seeds lay it: its layouts and skins side by side
npm run strip -- --gallery --only town,forest,city,harbour,mountains --sky night   # every backdrop, under one light
npm run strip -- --gallery --only fade,joins,fog,ghost,visitor,platforms           # edges, seams, fog, what crosses the sky
npm run strip -- --sprites --only drivers     # everyone who drives a bus, eyes open and shut
npm run strip -- --full --at 27 --frames 4 --every 50   # whole frames instead of a crop round her
npm run strip -- --hours 30:clear,8:cloudy --wish cart --near cart   # hours of your own, from the first cart
```

`--pose` takes any pose the level names (`run`, `dash`, `vault`, `climb`,
`roll`, `slide`, `hang`, `float`, `spin`, `surf`, `duck`) or `air` for a plain
jump. `--feature` lays one of `FEATURES` down ahead of the first bus, which is
the only way to see an obstacle without waiting for the bag to deal it.
`npm run strip -- --help` lists the rest. Read the PNG; it is the only tool
here whose output is a picture of time.

## Did moving code change the picture? `npm run same`

A split or a rename should change nothing on screen, and looking cannot show
that it did not. `scripts/same-picture.mjs` plays all three pages in Node and
fingerprints some 26,000 frames: the street under eight skies and across the
minute, the level with every obstacle, bus, hour, week and event it can be asked
for, and every scene of Home TV in every light. About twenty seconds, no browser
and no server.

```sh
npm run same                                  # against the last commit
npm run same -- --against origin/main         # a whole branch
npm run same -- --only level                  # one page, while working on it
```

Nothing has to be saved before the change. The old version comes out of git into
`.cache/versions/` and is played there ([scripts/lib/versions.mjs](../scripts/lib/versions.mjs)),
once for each commit.

For the first four runs that differ it writes a picture to `screenshots/same/`: the
frame as it was, as it is, and in grey with every changed pixel in magenta and a line
round them. "4 pixels, within 2 x 2" is a rounding; half a street is a camera that
went another way. A difference is not always a fault: a change that is meant to be
seen will show here too.

Every run of the street is played in a process of its own. Rescue vehicles were once
numbered by a counter that all streets shared, so a street played after another one
had other drivers in it. `tests/street-physics-apart.test.mjs` watches for that.

## What does a frame cost? `npm run bench`

Plays half a minute of the street under five skies in Node, by the same call as the
page, and says what the usual, the slow and the slowest frame cost, how that is shared
between moving everybody, choosing the camera and drawing, what a plate costs a worker,
and how much memory a frame throws away.

```sh
npm run bench                                 # as it is
npm run bench -- --against HEAD               # and at the last commit, side by side
npm run bench -- --only rain --slow           # one sky, and its ten slowest frames
```

The times are those of this computer. Read them as before and after, never as a frame
rate. Old and new are played in one process, a frame of each in turn, so that whatever
else is going on disturbs both alike: 2 per cent is still noise, and 5 for a plate, which
is painted less often. On a busy computer, and the bench says when it is one, the worst
frame swings by a fifth either way and the garbage by a third: `street:profile --garbage`
is steadier. The pictures are exact.

To set a change against how things were a minute ago, and not at the last commit, keep a
name for what is uncommitted before you make it. This makes a commit that no branch has,
and changes nothing:

```sh
BEFORE=$(git stash create)
npm run bench -- --against $BEFORE
```

**Garbage** is what `KB thrown` counts. Two things in a loop over every pixel make an
object of each answer, and neither can be seen by reading it: a fraction handed to a
function that is not built into the loop, and a choice between a fraction and a plain
whole number, `x < 0 ? x * 0.03 : 0`. The first is handed over in an array
(`tracks` in `lib/street/weather/maps.ts`), the second takes its nought out of one
(`slope` in `lib/street/land.ts`). Together they were 1.6 MB a frame in snow.

## Would a slower device keep up? `npm run street:device`

The bench gives milliseconds on this computer. A viewer sees frames that come late, and a
picture that has gone small. This plays the street as the page does, with its pacing, its
pictures ahead and its workers, on a clock of its own where everything takes 10, 15, 20,
25 or 30 times as long, and says for each how many pictures a second there were and for
how much of the time at 640 x 360.

```sh
npm run street:device                                      # a clear day and heavy rain at night
npm run street:device -- --against HEAD --slower 20        # one device, now and at the last commit
```

The second table is for finding the television among the columns: what a picture and a
plate would take there, to be held against `/?perf=1` on the stick. Nobody has done that
yet, so how much slower the stick is remains a guess. The model is on the strict side: all
its workers share one processor's cache, so a plate takes longer than its factor says.

The clock is made of processor time, set against a small piece of work of known length, so
another program running at the same time does not count. Much of it does all the same,
because memory is shared: run it alone, and read a difference of ten points in the share of
the full size as nothing. The share goes to pieces first in heavy rain at night.

## Where does the time go? `npm run street:profile`

The bench says whether a change helped. This says what to change. It plays the street with
V8's own profiler looking on, and gives milliseconds a frame, or a plate, by part of the
engine and by function.

```sh
npm run street:profile                                    # a clear day: the page, and the workers that make plates
npm run street:profile -- --of plates --lines span        # one function, line by line
npm run street:profile -- --of page --worst 0.05          # only the slowest frames: what they have that others lack
npm run street:profile -- --garbage                       # kilobytes instead, by who asked for them
npm run street:profile -- --at HEAD                       # as it was at a commit
```

Believe the shares and not the times: they stay the same on a busy computer. `--lines` says
how much of a function's time belongs to small ones that V8 has built into it. Then make the
change, and ask the bench. Most ideas that look good here turn out to save nothing.

What has paid off so far is not doing the work at all, and finding that out for many pixels
at once. Each of these leaves every pixel as it was, but for the one that says so:

| Left out | How it is known | Where |
| --- | --- | --- |
| A group of faces, or one face, behind what is there | the farthest thing in every 8 x 8 pixels | `lib/street/render/plates/groups.ts`, `behind` in `lib/street/render/plates/spans.ts` |
| Light on pixels that have theirs | the marks of two pixels read as one number | `lib/street/render/plates/light.ts` |
| Light on pixels between two actors | the marks of four read as one | `ANY` in `lib/street/render/raster.ts` |
| Where a pixel is, the second time | lamps and wet ground in one pass on a rainy night; a pixel in a hundred is a step lighter or darker | `lib/street/render/plates/rain.ts` |
| Sky where there is none | the same 8 x 8 squares | `lib/street/render/sky.ts` |
| The sum for a colour in full shade | a channel has 32 steps, so a list of 96 | `inShade` in `lib/street/render/shadows.ts` |

## Which tests? `npm test`

`npm test` runs them all, the dearest file first, and prints only what fails: the
assertion, where it is, and what that file wrote. While you work, run fewer:

```sh
npm test -- --changed                         # what your uncommitted work can reach
npm test -- street-people level-bag           # by name
npm test -- --grep "a child is never"         # by the words of the test
npm test -- --times                           # where the time goes
```

`--changed` follows the imports of every test, however far round
([scripts/lib/test-files.mjs](../scripts/lib/test-files.mjs)). A test that reads files or
starts a program is always run, because its imports do not say what it depends on, and
a change to `package.json` or `tsconfig.json` runs everything. `npm run check --
--quick` is that with lint, types, documentation and rules.

A test that is asked a question for every pixel or for everybody in every frame makes
its words only once something is wrong: `if (!right) assert.fail(...)`, not
`assert.ok(right, ...)` with the message built each time. For the palette there is
`paletteOnly` in `tests/helpers/palette.mjs`.

## Screenshots: `npm run shot`

`scripts/screenshot.mjs` launches headless Chrome, drives it over the DevTools
protocol, and writes a PNG under `screenshots/` (ignored by git). It needs a
server answering on `http://127.0.0.1:3000` (`npm run dev`, or the built site
with `npm start`): one that is listening but still compiling gets a minute, one
that is not listening at all fails at once.

Every tool that opens a browser shares [scripts/lib/browser.mjs](../scripts/lib/browser.mjs),
which finds Chrome, waits for the server, builds the page URL from the flags
and talks DevTools. A one-off measurement should import it rather than spawn
Chrome by hand. On every launch it also sweeps what an interrupted run left: a
tool killed before it could close its browser leaves a Chrome alive and a
150 MB profile in the temp directory, and one week of sessions left
seventy-nine processes.

```sh
npm run shot -- --offline --transit-demo --scene studio           # the default scene
npm run shot -- --demo --scene weather --time 18:42               # the weather wall at a fixed hour
npm run shot -- --dry --scene weather                             # ... with the sun on the map
npm run shot -- --offline --scene leave --transit-demo            # LEAVE NOW
npm run shot -- --no-weather --transit down --scene studio        # nothing known at all
npm run shot -- --offline --scene studio --then --sky night --then --sky day
                                                                  # three windows, one browser, three files
npm run shot -- --offline --reduced-motion --scene studio
npm run shot -- --console                                         # print what the page logged
```

A capture costs about five seconds. Several states of one change are one
command: everything before the first `--then` is the base, and each `--then`
group is read on top of a copy of it, loads its own page in the same browser
and writes its own file. Never loop `npm run shot` in a shell: a Chrome a
state has timed out the Bash tool four times.

Home TV is one canvas, so `--clip` has nothing smaller worth cropping to, and
`--freeze` and `--pose`, which hold CSS animations, have nothing to hold: the
canvas animates in JavaScript. Pin `--time` and `--scene` to fix a moment, and
`--reduced-motion` to stop everything that moves. `--console` prints what the
page logged; the hours log one line, `[weather] every provider failed: ...`,
naming each provider and its reason, which is the fastest explanation of a
monitor with no signal.

## Why does the monitor show no signal? `npm run probe`

`scripts/probe-forecast.mjs` requests every provider the display uses, through
the project's own URL builders and parsers, and prints one line per provider:
HTTP status, latency, size, CORS header, whether the payload parsed, and the
provider's reason when it refused.

```text
hourly Google         HTTP 200  221 ms   38 KB   cors -     parsed 24 items
                      every hour dry, so qpf and snowQpf cannot be compared yet
hourly DMI            HTTP 429  243 ms   0 KB    cors *     {"status":429,"error":"Too Many Requests","message":"Server is busy..."}
hourly Open-Meteo     HTTP 429  168 ms   0 KB    cors *     {"reason":"Daily API request limit exceeded. Please try again tomorrow."}
hourly MET Norway     HTTP 200  108 ms   90 KB   cors *     parsed 54 items  expires Thu, 03 Sep 2026 19:12:15 GMT
```

`npm run probe` is a plain Node script and does not read `.env.local`, so source
it first:

```sh
set -a && . ./.env.local && set +a && npm run probe
```

Google is asked only when `GOOGLE_WEATHER_API_KEY` is in the environment, the
same way `npm run probe:transit` treats `REJSEPLANEN_ACCESS_ID`; without it the
line says so and the run carries on, which is what the display does too. The
probe asks Google directly rather than through `/api/weather`, so the key
travels in the query string and is scrubbed from everything printed.

The studio monitor has two separate signals, and the probe tells you which
applies:

| On screen | Meaning |
| --- | --- |
| A small rose dot blinking in the monitor's corner | The last refresh failed on every provider, or the forecast is more than 45 minutes old. The forecast shown is still the last good one. |
| Snow and NO SIGNAL on the monitor | There is no forecast at all: nothing stored, and nothing has answered since the page loaded. |

A failed refresh retries with backoff (20 s doubling to 5 min). The forecast is
never removed: the last good one stays on screen, is kept in device storage,
and comes back after a reload.

## Providers and their quotas

Four forecast providers, asked in order until one answers with a payload that
parses. The order and the reasons are in `lib/data/forecast-sources.ts` and
`lib/data/daily-forecast.ts`, and the limits in [DEPLOYMENT.md](DEPLOYMENT.md).

| Provider | Carries | Limit | Failure seen |
| --- | --- | --- | --- |
| Google Weather | Hours and the week, through `/api/weather` | 10,000 calls a month free, then metered | none yet |
| DMI forecast EDR | Hours (Harmonie) | 500 requests / 5 s shared by every caller | `429 Server is busy` for the whole maintenance window 31 Aug to 10 Sep 2026 |
| Open-Meteo | Hours (same Harmonie run) and the week | **10,000 weighted calls a day per client IP address**, 5,000 an hour, 600 a minute | `429 Daily API request limit exceeded` |
| MET Norway Locationforecast | Hours and the week (its own model) | 20 requests / s per application; honour `Expires`; four-decimal coordinates | none yet |

**Open-Meteo counts every coordinate in a request as a call**
(`lib/data/open-meteo-quota.ts`), and its quota is per client IP address, shared by
the Fire TV, the development machines and every screenshot session on the same
home connection. On 3 September 2026 a day of screenshots against the old
forecast map — three hundred coordinates a load — spent the whole quota by the
evening, Open-Meteo answered 429 to everything, DMI was in maintenance, and the
display sat on a forecast from hours before. The map is gone; Home TV's own
spend is at most about 120 calls a day. Four things still stop that recurring:

1. **MET Norway** stands behind both DMI routes, for the hours and the week. It
   is a different model on a different quota.
2. **The last good answer is stored on the device** (`localStorage`, keys
   `home-dashboard:forecast-*`) and restored on load, so a reload costs nothing.
3. **`?weather=off`** for every capture that is not about the weather.
4. **One refusal locks Open-Meteo out for everyone on the device.** When it
   answers `429 Daily API request limit exceeded`, the hours and the week stop
   asking it until midnight UTC, when the counter resets. The lockout is shared
   through device storage (`home-dashboard:open-meteo-lockout:v1`,
   `components/open-meteo-lockout.ts`), and the `[weather]` line reads
   `Open-Meteo daily limit, not asked again before 02:00`.

## Why is LEAVE NOW never on?

Because no watched bus is in its window. LEAVE NOW joins the running order —
twelve seconds after the studio and twelve after the week — only when a departure on one of `LEAVE_NOW.boards` in `lib/tv/script.ts` is
between `fromMinutes` and `toMinutes` away, and never between 23:00 and 06:00.
Out of the box that is the 184 towards Lyngby, three to six minutes before it
leaves: change the boards to the journeys the household actually makes. If the
ticker shows the bus but LEAVE NOW never comes, compare its countdown against
that window; if the ticker shows dashes, the board is expired and nothing
goes on air on a time that may be wrong. `?scene=leave` shows the scene
whatever the buses are doing.

## Remote debugging on the Fire TV

Silk is Chromium. With ADB debugging enabled on the stick,
`adb connect <ip>` then `chrome://inspect` in a desktop Chrome lists the
display's tab, and its console shows the same `[weather]`, `[week]` and
`[transit]` lines the screenshot script prints with `--console`. Device storage
can be cleared from there too, which is the one way to force a fresh fetch of
everything.

## Guardrails that run on their own

The hooks in `.claude/settings.json` (`scripts/hooks/guard-generated.mjs`,
`scripts/hooks/guard-bash.mjs`, `scripts/hooks/lint-changed.mjs`), the lint
rules in `eslint.config.mjs`, and the two checks `scripts/check-rules.mjs` and
`scripts/check-docs.mjs` apply to any agent working here, not only to
`npm run check`. What each one enforces is listed once, in
[AGENTS.md](../AGENTS.md#rules-that-are-enforced-for-you). The Stop hook judges
the files this session wrote: each write is noted in a ledger under
`.cache/agent-turns/`, the stop checks that list and clears it when everything
passes.

How several agents share the work is checked in three ways, because it goes
wrong in three. `npm run check:rules` compares the ownership table with the
files, the agents and the hooks. `npm run agents:merged` looks at a finished
merge for what no test run shows: a file with two writers, a test lost or
brought back. Whether a session splits a request at all is behaviour, and only
real sessions show it: `npm run agents:rehearse` lists the requests in
`tests/fixtures/split-requests.json` with the decision expected of each, and
with `--run` asks a new session each one, refusing everything it tries to carry
out. That spends usage, so it is run by hand, after the rules change.
