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
| The inside of a car, and good places for a camera in it | `lib/street/model/trains/cabin.ts` and what is beside it, `lib/street/model/trains/places.ts` |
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

## A ride with it

Now and then, about once in an hour or less, the camera gets in (`lib/street/camera/rigs/aboard.ts`). A
train into town that is due draws it to the station (`expects` in `lib/street/camera/abroad.ts`).
There it waits on the platform where there is no roof over it, walks along to where a door will be
while the train comes in, lets everybody out, goes in, looks round, and sits down by a window once
the train is on its way. Out on the open line it leaves through that window, rises over the wires
between two masts and lets the train go. It takes the trains as they come: none is ever sent for it.
`/?shot=aboard` waits for one and nothing else.

The land over the cutting is drawn as if there were none. So whoever asks how high the ground is
under a camera there asks `ground` in `lib/street/camera/guard.ts`, and not `land`.

## Inside a train

A camera can ride along. While it is in a car (`within` in `lib/street/model/trains/places.ts`),
every car of that train is drawn from inside and none of them has its red shell, so one looks along
the whole open train and out of every window. The car that the camera is in, and the next one if it
is near, are the full model (`cabinOf(end, true)`, up to 350 faces), and the rest have a quarter of
that. Other trains stay as they are. The small model is also what shows through the windows from
outside, and whoever stands before an open door already sees the full one, so nothing changes as
the camera steps over the threshold.

Whether a camera is in a train needs its height as well, or one on a bridge over the line would
be in it: `eyeY`, over the sea. Without that nobody ever is.

`PLACES` has the good places, for a car between two others or for the first one, and `ride(train,
car, place, out)` says where in the world that is just now. From each of them nothing is nearer
than the lens can take, also when the camera turns by its `swing`, and nobody sits there: the tests
check both. People who got in at Vangede do stand by the doors, and may walk close past.

It is lit by its own lamps, by day as by night. `indoors` on a mesh (`lib/street/render/mesh.ts`)
keeps the shadows of the houses and the pools of the street lamps off it, and rain and snow
behind its windows.

**After photographs**, all on Wikimedia Commons, looked at in December 2026:

- [Interior of 4th generation S-train 01](https://commons.wikimedia.org/wiki/File:Interior_of_4th_generation_S-train_01.jpg)
  to [07](https://commons.wikimedia.org/wiki/File:Interior_of_4th_generation_S-train_07.jpg), taken on line B in June 2024
- [Inside of a 4th Generation S-Train](https://commons.wikimedia.org/wiki/File:Inside_of_a_4th_Generation_S-Train.jpg), with the screens, 2019
- [S-tog 4de generatie interieur I](https://commons.wikimedia.org/wiki/File:S-tog_4de_generatie_interieur_I.jpg)
  and [4th generation S-train inside](https://commons.wikimedia.org/wiki/File:4th_generation_S-train_inside.jpg), with passengers
- [DSB S-tog balkon](https://commons.wikimedia.org/wiki/File:DSB_S-tog_balkon.JPG), the partition by the door

Seen in them: the benches with an oval back in speckled dark blue, two by two face to face, with a
steel hoop at the aisle; the turquoise doors with round windows between leaning dark blue pillars;
the turquoise partition under the first bench, with a bin in it, a rail over it and glass doors; the
blue ceiling with holes in it between two rows of lamps; light grey walls, windows with round
corners, and a bar in the one beside the door; a rack on one side; the way through with its black
folds, narrow at the floor, and the black board over it with every station in slanting red; the map of
the lines over one door and a red poster over the other; the screens that hang from the ceiling; and
the room for bicycles, with folding seats along the walls, loops of rubber and white signs on the
floor. That there are three seats on either side of the aisle, and
rooms for bicycles at both ends of the train, was only read in a search engine's summary of
[a paper of the Ministry of Transport](https://trm.dk/media/nped0ykz/den-nye-s-banepdf.pdf). The trains being done up
since 2024 have darker seats, and are not what this shows.

**A guess**: all measures of what is in there, which were fitted to the windows and doors of the
model; the wall behind the driver; what the screens say, which is not in any picture word for word;
the writing on the poster; the lines on the map, which are only colours; and which car has the
folding seats on which side. The glass doors in the partitions stand open, and their glass is
not drawn.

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
for an hour on the platform, `tests/street-model-trains.test.mjs` for how it all looks, and that
nothing stands where a train goes, and `tests/street-model-trains-cabin.test.mjs` for the inside.

## The station and the town

`changeOver` in `lib/street/model/frame.ts` joins the two at the door of the station,
`stationDoor` in `lib/street/town/rail.ts`, which both sides use. Whoever comes up from a
train is handed on by number (`Railway.leaveStation`) and walks out as one of the townsfolk
(`Townsfolk.bring`). While as many of those are out as there may be, the next ones wait in
the hall, where nobody sees them. They walk along the forecourt, round one end or the other of the
railing (`ways` in `lib/street/town/forecourt.ts`). Whoever goes in at that door (`Townsfolk.gone`) comes down
the stairs a moment later (`Railway.enterStation`), if a camera is near enough for anybody to
be at the station at all.
