// The level: an endless side-scrolling world that is generated a section at a
// time and played by itself. Once a minute and a half it comes round to the
// same information -- three departure set pieces, six forecast hours and the
// week -- and everything between is drawn from a shuffled bag of obstacles,
// under scenery rolled afresh for every section, so no two loops look alike.
// The train is in the footer only.
//
// Nothing here simulates physics. Every piece the generator lays down comes
// with the move that clears it (a jump with its take-off and landing, a vault
// with a paw on the thing, a ledge to catch and climb, a stretch to slide or
// dash through, a thing to ride), so the run cannot fail: the character
// follows the script the generator wrote. Pure, and tested by
// running it for an hour (tests/level-world.test.mjs). See docs/LEVEL.md.
//
// This is the way in: whatever draws the level or asks it something imports it
// from here. The parts are in world/.
//
//   What it stands on
//     sizes.ts      the screen, the ground, her speed, a bus's measure
//     types.ts      ground, moves, props, an obstacle
//     numbers.ts    the seed's rolls, and small sums
//     state.ts      `Level`, and a new one
//     pieces.ts     what sections are laid out of: ground, jumps, vaults, coins
//   What is laid down, in the running order of sections.ts
//     bus.ts        the departures; boarding.ts on and off, roof.ts between
//     hours.ts      the forecast hours, by their weather
//     week.ts       the week's columns, and the ways across them
//     bag.ts        a stretch of obstacles, none like the last few
//     obstacles.ts  every obstacle, joined from the obstacles-*.ts beside it
//     events.ts     the rare things, the far sky, her habits, what she finds
//   What happens when it runs
//     step.ts       a step of the runner
//     path.ts       where her feet are along each kind of move
//     moving.ts     where the bus, the things on it and the hatchling are
//     wishes.ts     ?wish= and ?at=

export {
  BASE, BUS_WIDTH, CAMERA_X, CYCLE_SECONDS, FOOTER_TOP, HUD_HEIGHT, LEVEL_HEIGHT, LEVEL_WIDTH, MAX_CYCLE_SECONDS, REDUCED_STEP_SECONDS, REMEMBER,
  STEP_SECONDS, WATER_TOP,
} from './world/sizes';
export type { BusProp, Coin, Ground, GroundSkin, Hold, Jump, Pose, Prop, Puff, Thing, ThingClass, Zone } from './world/types';
export { createLevel, type Level } from './world/state';
export {
  DUCK_CLEAR, GRAB, HANG, HANG_SECONDS, NOTHING, PAINTS, ROOF_TINTS, SPRING_HEIGHT, surfaceAt, TINTS, VAULT_PACE, VAULT_PLANT,
} from './world/pieces';

export { AHEAD, THEMES } from './world/sections';
export { busHeight, busRows, LATE_DRIVE_IN, LATE_WAIT } from './world/bus';
export { BEAM_CARRY, BEAM_TRAVEL, ENTRIES, EXITS, RAMP_LENGTH, rampY, truckX, ZIP_MAST } from './world/boarding';
export { BUS_FRONT_WHEEL, BUS_REAR_WHEEL, HATCH_AT, hatchPop, MOMENTS, RACK } from './world/roof';
export { BOAT_WIDTH, CART_TALL, HOT, HOURS, SNOWBALL_KICK } from './world/hours';
export { COLUMN_WIDTH, CROSSINGS, GLIDE_DROP, GLIDE_UP, PARASOL_TALL, SERPENT_EDGE, TALLER, WEEK_SINK, weekSink } from './world/week';
export { lookOf } from './world/bag';
export { FEATURES } from './world/obstacles';
export { LIVERY_NONE, WRECK_BALL, wreckAngle } from './world/obstacles-things';
export { BOULDER_RADIUS, boulderX, boulderY } from './world/obstacles-terrain';
export { CART_FLOOR, CART_WIDTH_MINE, cartX, pipeLift } from './world/obstacles-rides';
export { CRAB_TALL, crabX, seesawHeight } from './world/obstacles-throws';
export { doorProgress, PET_FOLLOW_MIN, WARDROBE_SECONDS } from './world/obstacles-magic';
export { AVALANCHE_TALL, avalancheFront, girderX, hookX, TREE_LOOKS } from './world/obstacles-places';
export {
  asleepAt, cubDistance, eventAge, eventNow, EVENTS, GEAR, GHOST_BUS, GHOST_LOOKS, HABIT_SECONDS, HABITS, habitsFor, onTheHour, rushHour, SLEIGH, trailY,
  VISITOR_SECONDS, VISITORS, WITCH, type Gear, type Habit, type Visitor,
} from './world/events';

export { COIN_FADE, loopSeconds, PUFF_SECONDS, ROLL_DROP, ROLL_SECONDS, stepLevel } from './world/step';
export { busLag, busX, DRONE_LOWER, petPosition, RIDE_AT, riddenX, slidOf, thingLift, thingX } from './world/moving';
export { levelHold, levelWish, WISHES } from './world/wishes';
