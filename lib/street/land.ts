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

// The same for a loop over every pixel, where a call would make an object of each
// answer. The loop writes the sum out:
//   const [climb, fall, top, crease, none] = slope(land);
//   climb * (z < top ? z : top) + (x < crease ? fall * (x - crease) : none)
// They come out of an array of fractions so that none is a whole number to the
// compiler, `none` least of all: a choice between a fraction and a plain 0 is an
// object too, and at night that was half a megabyte a frame.
const SLOPE = Float64Array.of(CLIMB, FALL, TOP, CREASE, 0), LEVEL = Float64Array.of(0, 0, TOP, CREASE, 0);
export const slope = (land: Land) => land === flat ? LEVEL : SLOPE;
