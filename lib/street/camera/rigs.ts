// All the ways there are of filming the street with a camera that moves. Each is a
// function that sets one up for a take and returns a `Rig`: see ./stage. To add one,
// write it in the part it belongs to and offer it in ./stories.
//
//   rigs/behind.ts   chase, lead, stroll, portrait: with somebody, from outside
//   rigs/inside.ts   dash, bars, eyes, seat: what they see themselves
//   rigs/above.ts    overhead, helicopter, swoop, soar
//   rigs/flight.ts   gull, lowpass, flake: with nobody but the wind
//   rigs/low.ts      fender, roof, trackside
//   rigs/tripod.ts   incident, jump, stop, sweep, drift: one place, whoever is there
export { chase, lead, portrait, stroll } from './rigs/behind';
export { bars, dash, eyes, seat } from './rigs/inside';
export { between, helicopter, overhead, soar, swoop } from './rigs/above';
export { flake, flapping, gull, lowpass } from './rigs/flight';
export { fender, roof, trackside } from './rigs/low';
export { drift, incident, jump, stop, sweep } from './rigs/tripod';
