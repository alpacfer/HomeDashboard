// The journeys of everybody passing through, sampled from the clock: where each
// would be if nothing were in the way. This is the way in, and the parts are in
// ./agents/:
//
//   temper.ts    the luck of a trip, and the four tempers of a driver
//   stream.ts    cars and bicycles through the junctions, and the right turn
//   walkers.ts   people at the crossings and at the shop doors
//   motorway.ts  the motorway below
//
// The physics then lets them get in each other's way: ./physics.ts.
export { follow } from './agents/temper';
export { branch, stream } from './agents/stream';
export { shopper, walkersAt } from './agents/walkers';
export { motorway } from './agents/motorway';
