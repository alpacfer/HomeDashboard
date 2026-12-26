// The street's geometry: everything that stands or moves there, built from
// textured faces. This file is the way in, and the parts are in model/:
//
//   neighbourhood   where everything stands, and the order it is drawn in
//   corner          the block with the balconies, and Lulu Market
//   opposite        the block across Ellegårdsvej, and Røverkøb
//   pizzeria        Izzi Pizza, its customers and its delivery bicycle
//   fuel            the two fuel stations and their hoses
//   surroundings    the houses further out, the school, the flats and the gym
//   building        what buildings are made of: windows, doors, balconies, roofs
//   roads           the ground, the roads and the two bridges
//   markings        crossings, stop bars and cycle tracks
//   kerbs           what is paved, a kerb higher than the road, and the stones along it
//   ground          how high the ground is where something stands
//   furniture       shelters, street lamps, traffic lights
//   signs           road signs, what they hang on, and the islands in the road
//   people          people, what they wear, do and carry
//   bicycles        bicycles and their riders
//   gull            a gull in flight, for the camera that goes with it
//   cars            the shape of a car; its parts are in cars/
//   trucks          lorries, the ambulance with a box, and the recovery trucks
//   buses           the buses, old and new
//   vehicles        every vehicle ready to place, and a car on its wheels
//   rescue          flashing lights, the rope, and a car on its way up to the bed
//   emergency       the crews who come after a collision or a breakdown
//   frame           what moves in one frame, and the physics applied to it
//
//   materials       colours, textures and sign lettering
//   shapes          shapes shared by the rest: a limb, a tree
//   actor           the type of a thing in a frame, and of an obstacle
//   parts           what a car or a bicycle is put together from
//
// Where things are and when they move is decided outside, in plan.ts, traffic.ts,
// agents.ts, drives.ts, pizza.ts and services.ts. The parts import from each
// other and never from this file.

export { neighbourhood } from './model/neighbourhood';
export { blinksOf, interact, populationOf, railwayOf, traffic, watched } from './model/frame';
export { responders } from './model/emergency';
export { gullOf, type Flight } from './model/gull';
export type { Actor } from './model/actor';
export { PLACES, ride, type Place as RidePlace, type Ride } from './model/trains';
export { mastsOf } from './model/town/railway';
