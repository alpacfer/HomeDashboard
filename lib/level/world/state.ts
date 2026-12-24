// The level itself: everything there is to know about one, and a new one.

import type { SpecialDay } from '@/lib/level/calendar';
import type { DepartureScene } from '@/lib/level/departure-scenes';
import type { Outfit } from '@/lib/level/facts';
import { PET_TRAIL, type PetEncounter } from '@/lib/level/pets';
import { GHOST_LOOKS, TRAIL, type EventKind, type Visitor } from './events';
import { pick } from './numbers';
import { ground } from './pieces';
import { BASE, LEVEL_WIDTH } from './sizes';
import type { Coin, Ground, GroundSkin, Hold, Jump, Pose, Prop, Puff, Zone } from './types';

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
