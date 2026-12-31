# Architecture and route map

HomeDashboard is a client-rendered Next.js display that runs continuously on a 16:9 screen. The default view follows a camera through Kildegårds Plads. The browser owns the display state and the server keeps provider credentials private.

It is deployed to a Render free-plan web service and viewed in the Silk browser on a Fire TV Stick (3rd Gen). Both ends of that chain are resource-constrained and shape most design decisions here. Read [DEPLOYMENT.md](DEPLOYMENT.md) before changing anything that affects bundle size, memory, animation, or polling.

## Routes and entry points

| URL or command | Source | Responsibility |
| --- | --- | --- |
| `/` | `app/page.tsx` | Mounts `KeepAwake` and `StreetDashboard` for the street views of Kildegårds Plads. |
| `/level` | `app/level/page.tsx` | Mounts `KeepAwake` and `LevelGame` for the platform game. See [LEVEL.md](LEVEL.md). |
| `/tv` | `app/tv/page.tsx` | Mounts `KeepAwake` and `HomeTv`: the display it replaced, kept whole. The debugging tools open this page by default. |
| `/tv?scene=leave` | `lib/shared/debug-flags.ts`, `components/home-tv.tsx` | Debug mode. Pins Home TV to `studio`, `weather`, `week` or `leave` and stops the running order. Unrecognised values are ignored. |
| `/?weather=off` | `lib/shared/debug-flags.ts` | Debug mode. No weather or week request is made, so a capture spends no provider quota. See [DEBUGGING.md](DEBUGGING.md) for every flag. |
| `/api/departures` | `app/api/departures/route.ts` | Server-side departure lookup: Rejseplanen when an access ID is set, Transitous otherwise or on failure, then normalization, filtering, and a two-minute public-result cache. |
| `/api/weather?kind=hours` or `days` | `app/api/weather/route.ts` | The Google Weather proxy, which exists because the key cannot ship to the browser. Asks about one fixed place, caches each kind for less than the asking hook's refresh, and remembers a failure for a minute so a burst of page loads does not spend the monthly tier. |
| `npm run facts:generate` | `scripts/generate-daily-facts.mjs` | Deliberate rebuild of the 366 daily-fact files. Not shown on screen at present; see [DAILY_FACTS.md](DAILY_FACTS.md). |
| `npm run shot`, `npm run audit`, `npm run motion`, `npm run probe`, `npm run probe:transit` | `scripts/` | Debugging tools: a headless-Chrome capture, the canvas audit, the paint-cadence measurement, and a check of every forecast and departure provider through the project's own parsers. See [DEBUGGING.md](DEBUGGING.md). |

The three displays share the data hooks. On the main page,
`components/street-dashboard.tsx` has two canvases, the street and what is written
over it: the clock, the weather and the bus board, 640 × 360, repainted only when
`lib/street/street.ts` finds that they say something new. It lets one of two draw.

**The graphics chip**, wherever there is one for WebGL 2 (`components/street-played.ts`),
at 1280 × 720. `lib/street/gpu.ts` lists the parts. Three threads share the work:

| Thread | Does | Code |
| --- | --- | --- |
| The page | Works out *moments*: where everybody and the camera are, fifteen to thirty times a second and 0.4 seconds ahead | `lib/street/gpu/teller.ts`, `parts.ts`, `wardrobe.ts`, `pacing.ts` |
| A builder | Turns the square and the town into lists of corners and textures, whatever is nearest to the camera first, and lets go of the small things it has left behind | `components/street-supply.worker.ts`, `lib/street/gpu/supply.ts` |
| A painter | Has the chip, the canvas of the street and the three that are written on. For every refresh of the screen it works out where everybody is between two moments, and draws that | `components/street-gpu.worker.ts`, `components/street-gpu/`, `lib/street/gpu/timeline.ts` |

So a moment that takes long costs nobody a picture, and the camera glides at 30 or 60 a
second over a street that is worked out at 15. For that everybody has a number that stays theirs from one
moment to the next (`Parts` in `lib/street/gpu/parts.ts`): whoever gets another one jumps
instead of gliding, and seems to tremble. The models, the light, the weather and the camera are the same as
for the other way to draw, and nothing in them knows who does.

Three things a chip needs that the processor did not. It draws all faces at once, so two in one
plane would flicker through each other: `lib/street/gpu/coplanar.ts` finds them and puts
the later one a step behind. And it draws from small copies of a texture what is far off
(`lib/street/gpu/skins.ts`), or the distance would crawl with every step of the camera. The lines,
arrows and kerbs on the ground are thinner than a pixel from thirty metres on, and four looks a pixel make
dots of them that jump: `lib/street/gpu/paint.ts` finds them, and they are laid over the ground by how much of
each pixel they cover (`mark` in `lib/street/gpu/shaders/solid.ts`). A new marking is one of them by itself if it
is flat, on the ground and `white`. The blue of a cycle lane goes the same way, under the paint, and so do the
letters on the shops, last of all.

When the browser takes the chip away it is opened again, and after four times in
a row the processor draws for ten minutes.

**The processor**, everywhere else, with reduced motion and with `/?gpu=off`
(`components/street-drawn.ts`). The street is then the renderer's own buffer, 640 × 360
or 320 × 180, scaled by CSS. The rest of this section up to the simulation is about that.
`Street.paint` serves the page and `Street.draw` gives the tools both in one
picture, so `npm run shot -- --street-frame`, `same` and `bench` show this one too.

Making a picture and showing it are two jobs. The page makes them for moments that are
evenly spaced and up to a third of a second away, as many as ten ahead, and a worker of
its own (`components/street-screen.worker.ts`) puts each on screen at its refresh. So a
picture that takes three times as long as the others costs one of those in hand, and
nobody sees it. `lib/street/reel.ts` holds both sides of that: `Reel` says which moment
the next picture is for, `Projector` which picture is on. `components/street-screen.ts`
opens the worker and sends it copies of the pictures; without `OffscreenCanvas`, or when
the worker fails or falls silent, the page shows them itself by the same
`components/street-show.ts`. With reduced motion there is one picture a second and one in
hand.

`lib/street/pace.ts` runs the animation on the timestamps of the screen, easing it
towards the wall clock and cutting when that was set or the device slept. It aims for
30 frames per second, always a whole number of screen refreshes apart. With only three
pictures left in hand, and the usual one taking all the time there is, it goes over to the
smaller street, before any picture is late. If they come late all the same it steps down
to 20 or 15. A step back up that held for
half a minute is tried again soon after the next slow spell; one that failed at once is
tried ever more rarely. `StreetView` makes the smaller one beside
the picture on screen, as it does the next still shot, so going over to it
costs no pause. The larger one comes back while the camera is on the move.
The simulation uses elapsed time at every cadence. It skips hidden frames.
Reduced motion holds
the camera and traffic still while the information pages continue to update.

`lib/street/street.ts` draws Copenhagen time, current weather and the next hour of
departures. `lib/street/plan.ts` defines the street layout and building
frontages. The houses, the car park and what grows are in
`lib/street/plan/houses.ts`, `lib/street/plan/lot.ts` and
`lib/street/plan/greenery.ts`. It checks oriented building plots against road corridors when
filling distant streets. Shop doors and walking paths share positions along
each wall. `lib/street/traffic.ts` supplies common paths for zebra markings
and people, cycle tracks and riders. It also times signals and expected
bus departures.
`lib/street/platform.ts` uses each bus's actual time alongside the kerb
to say when its doors open, and for how long.
`lib/street/agents.ts` samples from the session seed and signal cycle which cars are in
the street in the first moment, and the motorway below for as long as it runs. Everybody
else is only where they have driven, ridden or walked.

The people on foot live there.
`lib/street/people.ts` keeps the same forty for as long as the page is open, each
with a home, a pace, needs that grow (food, rest, fun, company, to get away) and
people they know. Whoever has nothing to do picks a place that serves what they need
most (`errands.ts`, from the list in `places.ts`), finds a way there over the pavements
and crossings (`paths.ts`), walks it leg by leg (`way.ts`), and does there what one
does: sits, eats, looks, waits for a bus and takes it. They come into the picture and
leave it only through a door, on a bus, or by the far end of a road. Each step is
steered past what stands and moves there (`steer.ts`, `ground.ts`), so whatever is drawn
where people walk needs an entry with `obstacle` or `post` in its model;
`tests/street-people-paths.test.mjs` finds the ones without. Whoever is held up tries, in this
order: wait, go round, give more ground, another way there, something else to do.
What they do about each other and about what happens in the road is in `company.ts`:
talk, stay with whoever they came with, look at a breakdown, get up after a knock and
wait at the kerb for the medic.
The steps are small and taken in order, so a jump of the clock moves nobody.

The crews of the rescue vehicles, and drivers who have broken down, are moved by
`lib/street/services/crew.ts`: out by the door that has room, round the vehicle to the
place they work at, and back in the same way. Nobody drives off without their crew.

**Nobody tells a car or a bicycle where to be.** Every car, bus and rescue vehicle has a driver
(`lib/street/physics/cars/driver.ts`), who has a character, a way to go and what they
have seen, and nothing else. What is in the folder `lib/street/physics/cars/`:

- **The roads.** `network.ts` lays every way that leads from one edge of the map to
  another, and `ways.ts` is what a way is: a line for the back axle, with the pace its bends allow, the lanes
  beside it, and the junctions on it.
- **Who comes.** `fleet.ts` keeps everybody. `journeys.ts` lets cars in at the edges, in
  bunches, more of them for some minutes and then fewer. `buses.ts` turns the real
  departures into buses that have to get to their stop through the same traffic, and
  the timetable then says when they really were there. `visits.ts` is for those who stop
  here, and `duty.ts` for those who are sent for.
- **Where they can stop.** `yards.ts` knows the car park, the petrol stations and the court
  of the pizzeria: the ground, the bays and the pumps, and no way into any of them. The
  driver finds that with `planner.ts`, a search over what the car can do next, forwards or
  back with the wheel this way or that, among whatever stands there now. No wheel leaves
  the ground that `yards.ts` calls open, which ends where the kerb is high. It is spread
  over many frames, and a way that was found before somebody else set off is thrown away.
- **What they see**, a few times a second and not exactly: `sight.ts`. Some look at a
  telephone now and then. At a junction they look right across it.
- **The corners of the car.** On a tight bend into a yard the front swings out beyond the
  lane, so there `outline.ts` moves the whole car along its way in thought and holds it
  against whoever stands near.
- **The way round something.** `passage.ts` puts down everything that stands in the road
  for good, a wreck or a delivery van, and looks for one line past all of it at
  once. If their lane has none it is shut from there on: they change lanes in time, those
  beside them let one in at a time, and the first in a queue that cannot move goes round
  with two wheels up on the kerb. Buses and lorries never do that. Whoever has to wait
  for a gap keeps the room to steer out, and whoever has come too close backs once, with
  the wheel the other way; those behind leave them the room for it.
- **What they make of it.** `gap.ts` is how close they drive up, `lanes.ts` when another
  lane is worth having, and `pilot.ts` everything else: lights, right of way, whether
  there is room behind the junction, and how to get out of a place where nothing moves.
- **What the car does.** `motion.ts` gives it weight. An engine pulls less the faster it
  goes, brakes only ever hold a car back, tyres share what grip there is between
  braking and turning, and rain and ice take some of that away. The nose dips and the
  body leans because of the forces, not because of what the driver means to do. A wheel
  against a kerb has to be lifted over it (`kerbs.ts`), which takes speed or a push from
  the engine; too slow, and the car stands against the stone.

So queues, waves that run back through them, overtaking, blocked junctions and dents
are what comes of it. None of them is written down anywhere, and none can be switched
off. Jams have to clear by themselves: `npm run street:motion -- --census` says if they do.
Kinds of vehicles, with their size, mass and power, are in `lib/street/chassis/makes.ts`.

Riders are made the same way, in `lib/street/physics/bikes/`: `tracks.ts` are the cycle
tracks and their lights, `riders.ts` keeps everybody, `rider.ts` is one of them, `sight.ts`
what they see and which line they take because of it, `pilot.ts` what they do about it, and
`motion.ts` what the bicycle does then. It cannot turn before it leans, its front wheel
steers and the back one follows, and both turn as far as it has rolled. `parking.ts` lists
the places where one can be left, read off the street: the stands, walls without a door or
a window, and lamps beside a track. `pathfinder.ts` finds the way to one and out again, over
a low kerb slowly and nearly straight at it, and over a high one only where there is no other
way. `errand.ts` takes the rider along it. Whoever stands before something and has no room
to swing out steps back, those beside and behind them make room for that, and somebody at a
stop line does the same for a bus that cannot get by their front wheel. A car or a bus that is
at an angle to the track, as in the middle of a turn, counts with its real outline and with
what it will sweep over from its tail on: the box around it can begin beside a rider while its
flank is right before their wheel.

**Whoever stops is a person with a reason.** `lib/street/people/wishes.ts` gives those who
ride or drive by the same needs as those on foot. If they are short of something that there
is here, `saddle.ts` (bicycles) or `wheel.ts` (cars) looks for a free place near its door.
They get off, or open the door and get out, fill up if they stand at a pump, and are one of
the people of `lib/street/people.ts` until they are back at what they came on.

`islands` in `lib/street/traffic.ts` are the refuges of the zebras at either end
of the bridge, for the model as well as the paths; on the bridges themselves there is only
paint. `keepRight` widens the lane beside them, and a test checks that no journey touches one.

The road is the lowest, a cycle track lies a kerb higher, the pavement another, and
the islands are as high as the pavement. `LEVEL` in `lib/street/plan/paving.ts` has the
heights, and `paved` the areas. `lib/street/model/kerbs.ts` lays them and sets a stone
wherever one is higher than the other; at crossings, at driveways and where a side street
comes out over a track the kerb is lowered.
Nothing else says how high a place is. `lib/street/model/ground.ts` reads it off the block
that was built, for the feet of people, for what lies about, and for every wheel by itself
(`tread` in `lib/street/chassis.ts`), so what is drawn is what they stand on. An actor
that sets `stands` counts its height from there.

The square is on a slope, and `lib/street/land.ts` says how high the ground is at
any place. Everything that moves is worked out as if the street were level. The
height is added when something is drawn: to the block as it is built, to each
actor by the renderer, and to the camera. A floor or a wall that has to be level
is built through `Model.level`. So a new face needs nothing, and a height that is
compared with one from the block must have the land taken off or added.

A vehicle also leans with it. It says where its axles are (`axles` on an actor), and
`lib/street/render/tilt.ts` finds the slope below them and turns all its parts about the
road together: wheels, body, doors, lamps, shadow. What is fixed to one, such as the car on
a recovery truck, is `aboard` it and takes its slope; `interact` sets that for whatever has a
`parentKey`. A bicycle climbs and never leans sideways, and people stand upright. So a new
kind of vehicle needs its `axles` and nothing else. A train follows its rails instead:
`carOn` in `lib/street/trains/run.ts` says how steep they are.

**Whoever is not in the picture is simulated for less.** Three in four of those on the move
never are. Once a frame is drawn, `watched` in `lib/street/model/frame.ts` tells the physics
where the camera on screen is and where it goes next (`StreetPhysics.look`), and for the
frame after it `lib/street/physics/watch.ts` says who counts as seen: whoever is in either view
or up to fourteen metres beside it, or within twenty of a camera, and for half a second more.
While a camera turns, the view counts as wider by what it turns in the next eight frames.
They move and think on every frame, with all of the physics. The others take turns, spread
evenly over the frames by a number each was given on arrival: every fourth frame within eighty
metres of the camera, every eighth beyond that. On their turn they do everything for the whole
time since the last one, and until the next they go on as fast as they went.

- Nobody works from the time of a frame but from `now.dt` in `lib/street/physics/body.ts`, which
  is set for each of them to the seconds since their last turn (`span`), and `scene.dt` for
  those on foot.
- Cars, buses and bicycles run on rails out there: `rails.ts` in `cars/` and in `bikes/`. The driver
  decides what they always decide, and the same engine and brakes take the car on along its way,
  but where it is and how it points is read from the way. There is no steering, no tyre, no spring and
  no kerb. The steering of `motion.ts` brings a car back to its line as a damped spring would, and
  `slide` works out at once what is left of that after so many metres: so a car that leaves the
  picture eases onto its line, and one that comes into it is as the full motion would have left it.
  Into a bay or a drive it goes to the end of the way, to the centimetre.
- Whatever is out of the ordinary, such as a blow, a slide, a rope, shunting to get out of a tight
  place, or being too far off the line, still gets the whole of `motion.ts`. So do those who
  are sent for, and anybody who has been hit takes no turns until that is over.
- Two who both rest are not looked at together. On the turn of either they are, and nobody
  gets as far as they are long before that.
- What is the same for the whole street stays on every frame: lights, timetable, who comes and goes,
  the search for a way into a bay, services and events.

Nobody has to say where the camera is. Then everybody counts as seen, and a street comes out to the
last bit as it did before there were turns: a diagnostic `Street`, and one with reduced motion.

`lib/street/physics.ts` keeps the actual pose, velocity, wheel travel and impact response
of everybody. It reuses state records and collision buffers, dropping
those who have left. Walls and posts that nothing has hit cost next to nothing:
`interact` passes the same copies every frame and the solver skips them
until an impact. Fear and attention decay with time. It predicts conflicts between those on
foot, then resolves oriented footprints in steps of at most 25 ms. A danger holds for a
moment after it has gone, and pedals and brakes ease in, unless the danger is close.
Without that everybody who brakes would let go in the next frame, because braking was
enough. What touches is pushed apart where it touches, by its weight
(`lib/street/physics/contact.ts`), and so a blow on the corner of a car turns it round.

Those of `lib/street/people.ts` and the crews bring a mind of their own (`minded` in
`lib/street/physics/body.ts`): the solver only keeps them out of others. Anybody else
on foot (`lib/street/physics/walk.ts`) turns towards where they are going and
walks the way they face. They wait for whoever comes, walk round what stands in the way,
step aside for each other or stop to watch. Which of the eight steps is drawn follows
the metres they really walked, and whoever does not move stands (`inStep` in
`lib/street/model/people.ts`).

`lib/street/physics/junctions.ts` reads the lights for everybody. Parked cars and bicycles
can move under impact, and stay where they were pushed to.
The solver drops those who have left on each frame and resets after sleep.
Motorway traffic stays outside this simulation.

The actors of a frame come from a pool that `StreetPhysics` owns
(`lib/street/physics/cast.ts`), because clearing up three hundred new ones
thirty times a second makes the television drop frames. What stood in one frame
can be read all through the next, and not after that. A new field on `Actor` goes
into `createActor` and `blank` there.
The parts an actor is drawn as are its own and used again too
(`lib/street/model/parts.ts`).

`lib/street/events.ts` samples two independent conditions at 5 Hz from the
session seed. Through traffic reacts to speed surges and main junction
outages. Hard impacts break lamp and signal posts for 48 seconds. Broken street
lamps leave the active light list, and a damaged main signal also trips its
junction circuit. A sleeping tab skips missed events and clears transient damage.

`lib/street/chassis.ts` stands a vehicle on its wheels. Nearby tyres follow the road mesh.
Riders lean into turns, turn the cranks when they push and hold them still when they
coast. Motorway vehicles use a single rigid mesh and skip ground queries.
`lib/street/pizza.ts` says where Izzi Pizza has its doors, tables and car park. Who goes
there, and how they carry the box home, is up to them.
Walking poses and accessories are cached by outfit and gait phase.
`lib/street/services.ts` sends for help, and everybody comes by road, through the same
traffic, and works on foot. Nothing is lifted, moved or taken away in any other way.
Its records are in `lib/street/services/jobs.ts`. A hard blow stops a car where it is, and
now and then an engine gives up. The driver puts on a vest and gets out
(`lib/street/services/breakdowns.ts`). A small dent they put right themselves; for the rest a
recovery truck drives past the wreck in the other lane, pulls in ahead of it, winches it
up and takes it away with its driver (`lib/street/services/calls.ts`). If it cannot get there within
a minute and a half, they get the car going somehow and limp on.
The police go after some of those who speed or jump a light, and an ambulance comes for
somebody on foot who was knocked over and for the driver of a wreck, who both wait for it.
Drivers in front of a siren make room between the lanes. Where
there is no room for that, cars go up on the kerb or the island with two wheels.

Nothing may wait for ever. The display runs for days, and whatever blocks a
junction for good fills the whole street behind it. So whoever stands in the
road has an end to it: a medic who cannot get back to the ambulance climbs over what is
in between after 25 seconds, and a flatbed whose car is gone drives on. After a change to
how anybody drives, queues or is rescued, play a few hours from several seeds
and count the cars: it should stay near 40.

`lib/street/camera.ts` films all this in **one take that never cuts**. There is one camera, the
operator (`lib/street/camera/operator.ts`). It has a place, a speed and a weight, and nobody can
put it anywhere: it is told where to be and gets there, pushed and turned no harder than somebody
could who carries it. A shot is only what it is told for a while. From one to the next it goes by
a passage (`passage.ts`): it leaves with the speed that it has, looks at what comes next while it
is on its way, goes round or over whatever stands in between, and arrives with the speed of the
next shot. If there is no way that is clear, the shot is not made. So nobody sees where one shot
ends and another begins.

A camera looks undecided when it goes one way and then the other. So a passage is one gesture: one
turn, which takes up the turn that the head is in already, and one tilt, neither of them more than a
little past where it ends. It knows who will be driving there, so that the guard need not lift it
on the way. And it is kept to: if the camera falls behind, the way waits for it, and so does the
shot. If it is stuck, it looks for another way to the same shot, and only then for another shot.

The journey (`journey.ts`) says where. The map is ten places, each next door to a few others.
The camera stays in one for a minute or two, longer if there is much going on, and then only goes
next door: with somebody who is on their way there, or by itself, along the road or over the
roofs. Where it has not been for long draws it, and so does a train that is due.

What there is to film in a place comes from three sides, and the director
(`lib/street/camera/director.ts`) weighs all of it:

- **Who does something.** `stories.ts` lists what goes on, each with a heat: a car is about 15,
  a crash up to 100. `life.ts` has ordinary life, `abroad.ts` those who go to the Lidl and home
  again, with their `trips.ts`, and the trains.
- **Places to look from.** `vistas.ts` has some hundred views of all the places, picked by eye
  from the sheets of `npm run street:views`, each with one slow move: in, out, sideways, up. And
  the finder (`finder.ts`) looks for more all the time: a few places a second around the camera,
  and ways to travel along, kept if they are clear, far to see and have somebody in them.
- **What a picture is worth.** `compose.ts` counts who is in it, how large and whether they can be
  seen, how deep it is, and who will be there in a moment. A view with nobody in it loses to
  nearly anything. `shown.ts` remembers kinds of shot, people, angles and spots, and what is like
  one of those counts for less. A look through somebody's own eyes, or from behind their wheel,
  gains more the longer there was none: nobody is in such a picture, so it would never win.

A shot once chosen stays on. The next one is looked for while it is on and tried beforehand, a
part of the work on each frame; only a crash, a siren or a train that comes in may shorten it.
How a shot is filmed is a rig, one function each in `lib/street/camera/rigs/`: behind somebody or
through their eyes, from above, along the motorway, from a wheel or a tripod.

Many of them are *long takes* (`lib/street/camera/rigs/voyage.ts`) with one car, bicycle, bus or person, who may
change from their feet to a car meanwhile (`focus.ts`). One holds an angle for most of the time
and goes over to another one once or twice, never to the other side of them. The angles are a
table in `angles.ts`, by how large whoever it is about is, and each take has its own distance,
height and lens for them.

Three things keep the camera out of what stands there. `clearance.ts` and `town.ts` know the
walls, roofs and trees; a rig and a passage are only made where those leave room. The guard
(`guard.ts`) looks two seconds ahead, along the passage if it is on one, and lifts the camera over
whoever drives by. The operator brakes in front of anything that is left, but not for the road
that it is low over: that only keeps it from sinking. In a car, or in somebody's head, whoever it is in is not
drawn. `npm run street:take` plays hours of this and says whether it held: cuts, knocks, walls
gone through, empty pictures, and lines that could not be read to the end.

About every two minutes somebody says or thinks something, in a bubble (`lib/street/talk.ts`, and
[TALK.md](TALK.md)). `chats.ts` offers the camera two who have stopped to talk. Nobody begins
before the camera has settled on them, and it stays until the last word has been read.

Now and then the camera rides into town with the S-train (`lib/street/camera/rigs/aboard.ts`, and
[RAILWAY.md](RAILWAY.md)).

One take also saves work. What will be in the picture is always near to what is in it now, so
the town ahead is built while the camera is on its way there, where it will be in a second and a
half, and nothing has to be got ready far off. The horizon is a ridge of roofs and trees all the
way round (`lib/street/render/skyline.ts`), and the map goes on for 215 metres on either side of
the way, so there is no edge to be seen.
`npm run street:film` plays ten minutes and says what was on.

Whole trips are made by those who make up their minds to them, and by nobody else. Ten people
live out in the town, up to six of them with a car (`lib/street/people/town/neighbours.ts`); some
of those who drive or ride by turn in to the Lidl, and whoever lives on the square may take their
own car or bicycle there (`guests.ts` beside it). What sets them off is what they are short of,
and what they go by is weighed anew each time in `means.ts`: how far it is, whether it rains,
when the bus comes, what they like and what mood they are in. An `Outing` is the same object
from their door to the Lidl and back, whoever moves them meanwhile.

A car of one's own is a trip of `lib/street/physics/cars/trips.ts`. Nothing says where to park.
`ground.ts` knows where wheels may go: the drives, the road and pavement before them, the kerb of
Ellegårdsvej and the car park. `parking.ts` thinks of many places there, bays or not, and takes
the one its driver likes best, with what stands there at that moment and with habits of their
own: some back in, some stand crooked, some go round once more. `manoeuvre.ts` then searches for
a way into it or out, forwards and backwards in as many moves as it takes, a few steps a frame
and for one driver at a time. `manners.ts` lets whoever comes by on the pavement, the track or
the road go first. If something gets in the way they think again, and in the end look elsewhere.
Bicycles have the same in `lib/street/physics/bikes/cycles.ts` and `rides.ts`.

The traffic of the town is that of the square, driven on. `lib/street/physics/cars/town.ts`
lays its ways, `commuters.ts` beside it fills them and hands every car from one net to the
other where they overlap, and `coaches.ts` has the 164 halt where somebody has pressed the
button or waits. The bicycles go on in `lib/street/physics/bikes/town.ts`, the lights are in
`lib/street/traffic/lights.ts`, and those on foot walk on `lib/street/people/town/net.ts`.
Nobody drives over a kerb out there, has an accident or breaks down: no truck would come.

Drawing the whole block in every frame is more than one slow core can do. So the picture
is made in two halves. The block with its
sky, light and wet ground is a *plate* (`lib/street/render/plates/`), painted by up to
three background workers (`components/street-crew.ts`) a sixth of a second before it is
needed. The camera is therefore asked where it will be, and a rig follows its
subject to where they will be. The page itself only draws the actors into the
plate, where they are at the moment of that plate and not of the clock
(`Film.moment`): after a pause the two are some milliseconds apart, and whoever the
camera follows would jump back and forth. `Crew` hands out the work, shows each plate at its moment and leaves out one
that comes late. When that happens too often plates go over to half the size, and
if that does not help either there are only still shots for a while. While they are
small, a worker with nothing to do makes a large one now and then that nobody sees: how
long those take decides whether the large ones come back, which they do while the camera moves. Plates and
their memory go back and forth without being copied. Still shots are made of plates as
well, which costs the page half of what drawing them by itself does. Only while the
workers rest, or on a device that has none, does the page make a still shot, beside the
moving one before it and over half a second: `lib/street/film.ts` decides which.
`lib/street/model.ts` builds the block and reusable
meshes for vehicles, people, bicycles and moving door panels; the top of the
file says which part in `lib/street/model/` holds what.
`lib/street/render.ts` clips, projects and depth-tests textured triangles
in software and bakes a shadow map or a night lighting map when the block
changes. Bounding spheres let the camera skip consecutive groups of static
faces outside the view without changing draw order or physics. Box sides
facing away from the camera can be culled above their base. For a stationary
camera the block, its light and sky, and its wet or snowy surface are kept as
layers, each until something it depends on changes (`lib/street/render/shot.ts`).
Only the actors that move, the pixels they cover and falling rain or snow are
drawn every frame. What has stood still for a second goes into a layer of its own
(`lib/street/render/still.ts`), and leaves it in the frame it moves. Solid faces
skip texture sampling, and constant-depth spans share fog calculations.

The square is one mesh and always there. The town past its western edge is far too
large for that ([TOWN.md](TOWN.md)), so it is made of parts that come and go with the
camera. `lib/street/render/parts.ts` builds them a few faces at a time, the nearest
first, keeps each as packed lists of numbers and forgets the ones that nobody has
looked at for longest: some fifty of them, in seven megabytes. Its shadows, shelter and
lamplight are pages of 64 x 64 cells (`lib/street/render/pages.ts`), filled in once
every part that touches them is there, so that forgetting one costs time and never
another picture. `lib/street/render/afar.ts` works ahead of a camera that moves: the director
says in `Cue.soon` where it will be, and the film asks for what is there. A view and each worker have a town of their own. What
a part is built from is a `Layer` (`lib/street/render/mesh.ts`); one with a `reach` is
only there for a camera that near.

No frame may cost much more than the one before it, so large jobs are spread
out. The view has two shots: one on screen, and one for the next still view that is made
over some fourteen frames (`StreetView.ready`). It is made at once only when
there is nothing to go on from, as after sleep. Water and snow are painted a part
of the ground at a time (`lib/street/weather/rounds.ts`). In the rain the ripples
are all that changes from frame to frame, so every puddle keeps two colours, with
a ripple and without, and a frame only picks one; the ground itself is painted
again when the water has risen by 0.002. The height maps and the
maps of puddles and snow are made in the quiet frames after the page has loaded.
Still done in one frame is a change of light or of the kind of weather, which
happens a few times a day and changes every colour at once.

For the offline tools the default 320 × 180 scene expands in place before
painting the 640 × 360 camera overlays and instruments. The 3D pass uses quieter road textures,
fewer precipitation particles and simplified models beyond 36 m. The
full-detail option keeps the same projection at 640 × 360. Neither mode
changes the list of simulated actors or obstacles.
Depth testing hides the glow of obscured streetlights. The
travelling shots use sections of a 192-second orbit. The lit surfaces use
RGB555, the instruments use the TV palette, and CSS scales each layer by a
whole factor at 1280 × 720.

`lib/street/weather.ts` reads the condition and wind from the current
forecast hour. It keeps two coverage values for the session, so standing
water can dry and snow can melt between updates. The renderer projects
two reusable 512 × 512 maps onto world coordinates. Whatever part of a map is
not there yet when the weather needs it is made at once. A vertical height map
keeps sheltered ground dry, and the depth buffer hides precipitation
behind geometry. Weather settles only on faces whose texture names a
`surface`: paint has none and stays visible, while new road or paving must
have one or it stays bare. One laid over the road that wheels follow is also
an `overlay`. Puddles use a sky tint, ripples and short lamp streaks
without tracing rays through the frame. The camera foreground and timetable are drawn
last. No extra timers, weather requests or map downloads are involved.

## Directory layout

Dependencies point inward. `app/` may import from `components/` and `lib/`; `components/` may import from `lib/`; `lib/` imports nothing from the other two.

| Directory | Holds | Rule |
| --- | --- | --- |
| `app/` | Route entry points and the stylesheet only: `layout.tsx`, `page.tsx`, `globals.css`, and the two routes `app/api/departures/route.ts` and `app/api/weather/route.ts`. | A file belongs here only if the App Router gives it a URL, or it is the stylesheet the layout imports. |
| `components/` | The React components and hooks that own browser effects: timers, fetches, storage, the canvas, wake lock. | Anything with `'use client'`, a hook, or a side effect. |
| `lib/street/`, `lib/level/`, `lib/tv/` | One page each: how it moves, what it says, every pixel it draws. | A page's folder never imports another's, so one can be changed, or deleted, without reading the rest. |
| `lib/data/` | What comes from outside and how it is read: forecasts, departures, facts, translation, what is kept on the device. | Imports no page. Validates at the boundary. |
| `lib/shared/` | What every page stands on: pixels and fonts, the palette, daylight, Copenhagen time, debug flags. | Imports no page. A change here is seen by all three. |
| `tests/` | `node:test` suites, one or more per `lib/` module; what several of them share is in `tests/helpers/`. | Tests import `lib/` directly. Nothing in `tests/` needs a renderer or a network. Files run side by side and the tests in one file do not, so a test that takes seconds goes in a file of its own. |
| `scripts/` | Build-time and maintenance tooling. | Plain Node with no dependencies, so it behaves the same on Ubuntu, macOS and CI. |

All of `lib/` is pure: no React, no DOM, no `fetch`, no Next.js. That, and who may import whom, is enforced by `eslint.config.mjs`, not just by convention. Imports across directories use the `@/` alias from `tsconfig.json` (`@/lib/data/weather`, `@/components/home-tv`). Relative imports are for siblings only.

### Files stay small

No source file is longer than 700 lines; most should be 150 to 400. A module that outgrows one file keeps its path as the way in and moves its parts to a folder of the same name:

```text
lib/street/camera.ts            says what is where, re-exports what others use
lib/street/camera/director.ts   one part: which shot is on
lib/street/camera/cockpit.ts    another: what is drawn over it
```

Everything outside imports `lib/street/camera`; the parts import each other and never the way in; no two modules import each other. So a split changes no caller, and two people can work in one module at once. Before splitting, `npm run same -- --save before.json`; after, `npm run same -- --compare before.json` says whether any page draws anything differently.

What holds this in place: eslint's `max-lines` as a file is written, `scripts/check-rules.mjs` for stylesheets, import rings and comments that would switch a limit off, and `tests/limits.test.mjs`, which breaks each limit on purpose and checks that it is refused. The number is in `scripts/lib/limits.mjs`.

That split is why `npm test` needs no renderer, no jsdom and no network: every rule worth testing already lives in a pure function. When you add logic, ask whether it can go in `lib/` before putting it in a component.

## UI composition

```text
app/tv/page.tsx (Home TV)
├── KeepAwake                      components/keep-awake.tsx
└── HomeTv                         components/home-tv.tsx   one canvas, one 8 fps timer, the data
    ├── useForecast                components/use-forecast.ts   the hours: storage, demo modes
    │   └── useProviderChain       components/use-provider-chain.ts  the fetch loop the hours and
    │       ├── readySources,      lib/data/source-penalty.ts       the week share: one controller per
    │       │   penaltyUntil                                    request, backoff, penalties, lockout
    │       ├── retryDelay         lib/data/forecast-refresh.ts
    │       └── SOURCES,           lib/data/forecast-sources.ts     Google, then DMI, then Open-Meteo,
    │           parseForecast                                  then MET Norway; payload validation
    ├── useWeek                    components/use-week.ts       the seven days, same loop
    │   └── DAILY_SOURCES          lib/data/daily-forecast.ts
    ├── useDepartures              components/use-departures.ts  /api/departures every two minutes
    │   └── validTransitData       lib/data/transit.ts
    ├── useReducedMotion           components/use-reduced-motion.ts
    ├── forecastView, onAir,       lib/tv/script.ts      what is on air, what Ramona says, the
    │   messages, bubblePage,                            ticker, LEAVE NOW, the window's light
    │   tickerText, leaveNow, lightAt
    │   └── buildRibbon,           lib/data/forecast-summary.ts  rolling window, headline wording
    │       rainHeadline
    └── drawTv                     lib/tv/scenes.ts      the four scenes, into a 160 x 90 frame
        ├── PALETTE, RAMONA_POSES, lib/shared/tv-art.ts         the colours, the anchor, the icons
        │   ICONS, conditionIcon
        └── drawText, drawSprite,  lib/shared/pixel.ts          framebuffer, shapes, bitmap fonts,
            fillRect, wrapText                           ASCII sprites
```

`app/globals.css` only places the canvas: scaled by exactly eight to fill the screen, with `image-rendering: pixelated`. Everything visible is drawn by `lib/tv/scenes.ts`, so there is no layout in CSS to keep in step with anything. See [HOME_TV.md](HOME_TV.md).

## Data flow

### The picture

React holds the data and nothing else. `HomeTv` keeps the latest forecast, week and departures in a ref, and one `setInterval` reads it eight times a second, asks `lib/tv/script.ts` what is on air and what Ramona is saying, has `lib/tv/scenes.ts` draw that into a framebuffer, and copies the framebuffer to the canvas with `putImageData`. A hidden page draws nothing. The only React renders are the data arriving and a fifteen-second clock that rebuilds the hourly forecast window and the screen reader's summary; the canvas never causes one.

Everything is a function of the time: the running order (`onAir()`), the bubble's page and how much of it is typed, the blink, the ticker's scroll. So the same moment always draws the same frame, every scene can be drawn in a test, and `?time=` pins the whole picture. Formatters use `Europe/Copenhagen`, so the clock, the greeting and the window's light do not depend on the device's time zone.

### Weather

`useForecast` fetches the forecast every 15 minutes, on reconnect/visibility resume, or when the remote's Enter or `R` is pressed. `lib/data/forecast-sources.ts` owns the providers and is asked in preference order: **Google first, DMI Open Data second, Open-Meteo third, MET Norway fourth**. The last three are keyless and CORS-open and are fetched straight from the browser; Google is the one that needs a route.

**Google is WeatherNext 3**, the model Google DeepMind published on 3 September 2026 and began serving through the Maps Platform Weather API the same day. It is a 5 km global model initialised hourly, and it leads on the precipitation skill Google claims for it rather than on resolution: the Harmonie run behind it is a 2 km national model, which on a Danish location is the sharper of the two. That is why the three providers below it are unchanged.

It is the only provider here that cannot be fetched from the browser. `weather.googleapis.com` does answer cross-origin, but the key would have to travel with the request, and `scripts/check-rules.mjs` refuses `NEXT_PUBLIC_*KEY*` because a key inlined into the bundle is a key any viewer can spend. So `app/api/weather/route.ts` holds `GOOGLE_WEATHER_API_KEY` and the browser asks it, exactly as `/api/departures` holds `REJSEPLANEN_ACCESS_ID`; the display keeps that route awake every two minutes anyway, so this costs no extra wake-up. The route decides the location as well as the key — it ignores anything a caller says about where — so the endpoint cannot be turned into an open proxy onto a metered key.

The request is shaped by the free tier. `hours` caps `pageSize` at 24 and each page is a billable call, so asking for the 72 hours the other providers hand back in one response would cost three calls a refresh. The display only draws `RIBBON_HOURS` of them (18), so one 24-hour page is asked for and the display spends about 2,920 calls a month on the hours and 730 on the week, against 10,000 free. The week asks for the `days` maximum of 10 rather than the 8 it draws, because **a Google day is not a calendar day**: a `ForecastDay` runs 07:00 to 07:00 local, so between Copenhagen midnight and 07:00 the first day returned still carries yesterday's date and `parseGoogleDaily()` drops two days rather than one. At 8 days that left six, one short of a week, and the week fell through to Open-Meteo for seven hours every night while still spending a Google call an hour to discover it. Ten days cost the same single call. The 07:00 boundary also means a Google day and an Open-Meteo day are not quite the same day; the two are never mixed in one row, and the highs and lows land within a degree of the other providers. `lib/data/google-weather.ts` documents the arithmetic and the units: every measurement arrives beside the name of its unit and is checked rather than trusted, so a response that switched to Fahrenheit is refused instead of drawn as a mild afternoon. The route caches each forecast for less than the refresh interval of the hook that asks, which costs the display no freshness and absorbs the burst of page loads from `npm run audit` and `npm run shot`.

Behind Google there are still three, because there must always be a fallback and one of them must not share a failure mode with the others — and because Google is the only metered provider here, the keyless chain has to be able to carry the display on its own. DMI's forecast EDR enforces a fair-use limit of 500 requests per 5 seconds shared across every caller and answers `429` when busy; during their supercomputer maintenance it answered `429` to everything for hours and the display had no forecast at all. Open-Meteo's `dmi_seamless` is the same DMI Harmonie run, checked field by field against a direct DMI capture (cloud 0.82/0.99 against 82/99, visibility 5969/5870 against 5960/5880, temperatures identical), so the fallback costs directness and nothing else. A provider that fails is skipped for an hour, so a long outage does not spend a request every refresh. See [DEPLOYMENT.md](DEPLOYMENT.md) for the limits.

Those two routes still share one point of failure: Open-Meteo's quota of ten thousand calls a day is counted per client IP address, and the display shares its address with every machine on the home connection. On 3 September 2026 DMI was in maintenance and Open-Meteo's quota had been spent by a day of loads of the old forecast map, so both were answering `429` and the display sat on an old forecast for hours. **MET Norway's Locationforecast** is therefore the third provider: a different model on a different quota, parsed by `parseLocationForecast()` into the same `WeatherHour`. It reports one precipitation amount with no rain/snow split and no visibility, so its frozen share is read from air temperature (`frozenShare()`) and fog from its fog fraction; both approximations are documented in the module and only ever on screen when both DMI routes have failed. Its terms are met by construction: coordinates truncated to four decimals in the URL, identification by the `Origin` header the browser sends on its own, and the fetch left cacheable so the browser honours the `Expires` header. The last good hours are also written to device storage and restored on load, so a reload starts from the previous forecast and its age, not from nothing. See [DEBUGGING.md](DEBUGGING.md).

Every parser returns the identical `WeatherHour`, so which provider answered never changes what the display says. Only the credit line differs. Two properties of the DMI payload shape its parser, and both are documented in the module because getting either wrong produces confident nonsense on screen:

- **Its precipitation fields are accumulated since the model run started**, in kg/m² (= mm), despite metadata declaring them a rate in kg m⁻² s⁻¹. `parseCoverage()` differences consecutive steps, clamps the float dips flat stretches produce, and assigns each difference to the hour that *starts* at the earlier step. Reading them as a rate puts four-digit millimetre values on screen; assigning a difference to the later step shifts every rain hour one hour late. Open-Meteo reports hourly totals already summed, so `parseForecast()` differences nothing.
- **`precipitation-type` cannot be used to decide whether an hour is wet**, because DMI leaves it null in hours carrying several millimetres of rain. Amount alone decides. `probability-of-lightning` is not used either, having read 8 to 75 percent across a rain-free overcast day.

`lib/data/weather.ts` holds the shared model and the derivation. Being deterministic model output, neither provider is asked for a weather code or a probability: `describeHour()` derives the icon, the label and the intensity band from one hour's own cloud fraction, precipitation amounts and visibility. That is the fix for the original fault, where the icon came from DMI's `weather_code` and the percentage from Open-Meteo's own ensemble. Those are different forecasts — `precipitation_probability` is byte-identical across `dmi_seamless`, `best_match`, `ecmwf_ifs025` and `knmi_seamless` because DMI publishes no probability at all — so a slot reading `100%` beside an overcast icon was the data disagreeing with itself, not a rendering fault. A test asserts the property directly, and another asserts that neither request URL contains `probability` or `weather_code`.

**Wind is optional, and missing means unknown, never calm.** `WeatherHour` and the ribbon's `RibbonHour` carry `windSpeed` and `windGust` in m/s and `windFrom` in degrees (the direction the wind blows from) whenever the provider gave them. All four providers do: DMI as `wind-speed-10m`, `gust-wind-speed-10m` and `wind-dir-10m`; Open-Meteo as its three `wind_*_10m` variables, asked with `wind_speed_unit=ms`, which brings the hourly request to nine variables and keeps it at one call; MET Norway from its instant details; Google in km/h, divided by 3.6. Wind is never required: a missing or broken series leaves the field out and the hour stands, and hours stored by a build from before wind still validate. `windFields()` in `lib/data/weather.ts` is the one place a reading is accepted or dropped.

Neither provider carries a day/night flag, so `isDaylight()` computes solar elevation rather than spending a request on it, verified within six minutes of almanac sunrise and sunset at both solstices.

`lib/data/forecast-summary.ts` turns those hours into a one-line headline and a fixed 18-hour window, which `forecastView()` in `lib/tv/script.ts` cuts into the six cells of the weather wall and the words Ramona says. The window is rolling rather than a clock window, and there is no today/tomorrow switch. The previous 06:00–18:00 window shrank from seven rows to one over the course of a day, hid everything after 18:00, and needed an eight-second timer to flip between a `Today` and a `Tomorrow` panel. A fixed count of hours from now has no end hour to argue about and no day to switch, and `buildRibbon()` returns nothing at all rather than rendering a short or gapped window as though it were complete.

The display separates two conditions. **Old** is about the data: a forecast older than 45 minutes, or a refresh that failed on every provider, puts a blinking dot on the studio monitor while the last good forecast stays up. **Missing** is about having nothing: no stored forecast and no answer since the page loaded, and the monitor shows snow and NO SIGNAL. The forecast is never removed. When every provider fails the hook logs one `[weather]` line naming each provider and its reason, which is what `npm run shot -- --console` and the Silk remote console show.

### The week ahead

`useWeek` is a separate forecast from the hours: the seven days after today, drawn as the week scene, each as a weekday, an icon and a high and low. It is deliberately not built from the hourly data, because the DMI Harmonie run the ribbon uses reaches only about two and a half days ahead. `lib/data/daily-forecast.ts` asks Google's `days` endpoint once an hour, with Open-Meteo's daily aggregates of its default model blend behind it and MET Norway behind that (`DAILY_SOURCES`, in preference order, the same pattern as the hours). Google reports a day split into a daytime and a nighttime half, so `parseGoogleDaily()` adds the two halves' precipitation and averages their cloud cover, and drops a day missing either rather than drawing it at half its rain; ten days are asked for in one call (`GOOGLE_DAYS`, the cap `days` puts on `pageSize`): Google's day runs 07:00 to 07:00 Copenhagen, so between midnight and 07:00 the first day returned is still yesterday and two days are dropped rather than one — eight would leave six, one short of a week, and the strip fell through to Open-Meteo for seven hours every night. `parseMetDaily()` aggregates MET's six-hourly windows into days, summing non-overlapping precipitation windows and taking each day's extremes from every window and sample that starts in it, and drops a day with fewer than four six-hourly samples. The same MET URL serves the hours, so the two hooks share one cached response. Each parser validates the payload, drops today (the hours cover it), and derives each day's condition from its own cloud cover and precipitation totals with day-sized thresholds (`DAY_WET_MM`, `DAY_HEAVY_MM`). No weather code or probability is requested, for the same reason as the hourly data. A day with any field missing is dropped, and a week with fewer than seven days is not shown: a week with a hole in it reads as a mistake. "Today" is decided in Copenhagen time, so the first day falls off at Copenhagen midnight regardless of the device zone.

The hours and the week are two forecasts and are never mixed. The hours answer "what do the next hours do", the week answers "what does the weekend look like".

### The running order

`onAir()` in `lib/tv/script.ts` is pure timing logic read off the clock: the studio for 30 seconds, the weather wall for 20 and the week for 15, a scene with nothing to show leaving the cycle rather than appearing empty. Because it is a function of the time it needs no state and resumes where it was after a reload. While a watched bus is in its window (`leaveNow()`), LEAVE NOW joins the cycle twice for twelve seconds rather than taking it over, and `?scene=` overrides everything, which is how a scene is reached when verifying a change: pin it rather than waiting for the cycle, locally or on the deployed site.

### Transport

`useDepartures` calls `/api/departures` every two minutes, never a provider directly. The route reads `REJSEPLANEN_ACCESS_ID` and prefers Rejseplanen's API 2.0; without a key, or when that request fails, it falls back to Transitous, which needs no credential and serves Rejseplanen's own GTFS and SIRI realtime data. Either way the browser receives only normalized `TransitData`, tagged with the `source` that produced it.

`transit.ts` is deliberately pure and owns Copenhagen wall-clock conversion, exact stop matching, line/direction filtering, cancellation handling, next-departure selection (`nextCompactDeparture`, which the ticker and LEAVE NOW share), and the incident model both providers feed (`departureIncidents`, `boardIncidents`). `transitous.ts` owns the fallback's stop ids, headsign matching and response validation; the two providers do not use the same destination strings. See [TRANSPORT.md](TRANSPORT.md) before changing stops or provider behavior.

### Daily facts

Not on screen. The daily-fact pipeline — `data/daily-fact-overrides.json`, the generator, the 366 files under `public/facts/daily/` and `lib/data/daily-facts.ts` — is kept intact so the facts can return as a segment. See [DAILY_FACTS.md](DAILY_FACTS.md).

### What was removed

Home TV replaced a dashboard of DOM panels in October 2026: a painted clock with a resident character, a weather card, a week strip, departure boards, a daily-fact panel and an animated Leaflet forecast map. All of it is in the repository's history. The forecast map is the one with a lesson attached: it asked Open-Meteo for about three hundred coordinates a load, each counted as a call, and was what once spent the household's whole daily quota (see [DEBUGGING.md](DEBUGGING.md)). It, Leaflet and `lucide-react` are gone, and the display ships no client dependency beyond React and Next.js.

## Change guide

| If you need to change… | Start here | Also check |
| --- | --- | --- |
| Anything Home TV draws | `lib/tv/scenes.ts`, which says which file in `lib/tv/scenes/` holds what | `tests/tv-scenes.test.mjs`, `npm run audit`, [HOME_TV.md](HOME_TV.md) |
| What is on air, what Ramona says, LEAVE NOW | `lib/tv/script.ts` | `tests/tv-script.test.mjs` |
| Anything the level at `/level` shows, generates or draws | `lib/level/facts.ts`, `lib/level/world.ts`, `lib/level/art.ts`, `lib/level/draw.ts`, `lib/level/events.ts`, each with its parts in the folder of the same name | their tests in `tests/`, `npm run motion`, [LEVEL.md](LEVEL.md) |
| The palette, Ramona, the icons | `lib/shared/tv-art.ts` | `tests/tv-art.test.mjs` |
| Fonts, shapes, sprites, text wrapping | `lib/shared/pixel.ts` | `tests/pixel.test.mjs` |
| The frame rate, the scale, the canvas | `components/home-tv.tsx`, `app/globals.css` | `npm run motion`, `npm run audit`, `DEPLOYMENT.md` |
| How the graphics chip draws the street | `lib/street/gpu.ts`, which says which file in `lib/street/gpu/` does what, and `components/street-gpu/` | `tests/street-gpu-*.test.mjs`, `npm run shot -- --url / --gpu`, `/?perf=1` on the television, `DEPLOYMENT.md` |
| Forecast providers, payload parsing, or fallback order | `lib/data/forecast-sources.ts` | `tests/forecast-sources.test.mjs`, `DEPLOYMENT.md` |
| Condition or rain classification, intensity bands | `lib/data/weather.ts` | `tests/weather.test.mjs` |
| Forecast window or headline wording | `lib/data/forecast-summary.ts` | `tests/forecast-summary.test.mjs` |
| Weather fetching, retry backoff, provider penalties | `components/use-provider-chain.ts`, `lib/data/source-penalty.ts`, `lib/data/forecast-refresh.ts` | `components/use-forecast.ts`, `components/use-week.ts`, `DEPLOYMENT.md` |
| Refresh on visibility, network or the remote's keys | `components/refresh-triggers.ts` | every fetching hook |
| The week ahead: its provider, thresholds, or day condition | `lib/data/daily-forecast.ts` | `components/use-week.ts`, `tests/daily-forecast.test.mjs`, `DEPLOYMENT.md` |
| A debug flag | `lib/shared/debug-flags.ts` | `tests/debug-flags.test.mjs`, `scripts/lib/browser.mjs`, `DEBUGGING.md` |
| What is kept in device storage between reloads | `lib/data/stored-shapes.ts` (the shapes and their validators), `components/device-storage.ts` (the read and write) | `tests/stored-shapes.test.mjs` |
| Screenshot, audit, motion or probe tooling | `scripts/screenshot.mjs`, `scripts/audit-ui.mjs`, `scripts/measure-motion.mjs`, `scripts/probe-forecast.mjs` | `DEBUGGING.md`, `.claude/commands/`, `.github/workflows/ci.yml` |
| A rule every change must follow | `scripts/check-rules.mjs`, `scripts/lib/limits.mjs`, `eslint.config.mjs`, `scripts/hooks/` | `tests/limits.test.mjs`, AGENTS.md, `DEBUGGING.md` |
| Transit stops, destinations, or normalization | `lib/data/transit.ts` | `app/api/departures/route.ts`, `TRANSPORT.md`, transit tests |
| Fallback stop ids, headsigns, or response parsing | `lib/data/transitous.ts` | `app/api/departures/route.ts`, `TRANSPORT.md`, `tests/transitous.test.mjs` |
| Transit credentials, caching, or provider requests | `app/api/departures/route.ts` | `.env.example`, `TRANSPORT.md` |
| Translating provider service messages | `lib/data/translation.ts` | `app/api/departures/route.ts`, `.env.example`, `TRANSPORT.md` |
| Daily fact content (not on screen) | `data/daily-fact-overrides.json` | `scripts/generate-daily-facts.mjs`, `docs/DAILY_FACTS.md` |
| Which anniversaries are worth showing | `scripts/lib/fact-selection.mjs` | `tests/fact-selection.test.mjs`, `docs/DAILY_FACTS.md` |
| Metadata or the favicon | `app/layout.tsx`, `public/` | production build |

Prefer pure functions for parsing, selection, time conversion, validation, and drawing. Keep browser effects, timers, fetches, and the canvas in `components/` or route handlers. If a new external response is introduced, validate its boundary before it enters React state and add a fixture-level test for malformed data.

## Adding things

Every one of these is one new entry in one list, and the type checker or a test
names the place that was forgotten.

| To add | Write it in | Then |
| --- | --- | --- |
| A place to look from, with a slow move | a line in `lib/street/camera/vistas.ts` | find one with `npm run street:views -- <place>`, look at it with `--vistas`; `tests/street-camera-vistas.test.mjs` checks that it is clear all the way |
| A still view of the street | a line in `viewpoints`, `lib/street/camera/viewpoints.ts` | look at it by day, by night and in rain: every layer is kept per shot |
| A way of filming that moves | a rig in the file of `lib/street/camera/rigs/` it fits | when to use it and how hot that is, in `lib/street/camera/stories.ts`; its name in `tests/street-camera-rigs.test.mjs`, which checks that it stays out of walls and does not jerk; `/?shot=<name>` to look at it |
| An angle for the long takes | a line in the table of `lib/street/camera/angles.ts`: where it is for a person, a bicycle, a car and a bus | nothing else; `tests/street-camera-angles.test.mjs` and `tests/street-camera-voyage.test.mjs` try it on everybody |
| A flight, or a place to film from | a line in `routes`, `lib/street/camera/flights.ts`, or in `sights`, `lib/street/camera/sights.ts`, or a function in `posts.ts` beside it | it is offered from `lib/street/camera/life.ts`; `tests/street-camera-flights.test.mjs` flies all of them |
| A vehicle | a line in `lib/street/chassis/makes.ts`: size, mass, power, and how many there are | its look in `lib/street/model/cars/look.ts` and, for a new shape, its outline in `lib/street/model/cars/bodies.ts`, or `lib/street/model/trucks/plans.ts` for a truck. It joins the traffic by itself; `npm run street:models -- cars` shows it |
| Something drivers do | what they need to have seen in `lib/street/physics/cars/sight.ts`, kept in `driver.ts` | the decision in `pilot.ts` or `lanes.ts`, and a test in `tests/street-physics-cars.test.mjs`, or in `tests/street-physics-stuck.test.mjs` for a way out of a jam |
| Something raised, or a lowered kerb | its area and its height in `lib/street/plan/paving.ts` | nothing else: the stones, the wheels and the feet follow; `tests/street-model-kerbs.test.mjs` checks that every step has its stone |
| A building or a shop | a new file in `lib/street/model/`, from the pieces in `building.ts` | its place in `lib/street/plan.ts`, and a call in `lib/street/model/neighbourhood.ts` |
| A road sign | its face in `faces`, `lib/street/model/signs.ts` | a line in `hung` puts it on a street lamp, one in `signPosts` on a post of its own; `npm run street:models -- signs` shows it near and far |
| Something a person carries or does | its name in `POSE`, `lib/street/who.ts`; the arms and what they hold in `lib/street/model/people/stance.ts`, drawn in `lib/street/model/people/carry.ts` | a place that asks for it in `lib/street/people/places.ts` |
| Somewhere people go, or something they do there | a `put` in `lib/street/people/places.ts`: where, which needs it serves, for how long, in which pose | nothing else; whoever needs it will come. A new pavement is a line in `lib/street/people/paths.ts` |
| Another face or outfit | a row in `lib/street/model/people/looks.ts`; for a rider, in `lib/street/model/people/cyclists.ts` | `npm run street:models -- people` shows them side by side |
| A simpler form of something that moves, for when it is far off | `levels(near, metres, far)` in `lib/street/model/shapes.ts`: the far one takes over where the near one has parts thinner than a pixel, and keeps its height, its outline and its colours. A bicycle, which is put together of parts, is one mesh from across the square: `lib/street/model/bicycles/far.ts` | a line in the `levels` sheet of `scripts/street-models.mjs`, which draws the two over each other, and in `tests/street-model-levels.test.mjs`. Only what the page places itself gains by it: the square behind it spends its time on pixels, not on faces |
| Something else that moves or can be run into | its name in `Kind`, `lib/street/physics/body.ts`, and its weight in `weights`, `state.ts` beside it | whether it can be pushed and how high it is, in `solid` and `collide` in `contact.ts`; what a driver makes of it in `lib/street/physics/cars/sight.ts`, and somebody on foot or on a bicycle in `notice.ts`; how high it is to a camera, in `tallness` in `lib/street/camera/stage.ts`; and who puts it on the street, in `lib/street/model/frame.ts` |
| A way riders and people react | a field in `lib/street/physics/body.ts`, its first value and its fading in `state.ts` | set it in `notice.ts` and act on it in `heed` in `walk.ts` (people); a rider sees it in `look` in `lib/street/physics/bikes/sight.ts` and acts on it in `lib/street/physics/bikes/pilot.ts` |
| Somewhere to leave a car out in the town | a `Ground` in `lib/street/physics/cars/ground.ts`: where wheels may go, and what stands there for good | nothing about how to park: `parking.ts` and `manoeuvre.ts` beside it find that out. `tests/street-physics-manoeuvre.test.mjs` drives in and out; `npm run street:trips` counts the places that cars stood in |
| Somewhere to leave a car on the square | a bay in `lib/street/physics/cars/yards.ts`: where it is, which way a car stands in it, and where its driver walks to | nothing else; whoever wants to stop near it finds the way. `tests/street-physics-visits.test.mjs` drives in and out of every one |
| Somewhere to leave a bicycle | walls and lamps are found from the model; a stand is a row in `lib/street/physics/bikes/parking.ts` | `tests/street-physics-parking.test.mjs` rides to every one |
| Light on the street | a pass like `sunlight` in `lib/street/render/` | call it in `shine` in `lib/street/render/shot.ts`, over the kept block, and in `lightActors` in `lib/street/render/view.ts`, over the actors alone |
| Weather on the ground | `paintSurfaces` in `lib/street/weather.ts` | anything new it depends on must make the kept ground be painted again |
| An obstacle in the level | its entry in `lib/level/world/obstacles-*.ts`, and its name at the end of `FEATURES` in `lib/level/world/obstacles.ts` | its drawing in the `lib/level/draw/obstacles-*.ts` it fits, in the list at the top; its name in `NEWER` in `tests/level-bag.test.mjs` |
| Something on a bus in the level | its kind in `BoardingProp` (`lib/level/world/boarding.ts`) or `RoofProp` (`lib/level/world/roof.ts`) | its drawing in `lib/level/draw/bus-roof.ts` or `bus-boarding.ts` |
| Something that crosses the level's sky | `ANY_DAY` in `lib/level/draw/visitors.ts` | `VISITORS` one higher in `lib/level/world/events.ts`; it does not compile until the two agree |
| A creature, some furniture, an outfit | the list in `lib/level/art/creatures.ts`, `furniture.ts` or `clothes.ts` | [ASSET_GUIDE.md](ASSET_GUIDE.md) |
| A scene of Home TV | a file in `lib/tv/scenes/` | `onAir` in `lib/tv/script.ts`, [HOME_TV.md](HOME_TV.md) |

## Verification workflow

For a normal change:

1. Update the smallest owning module and its corresponding test.
2. Run `npm run check -- --quick` while you are at it, and `npm run check` before you hand over: lint, typecheck, tests, docs and the project rules side by side, and then the build. If nothing on screen was meant to change, `npm run same` proves it.
3. After any change to what is drawn, run `npm run audit` before reaching for a screenshot. It covers nine states in about twenty-five seconds, reads as text, and catches the faults a PNG shows but nobody notices: a fractional scale, an unpainted pixel, a colour off the palette. It exits non-zero on an error-level finding.
4. After any change that animates something, run `npm run motion -- --scene <name> --offline`, and again with `--reduced-motion`. A screenshot cannot show whether the canvas paints evenly, or whether it holds still for a viewer who asked it to.
5. For display changes, capture the result with `npm run shot` at the supported 1280 x 720 viewport. Add `--reduced-motion` when animations are touched, and `--offline` whenever the change is not about the weather. See [DEBUGGING.md](DEBUGGING.md).

The external weather and transit services are not required for unit tests. Provider credentials and live API verification are documented separately because they are environment-dependent.

## Time and naming conventions

- User-facing dates, hours, departures, and daily-fact keys are Copenhagen-local unless a source URL or API contract explicitly says otherwise.
- Use `Europe/Copenhagen` in every new formatter; never rely on the browser's default time zone.
- Keep provider/API types at the boundary and expose narrow normalized types to components.
- Use a colour from `PALETTE` in `lib/shared/tv-art.ts` before adding a new one; the audit fails any colour that is not in it.
- Keep secrets in server-only environment variables. Anything prefixed `NEXT_PUBLIC_` is eligible for the browser bundle and must not contain credentials.
