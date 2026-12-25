// The traffic lights of the two crossings in the town, for the drivers and for those who walk
// along beside them (lib/street/traffic/lights.ts). They are actors like those of the square, since their lamps change and a car may
// run into one.
import type { Cast } from '@/lib/street/physics';
import { townGreenMan, townPosts, townSignal } from '@/lib/street/traffic/lights';
import { lamps } from '../furniture';

// `t` is the clock that all the lights go by, as for those of the square.
export function townLights(cast: Cast, t: number) {
  for (let i = 0; i < townPosts.length; i++) {
    const { key, crossing, road, x, z, angle } = townPosts[i], post = cast.place(), colour = townSignal(crossing, road, t);
    post.mesh = lamps[colour === 'red' ? 3 : colour === 'amber' ? 2 : townGreenMan(crossing, road, t) ? 1 : 0];
    post.kind = 'pole';
    post.key = key;
    post.length = post.width = 0.18;
    post.x = x;
    post.z = z;
    post.angle = angle;
  }
}
