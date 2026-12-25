// What is still sampled from the clock and the seed: who is in the street in its very
// first moment, and the motorway below. From then on everybody goes where they like
// (./physics.ts). This is the way in, and the parts are in ./agents/:
//
//   temper.ts    the luck of a trip, and the four tempers of a driver
//   stream.ts    where the cars of the first moment are, and which way they are going
//   walkers.ts   how long those who turn leave a crossing to the people on it
//   motorway.ts  the motorway below
export { follow } from './agents/temper';
export { branch, stream } from './agents/stream';
export { motorway } from './agents/motorway';
