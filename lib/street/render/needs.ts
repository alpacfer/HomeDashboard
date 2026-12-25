// How far one can see in this air, and what a picture from somewhere needs of the town.
import { EDGE } from '@/lib/street/land';
import type { Air, Climate } from '@/lib/street/weather';
import type { Camera } from './lens';

// Keep detail immediately below a high camera above the fog layer.
export const hazeStart = (camera: Camera, { start, cloud }: Air) => start + Math.max(0, camera.height - 8) * cloud * 0.78;
// From here on there is nothing but haze.
export const hazeEnd = (camera: Camera, air: Air) => hazeStart(camera, air) + 31 / air.hazeRate;

// How far ahead the square is still drawn. On it that is all of it, whatever the haze: what
// is too far to see still hides a little of the sky. For a camera that leaves for the town
// it goes back to where the haze ends, over so many metres and house by house.
const WHOLE = 640, LEAVING = 200;
export const blockEnd = ({ x }: Camera, end: number) => (x >= EDGE ? Infinity : Math.max(end, WHOLE * (1 - (EDGE - x) / LEAVING)));

// Shadows end so far ahead: beyond that nobody asks for them (see `sunlight`). In the town
// they fade out before it, and they come in as a camera leaves the square, whose own map of
// them ends in the middle of its western gardens.
export const SHADE_FULL = 85, SHADE_END = 111;
// Whoever comes nearer to that than `SOON` metres has them made, before the first one is seen.
const NONE = -80, ALL = -110, SOON = 40;
export const shading = ({ x }: Camera) => (x >= NONE ? 0 : x <= ALL ? 1 : (NONE - x) / (NONE - ALL));
// The same for wet and white ground and for the pools of the lamps, and for the rain in the
// air round a camera.
const GROUND_END = 166.7, AIR_END = 24;
export const LAMPS_END = 166.7;

// So many metres ahead of a camera, each of these has to be there. Nought is not at all.
export type Needs = {
  far: number;
  // How far around it everything has to be there, for a camera that turns.
  around: number;
  sun: number;
  shelter: number;
  pools: number;
  // Whether it is drawn here, with the layers that only a camera near them sees. Whoever puts
  // people into a plate wants no more of the town than its shadows and its light.
  drawn: boolean;
};
// The haze is so far ahead, and in the corners of a picture that is this much farther away,
// for a lens that sees 0.83 to either side and 0.47 up and down for every metre ahead.
export const CORNERS = 1.4;
// `around` is nought for a picture that only takes what is in it, and Infinity for all that
// can be seen from there. The square always has all of it, wherever the next cut goes.
export function needsOf(camera: Camera, air: Air, { wet, cover, rain, snow }: Climate, falling: boolean, around: number, drawn = true): Needs {
  const far = hazeEnd(camera, air);
  return {
    far, around: around && camera.x > EDGE ? far * CORNERS : Math.min(around, far * CORNERS),
    sun: !air.night && air.sun > 0 && camera.x < NONE + SOON ? SHADE_END : 0,
    shelter: wet || cover ? Math.min(GROUND_END, far) : falling && (rain || snow) ? AIR_END : 0,
    pools: air.night ? LAMPS_END : 0,
    drawn,
  };
}
