// Where the camera goes: the live director, and a library of timed movements for
// the diagnostic tools. This is the way in, and the parts are in ./camera/:
//
//   director.ts    the live camera: which shot is on, and what comes after it
//   stories.ts     what goes on in the street, and which shots would suit it
//   life.ts        ordinary life, on the square and in the town: who drives by, parks, comes home
//   chats.ts      two who stand and talk
//   abroad.ts      whose trip through the town is told from door to door, and the trains
//   trips.ts       the shots there are for each part of such a trip; outing.ts has those for a bus
//   shown.ts       what has been on lately, and counts against whatever is like it
//   rigs.ts        the shots that move, by family; the parts are in rigs/
//   angles.ts      the angles that a long take goes through, and how it gets from one to another
//   focus.ts       whom a long take is with, while they change from their feet to a car
//   flights.ts     long ways through the air, over the roads or up out of a garden; ways.ts has the roads
//   posts.ts       the lamps, roofs, doorsteps and parked cars that somebody comes past
//   viewpoints.ts  the shots that stand still
//   stage.ts       what a shot is told, whom it follows, and how it is held
//   clearance.ts   the walls and roofs that a camera must not run into
//   town.ts        the same past the edge of the square
//   framing.ts     what a picture is, and the two shots that follow an event
//   moves.ts       views on a road user, after one, and drifting across a scene
//   timed.ts       the timed library: the same second gives the same shot
//   cockpit.ts     the wheel, the handlebars and what else is drawn over a shot
export { StreetDirector, type Cue } from './camera/director';
export { Clearance } from './camera/clearance';
export { streetCamera } from './camera/timed';
export { cameraDetails, overlayMoves } from './camera/cockpit';
export { hash, impactCamera, platformCamera, type Framing } from './camera/framing';
export type { Chat, Stage } from './camera/stage';
