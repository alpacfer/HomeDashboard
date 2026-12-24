// What a level is made of: ground, the moves over it, coins, and the props that
// stand on it. A prop's type is written beside whatever lays it, so that a new
// one is added in one file; here they are put together as `Prop`.

import type { BusBoard, LevelFacts } from '@/lib/level/facts';
import type { PetEncounter } from '@/lib/level/pets';
import type { BoardingProp } from './boarding';
import type { DepartureProp } from './bus';
import type { GearProp } from './events';
import type { HourProp } from './hours';
import type { MagicProp } from './obstacles-magic';
import type { PlaceProp } from './obstacles-places';
import type { RideProp } from './obstacles-rides';
import type { TerrainProp } from './obstacles-terrain';
import type { ThingsProp } from './obstacles-things';
import type { ThrowProp } from './obstacles-throws';
import type { PieceProp } from './pieces';
import type { RoofProp } from './roof';
import type { SectionProp } from './sections';
import type { Level } from './state';
import type { WeekProp } from './week';

// ---------- the ground, her moves and the coins ----------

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
// Dust where she leaves the ground and where she comes down on it.
export type Puff = { x: number; y: number; at: number; landing: boolean };

// ---------- what stands in the way ----------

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

// ---------- everything that is drawn ----------

export type Prop =
  | Thing | BusProp | PieceProp | SectionProp | GearProp
  | DepartureProp | BoardingProp | RoofProp | HourProp | WeekProp
  // The bag's obstacles. Each keeps only `x` in the level's coordinates and
  // the rest as distances from it, so nothing else moves when the level is
  // brought back toward the origin (`rebase` in step.ts). `paint` is which of
  // the PAINTS it is in, and `tint` which of the TINTS it is built of.
  | ThingsProp | TerrainProp | RideProp | ThrowProp | MagicProp | PlaceProp;
/** The props of one kind: `Of<'crab'>`. */
export type Of<K extends Prop['kind']> = Extract<Prop, { kind: K }>;

// ---------- an obstacle of the bag ----------

// Each lays its own lead-in of flat ground, the obstacle and the move that
// clears it, and says how long it is and how long it takes. `seconds` is the
// most it can take, whatever it rolls, for deciding whether it still fits.
// `theme`, when given, is the one backdrop it belongs to: chimneys in the town,
// toadstools in the forest, a crane in the city, swans in the harbour.
export type Feature = { seconds: number; theme?: number; build: (l: Level, x: number, facts: LevelFacts) => [length: number, seconds: number] };
