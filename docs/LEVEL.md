# Today is a level

The display as a platform game that plays itself. It is at `/level`,
and shows the same information from the same hooks: the time,
the weather now, six forecast hours, the week and three bus boards, with the
train in the footer.
A fox in a blue scarf runs to the right for ever; once a minute and a half she
comes round to all of it again, and everything between is different every time: what is
on the bus roofs, which obstacles come out of the bag, what they look like,
the backdrop behind each section, what crosses the sky, and what she wears.

It was built in December 2026 as a redesign of Home TV, which was judged
confusing and boring, and took the main address the same month. Home TV is
kept whole at `/tv`; nothing in it was changed for this.

For drawing new props or sprites, see the [pixel-art asset guide](ASSET_GUIDE.md).

## What is on screen

One 320 x 180 canvas, scaled by exactly four to 1280 x 720. Words in the level
are the 5 x 7 font at twice its size, 56 screen pixels tall, which is what Home
TV's words are. The header and footer are the same font at its own size, half
that: at full size they crowded the level and the footer had to turn pages.

| Where | What |
| --- | --- |
| Header, 11 rows | The clock, the date, the temperature now and its icon. |
| The level, 147 rows | Everything below. |
| Footer, 22 rows | Four cells, two by two, always all there: each bus board with as many of its next departures as fit, up to three, and the A train's one word. Each bus has its line's colour beside its name, the one on its bus. Nothing in it moves but the line along the bottom edge, which fills as the minute passes. |

## The loop

`CYCLE_SECONDS` in `lib/level/world/sizes.ts` is ninety. It was sixty until the
level grew set pieces (December 2026): Alejandro allowed a loop of one to two
minutes, and the extra half minute goes to the bag. The running order is fixed
and the last stretch takes whatever time the others left, so the loop keeps
its length whatever the data makes of each section; `tests/level-world.test.mjs`
holds it to within three quarters of a second. The one thing that may make it
longer is waiting for late buses, once the last stretch has nothing left to
give: a loop may then run past ninety seconds, never to `MAX_CYCLE_SECONDS`,
which is two minutes. The footer's line fills over the loop and holds full
until it comes round.

The runner takes every frame to the fraction: across the edge of a stretch
with a pace of its own the rest of the step is taken at the new pace, and a
hold reached or ended part way through a step gives back the rest of it. At
the old sixty seconds the fractions it used to drop were lost in the
tolerance; at ninety, with more set pieces, they came to half a second a loop.

| Order | Section | How it shows its information |
| --- | --- | --- |
| 1 | Departures, 184 to Lyngby | A set piece from the departure rotation below. Its board shows the line, destination, and up to twelve departure times. Late times are orange. Cancelled ones are red and struck through. |
| 2 | Obstacles, 5 s | From the bag, below. |
| 3 | Departures, 184 to Nørreport | The rotation draws the next set piece. |
| 4 | Obstacles, 5 s | From the bag. |
| 5 | Six forecast hours | Six stretches of ground, three hours apart. A gate gives the hour, the icon and the temperature; the ground is as high as the hour is warm; the sky and the weather over that stretch are the hour's own, and so is what she meets on it: see The hours, below. |
| 6 | Departures, 150S to Nørreport | The rotation draws the next set piece. |
| 7 | The week | Seven columns standing in the water, as tall as each day is warm, with the day written down each: the name, the icon, the high in amber and the low in blue. Each rises out of the water as she comes; see The week, below. |
| 8 | Obstacles, the rest of the loop | From the bag: about half a minute. |

The buses and the train are the ones in `WATCHED_BUSES` and `WATCHED_TRAIN` in
`lib/level/facts.ts`. Change those, not the drawing. The train has no section
of its own: its one word (on time, late by how much, cancelled, no data) is in
the footer, which is enough for a train that is either coming or not.

## What the real data changes

Besides what the level reads out, the live data decides how it looks:

- **Her clothes follow the weather now** (`outfitOf` in `lib/level/facts.ts`,
  `WARDROBE` in `lib/level/art/clothes.ts`). Most days here are wet, cold, grey or all
  three, so most of the wardrobe is for those: drizzle (a hood or a bucket
  hat), rain (a sou'wester in four colours, or a hood), a downpour (the same,
  with drips running off the brim), sleet, snow (a trapper hat with snow on
  it, a bobble hat, her scarf pulled up over her nose), a hard frost from
  `FREEZING_AT`, cold below `HAT_BELOW` (bobble hats, earmuffs), wind from
  `GALE_FROM` metres a second (a flying cap with goggles), fog (a lamp on a
  band, its beam ahead of her), mild grey days (a flat cap, a beret, a cap,
  or nothing) and warm sun from `SUNGLASSES_FROM` (dark glasses, a straw
  hat). Most looks come with a coat (`COATS`): raincoats that shine, padded
  puffers in bands, a duffel with toggles, a pea coat with brass buttons, a
  parka zipped up, striped jumpers, a lumberjack's check, a leather flying
  jacket, a windcheater, hi-vis in the fog and a denim jacket. A coat is her
  body's own fur and cream drawn over in its colours and pattern, so it fits
  every pose, and her head, tail and legs stay hers. No hat or coat is
  orange: on her it would not be seen. In the cold her breath puffs from her nose. Each kind has two to six
  looks. She dresses for the current weather at the start, then keeps that
  outfit until a changing station appears in the obstacle bag. She hops in,
  changes while the doors are closed and hops out in the next look for the
  current weather. Each end of the pause gives the doors six frames to move.
  There are five stations: a phone booth, an oak wardrobe, a washing machine,
  a UFO and a mimic chest. The station rolls its type, width and trim. Use
  a station name in `?wish=` to see it on purpose.
- **The sun and the moon are where they are.** `skyFacts` works out how high
  each is now, and `hourFacts` for every forecast hour, and the sun stands that
  high over the hills: near the header at midsummer noon, barely clear of the
  hills at noon in December. At night the moon is drawn only if it is up, lit
  as much as it is, on the right while it waxes and the left as it wanes.
- **Each forecast hour has its own light**, dawn and dusk too, from `lightAt`.
- **A rainbow** stands over the hours wherever a rain hour gives way to a dry
  one in daylight.
- **A late bus is waited for.** When a board's next departure is late, she
  stops at the stop (`LATE_WAIT`), tapping her foot under a bubble that says
  by how much, while the bus drives in from off the left of the screen and
  pulls up. Every late bus is waited for; the wait comes out of the last
  stretch first.
- **A cancelled departure haunts the sky.** Every other thing that crosses the
  far sky is a ghost bus: pale, facing the way it goes, with the blind every
  bus has (its number in its line's colour, an arrow, where it was going) and
  under it, in its window, the time that will not come, struck out in red as
  a cancelled time is on the bus itself. No two in a row leave the same way
  (`GHOST_LOOKS`): one is a ghost with a rippling hem for wheels, one has a
  wing and a halo, one is carried off by a flying saucer, one by balloons, and
  one has taken off on a rocket. Clouds are drawn behind whatever crosses the
  sky, so nothing drifts in front of the time.
- **The wind blows the way it blows** (`windFact` in `lib/level/facts.ts`,
  from the hour ahead). Rain, snow and leaves lean the way it is going, east
  to the right, by as much as it blows (`windDrift`, never more than a
  slant); the clouds drift with it; from six metres a second white streaks
  race across the sky; and from `GALE_FROM` she is dressed for it, unless it
  is also wet, when the rain hat wins. A forecast with a speed and no
  direction is read as a westerly, the usual wind here.
- **Holidays and seasons** (`specialDay` in `lib/level/calendar.ts`). On a
  named day the header takes turns, four seconds each, between the date and
  the day's Danish name in yellow. She wears the day's hat over whatever the
  weather dressed her in, keeping her coat, scarf, glasses and lamp
  (`HOLIDAY_HATS`): the nisse's hat through December (every other loop of the
  month, every loop on Advent Sundays, Lucia, the solstice and Christmas), a
  party hat at New Year, a witch's hat at Halloween, a paper crown at
  Fastelavn, bunny ears at Easter, a flower crown at midsummer and Whitsun,
  and a Dannebrog on a stick for Grundlovsdag. The nisse drives his sleigh
  across the far sky in December and a witch flies over at Halloween, every
  other crossing as the ghost bus does; on New Year's Eve and Day fireworks
  burst wherever the sky is night.

## Departure scenes

The three watched routes keep their places in the running order. What carries
the timetable draws from a shuffled bag of five scenes across loop boundaries.
Each scene is shown once before a refill, and the same scene cannot appear
on both sides of a refill. The footer keeps showing every route.
The buildings and their timetable signs have fixed positions along the road.
The platform canopy ends at the ladder, the clock hall has a sawtooth roof
and the open mail chute frames the landscape between the two rooftops.

- **Harbour lock.** She hops onto the tender, the lower gate closes, and the
  water lifts her to the upper quay. The high gate lowers and a walkway drops
  before she hops ashore.
- **Fox-sized subway.** She waits in a recess while a maintenance cart draws
  up, hops aboard, ducks under a hanging pipe, and climbs a ladder to the
  street. The cutaway keeps the cart and the fox visible under the ceiling.
- **Clockwork station.** The counterweight rises alongside the turning gears.
  She leaps onto the broad clock hand and off again to the balcony.
- **Rooftop post office.** A tube sends out a parcel. She takes the sloping
  mail chute and hands it off to a pigeon, which flies away with it.
- **Night bus.** A dark purple bus with lit departure windows, a zip-wire
  entrance and a mirror-swing exit. The rotation also plays the other bus
  moves described below.

For a reproducible view use `?wish=harbour-lock`, `?wish=fox-subway`,
`?wish=clockwork-station`, `?wish=rooftop-post` or `?wish=night-bus`.
Specific bus move wishes still bring up a physical bus. The set pieces
share the level's existing step and draw loop. Their paths and art are in
[level-departure-scenes.ts](../lib/level/departure-scenes.ts).

## On the roof

Each bus is three parts, each rolled on its own: how she gets on, what happens
on the roof while it drives, and how she gets off. `ENTRIES`, `MOMENTS`,
`EXITS` and `RIDERS` in `lib/level/world/` (`boarding.ts`, `roof.ts`) name them; `?wish=` asks for any
of them by name (see Looking at it).

**On**, from the stop:

- **A spring** at the back of the bus: thrown at it, she catches the edge of
  the roof and pulls herself up.
- **Crate stairs**, stacked into steps no higher than she hops, the last level
  with the roof: up them in a run of somersaults.
- **A zip wire**: a spring onto the top of a lamp post, down a wire from a mast
  on the lamp to a mast with a pennant on the back of the bus, and a hop off
  it onto the roof. The mast rides on with the bus.
- **Shop awnings**: hopped onto, they throw her higher. A bus of one deck needs
  one; a taller bus two, the second higher than the first. Each dips as she
  leaves it.
- **A flying saucer**, rarely: it lifts her in a lime beam for
  `SAUCER_SECONDS` with her paws up and her outfit visible, carries her over the
  back of the bus and lets her go onto the roof, then is off up and away.

**While it drives** she does not run: she surfs it, crouched with her paws
out and her scarf streaming, carried at the bus's pace. Each bus has two
moments, one of:

- a bird that glides down to land on the roof and comes along it at her,
  jumped; a bird at head height, ducked under; something hung across the road,
  ducked under; or nothing;
- **a low bridge**, a deck of stone, brick or riveted steel on two piers: she
  drops flat to the roof, ears back, and it strikes sparks;
- **a car wash**: its frame stands behind the road, its roller spins over the
  roof and is ducked under, water drips, there is foam on the roof, and she
  comes out in bubbles that drift off her for a few seconds;
- **a speed bump** under the back wheels: the bus jolts and she is thrown up
  through an arc of coins;
- **a red light** by the cab: the bus stands at it, and she with it, for
  `RED_LIGHT` seconds while a duck and her ducklings cross the near lane, then
  amber, then green. The camera looks ahead to the crossing beyond the cab;
- **luggage** that slides down the roof at her from a rack at the front
  (`RACK`), vaulted: it is placed by how far she is from it, so it passes
  under the middle of her vault, and goes off the back;
- **a parcel** a drone lowers onto the rack, which slides at her the same way
  while the drone flies off.

The tunnel ride in the departure rotation is now the fox-sized subway. The
original dark bus tunnel is still available with `?wish=tunnel` for debugging.

**Once it stops** she gets up and walks on along the roof to the front. Up
front rides a creature or a piece of street furniture, jumped or vaulted, or a
passenger pops out of the roof hatch and waves, and is jumped. A roof always
has at least one thing to jump, duck or vault, and none of it is below the roof
line, so the times on the side stay readable.

**Off**, from the front:

- **a leap** a long way down, rolled out of;
- **down a slide** that extends from the roof as she runs to the front.
  Her feet follow the curved ramp to the road, where she braces before running;
- **onto a lorry's tarp**: a lorry brakes in a loading bay clear of the bus
  mirror. Its tarp dents as she lands and throws her on in a somersault;
- **round the wing mirror**: off the edge, her paws round the mirror's arm,
  swaying from it (the `swing` pose), and let go in a somersault.

The bus itself is 272 pixels long: rounded corners, roof hatches, the blind
over the deck with the livery swept back from it, the departures in the deck
windows and passengers in the windows that have none, glass doors that fold
open whenever it stands, and a cab with a driver. The driver is drawn at
random for each bus from six kinds (a person, a bear, a cat, a frog, a
rabbit, a duck) in ten looks (`DRIVERS` in `lib/level/art/people.ts`), every one
of them in the cap, an arm out to the wheel over the dashboard; they are
jogged up by the road as it drives, blink, and wave while it stands. The
passengers are drawn the same way, from the side (`PASSENGERS`: eighteen of
them, people with short hair, long hair, a bun, a beanie, headphones or
glasses, a child, and a cat, a bear and a rabbit), each in a seat with a back
and a cushion. Everyone on a bus is drawn through its glass
(`drawBehindGlass`): only what is inside the pane is painted, and a jolt
lifts them, never drops them, so nobody is ever seen through the bodywork. A mirror,
headlamp, indicator and tail light, bumpers fore and aft, and wheels in their
arches, standing on the road with their tops behind the skirt so they never
cover a time, finish it.

**A bus is named the same way wherever it is named** (`drawHeadsign` in
`lib/level/draw/words.ts`): its number in ink in a box of its line's colour, a white
arrow, and where it is going in amber. The bus's blind, the board on the
shelter and the sign over the coins all say it so, the stop's flag carries the
number, and the footer has the colour beside the name. The colours are
`LIVERY`, one a watched board in their order, and none of them is a colour a
departure is written in: a green number is never read as on time.

## The hours

What a forecast hour is made of follows its weather. `HOURS` in
`lib/level/world/hours.ts` names each, and `?wish=` asks for one by name; a wish the
hour's weather does not allow is not granted, so a pond never freezes on a hot
day.

- **Frost** (at or below zero, dry): slid across on her side; or **a pond**
  she skates over with a twirl in the middle while three penguins go round
  behind her, one on its belly; or **icicles** hung from a frosted stone arch
  at head height, dashed under.
- **Snow**: a snowman, jumped; or **a snowball** she nudges off, which rolls
  away at twice her pace, growing, flattens the snowman and bursts, so all
  she has left to hop is the snowman's hat and scarf.
- **Rain**: puddles and a creature, jumped, or a long float under the
  umbrella; and when it pours (`heavy-rain`), mostly **a paper boat**: the
  street is a river and the boat carries her over it.
- **A hot hour** (`HOT`, 23° and up, dry): **a sprinkler**, its jet swinging,
  jumped through with the coins in the spray; or **an ice-cream cart**, hopped
  up onto its striped canopy and off the far end.
- **A grey hour** (cloudy or overcast): the ground gives out and **clouds**
  low enough to stand on are hopped across.
- Otherwise a gap with a coin over it, a bird at head height dashed under, or
  furniture vaulted and creatures jumped.

Between two hours the ground steps up or down by the difference in
temperature. A much warmer hour is a ledge she catches and climbs, or **warm
air** off a hot grate carries her up it, arms up, turning (the `lift` pose).
A much colder one is stepped off and rolled out of, or, when the colder hour
is 2° or less, **skied** down a slope of snow (the `ski` pose).

## The week

Each column rises out of the water as she comes to it, foaming where it
breaks the surface, and is all the way up (`weekSink` is 0) by the time she is
`WEEK_NEAR` pixels short of it, before any move onto it begins. Its top follows
its day:

- **a clear day** has a beach parasol she lands on and is thrown off, when she
  comes to it with a hop and leaves with one;
- **a snowy day** a snow cap, slid across the same way;
- **a wet day** a spring on its top spilling over its far edge as a waterfall;
- **Saturday and Sunday**, if dry, a picnic, and bunting strung between them
  on two poles;
- **the warmest day** a lighthouse, its beam swinging.

Between two columns she hops (`CROSSINGS`); or, between two days alike, runs
over **a rope bridge**; or over **a sea serpent's** back, its tail down in the
sea and its head resting on the far column (the `arch` pose runs her over it).
Up to a much warmer day (`TALLER`) she catches the column's edge and climbs,
or **a whale** surfaces between the two and its spout lifts her up. A
crossing that needs room puts the two columns further apart. Now and then,
when the warmest day has two or more after it, **a hang-glider** is parked on
it: she takes it, flies level over the rest of the week, lets go short of the
shore and drops onto it (`glide`), and the glider flies on without her.

## Why she cannot fail

Nothing simulates physics. Every piece the generator lays down comes with the
move that clears it: a jump with its take-off, landing and height, a vault over
a thing, a ledge to catch and climb, a stretch to slide or dash through at a
pace, a thing to ride. The runner follows that script. A jump's arc is
`y0 + (y1 - y0) p - 4 h p (1 - p)`, so its height is chosen where the piece is
made, to clear the corner it leaves or the corner it reaches.

**A vault** (`vault` in `lib/level/world/pieces.ts`) is how she clears anything she
can put a paw on: all the street furniture, low and tall, but not a creature,
a snowman or the cactus (`thingGrip` in `lib/level/art/things.ts`), which are still
jumped. Its arc is not a jump's. It rises to the height of the thing itself
and no higher, holds there while her paws are on it, lifts three pixels as she
pushes off, and comes down; `pathY` is the one place the shape is written. So
a crate is cleared by its own twelve pixels, not by a thirty-pixel hop, and
she goes over it flat out and 1.3 times her pace (`VAULT_PACE`).

**A move can start or end in the air.** A jump's `from` and `to`, when given,
are where her feet are at either end instead of the ground there: off a zip
wire, out of a flying saucer, onto and off a wing mirror. **A step off an
edge** is made with `offEdge`, which works out how high the arc must be for
her feet never to be more than a pixel into what she is leaving, wherever along
it a frame finds her.

**A climb** (`climb`) is for a ledge at least sixteen pixels above her
(`CLIMB_RISE`), which is too high to land on. She leaps at it and catches its
lip five pixels short of its face (`GRAB`) with her feet eleven below its top
(`HANG`), is held there for a tenth of a second (`HANG_SECONDS`, a hold, so
she is stopped exactly where she caught it), and is then over the edge at a
crawl. Each climbing drawing is placed from the ledge's corner, not from her
feet, so her paws stay where they took hold while the rest of her comes up.

**A roll** is how she takes a landing from thirty-four pixels up or more
(`ROLL_DROP`), or out of the barrel: once over along the ground in three
tenths of a second, if there are twenty pixels of ground before her next move.
The generator does not ask for it; the runner works out how far she fell.

The dash is her low move on the ground (on a bus roof she ducks, ten pixels
tall, at the bus's pace): thirteen pixels tall, at 1.7 times her pace, with
two lilac afterimages behind her. Whatever she dashes under has its underside
`DUCK_CLEAR` (17) above her ground, which clears the dash and would hit her
standing. Something that comes at her is placed by how far she still has to
go, not by the clock (`thingX` in `lib/level/world/moving.ts`), so it meets her
exactly where its move was laid down.

The test plays an hour of the demo data and seven minutes of each awkward case
(no data, twelve departures a board, a cancelled train, a heat wave, a week of
one temperature) and fails on a step onto nothing, a jump begun late, a foot
inside the ground, her head above the header, or anything in her way touching
her: it boxes her body (low when she dashes, slides, vaults or rolls) and
every creature, flyer, hung thing and tunnel roof, every frame. It also holds
a vault to the height of the thing under it, a climb to the wall it is on and
to going only upward, and a roll to the ground and to a long drop.

## The bag

Fifty-one obstacles in `FEATURES` (`lib/level/world/obstacles.ts`). The first twenty-one: a gap, something low in the way (jumped if
it is a creature, vaulted if it is furniture), something tall to vault, two
or three hurdles vaulted one after the other, a creature or two to land on, a ledge of one or two
tiers to climb, run along and step off, a wall to go up the face of and leap from, two
or three rooftops over the water, two to four islands, a
bridge that drops behind her, a circus cannon that fires her over steel teeth,
a bed of fire or brambles, a bus tunnel (a shelter at a stop with the
departure board on its roof, too low to run under: slid through on her back
or dashed), a raft, a
tower to climb and a wire to slide down from it, a spring through the minutes
to the next bus set out in coins, a
bunch of balloons, a bird at head height to dash under, something across
the way at head height (a log slung from a timber frame, a pipe that goes up
and over, a roadworks height bar on chains, bunting between two poles, a tree
with its lowest bough out over her), a low tunnel to dash through (a hollow
log, a culvert, a clipped hedge), a creature that charges at her, and a
flock: dash, jump, dash. The bag is
shuffled and emptied before it is refilled, so none comes back until all have
been; when none of those still in it fits what is left of a stretch, any that
does is drawn at random rather than running on the flat. Two of them carry
information again: the bus tunnel's board says a line's number, the way it is
going and when the next one leaves, and the coin number is the minutes to a
board's next bus under that bus's sign.

The other twenty-eight came with the push to make every glance different.
Each still lays down the move that clears it, and the runner still only moves
forward, so what looks like going back and forth is drawn, not run:

| Obstacle | What she does | How the runner does it |
| --- | --- | --- |
| `shaft` | Kicks off one wall and then the other up a shaft, onto the top. | Five short `kick` jumps straight up, each with a `dx0`/`dx1`: how far ahead she is drawn, wall to wall. |
| `swings` | Swings over the water from rope to rope. | Two or three `rope` moves, each an arc of a circle through both ends (`pathY`); the rope is drawn to her paws. |
| `minecart` | Rides a mine cart, jumps the break in the rails in it, and is thrown out at the buffers. | A hidden deck under the cart's floor; the cart is drawn where she is (`cartX`). |
| `pipe` | Dives into a pipe that bends up and down, once or twice, and shoots out of the far end. | A `pipe` stretch at twice her pace; she is not drawn and the pipe bulges where she is. Its `bends` say where it rises or falls to which height; `pipeLift` is the S-bend between. |
| `swim` | Swims across, head and back out of the water. | A hidden ground under the water's surface (`SWIM_DEPTH`). |
| `boulder` | Sprints from a boulder that rolls off its ledge after her, and jumps the gap it drops into. | The boulder is placed from her (`boulderX`, `boulderY`), always 34 pixels behind. |
| `wrecking` | Dashes under a wrecking ball as it swings at her. | Its angle comes from how far along she is (`wreckAngle`): at the bottom of its swing as she passes. |
| `seesaw` | Lands on the low end, a sack drops on the other, and she is thrown onto a ledge. | A `brace` hold while the sack falls, then a spin. |
| `barrels` | From a barrel on the ground into one in the air, and out over the water. | Two hidden holds, two spins, the second from the air. |
| `grind` | Grinds down a handrail, sparks flying. | A straight `grind` move along the rail. |
| `vents` | Hops one or two steam vents and rides the last up onto a ledge. | The thermal's `lift` path. The first two blow only once she is past them. |
| `drawbridge` | Crosses a moat on a bridge let down just in time, into a gatehouse. | A hidden ground; the bridge is down by the time she is a stride short. |
| `loop` | Runs round a loop, upside down at the top. | A `loop` move: twelve pixels on while she goes all the way round, drawn round the ring. |
| `shrink` | Eats a small mushroom and goes through a mouse's door. | A `tiny` stretch, drawn at half size; the wall is drawn over her but for the door. |
| `huge` | Eats a big mushroom and flattens what is in her way. | A `giant` stretch, drawn at twice the size; what she flattens has its `squashAt`. |
| `portals` | Into a door on the ground, out of a door on top of the wall. | A hidden hold, then a `warp` move that is at the top at once, not drawn. |
| `crab` | Bounces two to four times on a crab's shell; it gives up, dizzy. | Hidden pads at the shell's height; the crab keeps under her (`crabX`). |
| `pogo` | Over two to four beds of spikes on a pogo stick. | A `pogo` jump between each; she is drawn ten pixels up, on the stick. |

The last ten belong to one backdrop each and come up only under it
(`theme` on the obstacle): chimneys over the roofs of the town; toadstools to
bounce across, and a tree a beaver fells across the stream, in the forest; a
girder carried on a crane, and the letters of a neon sign that light as she
lands on them, in the city; swans' backs to step across, and a crane's hook to
ride, in the harbour; an avalanche waited out on a rock, a ski jump, and a
chairlift up the valley, in the mountains. Its chairs come out of the lower
station at fixed intervals and travel on one cable into the upper station.

Everything they draw is in `lib/level/draw/obstacles-*.ts`, by what an obstacle
does with her, and joined with every other prop in `lib/level/draw/props.ts`; where something moves, where it is comes from
`lib/level/world/obstacles-*.ts`, so the tests ask the same question. The pipe, the mine
cart and the mouse's wall are drawn a second time over her (`FRONT_KINDS`):
she goes into them. The test lays each down on its own for thirty seeds and
holds it to the same rules as the hour-long play, and to the time it says it
takes; the wrecking ball, the crab, the boulder, the avalanche, the chimneys,
the wall and the spikes are boxed every frame like everything else in her way.

### No two alike

Each obstacle rolls its layout when it is laid, inside rules that keep it
clearable: how many of a thing there are (roofs, islands, ropes, swans, beds of
spikes, toadstools, chimneys), how far apart and how high, how wide the water
or the pit is, the word the neon letters spell (`NEON_WORDS`, three to five
letters), and where a pipe bends and to which height. Every height she has to
reach is worked out from what she leaves and what she lands on (`across`,
`climb`), and the tests play the newer ones alone for thirty seeds and every
one from sixty seeds against the seconds it says it takes, so a roll can never
make one impossible.

Each also rolls its skin: a paint (`PAINT` in `lib/level/draw/paints.ts`, eight
ramps, for cranes, pipes, carts, flags, caps and the like), a material
(`MATERIALS`, six: brown brick, grey stone, sandstone, mossy stone, red brick and
purple brick, for walls, ledges, chimneys and gatehouses), a roof
(`ROOFS` in `lib/level/draw/ground-skins.ts`) or a tree (`TREES`). `PAINTS`, `TINTS`,
`ROOF_TINTS` and `TREE_LOOKS` in `lib/level/world/` are how many there are
to roll, and a test holds the two files to the same count.

Last, the level remembers what it laid. `lookOf` fingerprints what an
obstacle put down, relative to where it starts, and `lay` builds it again,
up to twelve times, while that fingerprint is one laid in the last
`REMEMBER` seconds (ten minutes). Gear is remembered the same way. A test
plays twenty minutes from three seeds and fails if anything is laid looking
as it did less than ten minutes before; `npm run strip -- --gallery
--variants pipe` shows one obstacle as six seeds lay it.

What stands in the way is drawn from `lib/level/art/` (`creatures.ts`, `furniture.ts`): seven creatures, five
flyers (a crow, a gull, a bat, a bee, an owl), seven low pieces of street
furniture, five tall ones and a snowman. Each is drawn once in three letters
of shading and recoloured through ten ramps of the palette, so a level rolls
among about 240 looks. A creature that runs at her is turned round to face her.
To add one, draw it there and add it to `SKINS`; the test holds it to the
size its jump can clear.

## The backdrop and the sky

Every section rolls its own backdrop, never the one before it (`THEMES` in
`lib/level/world/sections.ts`). The bag's ground goes with it: grass, autumn leaves,
cobbles or sand. Each is five strips, farthest first, and everything in them
is two tones, a body and where the light catches it:

- **A town**: gabled, step-gabled and flat-roofed houses with a chimney
  smoking, and now and then the church.
- **A forest**: pines, and among them a round tree that has turned.
- **A city**: towers, some with their shoulders set back, their far side in
  shade, windows that come and go, an aerial here and there.
- **A harbour**: the sea, with rows of waves and boats at their moorings, and
  on the quay a crane, a lighthouse, a warehouse and a ship tied up.
- **Mountains**: peaks with their far side in shade and snow above the snow
  line, a few short pines and a cabin with its stove lit.

Behind all of them is a pale ridge a long way off, and in front the near
bank, grass or a beach, with the light along its top.

**Nothing in the picture changes while it is looked at; things only go by.**
That is the rule the transitions are built on, and it is what keeps them from
flickering:

- **A backdrop changes at a place, not at a time.** Every strip goes by at
  its own pace (`DIST_PACE` to `NEAR_PACE`), and the change from one backdrop
  to the next is a place on that strip (`edgeColumn`, `sceneAt`): a far one
  is seen coming from a long way off. A house is the same house for as long
  as it is on screen: as tall as its own place on the strip says
  (`stature`), shorter toward the edge of town. Hills run down into the
  harbour's sea as a headland does. The level is laid down `AHEAD` of her so
  the far strips know what is coming before it is in view, and a backdrop is
  remembered `SCENERY_BEHIND` her, because a far strip still shows it long
  after its ground has gone.
- **Skies** of the forecast hours meet in a halftone: diamonds of the coming
  sky, eight pixels apart, that grow until they are all there is (`tone`,
  `cellOf`). The diamonds are fixed to the level, not the screen, so the
  edge travels as one piece with the ground; a pixel of one sky is never
  alone in the other. Clouds, the sun and the moon are lit by both skies,
  each in its own pixels.
- **Ground** that runs level into another kind of ground (grass into road,
  road into cobbles) is let into it: the seam steps back and forth going
  down, three rows at a time (`seamAt`), cut into the ground itself.
- **Rain and snow** thin out across the edge of their hour. **Fog** is banks
  of it lying across the backdrop, long and round-ended, solid in two tones,
  each drifting at its own pace (`drawFog`); in front of everything there
  are only a few threads of it, so a time is never hidden.

A raised piece of ground has the outline on any side that stands clear of
what is beside it (`clearSides`): a wall of brick or stone coursed all the
way down, a timber tower of boards with a nail by every end, a block of ice
under snow. A plank is outlined underneath.

Rain falls in three depths, slanted by the wind: far drops short, dim and
slow, near ones long and bright and quick, each from a new place every time
round, and the near ones splash where they land, on the ground or on a bus
roof. Snow drifts in two depths. Leaves come down over a forest.

Something crosses the far sky every half minute or so, a different one each
time: a hot-air balloon, a plane, a skein of geese, an airship, a flying
saucer, a helicopter or a hang glider (`VISITORS`), and on the days above a
ghost bus, the nisse's sleigh or a witch (`GHOST_BUS`, `SLEIGH`, `WITCH`).

## The time of day, and now and then

Some of the level is the clock's, not the section's (`LevelFacts.clock`, the
Copenhagen minute of the day, from `wallMinute` in `lib/level/facts.ts`), and
some is rare. All of it is drawn by `lib/level/events.ts`; what happens when
is decided in `lib/level/world/events.ts`.

- **On the hour** a cuckoo clock hangs under the header for the minute, its
  bird coming out as many times as the hour, and every creature on screen
  bows each time it does (`onTheHour`).
- **From ten at night to six in the morning** (`asleepAt`) the creatures she
  meets are asleep, eyes shut with Zs going up, and do not run at her; she
  goes over them on her toes, slower (`TIPTOE_PACE`), and the stretch says so
  in its seconds.
- **Traffic** runs the far side of the street on cobbles and stone. The bus
  lane stays clear. There are seven cars, bikes and scooters at rush hour (`rushHour`,
  07:00 to 09:30 and 15:30 to 18:00), two by day, one at night with its lights on.
- **A building goes up** in the city, a floor an hour since midnight, the next
  floor's girders rising through the hour and a crane on the roof; and **a
  garden grows** in the town and the forest from six in the morning, taller
  when it is raining now, in flower by the afternoon. The garden cannot know
  how much it has rained today, only whether it rains now.
- **The northern lights** hang over every clear or partly clear night at 2 °C
  or colder (`auroraWeather`).
- **Rarely**, one loop in three or so (`EVENT_ONE_IN`), one of `EVENTS` comes
  for part of it: a raccoon in a red scarf racing her along the far side, a fox
  cub half her size following her and jumping where she jumped (from
  `trailY`), a conga line of creatures, a giant walking behind the hills who
  stops to wave, a golden minute of gold coming down the screen, or a shower
  of shooting stars, which by day is a golden minute instead. Which, and
  when, is a hash of the level's seed and the loop count, so an event takes no
  rolls from the generator and the level is laid down the same with it as
  without it. `?wish=giant` brings one two seconds into every loop.

## How she moves, and what moves around her

- **Her run** is eight drawings, two steps of four: she pushes off, is in the
  air with her legs apart and a pixel off the ground, lands on the front foot,
  and gathers with her legs under her and her head a pixel lower. The arm that
  led on one step trails on the next. A drawing lasts four pixels of ground
  (`RUN_STEP`), which is two frames at her pace.
- **A jump** has a crouch just before take-off, a stretched drawing as she
  leaves the ground, one going up, one at the top and two coming down that
  alternate so a long fall is not a still, a squash on landing, and a puff of
  dust at each end. Which is shown follows how fast she is rising or falling,
  not how far along the jump she is, so a drop off a roof is nearly all fall.
- **A vault** is a crouch, a dive up at the thing, flat out across it with her
  paws on its top, her knees pulled through under her as she lets go, her legs
  swung down in front, and a crouch onto her feet. Each drawing is as tall as
  the arc is high where it is shown, so her head travels level across the top.
- **A climb** is the leap, two drawings hanging from the lip with her chin
  over the edge and her feet on the wall, one pulling up with her paws at her
  chest, one pressing up over them with a knee on the top, and a crouch on it.
- **A roll** is the somersault's ball along the ground, once round, and a
  crouch as she comes up out of it.
- **A dash and a slide have a way in and a way out.** She dives into a dash
  and pushes up out of it, and goes down into a slide legs first and comes up
  off her haunches (`zoneIn` and `zoneLeft` say how far in and how far from
  the end she is).
- **Where she is on the screen is eased.** She is at column 96 when she runs.
  A dash carries her up to twelve pixels ahead of that and a climb lets the
  level drift up to eight past her, eased both ways (`lead`, and `LEAD` for
  how far each move takes her), so a change of pace is seen in her and not
  only in the ground.
- **A run of jumps** (one that starts within `CHAIN_SECONDS` of the last
  landing: islands, steps, a spring) is turned as a somersault, curled up and
  rolling; the barrel's shot rolls three times over.
- **A coin** she takes flies up spinning fast and bursts into a star.
- **She** blinks as she runs, and her scarf streams on one stride and droops
  on the other.
- **Creatures and flyers** blink on their own beat. Buses turn their wheels
  as they drive and leave exhaust, and their passengers bob; a waiting bus
  blinks its indicator and tail light, and its driver waves.
  Springs wobble after they fire. Grass tufts sway and flowers nod. Bunting
  flutters, logs and signs on ropes sway, branches rustle. Lamps gutter,
  rafts fly a waving flag, puddles ring in the rain, tunnels drip, coins
  glint, chimneys smoke, city windows come and go and aerials blink. A fish
  leaps from the water every few seconds, boats bob at the harbour, and at
  night a shooting star crosses now and then.

## Her habits, and what she finds

She stops on the flat after an obstacle now and then, for a habit
(`HABITS` in `lib/level/world/events.ts`): a long yawn with her arms up before
seven in the morning and after ten at night, a sneeze at 3 °C or colder, a
shake from nose to tail when it is raining, and, rarely and at any hour, a
paw waved at the sofa with a heart over her head (`habitsFor`). Each is a
hold as long as `HABIT_SECONDS`, laid only where she is on her feet on flat
ground and only when the stretch has the seconds for it, so the loop keeps its
length. Which flat gets one is a hash, not a roll of the generator.

About one long stretch in four (six seconds or more), and the first after
five minutes without, she finds something on its first flat ground, glinting, and keeps it to the end of the stretch,
where she leaves it lying (`GEAR`): a skateboard she rides crouched, roller
skates she glides on, a jetpack that fires when she is in the air, or, when
it is raining, an umbrella, and not one she found in the last ten minutes
while there is another. The gear is only drawn: she moves exactly as she
would without it, so it cannot make her miss. It shows while she runs and
jumps, and rides on her back when she needs her paws. `?wish=yawn` or `?wish=jetpack`
brings one up every time it can.

## Rules of the picture

- **The palette.** Every colour is in `PALETTE` (`lib/shared/tv-art.ts`), and
  `tests/level-draw.test.mjs` fails a frame with any other or an unpainted pixel.
- **One outline.** Everything she can touch, and every sign, post and frame,
  has the same one-pixel ink outline the creatures have (`boxed` and `post` in
  `lib/level/draw/shapes.ts`). So has any side of the ground that stands clear. The
  backdrop has none: that is how the two are told apart.
- **Nothing changes while it is looked at.** No dither that crawls, no house
  that grows as it passes, nobody seen through a bus. An edge is drawn in
  shapes the size everything else is, fixed to what it belongs to, and
  `tests/level-draw.test.mjs` moves the level on and checks that the sky's
  edge and the backdrop have only moved.
- **Nothing hangs from the sky.** What is across her way stands on the
  ground on its own posts, legs or trunk. On a bus's roof the same thing
  stands at the roadside and the bus drives in front of it.
- **Light is the picture a shade lighter.** A lantern's glow and the beam of
  her lamp in the fog move each pixel they fall on one step up its own ramp
  (`LIGHTER`), twice close to the lamp. Never a pattern of dots laid over the
  picture.
- **Texture is scattered, not ruled.** Turf is deeper in clumps two or three
  pixels across, never a tooth one pixel wide, with blades standing up out of
  it; pebbles in the soil come from a hash, so no two columns line up; brick
  and stone are coursed all the way down a wall.
- **The road ahead of a bus is clear.** Nothing stands where a bus will drive.
- **A spring is hopped onto.** She lands on its pad from a short jump; she
  never walks into one.
- **Whole pixels.** She runs two grid pixels a frame at thirty frames a second,
  so the ground moves by the same step every frame, and what she rides does not
  move on the screen at all. The ease ahead and behind is rounded to whole
  pixels and is zero whenever she is simply running.
- **One grid for every drawing of her.** Each pose is placed on the standing
  fox's 16 x 22 grid, feet on row 21 and her middle at column 8, and carries
  its own offset (`placed` in `lib/level/art/fox.ts`), so the drawing code sets
  every one of them down at the same corner.

## How it runs

| Piece | Where |
| --- | --- |
| What the level shows, from the live data | `lib/level/facts.ts` |
| The generator and the runner | `lib/level/world.ts`, which says what each file in `lib/level/world/` holds |
| The fox, the creatures, the furniture | `lib/level/art.ts` and `lib/level/art/` |
| Every pixel | `lib/level/draw.ts` and `lib/level/draw/` |
| The canvas, the animation frame, the hooks | `components/level-game.tsx` |
| The page | `app/level/page.tsx` |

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
`SPEED` in `lib/level/world/sizes.ts` are the two numbers to change together.

## Looking at it

A movement is looked at frame by frame, with no server:

```sh
npm run strip -- --pose vault
npm run strip -- --feature rooftops --at 0.3 --every 6 --width 250
npm run strip -- --wish zip,tunnel,mirror --at 1 --every 9 --width 320 --height 150
npm run strip -- --hours -6:clear,30:clear,8:cloudy --wish cart --near cart --every 3
npm run strip -- --sprites --only run
npm run strip -- --gallery --only beams,tunnels
npm run strip -- --gallery --variants pipe --count 6
npm run strip -- --full --at 27 --frames 4 --every 50
```

`scripts/level-strip.mjs` plays the level in Node and writes consecutive
frames as one PNG. `--gallery` stands every asset on flat ground, a plate of
them to a frame, drawn by the level's own drawing: look there before and
after changing how anything is drawn, and add a plate for anything new; [DEBUGGING.md](DEBUGGING.md) has the rest of it.

For the page itself the dev server must be running. No capture should ask a
weather provider:

```sh
npm run shot -- --offline --transit-demo --url "/level?at=4"
npm run motion -- --offline --transit-demo --url /level
```

`?at=NN` runs the level NN seconds and holds it there, with a fixed seed, so
the same URL is the same picture: about 4 for the first bus, 18 for the second,
33 for the hours, 46 for the third bus, 56 for the week and 70 for the bag.
`?wish=` asks the generator for things by name instead of rolling them, every
time they come up, so one thing can be looked at on purpose: any of `ENTRIES`,
`EXITS`, `MOMENTS` (and `tunnel`), `RIDERS` and `HOURS`, `ski` or
`thermal` between hours, `CROSSINGS`, `TALLER` and `glider` for the week, any of `EVENTS`, `HABITS` and `GEAR`, and
any obstacle of the bag by its name (`?wish=loop`) unless the name is already a
wish for something else, which brings it up in every stretch it fits; comma-separated (`?wish=zip,tunnel,truck`), all
listed in `WISHES`. The strip takes the same names with `--wish`, and
`--hours -6:clear,30:clear,8:cloudy` gives it the hours to go with them, since
the demo's weather has no hot hour in it; `--days 6:clear,6:clear,20:snow`
does the same for the week, and `--time 23:30` the clock, as `?time=` does
in the browser. The other flags in
[DEBUGGING.md](DEBUGGING.md#url-flags) work as they do on Home TV, apart from
`?scene=`, which is Home TV's. `npm run audit` covers Home TV's scenes only, and those tools open `/tv`
unless given `--url`.

## Nest encounters

An occasional obstacle starts with a speckled egg. The fox lands on the crown
of the egg and settles as the shell buckles, cracks and bursts. A little
companion peeks out, hops away from the broken shell, then follows: mushroom frog,
teacup octopus, lantern bat, pocket dragon, or slime rabbit. Each comes in
three palette ramps. They run together for roughly 18 to 21 seconds through
five obstacles in a shuffled order: a gap, wall, low tunnel, falling bridge,
and hurdles. After the last crossing, the pet ducks into its own shelter.
She pauses to wave. The pet peeks out before its first nap and stays until its shelter
scrolls out of view. This does not change the existing cub event or the
creatures that populate the level.

Pets follow recent samples of the fox's actual route. They don't control her
movement or have a second physics engine. They hop, flutter, tuck or scramble
in their own poses; bridge planks wait until the little one passes. The trail
has a fixed size, including when a loop rebases the level. Palette sprites
and props live in [level-pets.ts](../lib/level/pets.ts).

To force an encounter for testing, combine a pet and a route:
`/level?wish=lantern-bat,pet-tunnel&transit=demo&weather=demo`.
The route wish picks the first crossing. Names are `pet-gap`, `pet-wall`, `pet-tunnel`, `pet-bridge`, and
`pet-hurdles`. To inspect just the encounter, without waiting for a bus:

```sh
npm run strip -- --feature pet-nest --wish lantern-bat,pet-tunnel --at 2.2 --every 6 --frames 8 --out /tmp/lantern-bat.png
```
