# The poster

The display is one poster in the Bauhaus manner: flat shapes in red, yellow
and blue on paper, one typeface, an asymmetric composition. It replaced the
painted clock card, the rotating panel and the Tenant, which are still one flag
away at `?design=classic` (see [DEBUGGING.md](DEBUGGING.md#url-flags)).

It is one SVG in a fixed `1280 x 720` viewBox, the Fire TV's only resolution,
so every position is a number and nothing reflows. Day is warm paper with black
type; after sunset it turns black with cream type, so the wall is not a lit
panel in a dark room.

## What is where

| Part | Shows | Files |
| --- | --- | --- |
| The disc | A circle that runs off the top-left corner, with the clock and date on it. Its colour and what lies over it are the current hour's weather: sun, domes for cloud, teardrops for rain, dots for drizzle, diamonds for snow, bands cut out for fog, a half moon at night. | `lib/poster-weather.ts` (`heroSpec`), `components/poster-weather.tsx` (`Hero`) |
| The temperature | Black over the disc, the cloud and the paper alike, so it reads on all three. | `components/poster-weather.tsx` |
| The tag | The headline from `rainHeadline` in `lib/forecast-summary.ts`, in capitals on a tilted black block, broken onto two lines when long. A red dot beside it means the forecast is stale or the last refresh failed. | `tagLines` in `lib/poster-weather.ts` |
| 150S and 184 | Each direction is a line on a transit map that runs off the right edge. Every departure in the next hour is a stop at the time it leaves, with its clock time under it. The next one is filled and bold with "in 9 min" above it; a late one is red with "+2 min"; a cancelled one is a red ring with its time struck. In its last minute the countdown says "leaving". See "Nothing on top of anything" below. | `lib/poster-transit.ts` (`routeStops`), `components/poster-transit.tsx` |
| Line A | Drawn like the buses but for its rhythm only: a ring per train in the next hour, no times, and the headway where a destination would be. A cancelled train is a red ring. | `rhythm` in `lib/poster-transit.ts`, `serviceHeadway` in `lib/transit.ts` |
| The next eight hours | A fourth line along the bottom right: one stop per hour with the temperature inside, the line rising with it, yellow by day and navy after sunset. An icon appears only where the weather changes. | `stations` in `lib/poster-weather.ts`, `Hours` |
| The week | Lollipops along the bottom left: each day's shape floats at its high on a scale the whole week shares, with a stick down to its low. | `lollipops` in `lib/poster-weather.ts`, `Week` |
| The corner | How old the departures are, only once that matters, and the forecast provider's credit. DMI's licence requires the credit; do not remove it. | `components/poster.tsx` |

## Rules it keeps

- **Colour is for trouble.** Red marks NOW, a late or cancelled departure, a
  stale forecast. Everything that is fine is drawn in the line's own colour or
  in black.
- **One vocabulary.** Every weather drawing, from the 40 px hourly icon to the
  disc, is built from the same shapes in `components/poster-shapes.tsx`. The
  raindrop is a circle with two tangents at 45 degrees (`teardropPath`), so its
  point runs into the curve with no corner.
- **Once a minute.** Nothing on the poster shows seconds, so what it draws is
  worked out per minute and the parts are memoised: the stick does not
  re-render the whole tree every second.
- **Departures read the real clock.** `?time=` pins what the poster shows, but
  the boards are real times, so they are judged against the wall clock.
- **Colours live in `app/poster.css`,** geometry in the components. Day and night
  are one set of custom properties overridden under `.is-night`.

## Nothing on top of anything

Every position is a number, so nothing moves out of the way by itself.
`routeStops` in `lib/poster-transit.ts` works out where each mark and word
goes, in the viewBox's own units, against these cases:

- **A bus leaving now.** Its dot stays at its time, but its clock time and
  countdown slide right until they clear the badge.
- **Buses bunched by a delay,** or a cancellation on the spot of the bus that
  runs instead. Drawing one ring over another reads as one bus, so the marks
  are spread just far enough apart to touch nothing, centred on their times
  (`spread`, the least-squares fit under the gaps). Line A's rings are spread
  the same way.
- **Two clock times that would overprint.** The next one's is placed first and
  always shown; each other is shown only if it clears every one already
  placed. A bunched pair shows one time under two marks.
- **A next bus most of an hour away.** Its countdown shares the band above the
  line with the destination, so it moves left until it clears the words.

The text widths are measured figures rounded up (`countdownWidth`,
`destinationWidth`). `tests/poster-transit.test.mjs` checks three thousand
random boards against all four, and `npm run audit` measures the real boxes
on the `poster-crowded` scene (`?transit=crowded`).

## Checking it

`npm run shot` captures the poster by default; `--transit-demo` fills the lines
with the synthetic board's delays and cancellation, and `--time 22:10` shows
the night palette. `npm run audit` covers four poster states (`poster`,
`poster-night`, `poster-crowded`, `poster-empty`) beside the classic ones, and
fails when any two words on the poster, two marks on a line, or a word and a
badge touch.
