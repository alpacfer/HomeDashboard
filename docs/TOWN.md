# The way to the Lidl

The street at `/` is a square, Kildegårds Plads, and from its western edge a town: Ellegårdsvej
down into the dip and up again to Vangede station, over the railway, and the Lidl at
Vangedevej 142. That is 1.1 km of road and some 1,200 houses, out to 215 metres on either side, all where the map has them, on
ground as high as it is there. It is far too much to hold at once, so it is made in parts.
The S-train and its station are in [RAILWAY.md](RAILWAY.md).

## What is kept and what is made

| | Where | How large |
| --- | --- | --- |
| The square, as before, up to `EDGE` (x = -160) | `lib/street/model/`, one mesh | 31,000 faces, always there; its smallest parts come in close by, see [DETAILS.md](DETAILS.md) |
| What stands where in the town | `lib/street/town/map.ts`, as text | 42 kB, 28 when packed |
| The town, in tiles of 128 m | `lib/street/model/town.ts` builds them | 40 to 3,950 faces each |
| The roads, crossings, stops, the Lidl's door | `lib/street/town/`, by hand | read by the model and by whoever moves |
| The houses that somebody comes out of | `lib/street/town/homes.ts`, by `npm run town:homes` | 21 of them |
| The car park of the Lidl | `lib/street/town/carpark.ts`, by hand | bays and who stands in them, the red rows, lamps, hedges, the house of the trolleys, the bicycle stand, the way round it |
| What grows round the Lidl and the station | `lib/street/town/grounds.ts`, by hand | trees, hedges, two lanes |
| What one knows the way by | `lib/street/town/wayside.ts`, by hand | about a hundred trees and thickets seen in pictures from the street |
| Round the back of the Lidl | `lib/street/town/dalstroget.ts`, by hand | Dalstrøget with its bumps, the kindergarten, the pitch, cars at the kerb |
| How one walks up to the station | `lib/street/town/forecourt.ts`, by hand | railing, bicycles, lamps, the ways in |

A tile is built from the text when a camera comes near and forgotten when it has gone. The
mesh of the square carries `beyond`, which says what tiles there are and builds one in small
steps: see `Beyond` in `lib/street/render/mesh.ts`. Nothing is fetched, and the server knows
nothing of it.

## The map data

`npm run town:build` writes `lib/street/town/map.ts`. It asks OpenStreetMap for the outlines
and Mapterhorn for a laser scan of the ground, once, and keeps the answers in `.cache/town/`;
`--refresh` asks again. `--draw plan.png` draws a plan of the result. All the thinking is done
there, on a computer that has the time for it:

- **Houses** are the smallest rectangle round each outline, turned so that the front looks at
  the nearest street. One that goes round corners is cut into slices. The map knows no
  heights or roofs, so the kind (cottage, bungalow, villa, cube, terrace, flats) follows from
  the size and from chance.
- **Hedges, fences and drives** run along the back of the pavement in front of each garden and
  back between two of them, wherever nothing is in the way. The map has fifty of them.
- **Trees** stand where there is room.
- **Near home nothing is left to chance**: within some 300 m of the square the hedges between the
  gardens and the crowns of the trees are where a picture from the air has them. They are in
  `data/street-gardens.json`, and `measured` in `scripts/lib/town-place.mjs` says how far that goes.
  Only the fronts along Ellegårdsvej are dressed from street-level pictures instead
  (`lib/street/town/fronts.ts`).
- **Side streets** go over the creek, which is in a pipe there. All else keeps off it.
- **The ground** is a net of triangles with corners 32 m apart, set so that it lies closest to
  the scan on the roads: 8 cm off on average. A finer net was no better to look at and folds
  every road more often. The railway cutting is left out of it: the model digs it.

Chance is always the same for the same place, so a house looks the same each time its tile is
built. `lib/street/model/town/homes.ts` puts each together from some sixteen walls, nine
roofs, eight trims, eight doors, three kinds of ridge, dormers, rooflights, panels, porches
and what was built on later. One beside the bus route has all of it, thirty to sixty faces;
one a street away is ten.

## The square, as it was measured

East of `EDGE` there is no map text: the lists in `lib/street/plan/` are read by the model and
by everybody who moves.

| | Where | From |
| --- | --- | --- |
| Houses, what is built on to them, sheds | `houses.ts` | outlines of City of Copenhagen and GeoDanmark (CC BY 4.0) |
| Hedges and trees of the gardens | `gardens.ts` | measured on pictures from the air |
| The gym: door, steps, terrace, bays and bicycle stand | `gym.ts` | the outline, and pictures from the street |
| The car park next to the corner block | `lot.ts` | the same |
| The end of Kongelysvej: flats, yards, turning circle | `kongelysvej.ts` | the same; it goes on west of `EDGE`, and `lib/street/model/deadend.ts` builds both halves |
| The block of the pizzeria: car park, roof for bicycles, shed, firewood | `lib/street/pizza.ts` | the same; built in `lib/street/model/pizzeria/court.ts` and `lib/street/model/pizzeria/yard.ts` |
| Trees of a kind one knows: birches, spruces | `greenery.ts` (`specimens`) | pictures from the street |
| Lines, arrows and words on the road | `lib/street/model/paint.ts` | pictures from the air |

Kongelysvej is a dead end: nobody comes out of it who has not driven into it. To compare any of
this with a picture from the air, `npm run street:above` draws it as a plan, a metre a metre.

## The creek

Gentofte Rende runs behind Kongelysvej in a ditch, from the woods in the north down to
Ellegårdsvej and on past Merianvej. On the side of the allotments goes a way of asphalt for bicycles
and people on foot, with lamps; on the other a walk of gravel with benches; behind the last
house of Kongelysvej a crossing of bricks joins the two, and a short way with a gate leads there
from the turning circle. `lib/street/town/creek.ts` has all the lines,
`lib/street/model/town/creek.ts` digs the ditch and draws it. People walk there by the net of
`lib/street/people/town/net.ts`, and one bicycle in ten from the square takes it, by
`lib/street/physics/bikes/creek.ts`: both turns are to the right, so nobody has to cross the road.

## Who lives there

Most of the houses are only to be looked at. In 21 of them somebody lives: along the four main
roads, each with a drive that a car fits into, a front door that one can walk to from it, and a doorstep
that is neither under the lawn nor a storey above it.
`npm run town:homes` finds them on the map and writes the table in `lib/street/town/homes.ts`,
with the drive, the door and the way between the two. Run it after `town:build`, or after a
change to where a door is (`lib/street/town/plots.ts`); a test says when it is out of date.
Their drives are kept clear, nothing small stands on their paths, nobody parks at the kerb
across them, and a path of flagstones is laid to the door. The door opens when they go in or out.

Ten people live in them, others each time the page is loaded. When the fridge is empty they go to
the Lidl by car, by bicycle, on the 164 or on foot, and come home with a bag; whoever has a car
also drives off to work or elsewhere, off the map, and comes back. How they decide, and how a car
gets into a drive or a bay that nobody told it about, is in
[ARCHITECTURE.md](ARCHITECTURE.md). Eight cars of the car park stand there for good; the other
bays are for those who come. `npm run street:trips` says who went and by what.

## What is by hand

The Lidl, the station, the bridge, the two crossings, the bus stops and the zebras were
measured on the map and looked up in street-level pictures. Bus 164 to Ballerup takes this
way: Kildegårds Plads, Kærvangen, Vangede St., left over the railway, right into
Kildebakkegårds Allé, and stops across the road from the Lidl. The 164 the other way comes
back by the stop at the station and Ellemosevej.

**Round the Lidl and the station nothing is left to the map alone.** It knows no hedge there,
few trees and none of what stands in between, and what the build guessed was wrong. So
`scripts/lib/town-place.mjs` keeps that ground free, and what is there comes from these:

| | Planted or placed in | Built in |
| --- | --- | --- |
| Slim hornbeams and a clipped hedge along Vangedevej, the lawn behind the shop | `lib/street/town/grounds.ts` | `lib/street/model/town/gardens.ts` |
| The shop itself, with the roof over its doors | | `lib/street/model/town/lidl.ts` |
| The wing along the allé: a kiosk, Lago di Garda and what else is let | | `lib/street/model/town/pizzeria.ts` |
| The car park, its red rows, and who stands there | `lib/street/town/carpark.ts` | `lib/street/model/town/lidlpark.ts` |
| Dalstrøget, the kindergarten, the pitch behind the shop | `lib/street/town/dalstroget.ts` | `lib/street/model/town/dalstroget.ts` |
| The forecourt: slabs, green strips, rows of bicycles, railing, S sign | `lib/street/town/forecourt.ts` | `lib/street/model/town/forecourt.ts`, `lib/street/model/town/bicycles.ts` |
| The car park behind the station, and the corner under the trees | `lib/street/town/grounds.ts` | `lib/street/model/town/yard.ts` |
| The black offices across the railway | | `lib/street/model/town/offices.ts` |
| Bushes and birches on the slopes of the cutting | | `lib/street/model/town/scrub.ts` |
| Lamps with two arms | | `lib/street/model/town/lamps.ts` |

A hedge in `grounds.ts` may say its own `height` and `luck` (its colour); one off the map gets
both by chance. A tree of the kind `slim` is as narrow as the hornbeams there. The two tiles
with the Lidl and the station are the fullest of all, some 3,950 and 3,850 faces of the 4,000
that `tests/street-model-town.test.mjs` allows: what comes in there has to push something out.

**People have reasons to be in the wing.** Whoever is about in the town (`lib/street/people/town/folk.ts`)
may buy something at the kiosk, sit down on the bench beside it, or fetch a pizza and eat it at one
of the tables outside while it is hot: by day, and while it is dry. The way there under the roof is
in `lib/street/people/town/net.ts` (`byWing`), and the places are in `lib/street/people/places.ts`.

## Seeing it

`npm run town:view -- "[x, z, height, look x, look z, look height]"` draws it from any place,
several at once, with `--light night` or `--weather snow`; `--count` lists the tiles with their
faces and how many steps it takes to build them. It draws through the loader of the page, as
a camera that stands still sees it, or one that moves with `--plate`. `--train` puts the trains
and passengers of a moment at the station. The small things are there as well;
`npm run street:details` is the tool for those.

## How it comes and goes

A tile is built when a camera comes near and forgotten when there is no more room: see
`lib/street/render/parts.ts`, and [ARCHITECTURE.md](ARCHITECTURE.md) for the whole of it. The
budget is counted in faces built, so that it is the same on every computer. One step of
`buildTile` in `lib/street/model/town.ts` cannot be split any further, so it must stay under
700 faces: `tests/street-render-parts.test.mjs` counts them, and drives a camera to the Lidl
and back.
