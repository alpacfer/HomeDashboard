// The street's physics: everyone wants to be where their journey says, and is
// where the others left room. This is the way in, and the parts are in
// ./physics/, in the order a step runs them:
//
//   body.ts     what a body is, and the record kept of each
//   cast.ts     the actors of a frame, and the pool they come from
//   state.ts    that record: how it starts, its new frame, and what is shown
//   sweep.ts    who is near whom
//   notice.ts   what one road user sees of another
//   junctions.ts  who has to wait at a stop line
//   react.ts    what cargo and parked cars do about it, and who goes on to
//   walk.ts     what people on foot do about it
//   ride.ts     what riders do about it
//   cars/       the drivers of cars, buses and rescue vehicles, who go by no timetable:
//     ways.ts, network.ts, yards.ts   the roads, and the ways through them
//     fleet.ts, journeys.ts, buses.ts, visits.ts, duty.ts   who comes, and where to
//     driver.ts                       one driver: their character, and all they know
//     sight.ts, passage.ts            what they see, and where there is a way round it
//     gap.ts, lanes.ts, pilot.ts      what they make of it
//     motion.ts, kerbs.ts             what the car does when they do that, and at a kerb
//   contact.ts  what happens to those that touch
//   solver.ts   StreetPhysics, which runs all of these in order
//
// What happens to the street as a whole, such as an outage, is ./events.ts.
export type { Body, Impact, ObjectState } from './physics/body';
export { Cast, blank, castOf, copyActor, createActor, createBody, createRide } from './physics/cast';
export { StreetPhysics } from './physics/solver';
export { breakDown, comeBack, show } from './physics/cars/fleet';
export { rejoin } from './physics/cars/journeys';
export { chance, type Driver } from './physics/cars/driver';
