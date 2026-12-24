// The bag of obstacles, joined from its groups. Each group is a file of its
// own, and has in it everything the level knows of its obstacles: the type of
// what they put down (`Prop`), how they are laid and rolled, and where the
// ones that move are.
//
//   obstacles-things.ts   in her way: standing, running at her, flying, hung
//   obstacles-terrain.ts  the ground itself: gaps, ledges, roofs, water
//   obstacles-rides.ts    what carries her: rafts, carts, ropes, rails, pipes
//   obstacles-throws.ts   what throws her: barrels, springs, seesaws, vents
//   obstacles-magic.ts    doors, mushrooms, the wardrobe, the egg
//   obstacles-places.ts   what belongs to one backdrop only

import { THINGS } from './obstacles-things';
import { MAGIC, petNest } from './obstacles-magic';
import { PLACES } from './obstacles-places';
import { RIDES } from './obstacles-rides';
import { TERRAIN } from './obstacles-terrain';
import { THROWS } from './obstacles-throws';
import type { Feature } from './types';

type Name = 'pet-nest' | keyof typeof THINGS | keyof typeof TERRAIN | keyof typeof RIDES | keyof typeof THROWS | keyof typeof MAGIC | keyof typeof PLACES;

// Every obstacle, by the name `?wish=` and `npm run strip -- --feature` ask for
// it by. The bag is drawn from by position, so moving a name changes what every
// seed lays down: a new one goes at the end. One that is in a group and not in
// this list does not compile.
export const FEATURES: Record<string, Feature> = {
  // An outing with a hatchling goes over other obstacles of this list.
  'pet-nest': petNest(route => FEATURES[route]),
  wardrobe: MAGIC.wardrobe,
  gap: TERRAIN.gap,
  hop: THINGS.hop,
  vault: THINGS.vault,
  hurdles: THINGS.hurdles,
  stomp: THINGS.stomp,
  ledge: TERRAIN.ledge,
  wall: TERRAIN.wall,
  rooftops: TERRAIN.rooftops,
  islands: TERRAIN.islands,
  bridge: TERRAIN.bridge,
  cannon: THROWS.cannon,
  gantry: THINGS.gantry,
  raft: RIDES.raft,
  zip: RIDES.zip,
  minutes: THROWS.minutes,
  balloons: RIDES.balloons,
  swoop: THINGS.swoop,
  hung: THINGS.hung,
  tunnel: THINGS.tunnel,
  charge: THINGS.charge,
  flock: THINGS.flock,
  shaft: TERRAIN.shaft,
  swings: RIDES.swings,
  minecart: RIDES.minecart,
  pipe: RIDES.pipe,
  swim: TERRAIN.swim,
  boulder: TERRAIN.boulder,
  wrecking: THINGS.wrecking,
  seesaw: THROWS.seesaw,
  barrels: THROWS.barrels,
  grind: RIDES.grind,
  vents: THROWS.vents,
  drawbridge: TERRAIN.drawbridge,
  loop: RIDES.loop,
  shrink: MAGIC.shrink,
  huge: MAGIC.huge,
  portals: MAGIC.portals,
  crab: THROWS.crab,
  pogo: THROWS.pogo,
  chimneys: PLACES.chimneys,
  toadstools: PLACES.toadstools,
  timber: PLACES.timber,
  girder: PLACES.girder,
  neon: PLACES.neon,
  swans: PLACES.swans,
  hook: PLACES.hook,
  avalanche: PLACES.avalanche,
  skijump: PLACES.skijump,
  chairlift: PLACES.chairlift,
} satisfies Record<Name, Feature>;
export const FEATURE_NAMES = Object.keys(FEATURES);
