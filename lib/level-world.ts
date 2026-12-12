// The level: an endless side-scrolling world that is generated a section at a
// time and played by itself. Once a minute it comes round to the same
// information -- three departure set pieces, six forecast
// hours and the week -- and everything between is drawn from a shuffled bag
// of obstacles, under scenery rolled afresh for every section, so no two
// minutes look alike. The train is in the footer only.
//
// Nothing here simulates physics. Every piece the generator lays down comes
// with the move that clears it (a jump with its take-off and landing, a vault
// with a paw on the thing, a ledge to catch and climb, a stretch to slide or
// dash through, a thing to ride), so the run cannot fail: the character
// follows the script the generator wrote. Pure, and tested by
// running it for an hour (tests/level-world.test.mjs). See docs/LEVEL.md.

import { RAMPS, SKINS, thingGrip, thingSize } from './level-art';
import { WET_KINDS, type BusBoard, type DayFact, type HourFact, type LevelFacts, type Outfit } from './level-facts';
import type { SpecialDay } from './level-calendar';
import { WARDROBE_STATIONS, type WardrobeStation } from './level-wardrobe';
import { eggFootLift, EGG_HEIGHT, HATCH_PAUSE, HATCH_REVEAL, PET_COLORS, PET_ROUTES, PET_TRAIL, PETS, petLag, type PetEncounter, type PetPose } from './level-pets';
import { DEPARTURE_SCENES, DEPARTURE_STAGES, type DepartureScene, type SetPiece } from './level-departure-scenes';
import type { Light } from './tv-script';

export const LEVEL_WIDTH = 320;
export const LEVEL_HEIGHT = 180;
// The header and the footer, and the strip of world between them.
export const HUD_HEIGHT = 11;
export const FOOTER_TOP = 158;
// Where the ground's surface is when nothing has raised or lowered it.
export const BASE = 142;
export const WATER_TOP = 150;
// Grid pixels a second at a run: two a frame at thirty frames a second, so the
// ground moves by the same whole step every frame. And where she stands.
export const SPEED = 60;
export const STEP_SECONDS = 1 / 30;
// Asked for reduced motion, the display shows a still and, this long after,
// the still from this much further on.
export const REDUCED_STEP_SECONDS = 5;
export const CAMERA_X = 96;
// The whole of the information comes round once in this long, at the least
// (a minute and a half, which leaves the bag room for its set pieces):
// the last stretch of the bag takes what the sections before it left. A
// section that runs over (a late bus waited for) makes the loop longer, and
// nothing may make it as long as MAX_CYCLE_SECONDS.
export const CYCLE_SECONDS = 90;
export const MAX_CYCLE_SECONDS = 120;

// Long enough for four times to a deck, then a door and a cab with its driver.
export const BUS_WIDTH = 272;
// The colour of a sign for no line in particular: past the three the boards have.
export const LIVERY_NONE = 4;
export const COLUMN_WIDTH = 46;
// Where on a vehicle she rides: far enough along that all of it is on screen.
// A bus then holds still on the screen for BUS_DRIVE at its pace, which is the
// time there is to read its side.
const BUS_RIDE_AT = 60;
const BUS_DRIVE = 200;
const BUS_PACE = 1.25;
// A dash is low and quick: under anything hung or flying at head height.
export const DASH_PACE = 1.7;
// The underside of what she dashes under, above the ground she is on: clear
// of her dash (DASH_HEIGHT and its outline), into her when she stands.
export const DUCK_CLEAR = 17;
const ZONE_WIDTH = 136;
const COLUMN_PITCH = 56;

// A bus grows a deck for every four departures it has to carry.
export function busRows(board: BusBoard) {
  return Math.min(3, Math.max(1, Math.ceil(board.times.length / 4)));
}
export function busHeight(rows: number) {
  return 30 + rows * 17;
}

export type GroundSkin = 'grass' | 'road' | 'stone' | 'ice' | 'wood' | 'block' | 'column' | 'column-hot' | 'sand' | 'cobble' | 'autumn' | 'crate' | 'roof';
// `tint` is what a block or a roof is built of: see TINTS and ROOF_TINTS.
export type Ground = { x: number; w: number; top: number; skin: GroundSkin; night: boolean; hidden: boolean; thin: boolean; crumble: boolean; petSafe?: true; fall: number; tint: number };
// 'surf' is riding a moving bus standing up; 'duck' is getting down low on it.
// 'vault' is over a thing on her paws, 'climb' is the leap to a ledge and the
// pull up onto it, and 'roll' is how she takes a long drop.
// 'wait' is standing at a stop for a late bus, tapping her foot.
// 'swing' is hanging from a bus's wing mirror, swaying, before she lets go.
// 'ski' is down a snowy slope into a much colder hour, and 'lift' up a
// thermal or a whale's spout. 'arch' is running over a sea serpent's back, and
// 'glide' hanging from a hang-glider.
// The bag's obstacles: 'kick' up a shaft from wall to wall, 'rope' swinging
// from one, 'pipe' through a pipe (not seen), 'swim', 'grind' down a rail,
// 'loop' round a loop, 'tiny' and 'giant' after a mushroom, 'pogo' on a pogo
// stick, 'soar' off a ski jump, 'ride' up on a chairlift, 'warp' between two
// doors (not seen), and 'brace', crouched, waiting for something to happen.
export type Pose = 'change' | 'beam' | 'run' | 'slide' | 'hang' | 'float' | 'spin' | 'dash' | 'surf' | 'duck' | 'vault' | 'climb' | 'roll' | 'wait' | 'swing' | 'ski' | 'lift' | 'arch' | 'glide'
  | 'kick' | 'rope' | 'pipe' | 'swim' | 'grind' | 'loop' | 'tiny' | 'giant' | 'pogo' | 'soar' | 'ride' | 'warp' | 'brace'
  // On her toes past a creature asleep.
  | 'tiptoe'
  // Her habits, stopped for a moment: see HABITS.
  | 'yawn' | 'sneeze' | 'shake' | 'wave';
// `up` and `down` are a vault's: how far she takes to rise to the top of the
// thing and to come down off it, with the flat of the vault between them.
// `from` and `to`, when given, are where her feet are at either end instead of
// the ground there: a move that starts or ends in the air (off a wire, out of a
// flying saucer, hanging from a mirror). `dx0` and `dx1` are how far ahead
// of where she is she is drawn at either end: up a shaft she is seen to go
// from wall to wall while she climbs straight up it.
export type Jump = { x0: number; x1: number; h: number; pose: Pose; y0: number; y1: number; up: number; down: number; from?: number; to?: number; ladder?: boolean; hatch?: PetEncounter; dx0?: number; dx1?: number };
// A hold with a pose is one she is seen to wait out in it.
export type Hold = { x: number; seconds: number; hidden: boolean; pose?: Pose; egg?: PetEncounter };
export type Zone = { x0: number; x1: number; speed: number; pose: Pose };
// A coin taken is kept a moment, for the drawing to fly it up and sparkle it out.
export type Coin = { x: number; y: number; taken: boolean; takenAt: number };
export const COIN_FADE = 0.5;
// Dust where she leaves the ground and where she comes down on it.
export type Puff = { x: number; y: number; at: number; landing: boolean };
export const PUFF_SECONDS = 0.35;
// A jump that begins this soon after a landing is the next of a run of them,
// and is turned as a somersault.
export const CHAIN_SECONDS = 0.3;
// A landing from this far up, or out of a barrel, is rolled out of: once over
// along the ground in this long, when there is this much ground to do it on.
export const ROLL_DROP = 34;
export const ROLL_SECONDS = 0.3;
const ROLL_ROOM = 20;
// A ledge is caught `GRAB` short of its face, her feet `HANG` below its top.
// She hangs there a beat and is then over the edge at a crawl: the pull up.
export const HANG = 11;
export const GRAB = 5;
export const HANG_SECONDS = 0.1;
const CLIMB_PACE = 0.31;
// The least a ledge rises above her for it to be climbed, not jumped onto.
const CLIMB_RISE = 16;
// Where she is on the screen is eased toward this many pixels ahead of her
// usual place, by what she is doing: a dash surges forward, and the level
// drifts on past her while she is hauling herself up a ledge.
const LEAD: Partial<Record<Pose, number>> = { dash: 12, slide: 8, hang: 8, vault: 4, float: -6, climb: -8, ski: 8, lift: -6, glide: 10, grind: 8, soar: 10, giant: -10, kick: -6 };
const LEAD_RATE = 7;
// What stands in the way. The class decides how high the jump over it is; the
// skin and the ramp are numbers the drawing turns into one of many looks.
// A flyer is in the air: the ones at head height are dashed under, the ones
// that come down to land are jumped.
export type ThingClass = 'low' | 'tall' | 'critter' | 'snowman' | 'flyer';
// `driver` picks who is at the wheel; `seed` who else is on board, and where.
// A late bus is not at its stop when she gets there: she waits at `waitX`
// while it drives in, and `late` is how many minutes late it says it is.
export type BusProp = {
  kind: 'bus'; x: number; x0: number; x1: number; board: BusBoard; rows: number; height: number; livery: number; driver: number; seed: number;
  waitX: number | null; late: number; night?: true; ramp?: true;
};
// `x` is where she meets it. `rush` is how much faster than her it closes
// the distance, coming the other way: 0 stands still. `swoop` is how steeply
// a flyer comes down to its line and leaves it again. A thing `carried` on a
// bus rides it, and is met once the bus has stopped.
export type Thing = {
  kind: 'thing'; x: number; y: number; cls: ThingClass; skin: number; ramp: number; squashAt: number | null; wiggle: boolean;
  rush: number; reach: number; swoop: number; carried: BusProp | null;
  // A thing carried with a `rush` slides along its bus at her from RACK, and
  // one that came by `drone` is lowered onto the roof before it does.
  drone: boolean;
  // A creature met late at night is asleep, and does not run at her.
  asleep: boolean;
};
export type Prop =
  | Thing
  | BusProp
  | { kind: 'departure-set'; scene: SetPiece; x: number; w: number; board: BusBoard; livery: number }
  | { kind: 'stop'; x: number; line: string }
  | { kind: 'spring'; x: number; y: number }
  // A forecast hour's sky: its light, and how high the sun and moon are in it.
  | { kind: 'weather'; x: number; w: number; wet: boolean; snow: boolean; fog: boolean; night: boolean; light: Light; sun: number | null; moon: number | null }
  // Where the rain stops and the sun comes out, an arc over the hours.
  | { kind: 'rainbow'; x: number; w: number }
  | { kind: 'gate'; x: number; top: number; hour: HourFact }
  | { kind: 'lamp'; x: number; y: number }
  | { kind: 'puddle'; x: number; y: number }
  | { kind: 'day'; x: number; top: number; day: DayFact; hot: boolean }
  | { kind: 'barrel'; x: number; paint: number }
  | { kind: 'spikes'; x: number; w: number; skin: number }
  // A shelter with a departure board on its roof, too low to run under.
  // `livery` is which of the watched boards it is, for its line's colour.
  | { kind: 'gantry'; x: number; w: number; line: string; destination: string; clock: string; livery: number; paint: number }
  | { kind: 'raft'; x: number; x0: number; x1: number; paint: number }
  | { kind: 'zip'; x: number; w: number; drop: number }
  // Words in the air over an obstacle. With a `line` it is a sign for that
  // bus: its number in its colour, and `text` is where it is going.
  | { kind: 'tag'; x: number; y: number; text: string; line?: string; livery?: number }
  // Hung across her way at head height: dashed under. `y` is its underside.
  | { kind: 'beam'; x: number; w: number; y: number; skin: number }
  // A low roof over a stretch of ground, dashed through.
  | { kind: 'tunnel'; x: number; w: number; skin: number }
  // What the backdrop of a stretch of level is, rolled for every section.
  | { kind: 'scenery'; x: number; w: number; theme: number }
  // Ways onto a bus: a lamp post with a wire from its top (`y`) to the roof,
  // shop awnings bounced off, and a flying saucer that drops her from `y`.
  | { kind: 'pylon'; x: number; y: number }
  | { kind: 'wire'; x: number; w: number; y0: number; y1: number; bus: BusProp | null }
  | { kind: 'awning'; x: number; y: number; skin: number }
  | { kind: 'saucer'; x: number; y: number }
  // A way off: a lorry coming the other way, whose tarp at `y` she bounces off.
  | { kind: 'truck'; x: number; y: number; rush: number; reach: number; skin: number }
  // On the roof while it drives: a low bridge and a car wash's roller, their
  // undersides at `y`, ducked under; a speed bump; a red light, stood at, with
  // ducklings crossing in front of the bus; a tunnel, dark but for her eyes,
  // the lamps and the windows, its ceiling at `y`. And once it stops, a
  // passenger who pops out of the roof hatch.
  | { kind: 'overpass'; x: number; w: number; y: number; skin: number }
  | { kind: 'wash'; x: number; w: number; y: number }
  | { kind: 'bump'; x: number }
  | { kind: 'signal'; x: number; y: number; seconds: number; skin: number }
  | { kind: 'dark'; x: number; w: number; y: number }
  | { kind: 'hatch'; x: number; bus: BusProp; skin: number }
  // The forecast hours, by their weather. A frozen pond with penguins skating
  // on it, and icicles hung from a frosted arch at head height. A snowball
  // kicked off at `x` that rolls `roll` times her pace, growing, flattens the
  // snowman `reach` on and bursts. A sprinkler; an ice-cream cart whose
  // canopy she hops across. Clouds she hops from, on a grey hour. A street
  // flooded from `y` down, crossed in a paper boat. A snowy slope from `y0`
  // down to `y1`, skied, and warm air rising from `y0` to `y1`, ridden.
  | { kind: 'pond'; x: number; w: number; y: number }
  | { kind: 'icicles'; x: number; w: number; y: number }
  | { kind: 'snowball'; x: number; y: number; reach: number; roll: number }
  | { kind: 'sprinkler'; x: number; y: number }
  | { kind: 'cart'; x: number; w: number; y: number }
  | { kind: 'cloud'; x: number; w: number; y: number }
  | { kind: 'flood'; x: number; w: number; y: number }
  | { kind: 'boat'; x: number; x0: number; x1: number; y: number }
  | { kind: 'slope'; x: number; w: number; y0: number; y1: number }
  | { kind: 'thermal'; x: number; w: number; y0: number; y1: number }
  // The week: what is on a column's top; a rope bridge between two columns
  // at `y`; a sea serpent whose back is the arc from `x` to `x + w`; a whale
  // in the water between two columns, its spout under her from `x0` to `x1`;
  // the weekend's bunting; and the hang-glider parked on the warmest column,
  // flown to `land`.
  | { kind: 'summit'; x: number; top: number; what: 'parasol' | 'snowcap' | 'waterfall' | 'picnic' | 'lighthouse' }
  | { kind: 'rope'; x: number; w: number; y: number }
  | { kind: 'serpent'; x: number; w: number; y0: number; y1: number; h: number }
  | { kind: 'whale'; x: number; x0: number; x1: number }
  | { kind: 'bunting'; x: number; w: number; y: number; top0: number; top1: number }
  | { kind: 'glider'; x: number; y: number; land: number }
  // The bag's obstacles. Each keeps only `x` in the level's coordinates and
  // the rest as distances from it, so nothing else moves when the level is
  // brought back toward the origin. `paint` is which of the PAINTS it is in,
  // and `tint` which of the TINTS it is built of.
  // A shaft: its far wall is a block, its near wall this, hung from `top`.
  | { kind: 'shaft'; x: number; w: number; top: number; tint: number }
  // A rope from `y`, swung from `reach` before it to `reach` after; the
  // first of a row carries the timber they all hang from, `bar` long.
  | { kind: 'swing'; x: number; y: number; reach: number; length: number; bar: number; paint: number }
  // Rails at `y` from `x` for `w`, broken from `gap` for `gapW`.
  | { kind: 'minecart'; x: number; w: number; y: number; gap: number; gapW: number; paint: number }
  // A pipe on the ground, `bends` a flat list of where along it it starts to
  // bend up or down and to how high off the ground: [u, lift, u, lift, ...],
  // from [0, 0]. See pipeLift.
  // `valves` is how many wheels stand on it.
  | { kind: 'pipe'; x: number; w: number; paint: number; bends: number[]; valves: number }
  | { kind: 'pool'; x: number; w: number; paint: number }
  // A boulder that rolls after her from `x` and drops into the gap `w` on.
  | { kind: 'boulder'; x: number; w: number; tint: number }
  | { kind: 'wrecking'; x: number; y: number; length: number; paint: number }
  // A seesaw on its pivot at `x`, a sack dropped on it for `seconds`.
  | { kind: 'seesaw'; x: number; seconds: number; paint: number }
  // A barrel she is fired from, standing at `y`, pointed `aim` from up.
  | { kind: 'blaster'; x: number; y: number; aim: number; paint: number }
  | { kind: 'rail'; x: number; w: number; y0: number; y1: number; paint: number }
  | { kind: 'vent'; x: number; lift: boolean }
  // A drawbridge over the moat from `x` for `w`, and the gate at its end.
  | { kind: 'drawbridge'; x: number; w: number; paint: number; tint: number }
  | { kind: 'loop'; x: number; r: number; paint: number }
  | { kind: 'mushroom'; x: number; big: boolean; paint: number }
  | { kind: 'mousehole'; x: number; w: number; top: number; tint: number }
  // A door on the ground at `x`, and the one `up` above it she comes out of.
  | { kind: 'portal'; x: number; up: number; paint: number }
  | { kind: 'crab'; x: number; w: number; paint: number }
  | { kind: 'pogo'; x: number; w: number; paint: number }
  | { kind: 'chimney'; x: number; y: number; tint: number }
  | { kind: 'toadstool'; x: number; y: number; paint: number }
  // A tree at `x` felled across the water, `w` long.
  | { kind: 'timber'; x: number; w: number; paint: number }
  // A girder on a crane, from `x` to `x + w` with her on it, at `y`.
  | { kind: 'girder'; x: number; w: number; y: number; paint: number }
  | { kind: 'neon'; x: number; y: number; letter: string; skin: number }
  // A swan, white or black (`paint` 0 or 1).
  | { kind: 'swan'; x: number; y: number; paint: number }
  | { kind: 'hook'; x: number; w: number; y: number; paint: number }
  // A wall of snow, waited out on a rock at `x` for `seconds`.
  | { kind: 'avalanche'; x: number; seconds: number }
  | { kind: 'skijump'; x: number; w: number; y0: number; y1: number; paint: number }
  | { kind: 'chairlift'; x: number; w: number; y0: number; y1: number; paint: number }
  // What the day does to the backdrop: a building going up a floor an hour in
  // the city, and a garden growing through the day in the town and the forest.
  | { kind: 'tower'; x: number }
  | { kind: 'garden'; x: number; w: number }
  // Something she finds on the ground and keeps for the rest of a stretch.
  | { kind: 'gear'; x: number; w: number; item: Gear }
  | { kind: 'pet-nest'; x: number; encounter: PetEncounter; toShelter: number }
  | { kind: 'pet-shelter'; x: number; encounter: PetEncounter }
  | { kind: 'wardrobe'; x: number; w: number; station: WardrobeStation; trim: number };

// Something crossing the far sky, a few times a minute and never the same.
// The ghost bus is the one that carries words: a departure that was cancelled.
// A ghost bus also says which bus it was, each part for its own place on the
// sign, and which of the ways a bus can be taken from the world it went by.
export type Visitor = { kind: number; at: number; y: number; text: string; line: string; destination: string; clock: string; livery: number; look: number };
// The rare things that happen in a loop: see rollEvent.
export const EVENTS = ['raccoon', 'cub', 'conga', 'giant', 'golden', 'meteors'] as const;
export type EventKind = typeof EVENTS[number];
export const EVENT_SECONDS: Record<EventKind, number> = { raccoon: 24, cub: 40, conga: 24, giant: 24, golden: 60, meteors: 30 };
// Her habits: a yawn early in the morning and late at night, a sneeze in the
// cold, a shake when she is wet, and now and then a wave to the sofa. Each is
// a stop of its own on the flat after an obstacle, as long as HABIT_SECONDS.
export const HABITS = ['yawn', 'sneeze', 'shake', 'wave'] as const;
export type Habit = typeof HABITS[number];
export const HABIT_SECONDS: Record<Habit, number> = { yawn: 1.5, sneeze: 1.1, shake: 1, wave: 1.3 };
// What she finds and keeps for a stretch: a skateboard, roller skates, an
// umbrella when it rains, a jetpack. It is only drawn: she moves as she would.
export const GEAR = ['skateboard', 'skates', 'umbrella', 'jetpack'] as const;
export type Gear = typeof GEAR[number];
const GEAR_STRETCH = 6;
export const VISITORS = 7;
export const GHOST_LOOKS = 5;
export const GHOST_BUS = VISITORS;
// On their days: the nisse's sleigh all December, a witch at Halloween.
export const SLEIGH = VISITORS + 1;
export const WITCH = VISITORS + 2;
const SPECIAL_VISITORS = [GHOST_BUS, SLEIGH, WITCH];
const DECEMBER: readonly string[] = ['december', 'advent-1', 'advent-2', 'advent-3', 'advent-4', 'lucia', 'winter-solstice', 'christmas-eve', 'christmas-day'];
// How long one takes to cross, whatever it is: the drawing sets its speed by this.
export const VISITOR_SECONDS = 24;

export type Level = {
  seed: number;
  grounds: Ground[]; props: Prop[]; coins: Coin[]; jumps: Jump[]; holds: Hold[]; zones: Zone[]; marks: number[];
  // The generator's cursor: where the next section starts, how many seconds
  // of running have been laid down, and where in the running order it is.
  genX: number; genT: number; cycleT: number; section: number; cycles: number; bag: number[];
  departureBag: DepartureScene[]; lastDeparture: DepartureScene | null;
  // A seeded starting look, held until she steps inside a station.
  wardrobe: number; wardrobeChanges: number;
  dressed: { outfit: Outfit; special: SpecialDay | null } | null;
  // The ground the bag's obstacles stand on, and the backdrop last rolled.
  turf: GroundSkin; theme: number;
  // The runner.
  x: number; y: number; jump: Jump | null; holdLeft: number; holdPose: Pose | null; holdEgg: PetEncounter | null; hidden: boolean; pose: Pose; airborne: boolean;
  // When she last came down and how she took it, and how many jumps in a row
  // this one is (0 for the first).
  landedAt: number; landing: 'squash' | 'roll'; chain: number; puffs: Puff[];
  // How far into the stretch she is sliding, dashing or riding through she
  // is, and how far from its end: a move has a way in and a way out.
  zoneIn: number; zoneLeft: number;
  // How far ahead of her usual place on the screen she is, eased.
  lead: number;
  time: number; cycleStart: number;
  // How far she has come in all, which is what the far hills scroll by.
  travel: number;
  // The weather of the forecast hour she is standing in, or null between them.
  weather: { wet: boolean; snow: boolean; fog: boolean; night: boolean } | null;
  visitor: Visitor | null;
  // How many ghost buses have crossed: each goes a different way from the last.
  ghosts: number;
  // Counted, never expected: a step onto nothing, or a jump that began late.
  faults: number;
  // Every obstacle of the bag laid down in the last REMEMBER seconds, as it
  // looks (`lookOf`) and when: one that would look the same is rolled again.
  recent: { key: string; at: number }[];
  // What the generator is asked for instead of rolling it, for looking at one
  // thing on purpose (`?wish=`, `npm run strip -- --wish`): see WISHES.
  wish: Record<string, string>;
  // Something rare that happens in this loop, between two of its seconds; how
  // many loops there have been, and the seed the level began from, which
  // decide it without taking rolls from the generator.
  event: { kind: EventKind; from: number; until: number } | null; loops: number; origin: number;
  // Where her feet were over the last few frames, for whoever follows her.
  trail: Float32Array; trailTravel: Float64Array; trailAt: number;
  // Fixed-size history for the pet. Travel is monotonic across world rebases.
  petTrail: Float64Array; petTrailAt: number;
};

export function createLevel(seed: number): Level {
  const level: Level = {
    seed: seed >>> 0,
    grounds: [], props: [], coins: [], jumps: [], holds: [], zones: [], marks: [],
    genX: 0, genT: 0, cycleT: 0, section: 0, cycles: 0, bag: [], departureBag: [], lastDeparture: null, wardrobe: 0, wardrobeChanges: 0, dressed: null, turf: 'grass', theme: 0,
    x: 0, y: BASE, jump: null, holdLeft: 0, holdPose: null, holdEgg: null, hidden: false, pose: 'run', airborne: false, landedAt: -9, landing: 'squash', chain: 0, puffs: [],
    zoneIn: 0, zoneLeft: 0, lead: 0,
    time: 0, cycleStart: 0, travel: 0, weather: null, visitor: null, ghosts: seed % GHOST_LOOKS, faults: 0, recent: [], wish: {},
    event: null, loops: 0, origin: seed >>> 0, trail: new Float32Array(TRAIL).fill(BASE), trailTravel: new Float64Array(TRAIL), trailAt: 0,
    petTrail: new Float64Array(PET_TRAIL * 3), petTrailAt: 0,
  };
  level.wardrobe = pick(level, 0, 59);
  ground(level, -LEVEL_WIDTH, LEVEL_WIDTH, BASE, 'grass');
  return level;
}

// ---------- the generator's tools ----------

function random(l: Level) {
  l.seed = (Math.imul(l.seed, 1664525) + 1013904223) >>> 0;
  return l.seed / 4294967296;
}
const pick = (l: Level, from: number, to: number) => from + Math.floor(random(l) * (to - from + 1));
// One of `options`, each as likely as its weight, unless the level wishes for
// one by `key`. The roll is made either way, so a wish changes nothing else.
function choose<T extends string>(l: Level, key: string, options: readonly T[], weights: readonly number[] = options.map(() => 1)): T {
  let roll = random(l) * weights.reduce((sum, weight) => sum + weight, 0);
  const wished = l.wish[key];
  if (wished && (options as readonly string[]).includes(wished)) return wished as T;
  for (let i = 0; i < options.length; i++) if ((roll -= weights[i]) < 0) return options[i];
  return options[options.length - 1];
}

function ground(l: Level, x: number, w: number, top: number, skin: GroundSkin, extra: Partial<Ground> = {}) {
  l.grounds.push({ x, w, top, skin, night: false, hidden: false, thin: false, crumble: false, fall: 0, tint: 0, ...extra });
}
const jump = (x0: number, x1: number, h: number, pose: Pose = 'run'): Jump => ({ x0, x1, h, pose, y0: 0, y1: 0, up: 0, down: 0 });
// Off an edge at `edge` and `drop` pixels down, from a take-off before it:
// high enough that her feet are never more than a pixel into what she is
// leaving, wherever along it a frame finds her.
function offEdge(x0: number, edge: number, x1: number, drop: number, least = 3) {
  const p = (edge - x0) / (x1 - x0);
  return jump(x0, x1, Math.max(least, Math.ceil((drop * p - 1) / (4 * p * (1 - p)))));
}
// How far before a thing she is flat out over it and how far past it she
// still is, from its edges: the room her body takes, her chest first and her
// tucked feet last.
const VAULT_BEHIND = 8, VAULT_AHEAD = 5;
// A vault keeps her speed and adds to it: it is quicker than the run up to it.
export const VAULT_PACE = 1.3;
// Where across the top her paws let go, and how far the push lifts her after.
export const VAULT_PLANT = 0.64;
const VAULT_PUSH = 3;
// Over a thing with her paws on top of it. The arc rises to the thing's own
// height and no higher, holds there while her paws are on it, lifts a little
// as she pushes off, and comes down. `pace` is the pace she is already going
// at. Returns the seconds it takes over running the same ground: fewer.
function vault(l: Level, over: Thing, pace = 1) {
  const size = thingSize(over.cls, over.skin), half = Math.ceil(size.width / 2), h = size.height + 1;
  const up = Math.max(10, Math.round(h * 0.55)), down = Math.max(14, Math.round(h * 0.6));
  const x0 = over.x - half - VAULT_BEHIND - up, x1 = over.x + half + VAULT_AHEAD + down;
  l.jumps.push({ ...jump(x0, x1, h, 'vault'), up, down });
  l.zones.push({ x0, x1, speed: pace * VAULT_PACE, pose: 'vault' });
  return (x1 - x0) / (SPEED * pace * VAULT_PACE) - (x1 - x0) / (SPEED * pace);
}
// Over a thing that stands still: vaulted if it can be held, and jumped from
// `x0` to `x1` if it cannot -- a creature, or a cactus. Returns the seconds it
// takes over running the same ground.
function clear(l: Level, over: Thing, x0: number, x1: number, h: number, pace = 1) {
  if (thingGrip(over.cls, over.skin)) return vault(l, over, pace);
  l.jumps.push(jump(x0, x1, h));
  return 0;
}
// Where a coin hangs over a thing: in the way of the vault, or `jumped` up in
// the way of the jump.
const coinOver = (over: Thing, jumped: number) => coin(over.x, over.y - (thingGrip(over.cls, over.skin) ? thingSize(over.cls, over.skin).height + 13 : jumped));
// Up a ledge whose face is at `wall`, from a take-off at `from`: the leap, the
// beat hanging from its lip, and the pull up. Returns the seconds it takes
// over running the same ground.
function climb(l: Level, from: number, wall: number) {
  l.jumps.push(jump(from, wall, 0, 'climb'));
  l.holds.push({ x: wall - GRAB, seconds: HANG_SECONDS, hidden: false });
  l.zones.push({ x0: wall - GRAB, x1: wall, speed: CLIMB_PACE, pose: 'climb' });
  return HANG_SECONDS + GRAB / (SPEED * CLIMB_PACE) - GRAB / SPEED;
}
const coin = (x: number, y: number): Coin => ({ x, y, taken: false, takenAt: 0 });
function thing(l: Level, x: number, y: number, cls: ThingClass, extra: Partial<Thing> = {}): Thing {
  return {
    kind: 'thing', x, y, cls, skin: pick(l, 0, 999), ramp: pick(l, 0, 999), squashAt: null, wiggle: cls === 'critter' || cls === 'flyer',
    rush: 0, reach: FLYER_REACH, swoop: 0, carried: null, drone: false, asleep: false, ...extra,
  };
}
// How far ahead of where it is met a thing that comes at her starts from.
const FLYER_REACH = 220;
// A flyer at head height, met at `x` over ground at `top`: it comes in from
// high up or straight along, fast or hovering.
function flyer(l: Level, x: number, top: number) {
  const rush = [0, 0.6, 1, 1.5][pick(l, 0, 3)];
  return thing(l, x, top - DUCK_CLEAR, 'flyer', { rush, swoop: rush ? [0, 0.3, 0.5][pick(l, 0, 2)] : 0 });
}
// Something hung at head height across `w` of the way.
function beam(l: Level, x: number, w: number, top: number): Prop {
  return { kind: 'beam', x, w, y: top - DUCK_CLEAR, skin: pick(l, 0, 999) };
}
// A dash under something met at `at`: low from a little before it to a little
// after, at `pace`. Returns how far the dash goes.
const DASH_BEFORE = 34, DASH_AFTER = 30;
function dash(l: Level, at: number, pace = DASH_PACE, before = DASH_BEFORE, after = DASH_AFTER, pose: Pose = 'dash') {
  l.zones.push({ x0: at - before, x1: at + after, speed: pace, pose });
  return before + after;
}
// A spring is hopped onto, not walked into: a short jump lands her on its pad,
// and the jump the caller pushes next starts from there.
export const SPRING_HEIGHT = 7;
function spring(l: Level, x: number, y: number) {
  l.props.push({ kind: 'spring', x, y });
  ground(l, x - 4, 8, y - SPRING_HEIGHT, 'grass', { hidden: true });
  l.jumps.push(jump(x - 24, x, 12));
}
// Lay down running time: `length` pixels at `speed` times the usual pace.
function run(l: Level, length: number, speed = 1) {
  l.genT += length / (SPEED * speed);
}

// ---------- the sections that carry information ----------

// She springs at the back of the waiting bus, catches the edge of its roof and
// pulls herself up, walks along the roof to her place, and it carries her: held still on the screen, so the times on its
// side can be read, while the street goes by behind it. She does not run while
// it drives: she surfs it, and runs on only once it has stopped. The roof is
// not quiet: birds come down to land on it and are jumped, birds and low
// branches come at head height and she ducks, and something rides up front.
// How long she waits at the stop for a late bus, and how far back along the
// road it comes from: off the left of the screen.
export const LATE_WAIT = 2.4;
export const LATE_DRIVE_IN = 530;
const LATE_AWAY = 5000;
// The share of the wait it takes to arrive; the rest it stands with its doors open.
export const LATE_ARRIVE = 0.7;
// The ways onto a bus, off it, and what can happen on its roof while it
// drives, by name, so a wish can ask for one. The weights are how often each
// comes up; the flying saucer is rare.
export const ENTRIES = ['spring', 'stairs', 'zip', 'awning', 'saucer'] as const;
const ENTRY_WEIGHTS = [3, 2, 2, 2, 0.6];
export const EXITS = ['leap', 'slide', 'truck', 'mirror'] as const;
const EXIT_WEIGHTS = [3, 2, 2, 2];
export const MOMENTS = ['land', 'fly', 'beam', 'none', 'bridge', 'bump', 'light', 'luggage', 'drone', 'wash'] as const;
export type Moment = typeof MOMENTS[number];
export const RIDERS = ['critter', 'low', 'hatch'] as const;
// Where along a bus's roof a sliding thing starts from, and how long a red light is.
export const RACK = 200;
export const RED_LIGHT = 1.6;
// How long she is in the saucer, and how high under it she is let go.
export const SAUCER_SECONDS = 1.6;
const SAUCER_DROP = 46;
export const BEAM_CARRY = 30, BEAM_TRAVEL = 54;
export const RAMP_LENGTH = 66, RAMP_RUNOUT = 14;

// Position on the same curved chute that the bus unfolds from its roof.
export function rampY(height: number, along: number) {
  return BASE - height * (1 - smoothStep(along / RAMP_LENGTH));
}
// The passenger's hatch, along the bus from its back.
export const HATCH_AT = 158;
const TRUCK_TARP = 30;
// Where a bus's wheels are along it, for what they drive over.
export const BUS_REAR_WHEEL = 42, BUS_FRONT_WHEEL = BUS_WIDTH - 40;
export const MIRROR_HOLD = 5;
// Where along the bus the zip wire's mast stands.
export const ZIP_MAST = 8;

function genBus(l: Level, board: BusBoard, livery: number, night = false, express = false) {
  const x = l.genX, rows = busRows(board), height = busHeight(rows), top = BASE - height;
  // Every late bus is waited for: a bad evening stretches the loop, which may
  // run to two minutes.
  const first = board.times.find(time => !time.cancelled), late = first?.late ? Math.max(1, first.delay ?? 0) : 0;
  const entry = express ? 'zip' : choose(l, 'entry', ENTRIES, ENTRY_WEIGHTS);
  const exit = express ? 'mirror' : choose(l, 'exit', EXITS, EXIT_WEIGHTS);
  // How much road the way on needs before the bus, and the way off after it.
  const steps = Math.ceil(height / 14), awnings = rows > 1 ? 2 : 1;
  const lead = { spring: 70, stairs: 40 + steps * 14, zip: 136, awning: awnings === 2 ? 150 : 104, saucer: 84 }[entry];
  const tail = exit === 'truck' ? 118 : exit === 'mirror' ? 72 : exit === 'slide' ? RAMP_LENGTH + RAMP_RUNOUT + 8 : 46;
  const x0 = x + lead, x1 = x0 + BUS_DRIVE, length = lead + BUS_DRIVE + BUS_WIDTH + tail;
  const ridden = BUS_DRIVE + BUS_WIDTH - 8 - BUS_RIDE_AT;
  ground(l, x, length, BASE, 'road');
  // The road ahead of a bus is clear: nothing stands where it will drive.
  l.props.push({ kind: 'stop', x: x + 4, line: board.line });
  // A late bus is waited for, at the stop, before she gets on it.
  const waitX = late ? x + 2 : null;
  if (waitX !== null) {
    l.holds.push({ x: waitX, seconds: LATE_WAIT, hidden: false, pose: 'wait' });
    l.genT += LATE_WAIT;
  }
  const unboarded = l.props.length;
  l.genT += boardOn(l, entry, x0, top, steps, awnings);
  ground(l, x0, BUS_DRIVE + BUS_WIDTH, top, 'road', { hidden: true });
  l.zones.push(
    { x0: x0 + BUS_RIDE_AT, x1: x1 + BUS_RIDE_AT, speed: BUS_PACE, pose: 'surf' },
    { x0: x1 + BUS_RIDE_AT, x1: x1 + BUS_WIDTH - 8, speed: BUS_PACE, pose: 'run' },
  );
  const bus: BusProp = { kind: 'bus', x: x1, x0, x1, board, rows, height, livery, driver: pick(l, 0, 999), seed: pick(l, 0, 9999), waitX, late, ...(night ? { night: true } : {}) };
  if (exit === 'slide') bus.ramp = true;
  l.props.push(bus);
  // The wire down from a lamp post is made fast to a mast on this bus.
  for (const prop of l.props.slice(unboarded)) if (prop.kind === 'wire') prop.bus = bus;
  roof(l, bus, top, express);
  l.genT += boardOff(l, exit, x1 + BUS_WIDTH, top, height);
  l.genX += length;
  run(l, length - ridden);
  run(l, ridden, BUS_PACE);
}

// Keep the physical bus and its individual moves available to existing wishes.
function genDeparture(l: Level, board: BusBoard, livery: number) {
  const hasBusWish = l.wish.entry || l.wish.exit || l.wish.moment || l.wish.rider;
  if (hasBusWish && !l.wish.departure) {
    genBus(l, board, livery);
    return;
  }
  if (!l.departureBag.length) {
    l.departureBag = [...DEPARTURE_SCENES];
    for (let i = l.departureBag.length - 1; i > 0; i--) {
      const j = pick(l, 0, i);
      [l.departureBag[i], l.departureBag[j]] = [l.departureBag[j], l.departureBag[i]];
    }
    const last = l.departureBag.length - 1;
    if (l.departureBag[last] === l.lastDeparture) {
      [l.departureBag[last], l.departureBag[0]] = [l.departureBag[0], l.departureBag[last]];
    }
  }
  const scene = DEPARTURE_SCENES.find(name => name === l.wish.departure) ?? l.departureBag.pop()!;
  l.lastDeparture = scene;
  if (scene === 'night-bus') {
    genBus(l, board, livery, true, !hasBusWish && (l.wish.departure === scene || pick(l, 0, 1) === 0));
    return;
  }

  const x = l.genX, stage = DEPARTURE_STAGES[scene];
  ground(l, x, stage.width, BASE, 'cobble');
  for (const [at, width, top] of stage.platforms) ground(l, x + at, width, top, 'block', { hidden: true });
  const first = board.times.find(time => !time.cancelled);
  if (first?.late) {
    l.holds.push({ x: x + 20, seconds: LATE_WAIT, hidden: false, pose: 'wait' });
    l.genT += LATE_WAIT;
  }
  l.props.push({ kind: 'departure-set', scene, x, w: stage.width, board, livery });
  l.holds.push({ x: x + stage.pause.x, seconds: stage.pause.seconds, hidden: false, pose: 'brace' });
  l.genT += stage.pause.seconds;
  run(l, stage.width);
  for (const move of stage.moves) {
    const x0 = x + move.start, x1 = x + move.end;
    l.jumps.push({ ...jump(x0, x1, move.arc ?? 0, move.pose), from: move.from, to: move.to, ladder: move.ladder });
    if (move.pace) {
      l.zones.push({ x0, x1, speed: move.pace, pose: move.pose });
      l.genT += (move.end - move.start) / SPEED * (1 / move.pace - 1);
    }
  }
  l.genX += stage.width;
}

// Onto the roof of a bus whose back is at `x0`: sprung at and climbed, up a
// stair of crates, down a wire from a lamp post, off one or two awnings, or
// beamed up into a flying saucer and dropped on it. Returns the seconds it
// takes over running the same ground.
function boardOn(l: Level, entry: typeof ENTRIES[number], x0: number, top: number, steps: number, awnings: number) {
  if (entry === 'stairs') {
    // Crates stacked into steps no higher than she hops, the last level with the roof.
    const rise = (BASE - top) / steps;
    let below = BASE;
    for (let i = 0; i < steps; i++) {
      const edge = x0 - 14 * (steps - i), stepTop = i === steps - 1 ? top : Math.round(BASE - rise * (i + 1));
      ground(l, edge, 14, stepTop, 'crate');
      l.jumps.push(jump(edge - 8, edge + 6, Math.round((below - stepTop) * 0.6) + 6));
      below = stepTop;
    }
    return 0;
  }
  if (entry === 'zip') {
    // A spring to the top of a lamp post, down a wire from a mast on it to a
    // mast on the back of the bus, and a hop off the wire onto the roof.
    const lamp = x0 - 50, perch = Math.max(HUD_HEIGHT + 34, top - 16), off = x0 + ZIP_MAST - 2, hanging = top - 4;
    spring(l, lamp - 40, BASE);
    ground(l, lamp - 4, 8, perch, 'road', { hidden: true });
    l.props.push({ kind: 'pylon', x: lamp, y: perch }, { kind: 'wire', x: lamp, w: off - lamp, y0: perch, y1: hanging, bus: null });
    const rise = BASE - SPRING_HEIGHT - perch;
    l.jumps.push(jump(lamp - 40, lamp, Math.round(rise * 0.35) + 4), { ...jump(lamp, off, 0, 'hang'), to: hanging }, { ...jump(off, off + 16, 4), from: hanging });
    l.zones.push({ x0: lamp, x1: off, speed: 1.6, pose: 'hang' });
    return (off - lamp) / (SPEED * 1.6) - (off - lamp) / SPEED;
  }
  if (entry === 'awning') {
    // Hopped onto a shop's awning, which throws her higher: onto the next, or the roof.
    const pads = awnings === 2 ? [[x0 - 84, BASE - 28], [x0 - 40, BASE - 58]] : [[x0 - 40, BASE - 30]];
    let from = pads[0][0] - 28, fromY = BASE;
    for (const [ax, ay] of pads) {
      l.props.push({ kind: 'awning', x: ax, y: ay, skin: pick(l, 0, 999) });
      ground(l, ax - 3, 6, ay, 'road', { hidden: true });
      l.jumps.push(jump(from, ax, Math.round(Math.max(0, fromY - ay) * 0.4) + 12));
      from = ax;
      fromY = ay;
    }
    // The bounce onto the roof clears its back corner by three pixels.
    const land = x0 + 12, p = (x0 - from) / (land - from);
    l.jumps.push(jump(from, land, Math.ceil(((fromY - top) * (1 - p) + 3) / (4 * p * (1 - p)))));
    return 0;
  }
  if (entry === 'saucer') {
    // Beamed up from the road, carried over the back of the bus, and let go.
    const under = x0 - BEAM_CARRY, high = Math.max(HUD_HEIGHT + HERO_TALL + 18, top - SAUCER_DROP);
    l.props.push({ kind: 'saucer', x: under, y: high });
    l.holds.push({ x: under, seconds: SAUCER_SECONDS, hidden: false, pose: 'beam' });
    l.jumps.push({ ...jump(under, under + BEAM_TRAVEL, 0, 'beam'), from: high });
    return SAUCER_SECONDS;
  }
  spring(l, x0 - 36, BASE);
  return climb(l, x0 - 36, x0);
}
// How tall she stands, for keeping her head under the header.
const HERO_TALL = 22;

// Off the front of a bus at `front`, once it has stopped: a leap and a roll,
// down the windscreen on her back, onto a lorry's tarp coming the other way
// and bounced off it, or caught on the wing mirror and swung round it.
function boardOff(l: Level, exit: typeof EXITS[number], front: number, top: number, height: number) {
  if (exit === 'slide') {
    l.jumps.push(jump(front, front + RAMP_LENGTH, 0, 'slide'));
    const end = front + RAMP_LENGTH;
    return timed(l, front, end, 1.4, 'slide') + timed(l, end, end + RAMP_RUNOUT, 1.15, 'brace');
  }
  if (exit === 'truck') {
    const meet = front + 62, tarp = BASE - TRUCK_TARP;
    ground(l, meet - 3, 6, tarp, 'road', { hidden: true });
    l.props.push({ kind: 'truck', x: meet, y: tarp, rush: [1.1, 1.4][pick(l, 0, 1)], reach: 22, skin: pick(l, 0, 999) });
    l.jumps.push(offEdge(front - 8, front, meet, tarp - top, 8), jump(meet, meet + 40, 22));
    return 0;
  }
  if (exit === 'mirror') {
    // Off the very edge, her paws round the mirror's arm under the roof line:
    // they are two pixels behind her middle.
    const mirror = front + MIRROR_HOLD, hang = top + 9 + HERO_TALL + 4;
    l.jumps.push({ ...jump(front, mirror, 5, 'hang'), to: hang });
    l.holds.push({ x: mirror, seconds: 0.45, hidden: false, pose: 'swing' });
    l.jumps.push({ ...jump(mirror, mirror + 44, 14, 'spin'), from: hang });
    return 0.45 + timed(l, front, mirror, 0.19, 'hang');
  }
  l.jumps.push(offEdge(front - 8, front, front + 26, height, Math.round(height * 0.34) + 2));
  return 0;
}

// What happens on a bus's roof: two moments while it drives and one on the
// walk to the front once it has stopped. At least one of them is something to
// jump, duck or vault. The original blacked-out tunnel is a debug wish.
const ROOF_JUMP = 28;
const HAZARDS: readonly Moment[] = ['land', 'fly', 'beam', 'bridge', 'bump', 'luggage', 'drone', 'wash'];
function roof(l: Level, bus: BusProp, top: number, express: boolean) {
  const tunnel = l.wish.moment === 'tunnel';
  const moments = tunnel ? [] : express ? [{ at: bus.x0 + 152, room: 36, what: 'fly' as const }] : [{ at: bus.x0 + 104, room: 36 }, { at: bus.x0 + 214, room: 56 }].map(slot => ({ ...slot, what: choose(l, 'moment', MOMENTS) }));
  if (tunnel) l.props.push({ kind: 'dark', x: bus.x0 + 90, w: 190, y: Math.max(HUD_HEIGHT + 2, top - 36) });
  for (const { at, room, what } of moments) {
    if (what === 'land') {
      // A bird glides down onto the roof and comes along it at her.
      l.props.push(thing(l, at, top, 'flyer', { rush: [0.4, 0.8][pick(l, 0, 1)], swoop: 0.45 }));
      l.jumps.push(jump(at - 26, at + 26, ROOF_JUMP));
    } else if (what === 'fly') {
      l.props.push(flyer(l, at, top));
      dash(l, at, BUS_PACE, 30, 26, 'duck');
    } else if (what === 'beam') {
      const w = pick(l, 10, 30);
      l.props.push(beam(l, at, w, top));
      dash(l, at, BUS_PACE, 30, w + 22, 'duck');
    } else if (what === 'bridge' || what === 'wash') {
      // A bridge low over the road, or a car wash's roller: flat to the roof under it.
      const w = what === 'bridge' ? pick(l, 24, room) : room - 6;
      l.props.push(what === 'bridge' ? { kind: 'overpass', x: at, w, y: top - DUCK_CLEAR, skin: pick(l, 0, 999) } : { kind: 'wash', x: at, w, y: top - DUCK_CLEAR });
      dash(l, at, BUS_PACE, 30, w + 22, 'duck');
    } else if (what === 'bump') {
      // The back wheels hit a speed bump and throw her up through an arc of coins.
      const h = Math.min(26, top - HERO_TALL - HUD_HEIGHT - 4);
      // Where the back wheels are as she leaves the roof.
      l.props.push({ kind: 'bump', x: at - 40 - BUS_RIDE_AT + BUS_REAR_WHEEL });
      l.jumps.push(jump(at - 40, at + 40, h));
      for (let k = 1; k <= 5; k++) {
        const p = k / 6;
        l.coins.push(coin(at - 40 + 80 * p, top - 4 * h * p * (1 - p) - 12));
      }
    } else if (what === 'light') {
      // A red light: the bus stands, and she with it, while ducklings cross.
      l.props.push({ kind: 'signal', x: at, y: top, seconds: RED_LIGHT, skin: pick(l, 0, 999) });
      l.holds.push({ x: at, seconds: RED_LIGHT, hidden: false, pose: 'surf' });
      l.genT += RED_LIGHT;
    } else if (what === 'luggage' || what === 'drone') {
      // A case slides down the roof at her from the front, or a parcel a drone
      // lowers onto it does: vaulted.
      const skin = what === 'luggage' ? SKINS.low.findIndex(drawing => drawing.name === 'suitcase') : SKINS.low.findIndex(drawing => drawing.name === 'parcel');
      const sliding = thing(l, at, top, 'low', { skin, carried: bus, rush: [0.6, 0.9][pick(l, 0, 1)], drone: what === 'drone' });
      l.props.push(sliding);
      l.genT += vault(l, sliding, BUS_PACE);
    }
  }
  const something = moments.some(moment => HAZARDS.includes(moment.what));
  if (pick(l, 0, 3) > 0 || !something) {
    // Up front once it has stopped: something riding along, or a passenger
    // who pops out of the hatch. Met as she walks on.
    const rider = choose(l, 'rider', RIDERS, [2, 2, 1]);
    if (rider === 'hatch') {
      const at = bus.x1 + HATCH_AT;
      l.props.push({ kind: 'hatch', x: at, bus, skin: pick(l, 0, 999) });
      l.jumps.push(jump(at - 26, at + 26, ROOF_JUMP));
    } else {
      const offset = pick(l, 130, 180), ridden = thing(l, bus.x1 + offset, top, rider, { carried: bus });
      l.props.push(ridden);
      l.genT += clear(l, ridden, bus.x1 + offset - 26, bus.x1 + offset + 26, ROOF_JUMP, BUS_PACE);
    }
  }
}

// Six stretches of ground, one per forecast hour, each as high as it is warm
// and each with that hour's weather falling on it.
// What a forecast hour is made of, by its weather, by name so a wish can ask
// for one: a wish for an hour the weather does not allow is not granted.
// Frost is slid or skated across or has icicles to dash under; snow has a
// snowman, jumped or flattened; rain has puddles, a float under the umbrella
// or, when it pours, a paper boat; a hot hour a sprinkler or an ice-cream
// cart; a grey one clouds to hop. Between hours, a much colder one is skied
// down to and a much warmer one ridden up to on the warm air.
export const HOURS = ['glide', 'pond', 'icicles', 'snowman', 'snowball', 'float', 'puddles', 'boat', 'sprinkler', 'cart', 'clouds', 'plain'] as const;
export const HOT = 23;
const SKI_COLD = 2, SKI_PACE = 1.5;
const THERMAL_RUN = 20, THERMAL_PACE = 0.5;
// How far over the ledge the warm air carries her before it lets her down.
const THERMAL_OVER = 8;
export const CART_TALL = 18, CART_WIDTH = 30;
export const BOAT_WIDTH = 30;
export const SNOWBALL_KICK = 8;
// The clouds of a grey hour: where each starts along it and how far above it.
const CLOUDS = [[50, 12], [72, 22], [94, 12]] as const;
export const CLOUD_WIDTH = 16;

function genHours(l: Level, hours: HourFact[]) {
  const temperatures = hours.map(hour => hour.temperature);
  const coldest = Math.min(...temperatures);
  const scale = Math.min(5, 30 / Math.max(1, Math.max(...temperatures) - coldest));
  // `free` is where the hour before is done with her: where its own move ends.
  let previous = BASE, free = l.genX - 40;
  const step = (x: number, top: number, cold: boolean) => {
    if (top === previous) return;
    const from = Math.max(free + 2, x - 26), rise = previous - top, drop = top - previous;
    // A long way up is ridden up on the warm air, if there is the room, or
    // caught and climbed, if there is the run-up for it.
    if (rise >= CLIMB_RISE && x - THERMAL_RUN >= free + 2 && choose(l, 'rise', ['climb', 'thermal']) === 'thermal') {
      const x0 = x - THERMAL_RUN, x1 = x + 24;
      l.jumps.push(jump(x0, x1, THERMAL_OVER, 'lift'));
      l.zones.push({ x0, x1, speed: THERMAL_PACE, pose: 'lift' });
      l.props.push({ kind: 'thermal', x: x0, w: x1 - x0, y0: previous, y1: top });
      l.genT += (x1 - x0) / (SPEED * THERMAL_PACE) - (x1 - x0) / SPEED;
    } else if (rise >= CLIMB_RISE && x - GRAB - from >= 12) l.genT += climb(l, from, x);
    // A long way down into the cold is a ski run, or stepped off.
    else if (drop >= 14 && cold && choose(l, 'drop', ['step', 'ski'], [1, 2]) === 'ski') {
      const w = Math.min(40, Math.max(24, Math.round(drop * 1.6)));
      l.jumps.push(jump(x, x + w, 0, 'ski'));
      l.zones.push({ x0: x, x1: x + w, speed: SKI_PACE, pose: 'ski' });
      l.props.push({ kind: 'slope', x, w, y0: previous, y1: top });
      l.genT += w / (SPEED * SKI_PACE) - w / SPEED;
    } else if (drop >= 12) l.jumps.push(offEdge(x - 2, x, x + 20, drop));
    // Up or down, the arc has a corner to clear: the one ahead or the one behind.
    else l.jumps.push(jump(x - 12, x + 12, Math.max(14, Math.round(Math.abs(rise) * 0.6) + 10)));
  };
  hours.forEach((hour, index) => {
    const x = l.genX, top = Math.round(BASE - 4 - (hour.temperature - coldest) * scale);
    const wet = WET_KINDS.includes(hour.kind), snow = hour.kind === 'snow', frozen = hour.temperature <= 0 && !wet && !snow;
    const hot = hour.temperature >= HOT && !wet && !snow && hour.kind !== 'fog', grey = hour.kind === 'cloudy' || hour.kind === 'overcast';
    const lay = (from: number, to: number) => ground(l, x + from, to - from, top, frozen || snow ? 'ice' : l.turf, { night: hour.night });
    l.props.push({
      kind: 'weather', x, w: ZONE_WIDTH, wet, snow, fog: hour.kind === 'fog', night: hour.night,
      light: hour.light ?? (hour.night ? 'night' : 'day'), sun: hour.sun ?? null, moon: hour.moon ?? null,
    });
    // Rain that gives way to a dry hour in daylight leaves a rainbow over the two.
    const after = hours[index + 1];
    if (wet && after && !WET_KINDS.includes(after.kind) && after.kind !== 'snow' && after.kind !== 'fog' && !after.night) {
      l.props.push({ kind: 'rainbow', x: x + 40, w: ZONE_WIDTH + 30 });
    }
    step(x, top, hour.temperature <= SKI_COLD);
    l.props.push({ kind: 'gate', x: x + 8, top, hour });
    if (hour.night) l.props.push({ kind: 'lamp', x: x + 124, y: top });
    const made: string = frozen ? choose(l, 'hour', ['glide', 'pond', 'icicles'], [1, 1.5, 1.5])
      : snow ? choose(l, 'hour', ['snowman', 'snowball'], [1, 1.5])
      : wet ? (hour.kind === 'heavy-rain' ? choose(l, 'hour', ['boat', 'float', 'puddles'], [2, 1, 1]) : choose(l, 'hour', ['float', 'puddles']))
      : hot ? choose(l, 'hour', ['sprinkler', 'cart', 'plain'], [1.5, 1.5, 1])
      : grey ? choose(l, 'hour', ['clouds', 'plain'], [1.5, 1])
      : 'plain';
    if (made === 'glide') {
      lay(0, ZONE_WIDTH);
      l.zones.push({ x0: x + 56, x1: x + 118, speed: 1.5, pose: 'slide' });
      free = x + 118;
      run(l, ZONE_WIDTH - 62);
      run(l, 62, 1.5);
    } else if (made === 'pond') {
      // Skated across, with a twirl in the middle, while the penguins go round.
      lay(0, ZONE_WIDTH);
      l.props.push({ kind: 'pond', x: x + 30, w: 100, y: top });
      l.zones.push({ x0: x + 44, x1: x + 120, speed: 1.4, pose: 'slide' });
      l.jumps.push(jump(x + 70, x + 96, 10, 'spin'));
      free = x + 120;
      run(l, ZONE_WIDTH - 76);
      run(l, 76, 1.4);
    } else if (made === 'icicles') {
      lay(0, ZONE_WIDTH);
      l.props.push({ kind: 'icicles', x: x + 66, w: 36, y: top - DUCK_CLEAR });
      const dashed = dash(l, x + 84);
      free = x + 84 + DASH_AFTER;
      run(l, ZONE_WIDTH - dashed);
      run(l, dashed, DASH_PACE);
    } else if (made === 'float') {
      // Under an umbrella a jump is a long slow float.
      lay(0, 66);
      lay(120, ZONE_WIDTH);
      l.props.push({ kind: 'puddle', x: x + 40, y: top });
      l.jumps.push(jump(x + 60, x + 126, 16, 'float'));
      l.zones.push({ x0: x + 60, x1: x + 126, speed: 0.7, pose: 'float' });
      free = x + 126;
      run(l, ZONE_WIDTH - 66);
      run(l, 66, 0.7);
    } else if (made === 'puddles') {
      lay(0, ZONE_WIDTH);
      l.props.push({ kind: 'puddle', x: x + 46, y: top }, thing(l, x + 84, top, 'critter'), { kind: 'puddle', x: x + 114, y: top });
      l.jumps.push(jump(x + 58, x + 110, 30));
      free = x + 110;
      run(l, ZONE_WIDTH);
    } else if (made === 'boat') {
      // The street is a river: she steps into a paper boat and it carries her over.
      lay(0, 40);
      lay(112, ZONE_WIDTH);
      ground(l, x + 40, 72, top, 'wood', { hidden: true });
      l.props.push({ kind: 'flood', x: x + 40, w: 72, y: top + 3 }, { kind: 'boat', x: x + 40, x0: x + 40, x1: x + 112 - BOAT_WIDTH, y: top });
      l.zones.push({ x0: x + 40, x1: x + 112, speed: 0.8, pose: 'run' });
      free = x + 112;
      run(l, ZONE_WIDTH - 72);
      run(l, 72, 0.8);
    } else if (made === 'snowman') {
      lay(0, ZONE_WIDTH);
      l.props.push(thing(l, x + 84, top, 'snowman'));
      l.jumps.push(jump(x + 54, x + 114, 40));
      free = x + 114;
      run(l, ZONE_WIDTH);
    } else if (made === 'snowball') {
      // She nudges a snowball off; it rolls away from her, growing, and
      // flattens the snowman, which she then only has to hop.
      lay(0, ZONE_WIDTH);
      const man = thing(l, x + 84, top, 'snowman'), ball = { kind: 'snowball' as const, x: x + 34, y: top, reach: 50, roll: 2 };
      man.squashAt = ball.x - SNOWBALL_KICK + ball.reach / ball.roll;
      l.props.push(man, ball);
      l.jumps.push(jump(x + 72, x + 98, 12));
      free = x + 98;
      run(l, ZONE_WIDTH);
    } else if (made === 'sprinkler') {
      // Through the spray, and the coins in it.
      lay(0, ZONE_WIDTH);
      l.props.push({ kind: 'sprinkler', x: x + 84, y: top });
      l.jumps.push(jump(x + 62, x + 106, 24));
      l.coins.push(coin(x + 76, top - 32), coin(x + 84, top - 36), coin(x + 92, top - 32));
      free = x + 106;
      run(l, ZONE_WIDTH);
    } else if (made === 'cart') {
      // Up onto the cart's canopy and down off the far end of it.
      lay(0, ZONE_WIDTH);
      l.props.push({ kind: 'cart', x: x + 70, w: CART_WIDTH, y: top });
      ground(l, x + 70, CART_WIDTH, top - CART_TALL, 'wood', { hidden: true });
      l.jumps.push(jump(x + 50, x + 76, 10), jump(x + 96, x + 122, 12));
      l.coins.push(coin(x + 86, top - CART_TALL - 14));
      free = x + 122;
      run(l, ZONE_WIDTH);
    } else if (made === 'clouds') {
      // The ground gives out and the clouds are low enough to hop.
      lay(0, 44);
      lay(114, ZONE_WIDTH);
      for (const [at, up] of CLOUDS) {
        ground(l, x + at, CLOUD_WIDTH, top - up, 'grass', { hidden: true });
        l.props.push({ kind: 'cloud', x: x + at, w: CLOUD_WIDTH, y: top - up });
      }
      l.jumps.push(jump(x + 40, x + 56, 10), jump(x + 62, x + 78, 8), jump(x + 84, x + 100, 6), jump(x + 106, x + 124, 8));
      free = x + 124;
      run(l, ZONE_WIDTH);
    } else if (index % 3 === 0) {
      lay(0, 70);
      lay(106, ZONE_WIDTH);
      l.jumps.push(jump(x + 64, x + 112, 18));
      l.coins.push(coin(x + 88, top - 30));
      free = x + 112;
      run(l, ZONE_WIDTH);
    } else if (index % 3 === 1 && pick(l, 0, 2) === 0) {
      lay(0, ZONE_WIDTH);
      l.props.push(flyer(l, x + 84, top));
      const dashed = dash(l, x + 84);
      free = x + 84 + DASH_AFTER;
      run(l, ZONE_WIDTH - dashed);
      run(l, dashed, DASH_PACE);
    } else {
      // Something in the way: furniture is vaulted, a creature or a cactus jumped.
      const tall = index % 3 !== 1, standing = thing(l, x + 84, top, tall ? 'tall' : pick(l, 0, 1) ? 'low' : 'critter');
      lay(0, ZONE_WIDTH);
      l.props.push(standing);
      l.genT += tall ? clear(l, standing, x + 54, x + 114, 44) : clear(l, standing, x + 58, x + 110, 30);
      free = l.jumps[l.jumps.length - 1].x1;
      run(l, ZONE_WIDTH);
    }
    previous = top;
    l.genX += ZONE_WIDTH;
  });
  step(l.genX, BASE, false);
  ground(l, l.genX, 30, BASE, l.turf);
  l.genX += 30;
  run(l, 30);
}

// Seven columns standing in the water, one a day, each as tall as the day is
// warm and with the day written down its face: the name, the weather, the
// high and the low. She crosses the week from top to top. Each column rises
// out of the water as she comes (see weekSink), and its top follows its day's
// weather: a parasol bounced off on a clear day, a snow cap slid across, a
// waterfall off a wet one. The weekend has a picnic and bunting, and the
// warmest day a lighthouse. Between two columns she hops; or crosses a rope
// bridge between two days alike, or a sea serpent's back; up to a much warmer
// day she climbs, or a whale's spout lifts her; and from the warmest day, now
// and then, she takes a hang-glider over the rest of the week.
export const CROSSINGS = ['hop', 'rope', 'serpent'] as const;
export const TALLER = ['ledge', 'whale'] as const;
// The pitch of two columns with room between them for a bridge, a serpent or a whale.
const WIDE_PITCH = 84;
export const PARASOL_TALL = 22;
const SNOW_SLIDE = 12, SNOW_PACE = 1.4;
const WHALE_PACE = 0.7, WHALE_LIFT = 8;
const GLIDE_PACE = 1.3;
// The glider climbs this far over the warmest top in its first GLIDE_RISE
// pixels, and she lets go of it GLIDE_DROP pixels short of where she lands.
export const GLIDE_UP = 14, GLIDE_RISE = 26, GLIDE_DROP = 56;
export const SERPENT_EDGE = 22;
const WEEKEND = ['SAT', 'SUN'];

function genWeek(l: Level, days: DayFact[]) {
  const x = l.genX, first = x + 86, n = days.length;
  const highs = days.map(day => day.high);
  const coolest = Math.min(...highs), warmest = Math.max(...highs);
  const scale = Math.min(3, 24 / Math.max(1, warmest - coolest));
  const tops = highs.map(high => Math.round(BASE - 50 - (high - coolest) * scale));
  const hottest = highs.indexOf(warmest);
  // An arc from one height to another has to clear the corner it leaves or the
  // corner it reaches, whichever is the higher.
  const over = (from: number, to: number) => Math.max(14, Math.round(Math.abs(from - to) * 0.5) + 8);
  // How she gets from each column to the next.
  const glider = hottest <= n - 3 && choose(l, 'glider', ['glider', 'grounded'], [1, 2]) === 'glider';
  const ways: string[] = [];
  for (let i = 0; i < n - 1; i++) {
    const rise = tops[i] - tops[i + 1];
    ways.push(glider && i >= hottest ? 'glide'
      : rise >= CLIMB_RISE ? choose(l, 'taller', TALLER)
      : Math.abs(rise) <= 1 ? choose(l, 'crossing', CROSSINGS, [1, 1.5, 1])
      : choose(l, 'crossing', ['hop', 'serpent'], [2, 1]));
  }
  const centres = [first];
  for (let i = 0; i < n - 1; i++) centres.push(centres[i] + (['rope', 'serpent', 'whale'].includes(ways[i]) ? WIDE_PITCH : COLUMN_PITCH));
  const end = centres[n - 1] + 34;
  ground(l, x, 56, BASE, 'stone');
  spring(l, x + 34, BASE);
  l.jumps.push(jump(x + 34, first - 16, Math.max(16, Math.round((BASE - tops[0]) * 0.36) + 6)));
  // The columns, what is on their tops, and where she leaves each.
  const leave: number[] = [], feet: number[] = [];
  days.forEach((day, i) => {
    const cx = centres[i], top = tops[i], before = i ? ways[i - 1] : 'spring', after = i < n - 1 ? ways[i] : 'end';
    const flying = before === 'glide';
    ground(l, cx - COLUMN_WIDTH / 2, COLUMN_WIDTH, top, 'column');
    l.props.push({ kind: 'day', x: cx, top, day, hot: i === hottest });
    const wet = WET_KINDS.includes(day.kind), snow = day.kind === 'snow';
    const parasol = day.kind === 'clear' && before === 'hop' && (after === 'hop' || after === 'end') && !(glider && i === hottest);
    const capped = snow && before === 'hop' && (after === 'hop' || after === 'end');
    if (wet) l.props.push({ kind: 'summit', x: cx, top, what: 'waterfall' });
    if (snow) l.props.push({ kind: 'summit', x: cx, top, what: 'snowcap' });
    if (WEEKEND.includes(day.label) && !wet && !snow) l.props.push({ kind: 'summit', x: cx, top, what: 'picnic' });
    if (i === hottest) l.props.push({ kind: 'summit', x: cx, top, what: 'lighthouse' });
    if (parasol) {
      l.props.push({ kind: 'summit', x: cx, top, what: 'parasol' });
      ground(l, cx - 3, 6, top - PARASOL_TALL, 'grass', { hidden: true });
    }
    feet.push(parasol ? top - PARASOL_TALL : top);
    leave.push(after === 'whale' ? cx + 20 : after === 'serpent' ? cx + SERPENT_EDGE : capped ? cx + SNOW_SLIDE : cx);
    if (capped) {
      l.zones.push({ x0: cx - SNOW_SLIDE, x1: cx + SNOW_SLIDE, speed: SNOW_PACE, pose: 'slide' });
      l.genT += 2 * SNOW_SLIDE / (SPEED * SNOW_PACE) - 2 * SNOW_SLIDE / SPEED;
    }
    if (flying) return;
    // The way off this column.
    const next = i + 1;
    if (after === 'end') l.jumps.push(jump(leave[i], cx + 54, Math.round((BASE - top) * 0.45) + 2));
    else if (after === 'glide') {
      const to = end + 46;
      l.props.push({ kind: 'glider', x: cx, y: top, land: to });
      l.jumps.push(jump(cx, to, GLIDE_UP, 'glide'));
      l.zones.push({ x0: cx, x1: to, speed: GLIDE_PACE, pose: 'glide' });
      l.genT += (to - cx) / (SPEED * GLIDE_PACE) - (to - cx) / SPEED;
    } else if (after === 'hop') {
      const to = centres[next], landing = days[next].kind === 'clear' && (ways[next] ?? 'end') !== 'glide' && ['hop', 'end'].includes(ways[next] ?? 'end') && !(glider && next === hottest)
        ? tops[next] - PARASOL_TALL : tops[next];
      const capping = days[next].kind === 'snow' && ['hop', 'end'].includes(ways[next] ?? 'end');
      l.jumps.push(jump(leave[i], capping ? to - SNOW_SLIDE : to, over(feet[i], landing)));
    } else if (after === 'ledge') l.genT += climb(l, leave[i], centres[next] - COLUMN_WIDTH / 2);
    else if (after === 'rope') {
      const from = cx + COLUMN_WIDTH / 2, w = centres[next] - COLUMN_WIDTH / 2 - from;
      ground(l, from, w, top, 'wood', { hidden: true });
      l.props.push({ kind: 'rope', x: from, w, y: top });
    } else if (after === 'serpent') {
      const to = centres[next] - SERPENT_EDGE, h = Math.max(10, Math.round(Math.abs(top - tops[next]) * 0.5) + 6);
      l.jumps.push(jump(leave[i], to, h, 'arch'));
      l.props.push({ kind: 'serpent', x: leave[i], w: to - leave[i], y0: top, y1: tops[next], h });
    } else if (after === 'whale') {
      const to = centres[next] - 10;
      l.jumps.push(jump(leave[i], to, WHALE_LIFT, 'lift'));
      l.zones.push({ x0: leave[i], x1: to, speed: WHALE_PACE, pose: 'lift' });
      l.props.push({ kind: 'whale', x: Math.round((cx + COLUMN_WIDTH / 2 + centres[next] - COLUMN_WIDTH / 2) / 2), x0: leave[i], x1: to });
      l.genT += (to - leave[i]) / (SPEED * WHALE_PACE) - (to - leave[i]) / SPEED;
    }
  });
  // The weekend's bunting, strung between its two columns, unless the glider is over them.
  const saturday = days.findIndex(day => day.label === 'SAT');
  if (saturday >= 0 && days[saturday + 1]?.label === 'SUN' && !(glider && saturday + 1 > hottest)) {
    l.props.push({ kind: 'bunting', x: centres[saturday], w: centres[saturday + 1] - centres[saturday], y: Math.min(tops[saturday], tops[saturday + 1]) - 50, top0: tops[saturday], top1: tops[saturday + 1] });
  }
  ground(l, end, 50, BASE, 'stone');
  const length = end + 50 - x;
  l.genX += length;
  run(l, length);
}

// ---------- the bag of obstacles ----------

// Coins set out as a digit, three wide and five tall.
const DIGITS = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001001001001', '111101111101111', '111101111001111'];

// `theme`, when given, is the one backdrop it belongs to: chimneys in the town,
// toadstools in the forest, a crane in the city, swans in the harbour.
type Feature = { seconds: number; theme?: number; build: (l: Level, x: number, facts: LevelFacts) => [length: number, seconds: number] };

// ---------- the rules that make every obstacle a different one ----------

// No obstacle is laid the same twice in ten minutes. Each rolls its own
// layout -- how many of a thing, how high, how far apart, how long -- inside
// rules that keep it clearable, and its own paint, from these:
// PAINTS colourways (green, red, blue, yellow, steel, purple, pink, orange),
// TINTS materials for what is built (brick, stone, sandstone, mossy stone,
// red brick, dark stone) and ROOF_TINTS for tiles. The drawing has one of
// each, and a test holds the two to the same count.
export const PAINTS = 8, TINTS = 6, ROOF_TINTS = 4;
// A felled tree is in leaf, turned or in blossom.
export const TREE_LOOKS = 3;
const paint = (l: Level) => pick(l, 0, PAINTS - 1);
const tint = (l: Level) => pick(l, 0, TINTS - 1);

// A hop from `x0` to `x1` between two grounds `y0` and `y1`, that leaves the
// first at its edge `leave` and reaches the second at its edge `reach`: high
// enough that her feet are never more than a pixel into the one she leaves,
// and clear the corner of the one she reaches by three.
function across(x0: number, leave: number, reach: number, x1: number, y0: number, y1: number, least = 12) {
  const span = x1 - x0, p = (leave - x0) / span, q = (reach - x0) / span;
  const off = p > 0 && p < 1 ? ((y1 - y0) * p - 1) / (4 * p * (1 - p)) : 0;
  const on = q > 0 && q < 1 ? ((y0 - y1) * (1 - q) + 3) / (4 * q * (1 - q)) : 0;
  return jump(x0, x1, Math.max(least, Math.ceil(off), Math.ceil(on)));
}
// Coins strung along a jump from `y0` to `y1`, where she will pass through
// them: as many as `most`, evenly along it.
function coinsOn(l: Level, move: Jump, y0: number, y1: number, most = 3) {
  const n = pick(l, 0, most);
  for (let i = 0; i < n; i++) {
    const p = (i + 1) / (n + 1);
    l.coins.push(coin(Math.round(move.x0 + (move.x1 - move.x0) * p), Math.round(y0 + (y1 - y0) * p - 4 * move.h * p * (1 - p) - 12)));
  }
}
// Coins along the ground where she runs or dashes, `y` over it: none, or a
// few, evenly from `x0` to `x1`.
function coinsAlong(l: Level, x0: number, x1: number, y: number, most = 4) {
  const n = pick(l, 0, most);
  for (let i = 0; i < n; i++) l.coins.push(coin(Math.round(x0 + (x1 - x0) * (n === 1 ? 0.5 : i / (n - 1))), y));
}

// How high a pipe can lift off the ground, and how long a bend from one height
// to another is: a little longer than the rise, so no bend is much steeper than 45 degrees.
const PIPE_LIFTS = [0, 10, 18, 26, 34];
export const pipeBend = (from: number, to: number) => 12 + Math.abs(to - from);
// How high a pipe's underside is off the ground `u` along it: level along each
// run, and an S-bend from one run to the next, starting where its bend says.
export function pipeLift(prop: { bends: readonly number[] }, u: number) {
  let lift = 0;
  for (let k = 2; k < prop.bends.length; k += 2) {
    const start = prop.bends[k], to = prop.bends[k + 1], length = pipeBend(lift, to);
    if (u < start) return lift;
    if (u < start + length) return lift + (to - lift) * (1 - Math.cos(Math.PI * (u - start) / length)) / 2;
    lift = to;
  }
  return lift;
}

// A stretch from `x0` to `x1` taken at a pace of its own, in a pose of its own.
// Returns the seconds it takes over running it.
function timed(l: Level, x0: number, x1: number, speed: number, pose: Pose) {
  l.zones.push({ x0, x1, speed, pose });
  return (x1 - x0) / (SPEED * speed) - (x1 - x0) / SPEED;
}
// How high a mine cart's floor is over the ground it rolls on; how deep she
// swims; how long a seesaw takes to throw her, a door to let her out and an
// avalanche to go by; a loop's radius at its least and most, and the pace that
// takes her round one in as long as it would at a run and a half.
export const CART_FLOOR = 12, SWIM_DEPTH = WATER_TOP + 4, CRAB_TALL = 18;
const SEESAW_SECONDS = 0.5, PORTAL_SECONDS = 0.25, AVALANCHE_SECONDS = 0.6;
export const LOOP_RADIUS = 24, LOOP_LEAST = 20, LOOP_MOST = 28;
const loopPace = (r: number) => 12 / (2 * Math.PI * r / 1.5);
export const WRECK_LENGTH = 70;
// From ten at night to six in the morning creatures are asleep, and she slows
// to this on her toes past them.
const TIPTOE_PACE = 0.8;
export const asleepAt = (clock: number | null) => clock !== null && (clock >= 22 * 60 || clock < 6 * 60);
// What a neon sign can say, a letter a box: three to five letters.
export const NEON_WORDS = [
  'BUS', 'EAT', 'JOY', 'POP', 'ZAP', 'FOX', 'YUM', 'HOT', 'SKY', 'WOW', 'INN', 'BAR', 'HEY', 'YES', 'RUN', 'HOP', 'FUN', 'TEA',
  'OPEN', 'JUMP', 'COOL', 'NEON', 'CAFE', 'TAXI', 'STAR', 'MOON', 'CAKE', 'TACO', 'ZOOM', 'TOYS', 'BIKE', 'SOUP', 'MILK', 'LOVE', 'SWIM', 'HUGS',
  'HOTEL', 'PIZZA', 'DISCO', 'RADIO', 'LUCKY', 'RAMEN', 'SUSHI', 'KIOSK', 'METRO', 'HELLO', 'BOOKS', 'DONUT', 'GAMES', 'PARTY', 'BAKER', 'CANDY',
];

// Each lays its own lead-in of flat ground, the obstacle and the move that
// clears it, and says how long it is and how long it takes. `seconds` is the
// most it can take, whatever it rolls, for deciding whether it still fits.
export const WARDROBE_SECONDS = 0.8;
export function doorProgress(left: number) {
  return smoothStep(Math.min(left, WARDROBE_SECONDS - left) / 0.2);
}
export const PET_FOLLOW_MIN = 18, PET_FOLLOW_MAX = 20;
export const FEATURES: Record<string, Feature> = {
  'pet-nest': { seconds: 23, build: (l, x, facts) => {
    const pet = choose(l, 'pet', PETS), color = pick(l, 0, PET_COLORS - 1);
    const encounter: PetEncounter = { pet, color, hatchedAt: null };
    const nest = x + 37, lead = 82;
    ground(l, x, lead, BASE, l.turf);
    const egg = { kind: 'pet-nest' as const, x: nest, encounter, toShelter: 0 };
    l.props.push(egg);
    l.jumps.push({ ...jump(nest - 34, nest, 23), to: BASE - EGG_HEIGHT, hatch: encounter });
    l.holds.push({ x: nest, seconds: HATCH_PAUSE, hidden: false, pose: 'brace', egg: encounter });
    l.jumps.push({ ...jump(nest + 2, nest + 32, 8), from: BASE });
    const requested = PET_ROUTES.find(route => 'pet-' + route === l.wish.petRoute);
    const routes = [...PET_ROUTES];
    for (let i = routes.length - 1; i > 0; i--) {
      const j = pick(l, 0, i);
      [routes[i], routes[j]] = [routes[j], routes[i]];
    }
    // A debug wish pins the first crossing without shortening the outing.
    if (requested) routes.unshift(...routes.splice(routes.indexOf(requested), 1));
    let end = x + lead, elapsed = lead / SPEED + HATCH_PAUSE;
    for (const [index, route] of routes.entries()) {
      const first = l.grounds.length;
      const [length, seconds] = FEATURES[route].build(l, end, facts);
      // Let the little one clear the plank before it gives way.
      for (let i = first; i < l.grounds.length; i++) {
        if (l.grounds[i].crumble) l.grounds[i].petSafe = true;
      }
      end += length;
      elapsed += seconds;
      if (index < routes.length - 1) {
        const flat = pick(l, 78, 104);
        ground(l, end, flat, BASE, l.turf);
        end += flat;
        elapsed += flat / SPEED;
      }
    }
    const ageAtEnd = elapsed - (nest - x) / SPEED;
    const target = pick(l, PET_FOLLOW_MIN, PET_FOLLOW_MAX);
    const shelterOffset = Math.max(37, Math.ceil((target - ageAtEnd) * SPEED));
    const tail = shelterOffset + 35;
    ground(l, end, tail, BASE, l.turf);
    egg.toShelter = end + shelterOffset - nest;
    l.props.push({ kind: 'pet-shelter', x: end + shelterOffset, encounter });
    // The last follower is sixteen frames behind. Pause once it has arrived.
    l.holds.push({ x: end + shelterOffset + 31, seconds: HABIT_SECONDS.wave, hidden: false, pose: 'wave' });
    return [end - x + tail, elapsed + tail / SPEED + HABIT_SECONDS.wave];
  } },
  wardrobe: { seconds: 2.85, build: (l, x) => {
    const length = pick(l, 104, 120), centre = x + Math.floor(length / 2);
    const station = choose(l, 'wardrobe', WARDROBE_STATIONS);
    ground(l, x, length, BASE, l.turf);
    l.props.push({ kind: 'wardrobe', x: centre, w: pick(l, 42, 48), station, trim: pick(l, 0, 5) });
    const hop = station === 'mimic-chest' ? 26 : station === 'laundromat' ? 14 : 7;
    l.jumps.push(jump(centre - 36, centre, hop), { ...jump(centre, centre + 36, hop), from: BASE });
    l.holds.push({ x: centre, seconds: WARDROBE_SECONDS, hidden: false, pose: 'change' });
    return [length, length / SPEED + WARDROBE_SECONDS];
  } },
  // A gap, as wide as it rolls, jumped as high as it rolls.
  gap: { seconds: 1.15, build: (l, x) => {
    const lead = pick(l, 18, 28), gap = pick(l, 24, 40), move = jump(x + lead - 4, x + lead + 6 + gap, pick(l, 14, 22));
    ground(l, x, lead, BASE, l.turf);
    l.jumps.push(move);
    coinsOn(l, move, BASE, BASE, 3);
    return [lead + gap, (lead + gap) / SPEED];
  } },
  // Something low in the way: a creature is jumped, furniture vaulted.
  // Late at night a creature is asleep, and she goes over it on her toes.
  hop: { seconds: 62 / (SPEED * TIPTOE_PACE) + 0.01, build: (l, x, facts) => {
    const at = pick(l, 28, 32), standing = thing(l, x + at, BASE, pick(l, 0, 1) ? 'critter' : 'low');
    ground(l, x, 62, BASE, l.turf);
    l.props.push(standing);
    if (pick(l, 0, 3)) l.coins.push(coinOver(standing, 44));
    const cleared = clear(l, standing, x + at - 26, x + at + 26, pick(l, 30, 34));
    if (standing.cls !== 'critter' || !asleepAt(facts.clock)) return [62, 62 / SPEED + cleared];
    standing.asleep = true;
    standing.wiggle = false;
    return [62, 62 / SPEED + cleared + timed(l, x, x + 62, TIPTOE_PACE, 'tiptoe')];
  } },
  // Something tall: up it and over with her paws on its top.
  vault: { seconds: 1.2, build: (l, x) => {
    const standing = thing(l, x + pick(l, 32, 35), BASE, 'tall');
    ground(l, x, 70, BASE, l.turf);
    l.props.push(standing);
    if (pick(l, 0, 3)) l.coins.push(coinOver(standing, 58));
    return [70, 70 / SPEED + clear(l, standing, x + 4, x + 64, 44)];
  } },
  // Two or three things to vault, one after the other, without breaking stride.
  hurdles: { seconds: 3.3, build: (l, x) => {
    const lows = SKINS.low.map((_, skin) => skin).filter(skin => thingGrip('low', skin));
    const count = pick(l, 2, 3), gaps = Array.from({ length: count - 1 }, () => pick(l, 58, 68));
    const length = 30 + gaps.reduce((sum, gap) => sum + gap, 0) + 32;
    let seconds = length / SPEED, at = x + 30;
    ground(l, x, length, BASE, l.turf);
    for (let i = 0; i < count; i++) {
      const standing = thing(l, at, BASE, 'low', { skin: lows[pick(l, 0, lows.length - 1)] });
      l.props.push(standing);
      seconds += vault(l, standing);
      if (pick(l, 0, 2)) l.coins.push(coinOver(standing, 0));
      at += gaps[i] ?? 0;
    }
    return [length, seconds];
  } },
  // She lands on it, it flattens, and she bounces on: off one, or two in a row.
  stomp: { seconds: 2.1, build: (l, x) => {
    const count = pick(l, 1, 2), length = count === 1 ? 84 : 124;
    ground(l, x, length, BASE, l.turf);
    l.jumps.push(jump(x + 10, x + 42, pick(l, 18, 22)));
    for (let i = 0; i < count; i++) {
      const at = x + 42 + i * 40;
      ground(l, at - 8, 16, BASE - 9, 'grass', { hidden: true });
      l.props.push(thing(l, at, BASE, 'critter', { squashAt: at - 2, wiggle: false }));
      l.jumps.push(jump(at, i === count - 1 ? at + 34 : at + 40, pick(l, 20, 26)));
    }
    return [length, length / SPEED];
  } },
  // A ledge too high to jump onto: caught, climbed, run along and stepped off;
  // or two of them, one on the other, climbed one after the other.
  ledge: { seconds: 2.85, build: (l, x) => {
    const tiers = pick(l, 1, 2), rise = pick(l, 22, 34), first = tiers === 1 ? pick(l, 56, 80) : pick(l, 40, 56), material = tint(l);
    ground(l, x, 34, BASE, l.turf);
    ground(l, x + 34, first, BASE - rise, 'block', { tint: material });
    let climbed = climb(l, x + 14, x + 34), top = rise, end = x + 34 + first;
    coinsAlong(l, x + 48, end - 8, BASE - rise - 16, 3);
    if (tiers === 2) {
      const second = pick(l, 30, 44), more = pick(l, 18, 24);
      ground(l, end, second, BASE - rise - more, 'block', { tint: pick(l, 0, 1) ? material : tint(l) });
      climbed += climb(l, end - 20, end);
      top += more;
      end += second;
      coinsAlong(l, end - second + 10, end - 8, BASE - top - 16, 2);
    }
    l.jumps.push(offEdge(end - 2, end, end + 20, top));
    return [end - x, (end - x) / SPEED + climbed];
  } },
  // A wall: up its face, a stride along the top, and a long leap off it.
  wall: { seconds: 2.15, build: (l, x) => {
    const width = pick(l, 14, 26), rise = pick(l, 36, 50), far = x + 36 + width;
    ground(l, x, 36, BASE, l.turf);
    ground(l, x + 36, width, BASE - rise, 'block', { tint: tint(l) });
    ground(l, far, 40, BASE, l.turf);
    const climbed = climb(l, x + 16, x + 36), leap = offEdge(far - 4, far, far + 32, rise, 8);
    l.jumps.push(leap);
    coinsOn(l, leap, BASE - rise, BASE, 2);
    return [76 + width, (76 + width) / SPEED + climbed];
  } },
  // Two or three roofs over the water, each as high as it rolls: a roof much
  // higher than the one before is climbed, any other hopped onto.
  rooftops: { seconds: 4.5, build: (l, x) => {
    const count = pick(l, 2, 3), narrow = count === 3;
    ground(l, x, 30, BASE, l.turf);
    // The first roof is always climbed, from the ground; each after it from
    // the far edge of the one before.
    let at = x + 30, top = 0, seconds = 0, edge = x + 4;
    for (let i = 0; i < count; i++) {
      const rise = pick(l, 20, 48), width = narrow ? pick(l, 30, 36) : pick(l, 34, 48);
      if (i) at += narrow ? pick(l, 16, 22) : pick(l, 16, 26);
      ground(l, at, width, BASE - rise, 'block', { tint: tint(l) });
      if (rise - top >= 16) seconds += climb(l, i ? edge - 4 : edge, at);
      else l.jumps.push(across(edge - 4, edge, at, at + 8, BASE - top, BASE - rise, 10));
      coinsAlong(l, at + 10, at + width - 10, BASE - rise - 16, 2);
      top = rise;
      at += width;
      edge = at;
    }
    l.jumps.push(offEdge(at - 4, at, at + 30, top, 8));
    ground(l, at, 36, BASE, l.turf);
    return [at + 36 - x, (at + 36 - x) / SPEED + seconds];
  } },
  // Two to four islands, as wide and as high as each rolls, of turf or of stone.
  islands: { seconds: 4.25, build: (l, x) => {
    const count = pick(l, 2, 4);
    ground(l, x, 26, BASE, l.turf);
    let edge = x + 26, top = BASE;
    for (let i = 0; i <= count; i++) {
      const gap = pick(l, 20, 28), start = edge + gap, last = i === count;
      const width = pick(l, 14, 22), height = last ? BASE : BASE - pick(l, 0, 14);
      if (!last) ground(l, start, width, height, pick(l, 0, 2) ? l.turf : 'block', { tint: tint(l) });
      const move = across(edge - 4, edge, start, start + (last ? 8 : 6), top, height, 14);
      l.jumps.push(move);
      if (!last) coinsOn(l, move, top, height, 1);
      if (last) return [start - x, (start - x) / SPEED];
      edge = start + width;
      top = height;
    }
    return [0, 0];
  } },
  // The planks drop into the water behind her: as many as it rolls.
  bridge: { seconds: 2.85, build: (l, x) => {
    const planks = pick(l, 5, 9), width = pick(l, 12, 16), length = 26 + planks * width;
    ground(l, x, 26, BASE, l.turf);
    for (let i = 0; i < planks; i++) ground(l, x + 26 + i * width, width, BASE, 'wood', { thin: true, crumble: true });
    coinsAlong(l, x + 34, x + length - 8, BASE - 12, 5);
    return [length, length / SPEED];
  } },
  // Into the barrel, a pause, and out over the spikes in one long arc.
  cannon: { seconds: 3.65, build: (l, x) => {
    const bed = pick(l, 70, 110), land = x + 44 + bed + 16, length = 44 + bed + 32;
    ground(l, x, length, BASE, l.turf);
    l.props.push({ kind: 'barrel', x: x + 18, paint: paint(l) }, { kind: 'spikes', x: x + 44, w: bed, skin: pick(l, 0, 999) });
    l.holds.push({ x: x + 18, seconds: 0.5, hidden: true });
    const shot = jump(x + 18, land, pick(l, 50, 64), 'spin');
    l.jumps.push(shot);
    coinsOn(l, shot, BASE, BASE, 4);
    return [length, length / SPEED + 0.5];
  } },
  // A departure sign hung too low to run under.
  gantry: { seconds: 2.9, build: (l, x, facts) => {
    const boards = facts.boards.filter(board => board.times.some(time => !time.cancelled));
    const board = boards.length ? boards[pick(l, 0, boards.length - 1)] : null, w = pick(l, 150, 190);
    ground(l, x, w + 24, BASE, l.turf);
    l.props.push({
      kind: 'gantry', x: x + 12, w, line: board?.line ?? 'BUS', destination: board?.destination ?? '', livery: board ? facts.boards.indexOf(board) : LIVERY_NONE,
      clock: board?.times.find(time => !time.cancelled)?.clock ?? '--:--', paint: paint(l),
    });
    // Under it on her back, or in one low dash.
    const pace = pick(l, 0, 1) ? 1.25 : DASH_PACE;
    l.zones.push({ x0: x + 6, x1: x + w + 18, speed: pace, pose: pace === DASH_PACE ? 'dash' : 'slide' });
    coinsAlong(l, x + 24, x + w, BASE - 8, 4);
    return [w + 24, 12 / SPEED + (w + 12) / (SPEED * pace)];
  } },
  // A river as wide as it rolls, crossed on a raft.
  raft: { seconds: 3.8, build: (l, x) => {
    const river = pick(l, 110, 160);
    ground(l, x, 26, BASE, l.turf);
    ground(l, x + 26, river, BASE, 'wood', { hidden: true });
    l.props.push({ kind: 'raft', x: x + 26 + river - 36, x0: x + 26, x1: x + 26 + river - 36, paint: paint(l) });
    l.zones.push({ x0: x + 26, x1: x + 26 + river, speed: 0.8, pose: 'run' });
    return [26 + river, 26 / SPEED + river / (SPEED * 0.8)];
  } },
  // Up the tower, then down the wire over the water: both as long as they roll.
  zip: { seconds: 3.3, build: (l, x) => {
    const tower = pick(l, 36, 46), rise = pick(l, 34, 50), span = pick(l, 110, 150), start = x + 36 + tower - 4, end = start + span;
    ground(l, x, 36, BASE, l.turf);
    ground(l, x + 36, tower, BASE - rise, 'wood');
    ground(l, end - 8, 16, BASE, l.turf);
    l.props.push({ kind: 'zip', x: start, w: span, drop: rise });
    const climbed = climb(l, x + 16, x + 36);
    l.jumps.push(jump(start, end, 0, 'hang'));
    l.zones.push({ x0: start, x1: end, speed: 1.6, pose: 'hang' });
    const length = end + 8 - x;
    return [length, (length - span) / SPEED + span / (SPEED * 1.6) + climbed];
  } },
  // A spring throws her through the minutes to the next bus, set out in coins.
  minutes: { seconds: 2.2, build: (l, x, facts) => {
    const boards = facts.boards.filter(board => board.times.some(time => !time.cancelled));
    const board = boards.length ? boards[pick(l, 0, boards.length - 1)] : null;
    const next = board?.times.find(time => !time.cancelled), lead = pick(l, 22, 40), mid = x + lead + 40;
    ground(l, x, lead + 92, BASE, l.turf);
    spring(l, x + lead, BASE);
    if (board) l.props.push({ kind: 'tag', x: mid, y: BASE - 112, text: board.destination, line: board.line, livery: facts.boards.indexOf(board) }, { kind: 'tag', x: mid, y: BASE - 42, text: 'MIN' });
    l.jumps.push(jump(x + lead, x + lead + 80, 58));
    const digits = next ? String(Math.min(99, next.minutes)) : '';
    [...digits].forEach((digit, index) => {
      const left = mid - (digits.length * 28 - 12) / 2 + index * 28;
      for (let cell = 0; cell < 15; cell++) {
        if (DIGITS[Number(digit)][cell] === '1') l.coins.push(coin(left + (cell % 3) * 8, BASE - 88 + Math.floor(cell / 3) * 8));
      }
    });
    return [lead + 92, (lead + 92) / SPEED];
  } },
  // A long gap, as long as it rolls, crossed slowly under a bunch of balloons.
  balloons: { seconds: 2.9, build: (l, x) => {
    const gap = pick(l, 90, 110), move = jump(x + 20, x + 32 + gap, pick(l, 24, 34), 'float');
    ground(l, x, 24, BASE, l.turf);
    l.jumps.push(move);
    l.zones.push({ x0: x + 20, x1: x + 32 + gap, speed: 0.75, pose: 'float' });
    coinsOn(l, move, BASE, BASE, 5);
    return [24 + gap, 20 / SPEED + (gap + 4) / (SPEED * 0.75)];
  } },
  // Something flying at her head: under it in a dash, through a line of coins.
  swoop: { seconds: 1.25, build: (l, x) => {
    const at = x + pick(l, 50, 66);
    ground(l, x, 100, BASE, l.turf);
    l.props.push(flyer(l, at, BASE));
    const dashed = dash(l, at);
    coinsAlong(l, at - 24, at + 24, BASE - 8, 4);
    return [100, (100 - dashed) / SPEED + dashed / (SPEED * DASH_PACE)];
  } },
  // Something hung across the way: a log, a pipe, a sign, bunting, a branch.
  hung: { seconds: 1.45, build: (l, x) => {
    const w = pick(l, 12, 30), length = 44 + w + 50;
    ground(l, x, length, BASE, l.turf);
    l.props.push(beam(l, x + 44, w, BASE));
    const dashed = dash(l, x + 44, DASH_PACE, DASH_BEFORE, w + DASH_AFTER);
    coinsAlong(l, x + 30, x + 44 + w + 10, BASE - 8, 3);
    return [length, (length - dashed) / SPEED + dashed / (SPEED * DASH_PACE)];
  } },
  // A low roof over the ground -- a hollow log, a drain, a hedge -- dashed through.
  tunnel: { seconds: 2, build: (l, x) => {
    const w = pick(l, 60, 110), length = 40 + w + 40;
    ground(l, x, length, BASE, l.turf);
    l.props.push({ kind: 'tunnel', x: x + 40, w, skin: pick(l, 0, 999) });
    const dashed = dash(l, x + 40, DASH_PACE, DASH_BEFORE, w + DASH_AFTER);
    coinsAlong(l, x + 44, x + 36 + w, BASE - 8, 4);
    return [length, (length - dashed) / SPEED + dashed / (SPEED * DASH_PACE)];
  } },
  // A creature that sees her coming and runs at her: jumped as it passes under.
  charge: { seconds: 84 / (SPEED * TIPTOE_PACE) + 0.01, build: (l, x, facts) => {
    const asleep = asleepAt(facts.clock), rush = [0.7, 0.95, 1.2][pick(l, 0, 2)];
    ground(l, x, 84, BASE, l.turf);
    l.props.push(thing(l, x + 44, BASE, 'critter', { rush: asleep ? 0 : rush, reach: 40, asleep, wiggle: !asleep }));
    l.jumps.push(jump(x + 18, x + 70, pick(l, 28, 34)));
    if (pick(l, 0, 3)) l.coins.push(coin(x + 44, BASE - 44));
    return [84, 84 / SPEED + (asleep ? timed(l, x, x + 84, TIPTOE_PACE, 'tiptoe') : 0)];
  } },
  // A flock of two or three, each high (dashed under) or coming down to land
  // (jumped), in whatever order it rolls.
  flock: { seconds: 3.6, build: (l, x) => {
    const count = pick(l, 2, 3), high = Array.from({ length: count }, () => pick(l, 0, 1) === 1);
    // How far apart two have to be for the move under one to end before the next begins.
    const room = (a: boolean, b: boolean) => (a ? DASH_AFTER : 26) + (b ? DASH_BEFORE : 26);
    let at = x + 50, dashed = 0;
    for (let i = 0; i < count; i++) {
      if (i) at += room(high[i - 1], high[i]) + pick(l, 4, 10);
      if (high[i]) {
        l.props.push(flyer(l, at, BASE));
        dashed += dash(l, at);
      } else {
        l.props.push(thing(l, at, BASE, 'flyer', { rush: 0.5, swoop: 0.4 }));
        l.jumps.push(jump(at - 26, at + 26, 28));
      }
    }
    const length = at + 40 - x;
    ground(l, x, length, BASE, l.turf);
    return [length, (length - dashed) / SPEED + dashed / (SPEED * DASH_PACE)];
  } },
  // Up a shaft, kicking off one wall and then the other, and onto the top.
  shaft: { seconds: 3.4, build: (l, x) => {
    const rise = 64, material = tint(l);
    ground(l, x, 70, BASE, l.turf);
    ground(l, x + 70, 34, BASE - rise, 'block', { tint: material });
    ground(l, x + 104, 40, BASE, l.turf);
    l.props.push({ kind: 'shaft', x: x + 30, w: 40, top: BASE - rise - pick(l, 18, 30), tint: pick(l, 0, 1) ? material : tint(l) });
    // Where she is along the shaft at each kick, how high, and where she is
    // seen: against the near wall or the far one, in turn.
    const along = [44, 48, 52, 56, 60, 64], high = [0, 14, 28, 40, 52, 58], seen = [44, 62, 48, 62, 48, 62];
    for (let i = 0; i < 5; i++) {
      l.jumps.push({ ...jump(x + along[i], x + along[i + 1], 4, 'kick'), from: BASE - high[i], to: BASE - high[i + 1], dx0: seen[i] - along[i], dx1: seen[i + 1] - along[i + 1] });
    }
    l.jumps.push({ ...jump(x + 64, x + 76, 6, 'kick'), from: BASE - 58, dx0: -2, dx1: 0 });
    const kicked = timed(l, x + 44, x + 76, 0.35, 'kick');
    l.jumps.push(offEdge(x + 100, x + 104, x + 130, rise, 8));
    if (pick(l, 0, 2)) l.coins.push(coin(x + 86, BASE - rise - 12));
    if (pick(l, 0, 2)) l.coins.push(coin(x + 116, BASE - rise + 10));
    return [144, 144 / SPEED + kicked];
  } },
  // Over the water from rope to rope: two or three of them, as low as they roll.
  swings: { seconds: 3.8, build: (l, x) => {
    const count = pick(l, 2, 3), sag = pick(l, 13, 18), reach = 24, y = BASE - pick(l, 26, 34), length = (reach * reach + sag * sag) / (2 * sag), colour = paint(l);
    const end = 40 + 56 * (count - 1) + 48;
    ground(l, x, 30, BASE, l.turf);
    ground(l, x + end + 22, 30, BASE, l.turf);
    // Each pivot is over the middle of its arc, as far above her paws as the
    // circle's centre is above her feet.
    for (let i = 0; i < count; i++) {
      l.props.push({ kind: 'swing', x: x + 64 + 56 * i, y: y + sag - length - HERO_TALL - 4, reach, length, bar: i ? 0 : 56 * (count - 1), paint: colour });
    }
    l.jumps.push({ ...jump(x + 24, x + 40, 6), to: y });
    for (let i = 0; i < count; i++) {
      const a = x + 40 + 56 * i;
      l.jumps.push({ ...jump(a, a + 48, sag, 'rope'), from: y, to: y });
      if (i < count - 1) l.jumps.push({ ...jump(a + 48, a + 56, 4), from: y, to: y });
      if (pick(l, 0, 3)) l.coins.push(coin(a + 24, y + sag - 12));
    }
    l.jumps.push({ ...jump(x + end, x + end + 28, 8), from: y });
    const swung = timed(l, x + 40, x + end, 1.2, 'rope');
    return [end + 52, (end + 52) / SPEED + swung];
  } },
  // Into a mine cart, along the rails, over the break in them, and thrown out
  // at the buffers: each run of rail, and the break, as long as it rolls.
  minecart: { seconds: 3.35, build: (l, x) => {
    const deck = BASE - CART_FLOOR, first = pick(l, 80, 110), gap = pick(l, 24, 34), second = pick(l, 50, 70);
    const after = x + 30 + first + gap, buffers = after + second;
    ground(l, x, 30 + first, BASE, l.turf);
    ground(l, after, second + 40, BASE, l.turf);
    ground(l, x + 30, first, deck, 'wood', { hidden: true });
    ground(l, after, second, deck, 'wood', { hidden: true });
    l.props.push({ kind: 'minecart', x: x + 30, w: first + gap + second, y: BASE, gap: first, gapW: gap, paint: paint(l) });
    const leap = jump(after - gap - 6, after + 6, 14, 'surf');
    l.jumps.push(jump(x + 18, x + 40, 10), leap, jump(buffers - 12, buffers + 28, 20, 'spin'));
    const rode = timed(l, x + 40, buffers - 12, 1.8, 'surf');
    coinsOn(l, leap, deck, deck, 2);
    return [buffers + 40 - x, (buffers + 40 - x) / SPEED + rode];
  } },
  // Head first into a pipe, rattling along inside it, and out of the far end.
  // The pipe is as long as it rolls, and between its two ends it steps up
  // over whatever it rolls and down again, with valves on it.
  pipe: { seconds: 2.55, build: (l, x) => {
    const w = pick(l, 110, 150), bends: number[] = [0, 0];
    // Its ends lie on the ground; in between it bends up and down again, each
    // bend as long as PIPE_BEND says, with a straight run after it, and always
    // room left to bend back down to the ground before the far end.
    // It picks only among the heights it still has room for, and stops when
    // there are none, so it always bends at least once.
    let u = pick(l, 12, 20), lift = 0;
    for (;;) {
      const run = pick(l, 6, 20);
      const room = PIPE_LIFTS.filter(height => height !== lift && u + pipeBend(lift, height) + run + pipeBend(height, 0) <= w - 12);
      if (!room.length) break;
      const next = room[pick(l, 0, room.length - 1)];
      bends.push(u, next);
      u += pipeBend(lift, next) + run;
      lift = next;
    }
    if (lift) bends.push(u, 0);
    ground(l, x, w + 80, BASE, l.turf);
    l.props.push({ kind: 'pipe', x: x + 40, w, paint: paint(l), bends, valves: pick(l, 0, 2) });
    const dived = timed(l, x + 28, x + 44, DASH_PACE, 'dash') + timed(l, x + 44, x + 40 + w, 2, 'pipe');
    const shot = jump(x + 40 + w, x + 72 + w, pick(l, 14, 22), 'spin');
    l.jumps.push(shot);
    return [w + 80, (w + 80) / SPEED + dived];
  } },
  // In off the bank, across a pool as wide as it rolls, and out.
  swim: { seconds: 3.75, build: (l, x) => {
    const w = pick(l, 80, 120);
    ground(l, x, 40, BASE, l.turf);
    ground(l, x + 40, w, SWIM_DEPTH, 'wood', { hidden: true });
    ground(l, x + 40 + w, 40, BASE, l.turf);
    l.props.push({ kind: 'pool', x: x + 40, w, paint: paint(l) });
    l.jumps.push(jump(x + 24, x + 50, 10), jump(x + 30 + w, x + 56 + w, 16));
    const swum = timed(l, x + 50, x + 30 + w, 0.8, 'swim');
    coinsAlong(l, x + 60, x + 20 + w, SWIM_DEPTH - 8, 4);
    return [80 + w, (80 + w) / SPEED + swum];
  } },
  // Running flat out from a boulder that rolls after her, and over the gap it
  // drops into. Its ledge is its own, so nothing before it is in the way of it.
  boulder: { seconds: 3.85, build: (l, x) => {
    const w = pick(l, 120, 160), length = 110 + w;
    ground(l, x, 40 + w, BASE, l.turf);
    ground(l, x + 70 + w, 40, BASE, l.turf);
    l.props.push({ kind: 'boulder', x: x + 40, w, tint: tint(l) });
    const ran = timed(l, x + 50, x + 36 + w, 1.4, 'run');
    l.jumps.push(jump(x + 36 + w, x + 80 + w, pick(l, 18, 24)));
    coinsAlong(l, x + 70, x + w, BASE - 12, 4);
    return [length, length / SPEED + ran];
  } },
  // Under a wrecking ball as it swings at her.
  wrecking: { seconds: 2.3, build: (l, x) => {
    const at = pick(l, 70, 90), length = at + pick(l, 66, 72);
    ground(l, x, length, BASE, l.turf);
    l.props.push({ kind: 'wrecking', x: x + at, y: BASE - 96, length: WRECK_LENGTH, paint: paint(l) });
    const dashed = dash(l, x + at);
    coinsAlong(l, x + at - 20, x + at + 20, BASE - 8, 3);
    return [length, (length - dashed) / SPEED + dashed / (SPEED * DASH_PACE)];
  } },
  // Onto the low end of a seesaw; a sack drops on the other, and up she goes
  // onto a ledge as high and as wide as it rolls.
  seesaw: { seconds: 3.95, build: (l, x) => {
    const rise = pick(l, 40, 56), width = pick(l, 34, 46), end = x + 120 + width;
    ground(l, x, 120, BASE, l.turf);
    ground(l, x + 36, 10, BASE - 4, 'wood', { hidden: true });
    ground(l, x + 120, width, BASE - rise, 'block', { tint: tint(l) });
    ground(l, end, 40, BASE, l.turf);
    l.props.push({ kind: 'seesaw', x: x + 60, seconds: SEESAW_SECONDS, paint: paint(l) });
    l.jumps.push(jump(x + 16, x + 40, 12));
    l.holds.push({ x: x + 40, seconds: SEESAW_SECONDS, hidden: false, pose: 'brace' });
    const thrown = { ...across(x + 40, x + 46, x + 120, x + 130, BASE - 19, BASE - rise, rise), from: BASE - 19, pose: 'spin' as Pose };
    l.jumps.push(thrown, offEdge(end - 4, end, end + 26, rise, 8));
    coinsOn(l, thrown, BASE - 19, BASE - rise, 3);
    return [160 + width, (160 + width) / SPEED + SEESAW_SECONDS];
  } },
  // From barrel to barrel: into one on the ground, out of it into one in the
  // air as high as it rolls, and out of that over the water.
  barrels: { seconds: 4.3, build: (l, x) => {
    const high = BASE - pick(l, 42, 56), at = x + pick(l, 92, 108), colour = paint(l);
    ground(l, x, 40, BASE, l.turf);
    ground(l, x + 170, 40, BASE, l.turf);
    l.props.push({ kind: 'blaster', x: x + 18, y: BASE, aim: 0.6 + pick(l, 0, 3) * 0.08, paint: colour }, { kind: 'blaster', x: at, y: high + 11, aim: 0.9 + pick(l, 0, 3) * 0.1, paint: pick(l, 0, 1) ? colour : paint(l) });
    l.holds.push({ x: x + 18, seconds: 0.4, hidden: true }, { x: at, seconds: 0.35, hidden: true });
    l.jumps.push({ ...jump(x + 18, at, 30, 'spin'), to: high }, { ...jump(at, x + 190, 24, 'spin'), from: high });
    return [210, 210 / SPEED + 0.75];
  } },
  // Up onto a handrail and down it on her feet, sparks flying: as long and as
  // steep as it rolls.
  grind: { seconds: 2.9, build: (l, x) => {
    const w = pick(l, 100, 130), y0 = BASE - pick(l, 28, 38), y1 = BASE - pick(l, 8, 14), on = (u: number) => y0 + (y1 - y0) * u / w, end = x + 36 + w;
    ground(l, x, 82 + w, BASE, l.turf);
    l.props.push({ kind: 'rail', x: x + 36, w, y0, y1, paint: paint(l) });
    l.jumps.push(
      { ...jump(x + 16, x + 40, 10), to: on(4) },
      { ...jump(x + 40, end - 4, 0, 'grind'), from: on(4), to: on(w - 4) },
      { ...jump(end - 4, end + 26, 12, 'spin'), from: on(w - 4) },
    );
    const railed = timed(l, x + 40, end - 4, 1.5, 'grind');
    const n = pick(l, 0, 4);
    for (let i = 0; i < n; i++) { const u = Math.round(20 + (w - 40) * (n === 1 ? 0.5 : i / (n - 1))); l.coins.push(coin(x + 36 + u, on(u) - 12)); }
    return [82 + w, (82 + w) / SPEED + railed];
  } },
  // Over one or two steam vents, and up on the last onto a ledge as high as it rolls.
  vents: { seconds: 3.95, build: (l, x) => {
    const hops = pick(l, 1, 2), rise = pick(l, 34, 46), width = pick(l, 30, 36);
    let at = x + 30;
    for (let i = 0; i < hops; i++) {
      l.props.push({ kind: 'vent', x: at, lift: false });
      const move = jump(at - 16, at + 16, pick(l, 18, 22));
      l.jumps.push(move);
      if (pick(l, 0, 1)) l.coins.push(coin(at, BASE - 40));
      at += pick(l, 42, 46);
    }
    const ledge = at + 16, end = ledge + width;
    ground(l, x, end + 36 - x, BASE, l.turf);
    ground(l, ledge, width, BASE - rise, 'block', { tint: tint(l) });
    l.props.push({ kind: 'vent', x: at, lift: true });
    l.jumps.push(jump(at - 12, at + 28, 10, 'lift'), offEdge(end - 4, end, end + 26, rise, 8));
    const lifted = timed(l, at - 12, at + 28, 0.6, 'lift');
    return [end + 36 - x, (end + 36 - x) / SPEED + lifted];
  } },
  // Over a moat as wide as it rolls on a drawbridge let down just in time, and
  // in at the gate.
  drawbridge: { seconds: 3, build: (l, x) => {
    const w = pick(l, 56, 80), material = tint(l);
    ground(l, x, 40, BASE, l.turf);
    ground(l, x + 40, w, BASE, 'wood', { hidden: true });
    ground(l, x + 40 + w, 60, BASE, 'stone');
    l.props.push({ kind: 'drawbridge', x: x + 40, w, paint: paint(l), tint: material });
    coinsAlong(l, x + 48, x + 32 + w, BASE - 12, 3);
    return [100 + w, (100 + w) / SPEED];
  } },
  // Round a loop as big as it rolls, upside down at the top of it.
  loop: { seconds: 3.85, build: (l, x) => {
    const r = pick(l, LOOP_LEAST, LOOP_MOST), at = x + pick(l, 50, 60), length = at - x + 64, pace = loopPace(r);
    ground(l, x, length, BASE, l.turf);
    l.props.push({ kind: 'loop', x: at, r, paint: paint(l) });
    l.jumps.push({ ...jump(at - 6, at + 6, r, 'loop'), from: BASE, to: BASE });
    const looped = timed(l, at - 6, at + 6, pace, 'loop');
    if (pick(l, 0, 2)) l.coins.push(coin(at, BASE - 2 * r + 14));
    return [length, length / SPEED + looped];
  } },
  // A small mushroom, and she is small enough for the mouse's door.
  shrink: { seconds: 3.05, build: (l, x) => {
    const w = 2 * pick(l, 8, 14), at = x + pick(l, 80, 96);
    ground(l, x, 170, BASE, l.turf);
    l.props.push({ kind: 'mushroom', x: x + 30, big: false, paint: paint(l) }, { kind: 'mousehole', x: at, w, top: BASE - pick(l, 48, 72), tint: tint(l) });
    const small = timed(l, x + 30, x + 140, 0.9, 'tiny');
    coinsAlong(l, x + 50, x + 130, BASE - 4, 3);
    return [170, 170 / SPEED + small];
  } },
  // A big mushroom, and she is big enough to flatten what is in her way: one,
  // two or three things.
  huge: { seconds: 3.55, build: (l, x) => {
    ground(l, x, 180, BASE, l.turf);
    l.props.push({ kind: 'mushroom', x: x + 24, big: true, paint: paint(l) });
    const count = pick(l, 1, 3), slots = count === 1 ? [pick(l, 70, 112)] : count === 2 ? [pick(l, 64, 76), pick(l, 106, 118)] : [64, 98, 132];
    for (const u of slots) l.props.push(thing(l, x + u, BASE, pick(l, 0, 1) ? 'critter' : 'low', { squashAt: x + u - 14, wiggle: true }));
    const big = timed(l, x + 24, x + 150, 0.8, 'giant');
    return [180, 180 / SPEED + big];
  } },
  // In at a door on the ground and out of one on top of a wall as high and as
  // wide as it rolls.
  portals: { seconds: 2.65, build: (l, x) => {
    const up = pick(l, 44, 70), width = pick(l, 40, 70), end = x + 40 + width;
    ground(l, x, 40, BASE, l.turf);
    ground(l, x + 40, width, BASE - up, 'block', { tint: tint(l) });
    ground(l, end, 40, BASE, l.turf);
    l.props.push({ kind: 'portal', x: x + 32, up, paint: paint(l) });
    l.holds.push({ x: x + 30, seconds: PORTAL_SECONDS, hidden: true });
    l.jumps.push({ ...jump(x + 30, x + 44, 0, 'warp'), to: BASE - up }, offEdge(end - 4, end, end + 26, up, 8));
    const through = timed(l, x + 30, x + 44, 2, 'warp');
    coinsAlong(l, x + 52, end - 8, BASE - up - 14, 3);
    return [80 + width, (80 + width) / SPEED + PORTAL_SECONDS + through];
  } },
  // A crab: two to four bounces on its shell and it gives up.
  crab: { seconds: 3.35, build: (l, x) => {
    const count = pick(l, 2, 4), last = x + 50 + 30 * (count - 1);
    ground(l, x, last + 60 - x, BASE, l.turf);
    for (let i = 0; i < count; i++) ground(l, x + 44 + 30 * i, 12, BASE - CRAB_TALL, 'wood', { hidden: true });
    l.props.push({ kind: 'crab', x: x + 50, w: 30 * (count - 1), paint: paint(l) });
    l.jumps.push(jump(x + 20, x + 50, 20));
    for (let i = 1; i < count; i++) l.jumps.push(jump(x + 20 + 30 * i, x + 50 + 30 * i, pick(l, 24, 28)));
    l.jumps.push(jump(last, last + 40, 16, 'spin'));
    return [last + 60 - x, (last + 60 - x) / SPEED];
  } },
  // A pogo stick, over two to four beds of spikes, fire or brambles, each as
  // wide as it rolls and each its own.
  pogo: { seconds: 3.95, build: (l, x) => {
    const beds = pick(l, 2, 4), last = 56 + 40 * beds, same = pick(l, 0, 1) ? pick(l, 0, 999) : null;
    ground(l, x, last + 20, BASE, l.turf);
    l.props.push({ kind: 'pogo', x: x + 20, w: last - 20, paint: paint(l) });
    // A bed is no wider than the stride over it leaves clear of the stick.
    for (let i = 0; i < beds; i++) { const w = pick(l, 12, 20); l.props.push({ kind: 'spikes', x: x + 46 + 40 * i + pick(l, 0, 20 - w), w, skin: same ?? pick(l, 0, 999) }); }
    const stops = [20, 36, ...Array.from({ length: beds }, (_, i) => 76 + 40 * i), last];
    for (let i = 0; i < stops.length - 1; i++) l.jumps.push(jump(x + stops[i], x + stops[i + 1], i && i < stops.length - 2 ? pick(l, 20, 24) : 10, 'pogo'));
    for (let i = 0; i < beds; i++) if (pick(l, 0, 2)) l.coins.push(coin(x + 56 + 40 * i, BASE - 34));
    return [last + 20, (last + 20) / SPEED];
  } },

  // Those that belong to one backdrop only.
  // Over the roofs, from chimney to chimney: a roof as high and as long as it
  // rolls, with one to three chimneys on it.
  chimneys: { theme: 0, seconds: 3.9, build: (l, x) => {
    const rise = pick(l, 24, 36), roof = pick(l, 110, 150), top = BASE - rise, end = x + 30 + roof;
    const room = Math.floor((roof - 54) / 40) + 1, count = Math.min(pick(l, 1, 3), room), material = tint(l);
    ground(l, x, 30, BASE, l.turf);
    ground(l, x + 30, roof, top, 'roof', { tint: pick(l, 0, ROOF_TINTS - 1) });
    ground(l, end, 36, BASE, l.turf);
    const climbed = climb(l, x + 10, x + 30);
    const first = x + 50 + pick(l, 0, 10), spread = count > 1 ? (end - 24 - first) / (count - 1) : 0;
    for (let i = 0; i < count; i++) {
      const at = Math.round(first + spread * i);
      l.props.push({ kind: 'chimney', x: at, y: top, tint: pick(l, 0, 2) ? material : tint(l) });
      const move = jump(at - 16, at + 16, 26);
      l.jumps.push(move);
      if (pick(l, 0, 2)) l.coins.push(coin(at, top - 36));
    }
    l.jumps.push(offEdge(end - 4, end, end + 26, rise, 8));
    return [roof + 66, (roof + 66) / SPEED + climbed];
  } },
  // Bounced from toadstool to toadstool over a stream: two or three, each as
  // high as it rolls and each its own colour.
  toadstools: { theme: 1, seconds: 3.9, build: (l, x) => {
    const count = pick(l, 2, 3);
    ground(l, x, 30, BASE, l.turf);
    let at = x + 22, top = BASE;
    for (let i = 0; i <= count; i++) {
      const last = i === count, next = last ? at + 50 : i ? at + pick(l, 44, 52) : x + 50, high = last ? BASE : BASE - pick(l, 18, 40);
      if (!last) {
        ground(l, next - 8, 16, high, 'wood', { hidden: true });
        l.props.push({ kind: 'toadstool', x: next, y: high, paint: paint(l) });
      }
      const move = across(at, i ? at + 8 : x + 30, last ? next - 10 : next - 8, next, top, high, 14);
      l.jumps.push(move);
      if (pick(l, 0, 1)) coinsOn(l, move, top, high, 1);
      if (last) {
        ground(l, next - 10, 40, BASE, l.turf);
        return [next + 30 - x, (next + 30 - x) / SPEED];
      }
      at = next;
      top = high;
    }
    return [0, 0];
  } },
  // A beaver fells a tree across a stream as wide as it rolls, just as she gets there.
  timber: { theme: 1, seconds: 3.3, build: (l, x) => {
    const w = pick(l, 70, 110);
    ground(l, x, 46, BASE, l.turf);
    ground(l, x + 46, w, BASE, 'wood', { hidden: true });
    ground(l, x + 46 + w, 40, BASE, l.turf);
    l.props.push({ kind: 'timber', x: x + 40, w: w + 8, paint: pick(l, 0, TREE_LOOKS - 1) });
    coinsAlong(l, x + 56, x + 36 + w, BASE - 12, 3);
    return [86 + w, (86 + w) / SPEED];
  } },
  // Carried over a building site on a girder hung from a crane, as high and as
  // far as it rolls.
  girder: { theme: 2, seconds: 3.95, build: (l, x) => {
    const rise = pick(l, 24, 38), w = pick(l, 96, 120), deck = BASE - rise, end = x + 34 + w + 40;
    ground(l, x, 40, BASE, l.turf);
    ground(l, x + 34, w + 40, deck, 'wood', { hidden: true });
    ground(l, end, 40, BASE, l.turf);
    l.props.push({ kind: 'girder', x: x + 34, w, y: deck, paint: paint(l) });
    l.jumps.push(across(x + 14, x + 20, x + 34, x + 40, BASE, deck, 14), offEdge(end - 14, end, end + 20, rise, 8));
    timed(l, x + 54, end - 14, 1, 'surf');
    return [end + 40 - x, (end + 40 - x) / SPEED];
  } },
  // Over the gap on the letters of a neon sign, each lit as she lands on it:
  // a word of three to five letters, each box as high as it rolls.
  neon: { theme: 2, seconds: 3.95, build: (l, x) => {
    const word = NEON_WORDS[pick(l, 0, NEON_WORDS.length - 1)], step = word.length === 5 ? 34 : pick(l, 34, 38);
    ground(l, x, 30, BASE, l.turf);
    let at = x + 20, top = BASE;
    for (let i = 0; i <= word.length; i++) {
      const last = i === word.length, next = last ? at + 32 : x + 46 + step * i, high = last ? BASE : BASE - pick(l, 18, 36);
      if (!last) {
        ground(l, next - 7, 14, high, 'wood', { hidden: true });
        l.props.push({ kind: 'neon', x: next, y: high, letter: word[i], skin: pick(l, 0, 2) });
      }
      l.jumps.push(across(at, i ? at + 7 : x + 30, last ? next - 14 : next - 7, next, top, high, 14));
      if (last) {
        ground(l, next - 14, 34, BASE, l.turf);
        return [next + 20 - x, (next + 20 - x) / SPEED];
      }
      at = next;
      top = high;
    }
    return [0, 0];
  } },
  // Across the harbour on the backs of two to four swans, white and black.
  swans: { theme: 3, seconds: 3.75, build: (l, x) => {
    const count = pick(l, 2, 4), step = count === 4 ? pick(l, 32, 36) : pick(l, 32, 40);
    const last = x + 44 + step * (count - 1);
    ground(l, x, 30, BASE, l.turf);
    ground(l, last + 24, 36, BASE, l.turf);
    for (let i = 0; i < count; i++) {
      const at = x + 44 + step * i;
      ground(l, at - 7, 14, BASE + 2, 'wood', { hidden: true });
      l.props.push({ kind: 'swan', x: at, y: BASE + 2, paint: pick(l, 0, 3) ? 0 : 1 });
      l.jumps.push(jump(i ? at - step : x + 20, at, pick(l, 16, 22)));
    }
    l.jumps.push(jump(last, last + 34, 16));
    return [last + 60 - x, (last + 60 - x) / SPEED];
  } },
  // Over the water hung from a crane's hook, as high and as far as it rolls.
  hook: { theme: 3, seconds: 3.7, build: (l, x) => {
    const y = BASE - pick(l, 20, 30), span = pick(l, 100, 130), end = x + 44 + span;
    ground(l, x, 34, BASE, l.turf);
    ground(l, end + 12, 34, BASE, l.turf);
    l.props.push({ kind: 'hook', x: x + 44, w: span, y: y - HERO_TALL - 4, paint: paint(l) });
    l.jumps.push({ ...jump(x + 24, x + 44, 8), to: y }, { ...jump(x + 44, end, -8, 'hang'), from: y, to: y }, { ...jump(end, end + 22, 4), from: y });
    const n = pick(l, 0, 3);
    for (let i = 0; i < n; i++) l.coins.push(coin(x + 74 + Math.round((span - 60) * (n === 1 ? 0.5 : i / (n - 1))), y + 2));
    return [end + 46 - x, (end + 46 - x) / SPEED];
  } },
  // Running from an avalanche, onto a rock as high and as wide as it rolls,
  // and it goes by underneath.
  avalanche: { theme: 4, seconds: 3.35, build: (l, x) => {
    const rise = pick(l, 22, 32), width = pick(l, 26, 36), end = x + 120 + width;
    ground(l, x, 190, BASE, l.turf);
    ground(l, x + 120, width, BASE - rise, 'stone');
    l.props.push({ kind: 'avalanche', x: x + 128, seconds: AVALANCHE_SECONDS });
    const ran = timed(l, x + 10, x + 104, 1.4, 'run');
    l.jumps.push(across(x + 104, x + 110, x + 120, x + 128, BASE, BASE - rise, 12));
    l.holds.push({ x: x + 128, seconds: AVALANCHE_SECONDS, hidden: false, pose: 'brace' });
    l.jumps.push(offEdge(end - 4, end, end + 26, rise, 8));
    coinsAlong(l, x + 30, x + 96, BASE - 12, 4);
    return [190, 190 / SPEED + ran + AVALANCHE_SECONDS];
  } },
  // Up the tower, down the in-run, and off the end of it over the lake: the
  // tower as high and the in-run as long as they roll.
  skijump: { theme: 4, seconds: 3.6, build: (l, x) => {
    const rise = pick(l, 34, 48), w = pick(l, 50, 62), low = BASE - 12, end = x + 46 + w;
    ground(l, x, 30, BASE, l.turf);
    ground(l, x + 30, 18, BASE - rise, 'block', { tint: tint(l) });
    ground(l, x + 48, w, BASE, l.turf);
    ground(l, end + 70, 60, BASE, l.turf);
    l.props.push({ kind: 'skijump', x: x + 46, w, y0: BASE - rise, y1: low, paint: paint(l) });
    const climbed = climb(l, x + 10, x + 30);
    const soar = { ...jump(end, end + 90, pick(l, 20, 28), 'soar'), from: low };
    l.jumps.push({ ...jump(x + 46, end, 0, 'ski'), to: low }, soar);
    const flown = timed(l, x + 46, end, 1.5, 'ski') + timed(l, end, end + 90, 1.3, 'soar');
    coinsOn(l, soar, low, BASE, 3);
    return [end + 130 - x, (end + 130 - x) / SPEED + climbed + flown];
  } },
  // Up the valley on a chairlift, as far and as high as it rolls.
  chairlift: { theme: 4, seconds: 3.9, build: (l, x) => {
    const rise = pick(l, 30, 48), span = pick(l, 140, 160), width = pick(l, 36, 44), top = BASE - rise, end = x + 30 + span + width;
    ground(l, x, 40, BASE, l.turf);
    ground(l, x + 30 + span, width, top, 'block', { tint: tint(l) });
    ground(l, end, 36, BASE, l.turf);
    l.props.push({ kind: 'chairlift', x: x + 30, w: span, y0: BASE, y1: top, paint: paint(l) });
    l.jumps.push({ ...jump(x + 30, x + 30 + span, 0, 'ride'), to: top }, offEdge(end - 4, end, end + 26, rise, 8));
    const rode = timed(l, x + 30, x + 30 + span, 1.3, 'ride');
    return [end + 36 - x, (end + 36 - x) / SPEED + rode];
  } },
};
const FEATURE_NAMES = Object.keys(FEATURES);

// How long the level remembers what it has laid, and how many times it rolls
// an obstacle again that would look like one laid in that time.
export const REMEMBER = 600;
const REROLLS = 12;
// What an obstacle laid from `x` looks like, as one string: everything it put
// down that can be seen -- ground, props, coins and the moves she makes --
// measured from `x`, so two obstacles with the same string are the same to
// whoever is watching. A creature or a piece of furniture is the drawing and
// the ramp it is drawn in, not the numbers that chose them.
export function lookOf(l: Level, x: number, from: readonly number[]) {
  const parts: string[] = [];
  for (const piece of l.grounds.slice(from[0])) if (!piece.hidden) parts.push('g' + (piece.x - x) + ',' + piece.w + ',' + piece.top + piece.skin + piece.tint + (piece.thin ? 't' : ''));
  for (const prop of l.props.slice(from[1])) {
    const fields: string[] = [prop.kind];
    if (prop.kind === 'pet-nest') fields.push(prop.encounter.pet, String(prop.encounter.color));
    for (const [key, value] of Object.entries(prop)) {
      if (key === 'kind' || value === null || typeof value === 'object' && !Array.isArray(value)) continue;
      if (prop.kind === 'thing' && key === 'skin') fields.push(SKINS[prop.cls][prop.skin % SKINS[prop.cls].length].name);
      else if (prop.kind === 'thing' && key === 'ramp') fields.push(String(prop.ramp % RAMPS.length));
      else fields.push(typeof value === 'number' && (key === 'x' || key === 'x0' || key === 'x1' || key === 'squashAt') ? String(Math.round(value - x)) : String(value));
    }
    parts.push(fields.join(','));
  }
  for (const piece of l.coins.slice(from[2])) parts.push('c' + Math.round(piece.x - x) + ',' + Math.round(piece.y));
  for (const zone of l.zones.slice(from[5])) parts.push(zone.pose + Math.round(zone.x1 - zone.x0));
  return parts.join('|');
}
// Lays obstacle `index` at `x`, `at` seconds into the level, rolling it
// again while it would look like one laid in the last REMEMBER seconds.
function lay(l: Level, index: number, x: number, facts: LevelFacts, at: number) {
  const name = FEATURE_NAMES[index], from = [l.grounds.length, l.props.length, l.coins.length, l.jumps.length, l.holds.length, l.zones.length];
  if (l.recent.length && l.recent[0].at < at - REMEMBER) l.recent = l.recent.filter(seen => seen.at >= at - REMEMBER);
  for (let tries = 0; ; tries++) {
    const made = FEATURES[name].build(l, x, facts), key = name + ':' + lookOf(l, x, from);
    if (tries < REROLLS && l.recent.some(seen => seen.key === key)) {
      l.grounds.length = from[0]; l.props.length = from[1]; l.coins.length = from[2];
      l.jumps.length = from[3]; l.holds.length = from[4]; l.zones.length = from[5];
      continue;
    }
    l.recent.push({ key, at });
    return made;
  }
}
// The flat ground after an obstacle, and the least of a stretch worth starting
// another obstacle in.
const BREATHER = 0.9;

// A stretch of obstacles that takes `seconds` to run. The bag is shuffled and
// emptied before it is refilled, so nothing comes back until all have been;
// one that does not fit what is left of the stretch waits in the bag.
function genStretch(l: Level, seconds: number, facts: LevelFacts) {
  let x = l.genX, left = seconds;
  // Found gear lies on the first flat ground of the stretch.
  const found = seconds >= GEAR_STRETCH ? gearFor(l, x, facts) : null;
  let placed = false;
  if (found) l.props.push(found);
  // After each obstacle, a breather on the flat, and on it now and then a habit.
  const breathe = () => {
    const flat = pick(l, 28, 40);
    ground(l, x, flat, BASE, l.turf);
    if (found && !placed) { found.x = x + 4; placed = true; }
    left -= flat / SPEED;
    left -= habit(l, x + Math.round(flat / 2), left, facts);
    x += flat;
  };
  for (;;) {
    if (!l.bag.length) {
      l.bag = FEATURE_NAMES.map((_, index) => index);
      for (let i = l.bag.length - 1; i > 0; i--) {
        const j = pick(l, 0, i);
        [l.bag[i], l.bag[j]] = [l.bag[j], l.bag[i]];
      }
    }
    const fits = (index: number) => {
      const feature = FEATURES[FEATURE_NAMES[index]];
      return feature.seconds + BREATHER <= left && (feature.theme === undefined || feature.theme === l.theme);
    };
    // One wished for comes up wherever it fits, and the bag waits.
    const wished = FEATURE_NAMES.indexOf(l.wish.pet || l.wish.petRoute ? 'pet-nest' : l.wish.wardrobe ? 'wardrobe' : l.wish.obstacle ?? '');
    if (wished >= 0 && fits(wished)) {
      const [length, took] = lay(l, wished, x, facts, l.genT + seconds - left);
      x += length;
      left -= took;
      breathe();
      continue;
    }
    const at = l.bag.findIndex(fits);
    // Nothing waiting fits: anything that does is better than running on the
    // flat, and any of them rather than the same one every time.
    const others = at >= 0 ? [] : FEATURE_NAMES.map((_, index) => index).filter(fits);
    const drawn = at >= 0 ? l.bag.splice(at, 1)[0] : others.length ? others[pick(l, 0, others.length - 1)] : undefined;
    if (drawn === undefined) break;
    const [length, took] = lay(l, drawn, x, facts, l.genT + seconds - left);
    x += length;
    left -= took;
    breathe();
  }
  const rest = Math.max(0, Math.round(left * SPEED));
  ground(l, x, rest, BASE, l.turf);
  if (found && !placed) found.x = x + 4;
  l.genT += seconds - left + rest / SPEED;
  l.genX = x + rest;
  if (found) found.w = Math.max(0, l.genX - found.x);
}

// Which habits the weather and the hour allow; a wave is always allowed.
export function habitsFor(facts: LevelFacts): Habit[] {
  const allowed: Habit[] = [];
  if (facts.clock !== null && (facts.clock < 7 * 60 || facts.clock >= 22 * 60)) allowed.push('yawn');
  if (facts.temperature !== null && facts.temperature <= 3) allowed.push('sneeze');
  if (facts.kind !== null && WET_KINDS.includes(facts.kind)) allowed.push('shake');
  return allowed;
}
// A habit at `x`, on the flat, if the hash says so and there is time for it:
// the seconds it takes. Decided by hash, not the generator's rolls, so the
// level is laid down the same with habits as without them.
function habit(l: Level, x: number, left: number, facts: LevelFacts) {
  const roll = (n: number) => hash(l.origin * 17 + Math.round(x) * 3 + n);
  const wished = HABITS.find(name => name === l.wish.habit);
  const allowed = habitsFor(facts), h = roll(1);
  const kind: Habit | undefined = wished ?? (h < 0.05 ? 'wave' : h < 0.2 && allowed.length ? allowed[Math.floor(roll(2) * allowed.length)] : undefined);
  if (!kind || left < HABIT_SECONDS[kind] + BREATHER) return 0;
  // Only on her feet: never where a move she is making is still going.
  const last = l.jumps[l.jumps.length - 1], held = l.holds[l.holds.length - 1], zone = l.zones[l.zones.length - 1];
  if ((last && last.x1 > x - 4) || (held && held.x >= x) || (zone && zone.x1 > x - 4) || surfaceAt(l, x) !== BASE) return 0;
  l.holds.push({ x, seconds: HABIT_SECONDS[kind], hidden: false, pose: kind });
  return HABIT_SECONDS[kind];
}
// Something to find at the start of a stretch long enough to enjoy it, about
// one in four, and the first such stretch after five minutes without: an umbrella
// when it rains, otherwise a skateboard, skates or a jetpack, and not one she
// has found in the last REMEMBER seconds while there is another to find.
function gearFor(l: Level, x: number, facts: LevelFacts): Extract<Prop, { kind: 'gear' }> | null {
  const roll = (n: number) => hash(l.origin * 23 + Math.round(x) * 5 + n);
  const wished = GEAR.find(name => name === l.wish.gear);
  const found = (name: string, since: number) => l.recent.some(seen => seen.key === 'gear:' + name && seen.at >= l.genT - since);
  if (!wished && roll(1) >= 0.25 && GEAR.some(name => found(name, REMEMBER / 2))) return null;
  const wet = facts.kind !== null && WET_KINDS.includes(facts.kind);
  const dry = GEAR.filter(name => name !== 'umbrella'), fresh = dry.filter(name => !found(name, REMEMBER));
  const choice = fresh.length ? fresh : dry;
  const item: Gear = wished ?? (wet ? 'umbrella' : choice[Math.floor(roll(2) * choice.length)]);
  l.recent.push({ key: 'gear:' + item, at: l.genT });
  return { kind: 'gear', x, w: 0, item };
}

// The running order of one minute. The last stretch takes whatever the
// sections before it left, which is what holds the loop to its length whatever
// the data made of them.
// Every section is under its own backdrop, never the one before it: a town,
// a forest, a city, a harbour, mountains. The bag's obstacles stand on the
// ground that goes with it.
export const THEMES = 5;
// How far ahead of her the level is always laid down, and how far behind her
// the backdrop of a stretch is remembered: the far layers of a backdrop go by
// slowly, and still show one long after its ground has gone.
export const AHEAD = LEVEL_WIDTH + 240;
export const SCENERY_BEHIND = 2300;
export const THEME_TURF: readonly GroundSkin[] = ['grass', 'autumn', 'cobble', 'sand', 'grass'];

// The two stretches of the bag between the buses.
const STRETCH_SECONDS = 5;

function nextSection(l: Level, facts: LevelFacts) {
  const slot = l.section++ % 8, start = l.genX;
  l.theme = (l.theme + pick(l, 1, THEMES - 1)) % THEMES;
  l.turf = THEME_TURF[l.theme];
  if (slot === 0) {
    l.marks.push(l.genX);
    l.cycleT = l.genT;
    genDeparture(l, facts.boards[0], 0);
  } else if (slot === 1) genStretch(l, STRETCH_SECONDS, facts);
  else if (slot === 2) genDeparture(l, facts.boards[1], 1);
  else if (slot === 3) genStretch(l, STRETCH_SECONDS, facts);
  else if (slot === 4) { if (facts.hours.length >= 2) genHours(l, facts.hours); else genStretch(l, 8, facts); }
  else if (slot === 5) genDeparture(l, facts.boards[2], 2);
  else if (slot === 6) { if (facts.days.length >= 2) genWeek(l, facts.days); else genStretch(l, 6, facts); }
  else {
    genStretch(l, Math.max(2, CYCLE_SECONDS - (l.genT - l.cycleT)), facts);
    l.cycles += 1;
  }
  // A building site in a city stretch, and a garden in a town or forest one,
  // on a piece of flat ground of the section's own.
  if (slot === 1 || slot === 3 || slot === 7) {
    const spot = l.grounds.find(piece => piece.x >= start && piece.top === BASE && !piece.hidden && piece.w >= 50);
    if (spot && l.theme === 2) l.props.push({ kind: 'tower', x: spot.x + 10 });
    if (spot && (l.theme === 0 || l.theme === 1)) l.props.push({ kind: 'garden', x: spot.x + 6, w: 40 });
  }
  l.props.push({ kind: 'scenery', x: start, w: l.genX - start, theme: l.theme });
}

// ---------- the runner ----------

// The surface under a point: the highest ground there, or far below the
// screen where there is none.
export const NOTHING = 400;
// A jump may begin this far past its mark, which is a frame at the fastest she
// goes; further and she would be seen to run on air.
const LATE_PIXELS = 5;
export function surfaceAt(l: Level, x: number) {
  let y = NOTHING;
  for (const piece of l.grounds) if (x >= piece.x && x < piece.x + piece.w && piece.top < y) y = piece.top;
  return y;
}

function smoothStep(t: number) {
  const p = Math.min(1, Math.max(0, t));
  return p * p * (3 - 2 * p);
}

function beamHeight(l: Level) {
  const high = l.jump?.y0 ?? BASE;
  return BASE + (high - BASE) * smoothStep(1 - l.holdLeft / SAUCER_SECONDS);
}

function onSeesaw(l: Level) {
  return l.holdPose === 'brace' && l.props.some(prop => prop.kind === 'seesaw' && prop.x - 20 === l.x);
}

export function seesawHeight(left: number) {
  return BASE - 4 - 15 * smoothStep(1 - left / 0.16);
}

export function truckX(truck: Extract<Prop, { kind: 'truck' }>, x: number) {
  // Brake into the loading bay. The cab stays clear of the bus mirror.
  const remaining = Math.max(0, (truck.x - x) * truck.rush);
  return truck.x + truck.reach * smoothStep(remaining / (2 * truck.reach));
}

// Where her feet are at `x` of a move: a jump is one arc, a vault rises to the
// top of the thing, holds there across it and comes down, and a climb is an
// arc to where she hangs from the lip and then straight up to it.
function pathY(move: Jump, x: number) {
  const { x0, x1, y0, y1, h } = move;
  if (move.pose === 'vault') {
    const top = y0 - h, off = x1 - move.down, across = (x - x0 - move.up) / (off - x0 - move.up);
    if (x < x0 + move.up) return y0 - h * Math.sin(Math.PI / 2 * Math.max(0, x - x0) / move.up);
    if (x > off) return top + (y1 - top) * ((x - off) / move.down) ** 2;
    return across < VAULT_PLANT ? top : top - VAULT_PUSH * Math.sin(Math.PI * (across - VAULT_PLANT) / (1 - VAULT_PLANT));
  }
  if (move.ladder) return y0 + (y1 - y0) * smoothStep((x - x0) / (x1 - x0));
  if (move.pose === 'climb') {
    const grab = x1 - GRAB, hang = y1 + HANG;
    if (x >= grab) return hang - HANG * (x - grab) / GRAB;
    const progress = Math.max(0, (x - x0) / (grab - x0)), lift = Math.max(6, (y0 - hang) / 8);
    return y0 + (hang - y0) * progress - 4 * lift * progress * (1 - progress);
  }
  const progress = Math.max(0, (x - x0) / (x1 - x0));
  // Up on warm air: straight up, quickly and then slowly, to `h` over the
  // higher ground, and let down onto it.
  if (move.pose === 'lift') {
    const peak = Math.min(y0, y1) - h, up = Math.min(1, progress / LIFT_TOP);
    return progress < LIFT_TOP ? y0 + (peak - y0) * (1 - (1 - up) ** 3) : peak + (y1 - peak) * ((progress - LIFT_TOP) / (1 - LIFT_TOP)) ** 2;
  }
  // Under a hang-glider: up off the column, level over the week, and let go of
  // it short of the ground.
  if (move.pose === 'glide') {
    const cruise = y0 - h, along = x - x0, left = x1 - x;
    if (left < GLIDE_DROP) return cruise + (y1 - cruise) * smoothStep(1 - left / GLIDE_DROP);
    return along < GLIDE_RISE ? y0 + (cruise - y0) * smoothStep(along / GLIDE_RISE) : cruise;
  }
  // Down a slope on skis, down a rail, up on a chairlift: straight along it.
  if (move.pose === 'ski' || move.pose === 'grind' || move.pose === 'ride') return y0 + (y1 - y0) * Math.min(1, progress);
  // From a rope: the arc of a circle through both ends, `h` under them.
  if (move.pose === 'rope') {
    const half = (x1 - x0) / 2, r = (half * half + h * h) / (2 * h);
    return y0 + h - r + Math.sqrt(Math.max(0, r * r - (x - x0 - half) ** 2));
  }
  // Round a loop of radius `h`, all the way round while she goes a little way on.
  if (move.pose === 'loop') return y0 - h + h * Math.cos(2 * Math.PI * Math.min(1, progress));
  // Through a door and out of another: there at once.
  if (move.pose === 'warp') return progress > 0 ? y1 : y0;
  if (move.pose === 'slide') return rampY(BASE - y0, x - x0);
  if (move.pose === 'beam') return y0 + (y1 - y0) * smoothStep((x - x0 - BEAM_CARRY) / (BEAM_TRAVEL - BEAM_CARRY));
  return y0 + (y1 - y0) * progress - 4 * h * progress * (1 - progress);
}
const LIFT_TOP = 0.55;
// How far she has fallen by the end of a move, from the highest it took her.
function fallOf(move: Jump) {
  if (move.pose === 'vault') return move.y1 - move.y0 + move.h;
  if (move.pose === 'climb') return 0;
  const drop = move.y1 - move.y0, at = move.h > 0 ? Math.max(0, Math.min(1, (4 * move.h - drop) / (8 * move.h))) : drop > 0 ? 0 : 1;
  return move.y1 - (move.y0 + drop * at - 4 * move.h * at * (1 - at));
}
function ease(l: Level, dt: number) {
  const want = LEAD[l.pose] ?? 0;
  l.lead += (want - l.lead) * Math.min(1, dt * LEAD_RATE);
  if (Math.abs(want - l.lead) < 0.3) l.lead = want;
}

// Coordinates are brought back toward zero at the start of a loop, so a level
// that runs for weeks never does its arithmetic far from the origin.
function rebase(l: Level) {
  const by = Math.floor(l.x);
  for (const piece of l.grounds) piece.x -= by;
  for (const prop of l.props) {
    prop.x -= by;
    if (prop.kind === 'bus' || prop.kind === 'raft' || prop.kind === 'boat' || prop.kind === 'whale') { prop.x0 -= by; prop.x1 -= by; }
    if (prop.kind === 'glider') prop.land -= by;
    if (prop.kind === 'bus' && prop.waitX !== null) prop.waitX -= by;
    if (prop.kind === 'thing' && prop.squashAt !== null) prop.squashAt -= by;
  }
  for (const piece of l.coins) piece.x -= by;
  for (const puff of l.puffs) puff.x -= by;
  for (const piece of l.jumps) { piece.x0 -= by; piece.x1 -= by; }
  for (const piece of l.holds) piece.x -= by;
  for (const piece of l.zones) { piece.x0 -= by; piece.x1 -= by; }
  l.marks = l.marks.map(mark => mark - by);
  if (l.jump) { l.jump.x0 -= by; l.jump.x1 -= by; }
  l.genX -= by;
  l.x -= by;
}

/**
 * Advance the level by `dt` seconds. Mutates it: the level is one long-lived
 * object owned by the canvas component, and a copy sixty times a second would
 * be the display's whole memory budget in garbage.
 */
export function stepLevel(l: Level, dt: number, facts: LevelFacts) {
  // The first loop may have a rare thing in it too, and a wished one starts at once.
  if (l.time === 0) rollEvent(l, facts);
  l.dressed ??= { outfit: facts.outfit, special: facts.special };
  l.time += dt;
  // Before anything that can hold her still: dust settles while she waits.
  l.puffs = l.puffs.filter(puff => l.time - puff.at < PUFF_SECONDS);
  while (l.genX < l.x + AHEAD) nextSection(l, facts);
  if (l.marks.length && l.x >= l.marks[0]) {
    l.marks.shift();
    l.cycleStart = l.time;
    rollEvent(l, facts);
    if (!l.jump) rebase(l);
  }
  // Something crosses the far sky every so often, a different one each time.
  if (!l.visitor || l.time - l.visitor.at > VISITOR_SECONDS) {
    // Every other crossing is a special one, when there is one: a cancelled
    // departure haunts the sky as a ghost bus, the nisse drives over in
    // December and a witch flies at Halloween.
    const gone = facts.boards.flatMap((board, livery) => board.times.filter(time => time.cancelled).map(time => ({ text: board.line + ' ' + time.clock, line: board.line, destination: board.destination, clock: time.clock, livery })));
    const special = facts.special?.kind ?? '';
    const due = [...(gone.length ? [GHOST_BUS] : []), ...(DECEMBER.includes(special) ? [SLEIGH] : []), ...(special === 'halloween' ? [WITCH] : [])];
    const kind = due.length && !SPECIAL_VISITORS.includes(l.visitor?.kind ?? -1) ? due[pick(l, 0, due.length - 1)] : pick(l, 0, VISITORS - 1);
    const at = l.time + pick(l, 3, 12), y = HUD_HEIGHT + pick(l, kind === GHOST_BUS ? 22 : 10, kind === GHOST_BUS ? 40 : 46);
    const ghost = kind === GHOST_BUS ? gone[pick(l, 0, gone.length - 1)] : { text: '', line: '', destination: '', clock: '', livery: 0 };
    if (kind === GHOST_BUS) l.ghosts += 1;
    l.visitor = { kind, at, y, ...ghost, look: l.ghosts % GHOST_LOOKS };
  }
  l.weather = null;
  for (const prop of l.props) {
    if (prop.kind === 'weather' && l.x >= prop.x && l.x < prop.x + prop.w) l.weather = { wet: prop.wet, snow: prop.snow, fog: prop.fog, night: prop.night };
  }
  for (const piece of l.grounds) if (piece.crumble && l.x > piece.x + piece.w + (piece.petSafe ? PET_TRAIL * SPEED * STEP_SECONDS + 4 : 4)) piece.fall += dt * 90;
  // A hold that ends part way through a step gives her the rest of it.
  let left = dt;
  if (l.holdLeft > 0) {
    l.holdLeft -= dt;
    if (l.holdLeft > 0) {
      // A coin's sparkle keeps aging while she is inside a station or waiting.
      if (l.coins.some(piece => piece.taken && l.time - piece.takenAt >= COIN_FADE)) {
        l.coins = l.coins.filter(piece => !piece.taken || l.time - piece.takenAt < COIN_FADE);
      }
      ease(l, dt);
      if (l.holdPose === 'change') {
        const closed = doorProgress(l.holdLeft) === 1;
        if (closed && !l.hidden) {
          l.wardrobeChanges++;
          l.dressed = { outfit: facts.outfit ?? 'mild', special: facts.special };
        }
        l.hidden = closed;
      }
      if (l.holdPose === 'beam') l.y = beamHeight(l);
      if (onSeesaw(l)) l.y = seesawHeight(l.holdLeft);
      if (l.holdEgg?.hatchedAt != null) l.y = BASE - eggFootLift(l.time - l.holdEgg.hatchedAt);
      recordPetTrail(l);
      return;
    }
    left = -l.holdLeft;
    l.holdLeft = 0;
    l.holdEgg = null;
    l.hidden = false;
  }
  // Across the edge of a stretch with a pace of its own, the rest of the step
  // is taken at the new pace, and a hold reached part way through a step has
  // the rest of the step taken off it: what the generator counted is what she
  // takes, to the frame, however many there are in a loop.
  let pace = 1;
  for (let piece = 0; piece < 6 && left > 1e-9; piece++) {
    let zone: Zone | null = null, edge = Infinity;
    for (const candidate of l.zones) {
      if (l.x >= candidate.x0 && l.x < candidate.x1) zone = candidate;
      if (candidate.x0 > l.x && candidate.x0 < edge) edge = candidate.x0;
      if (candidate.x1 > l.x && candidate.x1 < edge) edge = candidate.x1;
    }
    if (l.holds.length && l.holds[0].x > l.x && l.holds[0].x < edge) edge = l.holds[0].x;
    pace = zone?.speed ?? 1;
    const reach = SPEED * pace * left, moved = Math.min(reach, edge - l.x);
    l.x += moved;
    l.travel += moved;
    left -= moved / (SPEED * pace);
    if (l.holds.length && l.holds[0].x <= l.x) break;
  }
  if (l.holds.length && l.holds[0].x <= l.x) {
    const hold = l.holds.shift()!;
    l.x = hold.x;
    l.holdLeft = hold.seconds - Math.max(0, left);
    l.hidden = hold.hidden;
    l.holdPose = hold.pose ?? null;
    l.holdEgg = hold.egg ?? null;
  }
  // A jump that has landed ends before the next is looked for, so one that
  // lands on a spring leaves it again in the same step.
  if (l.jump && l.x >= l.jump.x1) {
    const done = l.jump, room = l.jumps.length ? l.jumps[0].x0 - l.x : ROLL_ROOM;
    if (!done.hatch && (done.pose === 'run' || done.pose === 'spin' || done.pose === 'vault')) l.puffs.push({ x: done.x1, y: done.y1, at: l.time, landing: true });
    l.landing = (done.pose === 'spin' || (done.pose === 'run' && fallOf(done) >= ROLL_DROP)) && room >= ROLL_ROOM ? 'roll' : 'squash';
    if (done.hatch) done.hatch.hatchedAt = l.time;
    l.jump = null;
    l.landedAt = l.time;
  }
  if (!l.jump && l.jumps.length && l.jumps[0].x0 <= l.x) {
    const next = l.jumps.shift()!;
    if (l.x - next.x0 > LATE_PIXELS) l.faults += 1;
    next.y0 = next.from ?? surfaceAt(l, next.x0 - 0.5);
    next.y1 = next.to ?? surfaceAt(l, next.x1 + 0.5);
    if (next.y0 >= NOTHING || next.y1 >= NOTHING) l.faults += 1;
    l.chain = l.time - l.landedAt <= CHAIN_SECONDS ? l.chain + 1 : 0;
    if (next.pose === 'run' && !l.chain && next.from === undefined) l.puffs.push({ x: next.x0, y: next.y0, at: l.time, landing: false });
    l.jump = next;
  }
  if (l.jump) l.y = pathY(l.jump, l.x);
  else if (l.holdEgg?.hatchedAt != null) l.y = BASE - eggFootLift(l.time - l.holdEgg.hatchedAt);
  else l.y = surfaceAt(l, l.x);
  if (l.holdLeft > 0 && l.holdPose === 'beam') l.y = beamHeight(l);
  if (l.holdLeft > 0 && onSeesaw(l)) l.y = seesawHeight(l.holdLeft);
  if (!l.jump && l.y >= NOTHING) l.faults += 1;
  l.airborne = l.jump !== null;
  // The pose is the zone she is in now, not the one she stepped from, or the
  // step that lands her on a bus would show her running on it for a frame.
  let zone: Zone | null = null;
  for (const candidate of l.zones) if (l.x >= candidate.x0 && l.x < candidate.x1) zone = candidate;
  const rolling = !l.jump && l.landing === 'roll' && l.time - l.landedAt < ROLL_SECONDS;
  l.pose = l.holdLeft > 0 && l.holdPose ? l.holdPose : l.jump && l.jump.pose !== 'run' ? l.jump.pose : zone?.pose ?? (rolling ? 'roll' : 'run');
  l.zoneIn = zone ? l.x - zone.x0 : 0;
  l.zoneLeft = zone ? zone.x1 - l.x : 0;
  ease(l, dt);
  for (const piece of l.coins) {
    if (!piece.taken && Math.abs(piece.x - l.x) < 7 && Math.abs(piece.y - (l.y - 12)) < 14) { piece.taken = true; piece.takenAt = l.time; }
  }
  // Behind the left edge of the screen there is nothing left to see.
  const behind = l.x - CAMERA_X - 60;
  l.grounds = l.grounds.filter(piece => piece.x + piece.w > behind && piece.fall < 60);
  l.props = l.props.filter(prop => {
    // The nest owns the follower. Keep the encounter, not its art, until
    // the delayed path has reached the shelter far past the original nest.
    if (prop.kind === 'pet-nest') return prop.x + prop.toShelter + PET_TRAIL * SPEED * STEP_SECONDS > l.x;
    return prop.x + ('w' in prop ? prop.w : 0) + (prop.kind === 'scenery' ? SCENERY_BEHIND : 260) > behind;
  });
  l.coins = l.coins.filter(piece => piece.x > behind && (!piece.taken || l.time - piece.takenAt < COIN_FADE));
  l.zones = l.zones.filter(piece => piece.x1 > l.x - 10);
  l.trail[l.trailAt % TRAIL] = l.y;
  l.trailTravel[l.trailAt % TRAIL] = l.travel;
  l.trailAt += 1;
  recordPetTrail(l);
}

// Record the route the fox actually took through a gap, over a wall or under
// a roof, without stepping either runner twice or allocating per frame.
function recordPetTrail(l: Level) {
  const offset = (l.petTrailAt++ % PET_TRAIL) * 3;
  l.petTrail[offset] = l.travel;
  l.petTrail[offset + 1] = l.y;
  l.petTrail[offset + 2] = l.pose === 'climb' ? 3 : l.pose === 'dash' || l.pose === 'slide' || l.pose === 'duck' ? 2 : l.airborne ? 1 : 0;
  for (const prop of l.props) {
    if (prop.kind !== 'pet-shelter' || prop.encounter.settledAt !== undefined || l.x < prop.x - 4) continue;
    const lag = petLag(prop.encounter.pet);
    const behind = l.travel - l.petTrail[((l.petTrailAt - 1 - lag + PET_TRAIL) % PET_TRAIL) * 3];
    if (l.x - behind >= prop.x - 4) prop.encounter.settledAt = l.time;
  }
}

type PetProp = Extract<Prop, { encounter: PetEncounter }>;
const PET_POSES: readonly PetPose[] = ['walk', 'air', 'low', 'climb'];

/** The baby emerges at the shell, follows recorded footing, then stays in its hut. */
export function petPosition(l: Level, prop: PetProp) {
  const { encounter } = prop;
  if (encounter.hatchedAt === null) return null;
  const offset = ((l.petTrailAt - 1 - petLag(encounter.pet) + PET_TRAIL) % PET_TRAIL) * 3;
  const x = l.x - (l.travel - l.petTrail[offset]);
  if (prop.kind === 'pet-shelter') {
    if (x < prop.x - 4) return null;
    const pose: PetPose = (l.time - (encounter.settledAt ?? l.time)) % 4 < 0.9 ? 'peek' : 'sleep';
    return { x: prop.x, y: BASE - 1, pose };
  }
  if (x >= prop.x + prop.toShelter - 4) return null;
  const age = l.time - encounter.hatchedAt;
  if (age < HATCH_REVEAL) return null;
  // The newborn peeks out at the nest lip, hops back clear of the fox,
  // then catches the recorded trail as it begins to move again.
  if (x <= prop.x) {
    const sinceReveal = age - HATCH_REVEAL, retreat = 0.22;
    const runup = HATCH_PAUSE + (petLag(encounter.pet) - 1) * STEP_SECONDS - HATCH_REVEAL;
    const rise = Math.min(1, sinceReveal / retreat);
    const follow = Math.min(1, Math.max(0, (sinceReveal - retreat) / (runup - retreat)));
    const hop = encounter.pet === 'lantern-bat' ? 12 : 7;
    const drift = sinceReveal < retreat ? 7 + 16 * Math.sin(rise * Math.PI / 2) : 23 * (1 - follow) ** 2;
    const lift = Math.round(sinceReveal < retreat ? 3 + hop * Math.sin(rise * Math.PI / 2) : (3 + hop) * (1 - follow) ** 2);
    return { x: prop.x - Math.round(drift), y: BASE - lift, pose: (sinceReveal < 0.13 ? 'peek' : 'air') as PetPose };
  }
  const left = prop.x + prop.toShelter - x;
  if (left < 22) {
    const p = smoothStep((22 - left) / 18);
    return { x: x + 4 * p, y: BASE - Math.round(p), settle: p, pose: (p > 0.78 ? 'low' : 'walk') as PetPose };
  }
  return { x, y: l.petTrail[offset + 1], pose: PET_POSES[l.petTrail[offset + 2]] };
}

/** Seconds into the current minute, for the footer's progress line. */
export function loopSeconds(l: Level) {
  return Math.min(CYCLE_SECONDS, l.time - l.cycleStart);
}

// Where a ridden thing is: under her until it reaches the end of its run.
export function riddenX(l: Level, prop: { x0: number; x1: number }, rideAt: number) {
  return Math.max(prop.x0, Math.min(prop.x1, l.x - rideAt));
}
export const RIDE_AT = { bus: BUS_RIDE_AT, raft: 18, boat: 12 } as const;

// How far short of its stop a late bus still is: all the way off the screen
// until she is at the stop, then driving in and slowing, and there.
export function busLag(l: Level, bus: BusProp) {
  if (bus.waitX === null || l.x > bus.waitX || (l.x === bus.waitX && l.holdLeft <= 0)) return 0;
  // Before she is at the stop it is nowhere near: not drawn, and nothing on its roof is met.
  if (l.x < bus.waitX) return LATE_AWAY;
  const left = Math.max(0, l.holdLeft - LATE_WAIT * (1 - LATE_ARRIVE)) / (LATE_WAIT * LATE_ARRIVE);
  return Math.round(LATE_DRIVE_IN * left * left);
}
// Where a bus is now, along the road.
export function busX(l: Level, bus: BusProp) {
  return riddenX(l, bus, BUS_RIDE_AT) - busLag(l, bus);
}

// Where a thing is drawn now: on its bus, coming at her, or where it stands.
export function thingX(l: Level, t: Thing) {
  if (t.carried && t.rush) return busX(l, t.carried) + slidOf(l, t);
  if (t.carried) return t.x - t.carried.x1 + busX(l, t.carried);
  if (!t.rush) return t.x;
  return t.x + Math.min(t.reach, (t.x - l.x) * t.rush);
}
// How far along its bus a sliding thing is: on the rack at the front until
// she is near, then sliding at her so as to pass under the middle of her
// vault, and on off the back.
export function slidOf(l: Level, t: Thing) {
  return Math.min(RACK, BUS_RIDE_AT + (t.x - l.x) * (1 + t.rush));
}
// How far a drone's parcel still is above the rack: lowered as she comes.
export const DRONE_LOWER = 44;
// How far above its line a swooping flyer is: high far off, on the line near
// her. And a parcel, how far it still hangs under its drone.
export function thingLift(l: Level, t: Thing) {
  if (t.drone) return Math.min(DRONE_LOWER, Math.max(0, BUS_RIDE_AT + (t.x - l.x) * (1 + t.rush) - RACK) * 0.6);
  if (!t.swoop) return 0;
  return Math.min(70, Math.max(0, Math.abs(thingX(l, t) - l.x) - 28) * t.swoop);
}

/**
 * `?at=NN`: run the level that many seconds and hold it there, for a screenshot
 * of one moment of the minute. Null when the flag is absent or not a number of
 * seconds a level could be asked for.
 */
export function levelHold(search: string): number | null {
  const value = new URLSearchParams(search).get('at');
  if (value === null || !/^\d{1,4}(\.\d)?$/.test(value)) return null;
  return Number(value);
}

// What can be wished for, by the key the generator asks under. A wish is a
// name from one of these lists; which list it is in says what it is for.
const SECTION_WISHES: Record<string, readonly string[]> = {
  departure: DEPARTURE_SCENES, entry: ENTRIES, exit: EXITS, moment: [...MOMENTS, 'tunnel'], rider: RIDERS,
  hour: HOURS, drop: ['step', 'ski'], rise: ['climb', 'thermal'],
  crossing: CROSSINGS, taller: TALLER, glider: ['glider', 'grounded'], event: EVENTS,
  habit: HABITS, gear: GEAR, wardrobe: WARDROBE_STATIONS, pet: PETS, petRoute: PET_ROUTES.map(route => 'pet-' + route),
};
// An obstacle of the bag is wished for by its name, unless that name is
// already a wish for something else (a hop, a bridge, a tunnel, a ledge).
export const WISHES: Record<string, readonly string[]> = {
  ...SECTION_WISHES,
  obstacle: FEATURE_NAMES.filter(name => !Object.values(SECTION_WISHES).some(list => list.includes(name))),
};
// How far a column of the week is still down in the water: all the way until
// she is WEEK_NEAR + WEEK_SPAN short of it, and up by the time she is WEEK_NEAR
// short, well before any move onto it begins.
export const WEEK_NEAR = 96, WEEK_SPAN = 70, WEEK_SINK = 96;
export function weekSink(l: Level, cx: number) {
  return Math.round(Math.max(0, Math.min(1, (cx - COLUMN_WIDTH / 2 - l.x - WEEK_NEAR) / WEEK_SPAN)) * WEEK_SINK);
}
/**
 * `?wish=zip,tunnel,truck`: ask the generator for these by name instead of
 * rolling them, every time they come up. Unknown names are left out.
 */
export function levelWish(search: string): Record<string, string> {
  const wish: Record<string, string> = {};
  for (const name of (new URLSearchParams(search).get('wish') ?? '').split(',')) {
    const key = Object.keys(WISHES).find(candidate => WISHES[candidate].includes(name.trim()));
    if (key) wish[key] = name.trim();
  }
  return wish;
}

// How far a passenger's head is out of the roof hatch: up as she comes, and
// back down once she is over.
export function hatchPop(l: Level, prop: Extract<Prop, { kind: 'hatch' }>) {
  const d = prop.x - l.x;
  return Math.round(12 * Math.max(0, Math.min(1, (80 - d) / 30, (d + 50) / 20)));
}

// Where the obstacles that move are, from how far along she is: so they are
// where they should be however fast the frames come, and in a test.
type Of<K extends Prop['kind']> = Extract<Prop, { kind: K }>;
const between = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
// A wrecking ball's angle from straight down: swinging at her, and at the
// bottom of its swing as she passes under it.
export function wreckAngle(l: Level, prop: Of<'wrecking'>) {
  return -0.9 * Math.sin((l.x - prop.x) / 22);
}
export const WRECK_BALL = 9;
// A crab keeps under her while she bounces on it, and stays where it gives up.
export function crabX(l: Level, prop: Of<'crab'>) {
  return between(l.x, prop.x, prop.x + prop.w);
}
// A boulder rolls this far behind her, and drops into the gap ahead.
export const BOULDER_RADIUS = 12, BOULDER_BEHIND = 34;
export function boulderX(l: Level, prop: Of<'boulder'>) {
  return between(l.x - BOULDER_BEHIND, prop.x - 24, prop.x + prop.w + 15);
}
// The middle of it: up on its ledge, rolled off it, on the ground, and down
// into the gap, where it stays.
export function boulderY(l: Level, prop: Of<'boulder'>) {
  const x = boulderX(l, prop), rest = BASE - BOULDER_RADIUS;
  if (x < prop.x - 4) return rest - 30 + 30 * ((x - prop.x + 24) / 20) ** 2;
  return rest + Math.max(0, x - prop.x - prop.w) / 15 * 14;
}
// The front of an avalanche: on her heels, past her while she waits on her
// rock, and away ahead of her.
export const AVALANCHE_TALL = 20;
export function avalancheFront(l: Level, prop: Of<'avalanche'>) {
  if (l.x < prop.x) return l.x - 28;
  if (l.x === prop.x && l.holdLeft > 0) return prop.x - 28 + (1 - l.holdLeft / prop.seconds) * 220;
  return prop.x + 192 + (l.x - prop.x) * 2;
}
// The left end of what she rides along: a girder, a mine cart.
export function girderX(l: Level, prop: Of<'girder'>) {
  return between(l.x - 20, prop.x, prop.x + prop.w);
}
export const CART_WIDTH_MINE = 24;
export function cartX(l: Level, prop: Of<'minecart'>) {
  return between(l.x - 12, prop.x - 2, prop.x + prop.w - CART_WIDTH_MINE);
}
// Where a crane's hook is along its jib.
export function hookX(l: Level, prop: Of<'hook'>) {
  return between(l.x, prop.x, prop.x + prop.w);
}

// ---------- what happens now and then ----------

// The rare things: a rival raccoon in a red scarf racing her, a fox cub
// following her, a conga line of creatures, a giant walking past behind the
// hills, a golden minute, and on a night, a meteor shower. About one loop in
// three has one, somewhere in it, for its own number of seconds.
const EVENT_ONE_IN = 3;
export const TRAIL = 16;
// A number from 0 to 1 for `n`, the same every time: the events are decided
// by it so that they take no rolls from the generator, and a level is laid
// down the same with them as without them.
function hash(n: number) {
  let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function rollEvent(l: Level, facts: LevelFacts) {
  l.loops += 1;
  const roll = (n: number) => hash(l.origin * 31 + l.loops * 7 + n);
  const wished = EVENTS.find(kind => kind === l.wish.event);
  if (!wished && roll(1) * EVENT_ONE_IN >= 1) {
    l.event = null;
    return;
  }
  let kind: EventKind = wished ?? EVENTS[Math.floor(roll(2) * EVENTS.length)];
  // Shooting stars only show at night: by day it is a golden minute instead.
  if (kind === 'meteors' && !wished && !asleepAt(facts.clock)) kind = 'golden';
  const from = wished ? 2 : 8 + Math.floor(roll(3) * 40);
  l.event = { kind, from, until: from + EVENT_SECONDS[kind] };
}
/** The rare thing happening now, if one is, and how many seconds it has been going. */
export function eventNow(l: Level): EventKind | null {
  const now = l.time - l.cycleStart;
  return l.event && now >= l.event.from && now < l.event.until ? l.event.kind : null;
}
export function eventAge(l: Level) {
  return l.event ? l.time - l.cycleStart - l.event.from : 0;
}
// Where her feet were `frames` ago.
export function cubDistance(l: Level, frames: number) {
  return l.travel - l.trailTravel[(l.trailAt - 1 - frames + TRAIL) % TRAIL];
}
export function trailY(l: Level, frames: number) {
  return l.trail[(((l.trailAt - 1 - frames) % TRAIL) + TRAIL) % TRAIL];
}
// The times of day: on the hour, the rush hours.
export const onTheHour = (clock: number | null) => clock !== null && clock % 60 === 0;
export const rushHour = (clock: number | null) => clock !== null && ((clock >= 7 * 60 && clock < 9 * 60 + 30) || (clock >= 15 * 60 + 30 && clock < 18 * 60));
