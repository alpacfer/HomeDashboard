// Where the camera goes: the live director, and a library of timed movements for
// the diagnostic tools. This is the way in, and the parts are in ./camera/:
//
//   director.ts    the live camera: which shot is on, and what comes after it
//   stories.ts     what goes on in the street, and which shots would suit it
//   rigs.ts        the shots that move, by family; the parts are in rigs/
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
export type { Stage } from './camera/stage';
