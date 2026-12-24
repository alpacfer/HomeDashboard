// The lie of the land. The square is on a slope: Lyngbyvej climbs towards
// Copenhagen, and west of the corner block the ground falls away towards the
// lake. Two flat planes with one crease between them follow a laser scan of the
// place to about 10 cm on the service roads and 40 cm in the side streets
// (© Mapterhorn, terrain of Denmark).
//
// Everything that moves is worked out as if the street were level. This is added
// when something is drawn: by the block as it is built (see `Model` in ./render),
// by the renderer for what stands on it, and by the camera.

export type Land = (x: number, z: number) => number;
export const flat: Land = () => 0;

export const CREASE = -9;
// South of here the climb is over.
export const TOP = 205;
export const CLIMB = 0.0186, FALL = 0.033;

// Metres above the ground at the crossing.
export const land: Land = (x, z) => CLIMB * (z < TOP ? z : TOP) + (x < CREASE ? FALL * (x - CREASE) : 0);
