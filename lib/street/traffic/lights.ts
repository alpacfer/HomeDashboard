// The traffic lights of the two crossings on the way to the Lidl. Both have three arms, two
// of which run on into each other, and one that comes in from the side: Ellegårdsvej in
// front of the station, and the bridge in front of the Lidl. So there are two phases.
// While the road that runs on has green one can walk over the side road, and while that
// has green over both of the others. Whoever turns meets people there, and gives way to
// them.
//
// Everybody reads the same clock, `t` being seconds with SIGNAL_OFFSET added, as for the
// lights of the square in ../traffic.
import { arms, armHalf, onArm, TRACK, ZEBRA, ZEBRA_WIDTH, type CrossingName, type RoadName } from '@/lib/street/town';

const ROUND = 60;
// When the round of each begins. In front of the Lidl it is as much later as it takes to
// get over the bridge from Ellegårdsvej.
const later: Record<CrossingName, number> = { station: 0, lidl: 15 };
const sideRoad: Record<CrossingName, RoadName> = { station: 'avenue', lidl: 'bridge' };
// From when to when it is green, and the end of amber.
const MAIN = [0, 26, 29] as const, SIDE = [32, 53, 56] as const;
// When people are let go, over the side road and over the main one: together with the cars
// beside them. The last to go are over before the cars across get theirs.
const OVER_SIDE = [0, 16] as const, OVER_MAIN = [32, 44] as const;

const phase = (crossing: CrossingName, t: number) => {
  const at = (t - later[crossing]) / ROUND;
  return (at - Math.floor(at)) * ROUND;
};

export type Colour = 'green' | 'amber' | 'red';
// What somebody sees who comes to a crossing along `road`.
export function townSignal(crossing: CrossingName, road: RoadName, t: number): Colour {
  const [from, to, out] = road === sideRoad[crossing] ? SIDE : MAIN, at = phase(crossing, t);
  return at < from || at >= out ? 'red' : at < to ? 'green' : 'amber';
}
// For how many seconds yet somebody may set out over `road` on foot, or less than 0 while
// the red man is lit.
export function townWalk(crossing: CrossingName, road: RoadName, t: number) {
  const [from, to] = road === sideRoad[crossing] ? OVER_SIDE : OVER_MAIN, at = phase(crossing, t);
  return at < from ? -1 : to - at;
}
// Whether the green man is lit for those who walk the way the cars on `road` go.
export const townGreenMan = (crossing: CrossingName, road: RoadName, t: number) => {
  const [from, to] = road === sideRoad[crossing] ? OVER_MAIN : OVER_SIDE, at = phase(crossing, t);
  return at >= from && at < to;
};
// How long one has to set out, from the first moment of green.
export const townWindow = (crossing: CrossingName, road: RoadName) => {
  const [from, to] = road === sideRoad[crossing] ? OVER_SIDE : OVER_MAIN;
  return to - from;
};

// The posts: at every arm one where the drivers stop, and one across the road from it. They
// are behind the cycle track, and clear of the stripes. The lamps look at whoever comes
// along the arm.
const BACK = TRACK + 0.32, BEFORE = ZEBRA + ZEBRA_WIDTH / 2 + 0.35;
type Post = { key: string; crossing: CrossingName; road: RoadName; x: number; z: number; angle: number };
export const townPosts: readonly Post[] = (Object.keys(arms) as CrossingName[]).flatMap((crossing) => arms[crossing].flatMap((arm) =>
  [-1, 1].map((side) => {
    const { x, z } = onArm(arm, BEFORE, side * (armHalf(arm, BEFORE) + BACK));
    return { key: 'signal:' + crossing + ':' + arm.road.name + ':' + side, crossing, road: arm.road.name, x, z, angle: arm.heading - Math.PI / 2 };
  })));
