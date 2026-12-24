// Where the street is seen from. The parts are in lib/street/camera/:
//
//   framing.ts    what a shot is, how one is chosen, impacts and stops
//   director.ts   the live camera: its viewpoints, and when it cuts
//   timed.ts      the timed library the diagnostic tools play
//   moves.ts      the moving views that library is made of
//   cockpit.ts    the wheel, the handlebars and the CAM frame drawn on top

export { impactCamera, platformCamera } from './camera/framing';
export { StreetDirector } from './camera/director';
export { streetCamera } from './camera/timed';
export { barSway, cameraDetails } from './camera/cockpit';
