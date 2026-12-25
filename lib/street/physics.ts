// The street's physics: everyone wants to be where their journey says, and is
// where the others left room. This is the way in, and the parts are in
// ./physics/, in the order a step runs them:
//
//   body.ts     what a body is, and the record kept of each
//   cast.ts     the actors of a frame, and the pool they come from
//   watch.ts    who is in the picture, and of the others whose turn it is
//   state.ts    that record: how it starts, its new frame, and what is shown
//   sweep.ts    who is near whom
//   notice.ts   what one road user sees of another
//   junctions.ts  who has to wait at a stop line
//   react.ts    what parked cars do about it, and who goes on to
//   walk.ts     what people on foot do about it
//   bikes/      those who ride, who go by no timetable either:
//     tracks.ts, parking.ts           where they ride, and where they can leave it
//     riders.ts, rider.ts             everybody, and one of them
//     sight.ts, pilot.ts              what they see, and what they make of it
//     motion.ts                       what the bicycle does when they do that
//     rails.ts                        and what it does where nobody sees it
//     errand.ts, pathfinder.ts        off the track to a place for it, and back
//     cycles.ts, rides.ts, mouths.ts  those with a bicycle of their own, to the Lidl and home
//   cars/       the drivers of cars, buses and rescue vehicles, who go by no timetable:
//     ways.ts, network.ts             the roads, and the ways through them
//     yards.ts, planner.ts            the places to stop, and how to find a way in and out
//     fleet.ts, journeys.ts, buses.ts, visits.ts, duty.ts   who comes, and where to
//     trips.ts, routes.ts, commuters.ts  those with a car of their own, and the ways to and fro
//     parking.ts, ground.ts, lot.ts   where somebody likes to leave it, on what is there now
//     manoeuvre.ts, arcs.ts, chain.ts the way in and out of there, forwards and in reverse
//     manners.ts                      whom they let by first, on a pavement or a car park
//     driver.ts                       one driver: their character, and all they know
//     sight.ts, passage.ts            what they see, and where there is a way round it
//     gap.ts, lanes.ts, pilot.ts      what they make of it
//     motion.ts, kerbs.ts             what the car does when they do that, and at a kerb
//     rails.ts                        and what it does where nobody sees it
//   contact.ts  what happens to those that touch
//   solver.ts   StreetPhysics, which runs all of these in order
//
// Three in four of those on the move are never in the picture. Whoever has said with `look`
// where the camera is pays in full only for those it can see. The others take turns: on
// every fourth or eighth frame each of them looks, thinks and moves for the whole time since
// the last one, and in between they go on as fast as they went. They pull and brake with the
// same pedals and wait for the same people, but run along their way on rails, without a wheel,
// tyres or springs, and nobody passes through anybody. So everything goes on out there, and
// whoever comes near the picture is back to all of the physics before they are in it, with no
// jump in place, speed or heading. A street that is told of no camera has everybody in the
// picture.
//
// What happens to the street as a whole, such as an outage, is ./events.ts.
export type { Body, Impact, ObjectState } from './physics/body';
export { Cast, blank, castOf, copyActor, createActor, createBody, createRide } from './physics/cast';
export { StreetPhysics } from './physics/solver';
export type { View } from './physics/watch';
export { breakDown, comeBack, show } from './physics/cars/fleet';
export { rejoin } from './physics/cars/journeys';
export { chance, type Driver } from './physics/cars/driver';
export { CAR, createVisit, reachOf, takeCarBack, type Visit } from './physics/cars/visits';
export { bays, type Bay } from './physics/cars/yards';
export { ON, type Cyclist } from './physics/bikes/rider';
export { Riders } from './physics/bikes/riders';
export { spots, type Spot } from './physics/bikes/parking';
export { ahead, sendTo, takeBack } from './physics/bikes/errand';
export { westwards } from './physics/bikes/cycles';
