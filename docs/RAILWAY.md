# The S-train and Vangede station

Line B runs through the town west of the square: out of the haze in the south, along
its cutting, to the island platform at Vangede, under the station house and Vangedevej,
and out of the picture under a road in the north. This page says how that works. The
town it runs through is in [TOWN.md](TOWN.md).

## Where what is

| What | Where |
| --- | --- |
| The line: tracks, heights, platform, tunnel, stairs, lift, the door to the street | `lib/street/town/rail.ts` |
| Trains and people, and the way in to both, the class `Railway` | `lib/street/trains.ts` and the folder beside it |
| How a train and its passengers look, and how they get into a frame | `lib/street/model/trains.ts` and the folder beside it |
| Rails, stones, slopes, masts and wires | `lib/street/model/town/railway.ts` |
| What the line goes under, and the way for people under it | `lib/street/model/town/tunnel.ts` |
| The platform with all that stands on it, and the station house | `lib/street/model/town/platform.ts`, `lib/street/model/town/station.ts` |
| What is in front of the house, and the car park behind it | see [TOWN.md](TOWN.md#what-is-by-hand) |
| What grows on the slopes | `lib/street/model/town/scrub.ts` |

## Places

Everything counts along the line: `d` metres from its south end and `off` metres to the
right of its middle, going north. `spotAt(d, off)` gives the place in the street, and
`locate(x, z)` is the way back. The track to Farum is on the right, at `halfAt(d)`, the one
into town on the left, and they move apart for the platform as they do on the map
(OpenStreetMap). Heights are over the sea.

**Actors count from the land.** The renderer adds `land(x, z)` to the height of every actor, and
the land does not know the cutting. `sink` in `lib/street/model/trains.ts` takes it off again,
for the trains, the people and all else that moves down there. The model of the platform
does the same with `sea` in `lib/street/model/town/railway.ts`.

`npm run town:build` keeps houses, hedges and trees off the slopes of the cutting.

## Trains

`lib/street/trains/timetable.ts` has the timetable. How often trains come is real: every ten
minutes on weekdays from 6 to 19, otherwise every twenty from 5 to 1, and every thirty in
the nights after Friday and Saturday. **The minutes are invented**, three past towards Farum and
four past into town, because no source for them was at hand. Each train is up to twenty seconds
early or, now and then, some minutes late, by a number that is always the same for it. After
eight in the evening half a train runs, with four cars.

A train is a few numbers (`lib/street/trains/run.ts`), and runs whether anybody looks or not. It comes
at 90 km/h, brakes for its mark, opens its doors, and waits for at least seventeen seconds
and for whoever is getting in or out. Doors that meet somebody open again. Every axle is put on
the track by itself and each car stands between two of them, so the train bends with the line.
There is an actor for every car, `train:farum:0` or `train:city:0` being the front one, and three
models of each: with an inside, with panes, and for far away.

Litra SA has the measures of the real one. **The face of it is from memory**, and so is the length
of the half train.

## The station

There are people only while a camera is near enough to see them: `Railway.look` is told where
the one on screen is, and the next one. When it comes, the platform has those on it who would
have come since the last train. When it has gone, there is nobody again.

Nobody follows a script. Each has a number from `lib/street/who.ts`, a train they want, and
decides by what is there (`lib/street/trains/minds.ts`): where there is room to wait or to sit,
under the roof if it rains, when to look for the train, which door has the fewest people before
it, and whether to run. They let the others out first. Some miss it, and wait for the next.
They come and go by the stairs, by the lift and by train, never out of nothing. How many there
are goes by the hour: into town in the morning, back in the afternoon (`lib/street/trains/riders.ts`).

`Railway.enterStation(who, way)` sends somebody from the town down to the platform, and
`Railway.leaveStation()` gives the number of somebody who has come up and is about to walk out.
`stationDoor` says where that door is. Until anybody asks, those who come up are forgotten.

## Seeing and checking it

`npm run town:view -- --train 2026-12-23T08:15:44+01:00 "[-716.1,-614.5,-1,-723.4,-642.6,-2.9]"` draws the
station as it is at that moment, with its trains and people. Heights there count from the land, so
down on the platform they are negative. Tests: `tests/street-town-rail.test.mjs`
for the line, `tests/street-trains.test.mjs` for an hour of trains, `tests/street-trains-station.test.mjs`
for an hour on the platform, and `tests/street-model-trains.test.mjs` for how it all looks, and that
nothing stands where a train goes.

## The station and the town

`changeOver` in `lib/street/model/frame.ts` joins the two at the door of the station,
`stationDoor` in `lib/street/town/rail.ts`, which both sides use. Whoever comes up from a
train is handed on by number (`Railway.leaveStation`) and walks out as one of the townsfolk
(`Townsfolk.bring`). While as many of those are out as there may be, the next ones wait in
the hall, where nobody sees them. They walk along the forecourt, round one end or the other of the
railing (`ways` in `lib/street/town/forecourt.ts`). Whoever goes in at that door (`Townsfolk.gone`) comes down
the stairs a moment later (`Railway.enterStation`), if a camera is near enough for anybody to
be at the station at all.
