# Home TV

Since December 2026 Home TV is at `/tv`; the main address shows the level
([LEVEL.md](LEVEL.md)). Everything below is as it was.

The display is a small television channel. Ramona, the anchor, sits at a desk
in a pixel-art studio — curtains at the window, an ON AIR sign, a sunburst
backdrop, a microphone, a cat asleep on the desk — and reads out the next bus
and the weather; a weather wall, the week ahead and a LEAVE NOW segment take
turns with her; the time, the temperature and every departure stay on screen
throughout. It is drawn in the
style of a SNES game — EarthBound's small, round-headed characters — on a grid
coarse enough that every pixel is meant.

```text
components/home-tv.tsx     data in, one timer, the canvas         the only part with effects
lib/tv/script.ts           what is on air and what she says        pure, tested
lib/tv/scenes.ts           the four scenes, drawn into a frame     pure, tested
lib/shared/tv-art.ts              the palette, Ramona, the icons          pure, tested
lib/shared/pixel.ts               framebuffer, shapes, fonts, sprites     pure, tested
```

## The grid

Everything is drawn into a **160 x 90** framebuffer (`TV_WIDTH`, `TV_HEIGHT` in
`lib/tv/scenes.ts`) and copied onto a canvas of the same size, which
`app/globals.css` scales by exactly **eight**, edge to edge: 1280 x 720 on the
Fire TV. A whole factor is what keeps every pixel the same size;
`image-rendering: pixelated` is what keeps it square rather than smoothed.

Televisions may crop the outer few percent of the picture, so nothing that has
to be read sits within two pixels (sixteen screen pixels) of an edge. It was
drawn at seven with a margin at first; the screen looked unfinished with a
border round it, and a TV that crops more than this is better fixed by its
"Just Scan" or "Screen Fit" setting ([DEPLOYMENT.md](DEPLOYMENT.md)).
`npm run audit` fails a scale that is not whole and a canvas that does not fill
the screen.

The bottom of every scene is the broadcast layer: Ramona's speech bubble from
`BUBBLE_TOP` (y 58) and the ticker from `TICKER_TOP` (y 81). Everything a scene
shows sits above y 58.

Nothing antialiases. A pixel is inside a shape or it is not, decided at its
centre (`lib/shared/pixel.ts`), so the only colours on screen are the palette's, and
the audit fails any other.

## The palette

About thirty-five colours in ramps (`PALETTE` in `lib/shared/tv-art.ts`): a shadow,
a base and a light for each material — pink hair, skin, wood, leaves, sea,
sky — which is what lets a handful of pixels read as something rounded and lit
from the top left. A colour that is not in the palette is not on screen, and
the audit fails one that is. Reach for the ramp a material already has before
adding a colour.

## Ramona

Ramona is an EarthBound-style overworld sprite: 14 x 23 pixels of fill before
her outline, a head half her height, two one-by-two dots for eyes, a two-pixel
smile, blush, two-tone hair with a shine, a shaded jacket with its stripes, her
bag's strap across her and the star bag at her hip. She is authored once as ASCII in `lib/shared/tv-art.ts`, where each letter
names a colour, and every pose is that drawing with a few pixels edited — an
arm moved, a boot lifted, the eyes closed. The outline is added afterwards,
around whatever the pose's fill is, so a new pose never needs one drawn by
hand. Every pose is placed by the corner of the authored grid rather than its
outline, so swapping poses never makes her jump.

| Pose | When |
| --- | --- |
| any, talking | While the bubble is typing, every pose swaps to its talking twin four times a second: the two-pixel smile narrows to a little "o" and back. One pixel is all a face this size can take; a dark open mouth was tried and read as a wound. When the page is finished she stops, and with reduced motion she never starts. |
| `idle`, `blink` | Between lines in the studio. A blink every four seconds, for one frame, and nothing else, so the moments she does move read as moments. |
| `wave`, `waveLow` | The first second and a half of every new page of the bubble, alternating. |
| `point`, `pointBlink` | At the weather wall and the week, holding a pointer to home or to the warmest day. |
| `runA`, `runB` | LEAVE NOW, alternating, with speed lines and a drop of panic. |

She is drawn small on purpose: a bigger anchor drawn from shapes was tried and
read as less charming. The brief is chunky pixels with care in them — shading,
highlights, props with something to notice — rather than more, smaller pixels.
A new pose is a few edited pixels, not a new drawing. On the weather wall and
the week she stands on a wooden crate, so that her pointer reaches the map
above the hour cells rather than across them.

Ramona Flowers is Bryan Lee O'Malley's character. She is here as fan art on a
private household display.

## The scenes

| Scene | What is on it | On air |
| --- | --- | --- |
| `studio` | The desk, Ramona, a window onto Copenhagen whose light follows the sun and whose weather follows the forecast, and a monitor with the temperature now. | 30 s of every cycle |
| `weather` | A pixel map of home's corner of North Zealand, framed as the old forecast map was — Hillerød at the top, Copenhagen at the bottom, the Øresund down the right, the A line dotted between them — projected from real coordinates at about 0.75 km a pixel. A rain cloud drifts in from the west when rain is in the next eighteen hours, the sun sits there when none is, and home carries the temperature. Beside it, the next hours as a list three hours apart. | 20 s, when there is a forecast |
| `week` | The next seven days as cards, the warmest one lit pink. | 15 s, when there is a week |
| `leave` | LEAVE NOW: a flashing banner, the bus at the stop with its countdown, Ramona running for it. | 12 s, twice a cycle, while a watched bus is in its window |

The running order is a fixed cycle read off the clock (`onAir()` in
`lib/tv/script.ts`), so it needs no state and survives a reload where it was. A
scene with nothing to show leaves the cycle rather than appearing empty.
`?scene=` pins one ([DEBUGGING.md](DEBUGGING.md)).

Every scene carries the same broadcast layer, and keeps it small: the clock on
its badge in the top right (with the temperature under it in the studio),
Ramona's speech bubble, and the bus ticker, which scrolls a pixel a frame along
the bottom with every board's next departure (`tickerText()`). There is no
channel tag and no segment tag: the channel's name is on the desk, each board
carries its own title (TONIGHT, THIS WEEK), and LEAVE NOW is its own banner.
The rows they took went to the map, the week and the window.

## What she says

`messages()` writes one or more thoughts per scene from what is known: a
greeting for the time of day and the next bus, the temperature and the rain
headline from `lib/data/forecast-summary.ts`, the warmest and wettest day, and the
first disruption on any board. The bubble wraps them to its width and pages
through them two lines at a time, six seconds a page, typing each page out at
a character every 35 ms. Everything is upper case because the font has no
lower case. When a source is missing she says so — "The forecast is off the
air." — rather than the bubble going quiet.

## LEAVE NOW

`LEAVE_NOW` in `lib/tv/script.ts` names the boards worth putting on air and
the window that makes leaving the right advice: by default the 184 towards
Lyngby, three to six minutes before it leaves, and never between 23:00 and
06:00. **Change the boards to the journeys the household actually makes.**

While a watched bus is in its window, LEAVE NOW joins the running order twice
— after the studio and after the week — for twelve seconds each, rather than
taking the screen over. The first version did take it over, and a programme
stuck on one scene for the whole walk window stopped being a programme; the
ticker carries the countdown in between. The countdown is the same one the
ticker uses, so a cancelled or expired departure never sends anyone running.

## Fonts

Two bitmap fonts in `lib/shared/pixel.ts`. `FONT_TEXT`, 5 x 7, is everything that is
read rather than glanced at: what Ramona says, the ticker, the titles, the
clock, and the LEAVE NOW banner at double size. At eight screen pixels to a
grid pixel its capitals are 56 px tall. `FONT_SMALL`, 3 x 5, is only for the
numbers and short labels in tight cells, where digits read well and words did
not: the first version set everything in it, and it was not legible from the
sofa. No web font is loaded. Upper case only, with Æ, Ø and Å, because the
destinations need them. Letters that are easy to confuse are drawn differently
on purpose — S and 5, 0 and O, 0 and Ø, 8 and B, M and N — and a test holds them
apart: `150S` read as `1505` when S and 5 shared a glyph, and `HILLERØD` as
`HILLER0D` when the zero had a slash.

## Motion

The canvas is painted eight times a second (`FRAME_MS`, 125 ms) by one
`setInterval` in `components/home-tv.tsx`, torn down with the component, and
skipped entirely while the page is hidden. Pixel art moves in steps, so eight
frames a second is the style rather than a compromise, and it is the Fire TV's
budget besides. Nothing on the canvas re-renders React: React holds the data,
the timer reads it through a ref and draws.

Every animation is a function of the clock: the blink, the wave, the clouds
drifting across the window, the rain falling past it, the steam off the mug,
the cloud crossing the map, the bus idling, the banner flashing twice a second.
With `prefers-reduced-motion` all of them hold still, the ticker stops
scrolling, and the bubble shows each page whole instead of typing it. `npm run
motion -- --reduced-motion` fails if anything but the clock and a page turn
changes.

## When something is missing

| Missing | On screen |
| --- | --- |
| The forecast, never loaded | Snow and NO SIGNAL on the studio monitor; the weather wall leaves the running order. |
| The forecast, old or failing to refresh | The last good forecast, with a rose dot blinking on the monitor. |
| The week | The week leaves the running order. |
| Departures | Dashes on the ticker for a board past its expiry, "BUS TIMES ARE OFF THE AIR" when there are none at all. LEAVE NOW never fires on a time that may be wrong. |

The provider credit is not drawn: it is a link in the page beside the canvas
(`.tv-credit`), naming whoever answered and pointing at their terms, as DMI's
CC BY licence asks.

## Changing it

| To change | Start here | Check with |
| --- | --- | --- |
| A colour | `PALETTE` in `lib/shared/tv-art.ts` | `npm run audit` |
| Ramona, or a new pose | `RAMONA` and `RAMONA_POSES` in `lib/shared/tv-art.ts` | `tests/tv-art.test.mjs`, `npm run shot` |
| A scene's layout | `lib/tv/scenes.ts` | `tests/tv-scenes.test.mjs`, `npm run audit -- --shots` |
| What she says | `messages()` in `lib/tv/script.ts` | `tests/tv-script.test.mjs` |
| How long a scene is on air | `SCENE_MS` in `lib/tv/script.ts` | `tests/tv-script.test.mjs` |
| Which bus puts LEAVE NOW on air | `LEAVE_NOW` in `lib/tv/script.ts` | `?scene=leave`, `tests/tv-script.test.mjs` |
| A glyph | `FONT_SMALL`, `FONT_LARGE` in `lib/shared/pixel.ts` | `tests/pixel.test.mjs` |
| The frame rate or the scale | `FRAME_MS` in `lib/tv/scenes.ts`, `.tv-screen` in `app/globals.css` | `npm run motion`, `npm run audit` |
