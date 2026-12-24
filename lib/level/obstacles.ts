// The level's obstacles, drawn. Pure: they paint into a frame. Where a thing
// moves, where it is comes from lib/level/world.ts, so a test can ask the same
// question.
//
// This file is the way in, and the drawing is in lib/level/draw/, by what an
// obstacle does with her:
//
//   obstacles-under      she ducks and dashes under it: beams, tunnels
//   obstacles-through    she goes through it: a shaft, a pipe, a mouse's door, portals
//   obstacles-thrown     it throws her: springs, cannons, a seesaw, steam, a pogo stick
//   obstacles-ridden     she rides it or runs along it: a mine cart, a rail, a loop
//   obstacles-water      it takes her over the water: ropes, a drawbridge, swans
//   obstacles-cranes     it hangs from a crane: a wrecking ball, a girder, a hook
//   obstacles-hazards    it is in her way or after her: spikes, a crab, an avalanche
//   obstacles            all of them, joined
//
// Each is drawn once behind her and, for the few she goes into or behind (a
// pipe, a mine cart, a hole in a wall), once more in front of her. What they
// are painted in and built of is in paints.ts.

export { FRONT_KINDS, OBSTACLE_KINDS } from './draw/obstacles';
export { TREES } from './draw/obstacles-water';
export { MATERIALS, PAINT } from './draw/paints';
