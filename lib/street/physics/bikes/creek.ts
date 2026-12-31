// The way for bicycles along the creek (lib/street/town/creek.ts), as those from the square
// ride it: off the track of Ellegårdsvej to the right and north past the allotments, and from
// the south up to Ellegårdsvej and to the right again, home. Both turns are to the right, so
// nobody has to get over the road.
import { along, halfAt, roads, TRACK } from '@/lib/street/town';
import { HALF, paths } from '@/lib/street/town/creek';
import type { Pose } from '@/lib/street/traffic';
import type { Draft } from '../cars/network';
import { corner, type At } from './corner';

const { avenue } = roads, spot: Pose = { x: 0, z: 0, angle: 0 };
// On the right half of it, for there are others who come the other way, and people.
const RIGHT = HALF.bike / 2 - 0.15, BEND = 3.2, SOFT = 5;
type Leg = { at: At; to: number };
// A line with its corners taken off: each place is the middle of what lies around it.
function smooth(line: readonly (readonly [x: number, z: number])[]): Leg {
  const gone = [0];
  for (let i = 1; i < line.length; i++) gone.push(gone[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  const last = line.length - 1, sharp = (d: number, k: 0 | 1) => {
    let i = 1;
    while (i < last && gone[i] < d) i++;
    return line[i - 1][k] + ((line[i][k] - line[i - 1][k]) * (d - gone[i - 1])) / (gone[i] - gone[i - 1]);
  };
  const soft = (d: number, k: 0 | 1) => {
    let sum = 0, all = 0;
    for (let u = -SOFT; u <= SOFT; u++) {
      const share = 1 - Math.abs(u) / (SOFT + 1);
      sum += share * sharp(d + u, k);
      all += share;
    }
    return sum / all;
  };
  return {
    to: gone[last],
    at: (d, out) => {
      const x = soft(d, 0), z = soft(d, 1), angle = Math.atan2(soft(d + 0.5, 1) - soft(d - 0.5, 1), soft(d + 0.5, 0) - soft(d - 0.5, 0));
      out.x = x - RIGHT * Math.sin(angle);
      out.z = z + RIGHT * Math.cos(angle);
      out.angle = angle;
      return out;
    },
  };
}
const north = smooth([...paths.bikeNorth.line].reverse()), south = smooth([...paths.bikeSouth.line].reverse());
// The track of Ellegårdsvej, away from the square and back to it.
const track = (dir: 1 | -1): Leg => ({
  to: avenue.length,
  at: (d, out) => {
    const at = dir > 0 ? d : avenue.length - d, p = along(avenue, at, dir * (halfAt(avenue, at) + TRACK / 2));
    out.x = p.x;
    out.z = p.z;
    out.angle = dir > 0 ? p.angle : p.angle + Math.PI;
    return out;
  },
});
// From the beginning of one leg round into the next, and to the end of that.
function turn(draft: Draft, a: Leg, near: number, b: Leg, by: number, step: number, limit: number, wide: number) {
  const { on, off, angle, turn: turned } = corner(a.at, near, b.at, by);
  const lay = (leg: Leg, from: number, to: number) => {
    for (let d = from; ; d = Math.min(to, d + step)) {
      const p = leg.at(d, spot);
      draft.add(p.x, p.z, limit, wide, wide, 0);
      if (d >= to) break;
    }
  };
  lay(a, 0, on - BEND);
  draft.bend(angle, turned, BEND, limit);
  lay(b, off + BEND, b.to);
}
const OUT = 140.6, BACK = 142.5;
export const toCreek = (draft: Draft, step: number, limit: number, wide: number) => turn(draft, track(1), OUT, north, 2, step, limit, wide);
export const fromCreek = (draft: Draft, step: number, limit: number, wide: number) => turn(draft, south, south.to - 2, track(-1), avenue.length - BACK, step, limit, wide);
