// The ways into the four junctions, and which of them have a green light now. Whether to
// go is for each to judge: drivers in ./cars/pilot, riders in ./bikes/pilot.
import { CROSS, CUT, SIGNAL_OFFSET, WEST, junctions, northSignal, signal } from '@/lib/street/traffic';

// One way into a junction. `c` and `s` are its heading on the way in, and `outC`
// and `outS` on the way out. The middle of a car stops `stop` metres before the
// middle of the junction, and is clear of it, zebra included, `far` metres after.
export type Approach = {
  x: number; z: number; c: number; s: number; outC: number; outS: number;
  stop: number; far: number; deck: boolean; north: boolean; east: boolean; open: boolean;
  // Whether it is no junction, but where one comes out of a yard or a drive, and is let out.
  mouth?: boolean;
  // Whether it has a green light, or gets one in a moment: ./crossings.
  soon?: boolean;
};

const approach = (x: number, z: number, way: number, out: number, stop: number, far: number, deck: boolean, north: boolean): Approach => ({
  x, z, c: Math.cos(way), s: Math.sin(way), outC: Math.cos(out), outS: Math.sin(out),
  stop, far, deck, north, east: x > CUT.middle, open: true,
});
// Coming over the bridge there is no zebra before Lyngbyvej, and going onto it none
// behind it: so many metres are the lane beside the motorway and a bit.
const INNER = 8, ACROSS = 3;
// The ways into each of the four junctions: the service road, which is one way,
// and the bridge from either side. The zebra over the bridge is on the outside.
export const approaches = junctions.map(({ x, z, side, north, arms, walk, slope, stop, deckStop }) => {
  const road = (side * Math.PI) / 2, west = north ? 0 : WEST, east = north ? 0 : CROSS;
  const before = side > 0 ? west : east, after = east;
  const outside = walk * Math.hypot(1, slope) + 1.2, first = side > 0;
  return [
    approach(x, z, road, road, -stop, Math.abs(arms[first ? 1 : 0]) + 1.5, false, north),
    approach(x, z, before, after, first ? -deckStop : INNER, first ? ACROSS : outside, true, north),
    approach(x, z, after + Math.PI, before + Math.PI, first ? INNER : -deckStop, first ? outside : ACROSS, true, north),
  ];
});

// Look at the lights.
export function watch(time: number) {
  const t = time + SIGNAL_OFFSET;
  const road = signal(t, false).colour === 'green', deck = signal(t, true).colour === 'green';
  for (let i = 0; i < approaches.length; i++) for (let k = 0; k < 3; k++) {
    const way = approaches[i][k];
    way.open = way.north ? northSignal(t, way.east, way.deck) === 'green' : way.deck ? deck : road;
  }
}
