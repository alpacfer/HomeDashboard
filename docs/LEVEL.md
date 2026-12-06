# Today is a level

The display as a platform game that plays itself. It is the main page, `/`,
and shows the same information from the same hooks: the time,
the weather now, six forecast hours, the week, three bus boards and the train.
A fox in a blue scarf runs to the right for ever; once a minute she comes round
to all of it again, and everything between is different every time.

It was built in December 2026 as a redesign of Home TV, which was judged
confusing and boring, and took the main address the same month. Home TV is
kept whole at `/tv`; nothing in it was changed for this.

## What is on screen

One 320 x 180 canvas, scaled by exactly four to 1280 x 720. Words in the level
are the 5 x 7 font at twice its size, 56 screen pixels tall, which is what Home
TV's words are. The header and footer are the same font at its own size, half
that: at full size they crowded the level and the footer had to turn pages.

| Where | What |
| --- | --- |
| Header, 11 rows | The clock, the date, the temperature now and its icon. |
| The level, 147 rows | Everything below. |
| Footer, 22 rows | Four cells, two by two, always all there: each bus board with as many of its next departures as fit, up to three, and the A train's one word. Nothing in it moves but the line along the bottom edge, which fills as the minute passes. |

## The minute

`CYCLE_SECONDS` in `lib/level-world.ts` is sixty. The running order is fixed and
the last stretch takes whatever time the others left, so the loop stays a
minute whatever the data makes of each section; `tests/level-world.test.mjs`
holds it to within three quarters of a second.

| Order | Section | How it shows its information |
| --- | --- | --- |
| 1 | Bus 184 to Lyngby | One bus. She hops onto a spring, lands on the roof, and it carries her. Its blind says the line and destination; its windows hold every departure in the next hour as a clock time, four to a deck, up to three decks. A late departure is orange, a cancelled one red and struck through. The bus holds still on the screen while it drives, which is the time there is to read it. |
| 2 | Obstacles, 3.5 s | From the bag, below. |
| 3 | The train | Only whether it is on time. On time it is green and carries her; late it says by how many minutes, stands in the station steaming, and she climbs over it. Cancelled and no data have their own words. |
| 4 | Bus 184 to Nørreport | As the first. |
| 5 | Six forecast hours | Six stretches of ground, three hours apart. A gate gives the hour, the icon and the temperature; the ground is as high as the hour is warm; the sky and the weather over that stretch are the hour's own. Frost is slid across, rain is floated through under an umbrella, snow has a snowman to clear. |
| 6 | Bus 150S to Nørreport | As the first. |
| 7 | The week | Seven columns standing in the water, as tall as each day is warm, with the day written down each: the name, the icon, the high in amber and the low in blue. |
| 8 | Obstacles, the rest of the minute | From the bag. |

The buses and the train are the ones in `WATCHED_BUSES` and `WATCHED_TRAIN` in
`lib/level-facts.ts`. Change those, not the drawing.

## Why she cannot fail

Nothing simulates physics. Every piece the generator lays down comes with the
move that clears it: a jump with its take-off, landing and height, a stretch to
slide through at a pace, a thing to ride. The runner follows that script. A
jump's arc is `y0 + (y1 - y0) p - 4 h p (1 - p)`, so its height is chosen where
the piece is made, to clear the corner it leaves or the corner it reaches.

The test plays an hour of the demo data and seven minutes of each awkward case
(no data, twelve departures a board, a cancelled train, a heat wave, a week of
one temperature) and fails on a step onto nothing, a jump begun late, a foot
inside the ground, or her head above the header.

## The bag

Thirteen obstacles in `FEATURES`: a gap, a hop over something, a vault over
something tall, a creature to land on, a ledge, two islands, a bridge that
drops behind her, a barrel that fires her over spikes, a departure sign hung
too low to run under, a raft, a wire to slide down, a spring through the
minutes to the next bus set out in coins, and a bunch of balloons. The bag is
shuffled and emptied before it is refilled, so none comes back until all have
been. Two of them carry information again: the low sign and the coin number
each name a board and its next bus.

What stands in the way is drawn from `lib/level-art.ts`: seven creatures, seven
low pieces of street furniture, five tall ones and a snowman. Each is drawn
once in three letters of shading and recoloured through ten ramps of the
palette, so a level rolls among about 190 looks. To add one, draw it there and
add it to `SKINS`; the test holds it to the size its jump can clear.

## Rules of the picture

- **The palette.** Every colour is in `PALETTE` (`lib/tv-art.ts`), and
  `tests/level-draw.test.mjs` fails a frame with any other or an unpainted pixel.
- **The road ahead of a bus is clear.** Nothing stands where a bus will drive.
- **A spring is hopped onto.** She lands on its pad from a short jump; she
  never walks into one.
- **Whole pixels.** She runs two grid pixels a frame at thirty frames a second,
  so the ground moves by the same step every frame, and what she rides does not
  move on the screen at all.

## How it runs

| Piece | Where |
| --- | --- |
| What the level shows, from the live data | `lib/level-facts.ts` |
| The generator and the runner | `lib/level-world.ts` |
| The fox, the creatures, the furniture | `lib/level-art.ts` |
| Every pixel | `lib/level-draw.ts` |
| The canvas, the animation frame, the hooks | `components/level-game.tsx` |
| The page | `app/page.tsx` |

`components/level-game.tsx` steps the level in fixed thirtieths of a second
from one animation frame, cancelled in the effect's cleanup, and draws nothing
while the page is hidden. The level is one long-lived object that is mutated:
what is behind her is dropped every step, and coordinates are brought back to
the origin once a loop, so a display left on for weeks neither grows nor drifts.
She waits up to four seconds at the start for the first data, so the first bus
is not driven empty.

Under reduced motion the level is a slide show of itself: a still, and five
seconds later the still from five seconds on.

This is more work for the Fire TV Stick than Home TV: four times the pixels,
thirty frames a second instead of eight. It was built that way on purpose, to
be tried on the device. If it does not hold thirty there, `STEP_SECONDS` and
`SPEED` in `lib/level-world.ts` are the two numbers to change together.

## Looking at it

The dev server must be running. No capture should ask a weather provider:

```sh
npm run shot -- --offline --transit-demo --url "http://127.0.0.1:3000/?at=4"
npm run motion -- --offline --transit-demo --url http://127.0.0.1:3000/
```

`?at=NN` runs the level NN seconds and holds it there, with a fixed seed, so
the same URL is the same picture: about 4 for the first bus, 14 for the train,
30 for the hours, 50 for the week. The other flags in
[DEBUGGING.md](DEBUGGING.md#url-flags) work as they do on Home TV, apart from
`?scene=`, which is Home TV's. `npm run audit` covers Home TV's scenes only, and those tools open `/tv`
unless given `--url`.
