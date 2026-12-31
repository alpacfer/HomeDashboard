// Where one can walk: the pavements, crossings, squares and paths, as a net of
// straight pieces. People find their way over it by themselves (`Router`), and
// keep out of each other's way on it (./steer). tests/street-people-paths.test.mjs
// lays every piece over the block and fails if one runs into something. Out in the town it
// goes on with the net of ./town/net.
import { EAST, NORTH, junctions, roadPose } from '@/lib/street/traffic';
import { townNode, townNodes, townPieces, type TownLights } from './town/net';

// How a piece is crossed: at any time, on the green man, whenever the road is free,
// or whenever no bicycle comes.
export type Way = 'walk' | 'zebra' | 'road' | 'track';
type Place = readonly [x: number, z: number];

const south = (along: number, off: number): Place => {
  const p = roadPose(along, off);
  return [p.x, p.z];
};
const far = (along: number, off: number): Place => {
  const p = roadPose(along, off, true);
  return [p.x, p.z];
};

// Everywhere two pieces meet. Along Lyngbyvej on the side of the corner block they
// are called w, on the other side e, from north to south.
const places = {
  w0: [-8.5, -196], w1: [-8.5, -125], w2: [-8.6, -108.2], w3: [-9, -103], w4: [-9, -90], w5: [-8.3, -84.4], wt: [-8.2, -81.9],
  w6: [-8.8, -74], w7: [-8.6, -64.2], w8: [-8.1, -55.2], w9: [-8.1, -50.4], w10: [-8.2, -46.2], w11: [-8.4, -36],
  w12: [-8.5, -26.5], w13: [-9.6, -21.8], w14: [-8.2, -18.4], w15: [-7.9, 7.2], w16: [-7.85, 11.6], w17: [-7.85, 20.4],
  w18: [-8.8, 25], w19: [-8.5, 42], w20: [-8.7, 51.4], w21: [-10.7, 58.6], w22: [-10.7, 74.6], w23: [-8.7, 82.5],
  w24: [-8.35, 91.4], w25: [-8.35, 97], w26: [-8.4, 111], w27: [-8.4, 124], w28: [-8.4, 196],

  e0: [47.6, -196], e1: [47.6, -125], e2: [47.6, -109.2], e3: [47.6, -103], e4: [47.6, -90.2], e5: [47.5, -86.3],
  e6: [47.4, -62], e7: [48, -33], e8: [49.9, -22], e9: [49.75, -12], e10: [49.75, -4.6], e11: [48.2, 7],
  e12: [47.8, 11.8], e13: [47.9, 47.8], e14: [47.8, 62], e15: [47.8, 125], e16: [47.8, 196],

  // Kongelysvej, both sides, and the bridge of the north with its four corners.
  k0: far(-204, -5.35), k1: far(-65, -5.35), kh: [-52.4, -101.2], k2: [-44, -100.4], kg: [-18.3, -101], kp: [-14.7, -102], k3: [-12.8, -101.6], k4: [-12.8, -89.6], kq: [-14.6, -88.6], k5: [-28.4, -88.95],
  kd: [-11.9, -108.9], ke: [-12.1, -119.6],
  // The yard behind the gym: in over the setts, along its cars, and round to Lyngbyvej.
  y0: [-55.9, -103.1], y1: [-55.6, -110], y2: [-55.4, -122], y3: [-50.2, -131.6], y4: [-38, -128.8], y5: [-20, -127], y7: [-14.9, -124.95], y6: [-9.6, -121.2],
  k6: [-33.3, -88.95], kr: [-42, -88.95], ks: far(-48, 5.05), k7: far(-54, 5.2), kt: far(-62, 5.2), k8: far(-198, 5.4),
  n0: [2.5, -108.2], n1: [2.6, -102.9], n2: [36, -102.9], n3: [36, -109.2], n4: [2.5, -84.4], n5: [2.45, -90.2],
  n6: [36, -90.2], n7: [36, -86.3],
  g0: [49.5, -103], g1: [49.5, -90.6], gp: [51.4, -104.5], gq: [51.4, -88.9], gr: [55.5, -90.6], g2: [106, -103], g3: [97, -90.7], gs: [111.8, -104.2], gt: [118, -108.6], gu: [105.5, -88.6], gv: [116.8, -92.5], gw: [126.5, -98.9], g4: far(196, -6.4), g5: far(196, 6.4),

  // The bridge of the square and its corners.
  c0: [2.5, -13.2], c1: [2.5, -10], c2: south(36, -9.7), c3: [35.7, 4.8], c4: [2.5, 16.6], c5: [2.5, 13],
  c6: south(48.5, 9.7), c7: [35.7, 41.2],
  // The middle of the bridge, over the motorway.
  m0: south(23, -9.75), m1: south(23, 9.75),

  // Ellegårdsvej on the side of the shops, and across it.
  a0: [-12.4, -16.1], ap: [-13, -19], a1: [-17.6, -20.8], a2: [-24.6, -23.6], a3: [-33, -26.9], a4: [-43.4, -30.9], a5: [-50.2, -33.2],
  b0: [-12.4, 5.3], b1: [-20, 1.6], b2: [-27.6, -2], b3: south(-46, 10.1), b4: south(-72, 9.95), b5: south(-120, 9.95),

  // The square in front of Røverkøb: between the beds.
  r0: [-12.1, 11.5], r1: [-12.1, 19], r2: [-12.6, 26], r3: [-19.4, 26.4], r4: [-21, 21.6], r5: [-22.2, 13], r6: [-23, 5.4],

  // Behind the corner block: the path along the wall.
  p0: [-19.2, -64.2], p1: [-34.8, -64.2],
  // Through the gaps in the wall to the car park, along the tails of the cars, and between
  // two of them to the lane.
  q0: [-19.3, -67.95], q1: [-33.7, -67.9], q2: [-21.2, -68.02], q3: [-31.4, -67.95], q4: [-41.6, -67.45],
  q5: [-32.7, -74], qa: [-32.7, -67.7], q6: [-41.2, -78.3], q8: [-18.67, -74], q9: [-16.2, -75.5],

  // The two bus stops in Lyngbyvej, on their islands.
  s0: [-5.9, 58.6], s1: [-5.45, 66.4], s2: [-5.9, 74.6], t0: [46.3, -12],

  // The pizzeria, and Baldrianvej.
  z0: [-8.35, 93.9], z1: [-9.75, 93.9], z2: [-10.4, 84.6], z3: [-15.4, 83.1], z4: [-20.6, 83], z5: [-22, 79.7], z6: [-25.9, 72.5], z7: [-26.4, 65.4], d0: [-24, 42.6], d1: [-41.6, 41.2], d2: [-110, 19.6], d3: [-196, -8],

  // Kildegårdsvej: its two sides, and the forecourts of the two stations.
  h0: [52.7, 20.2], h4: [54.2, 22.4], h5: south(66, -10.35), h1: south(104, -10.35), h2: south(150, -10.35), h3: south(196, -10.35),
  j0: [52.7, 43.4], j4: [54, 45.4], j5: south(66, 10.35), j1: south(84, 10.35), j2: south(150, 10.35), j6: south(117, 10.35), j7: south(95, 10.35), j3: south(196, 10.35),
  f0: [53.6, -4.8], f1: [63, -4.8], f2: [53.6, 10], f3: [60.2, 57], f4: [61.4, 71.4],
  // Past the noses of the cars at Circle K, and behind the tails of those at Shell.
  f5: [57.25, -4.84], f6: [61.53, -2.26], f7: [70.45, 3.09], f8: [74.57, 5.56], f9: [69.58, 59.36], g6: [67.06, 63.56], g7: [64.53, 67.76],
} satisfies Record<string, Place>;
export type Name = keyof typeof places;
export const names = Object.keys(places) as Name[];
export const nodes = names.map((name) => ({ x: places[name][0] as number, z: places[name][1] as number }));
export const nodeOf = (name: Name) => names.indexOf(name);
// Those of the town come after them, as they are called there.
export const townNodeOf = (name: string) => names.length + townNode(name);
nodes.push(...townNodes);

// Which light a zebra goes by: the junction, and the arm of it that is crossed.
export type Lights = { side: 1 | -1; north: boolean; arm: -1 | 0 | 1 };
export type Link = { from: number; to: number; length: number; way: Way; room: number; lights?: Lights | TownLights };
export const links: Link[] = [];
// How far to the side of the middle one can walk, unless something else is said.
const ROOM = 0.45;
function lay(way: Way, room: number, chain: string, lights?: Lights) {
  const stops = chain.split(' ') as Name[];
  for (let i = 1; i < stops.length; i++) {
    const from = nodeOf(stops[i - 1]), to = nodeOf(stops[i]);
    if (from < 0 || to < 0) throw new Error('No such place: ' + chain);
    const a = nodes[from], b = nodes[to];
    links.push({ from, to, length: Math.hypot(b.x - a.x, b.z - a.z), way, room, lights });
  }
}
lay('walk', 0.35, 'w0 w1');
lay('walk', ROOM, 'w1 w2 w3');
lay('walk', 0.4, 'w4 w5 wt w6');
lay('walk', ROOM, 'w6 w7');
lay('walk', 0.3, 'w7 w8 w9 w10 w11 w12 w13');
lay('walk', ROOM, 'w13 w14');
lay('walk', 0.25, 'w15 w16 w17');
lay('walk', 0.2, 'w17 w18');
lay('walk', 0.4, 'w18 w19');
lay('road', ROOM, 'w19 w20');
lay('walk', ROOM, 'w20 w21 w22 w23 w24 z0 w25 w26');
lay('road', ROOM, 'w26 w27');
lay('walk', ROOM, 'w27 w28');
lay('walk', ROOM, 'e0 e1 e2 e3');
lay('walk', 0.3, 'e4 e5 e6');
lay('walk', ROOM, 'e6 e7 e8 e9');
lay('walk', 0.1, 'e9 e10');
lay('walk', ROOM, 'e10 e11 e12 h0');
// Round the posts of the traffic lights.
lay('walk', 0.25, 'h0 h4 h5 h1 h2 h3');
lay('walk', 0.25, 'j3 j2 j6 j7 j1 j5 j4 j0');
lay('walk', ROOM, 'j0 e13 e14 e15 e16');
lay('walk', 0.2, 'k0 k1 kh k2 kg kp k3');
lay('walk', 0.35, 'k3 w3');
lay('walk', 0.6, 'w2 kd ke y6');
lay('walk', 0.25, 'kd w3');
lay('walk', 0.6, 'kh y0 y1 y2 y3 y4 y5');
lay('walk', 0.4, 'y5 y7 y6 w1');
lay('walk', ROOM, 'w4 k4 kq k5');
lay('road', ROOM, 'k5 k6');
lay('walk', 0.15, 'k6 kr ks k7 kt k8');
lay('walk', 0.25, 'n0 n1 n2 n3');
lay('walk', 0.25, 'n4 n5 n6 n7');
lay('walk', ROOM, 'e3 g0 gp g2 gs gt g4');
lay('walk', 0.12, 'e4 g1 gq gr g3 gu gv gw g5');
lay('walk', 0.1, 'c0 c1 m0 c2 c3');
lay('walk', 0.2, 'c4 c5 m1 c6 c7');
lay('walk', 0.7, 'w13 a0 ap a1 a2 a3');
lay('walk', 0.55, 'a3 a4 a5');
lay('walk', 0.7, 'w13 a1');
lay('walk', 0.2, 'w15 b0 b1');
lay('walk', 0.3, 'b1 b2 b3');
lay('walk', 0.15, 'b3 b4 b5');
lay('walk', 0.7, 'b0 r0 r1 r2 r3 r4');
lay('walk', 0.45, 'r4 r5 r6 b1');
lay('walk', 0.7, 'r2 w18');
lay('walk', 0.9, 'w7 p0 p1');
lay('walk', 0.1, 'p0 q0 q2');
lay('walk', 0.1, 'p1 q1 q3');
lay('walk', 0.05, 'q1 q4');
lay('walk', 0.02, 'q1 qa q5');
lay('walk', 0.4, 'q5 q6');
lay('walk', 0.3, 'q5 q8 q9');
lay('track', 0.6, 'w21 s0');
lay('track', 0.6, 'w22 s2');
lay('walk', 0.2, 's0 s1 s2');
lay('track', 0.35, 'e9 t0');
lay('walk', 0.4, 'z0 z1');
lay('walk', 0.3, 'w23 z2 z3 z4 z5');
lay('walk', 0.6, 'z5 z6 z7');
lay('walk', ROOM, 'w19 d0 d1 d2 d3');
lay('walk', 0.8, 'e10 f0 f1');
lay('walk', 0.8, 'f0 f2 h0');
lay('walk', 0.8, 'j0 f3 f4');
lay('walk', 0.4, 'f3 j1');
lay('walk', 0.3, 'f0 f5 f6 f1');
lay('walk', 0.3, 'f6 f7 f8');
lay('walk', 0.4, 'f3 f9 g6 g7 f4');
// The zebras. Those of the square, and then those of the north.
lay('zebra', 0.8, 'w14 c0', { side: 1, north: false, arm: -1 });
lay('zebra', 0.8, 'w16 c4', { side: 1, north: false, arm: 1 });
lay('zebra', 0.8, 'a0 b0', { side: 1, north: false, arm: 0 });
lay('zebra', 0.8, 'c3 e12', { side: -1, north: false, arm: -1 });
lay('zebra', 0.8, 'c7 e13', { side: -1, north: false, arm: 1 });
lay('zebra', 0.8, 'h0 j0', { side: -1, north: false, arm: 0 });
lay('zebra', 0.8, 'w2 n0', { side: 1, north: true, arm: -1 });
lay('zebra', 0.8, 'w5 n4', { side: 1, north: true, arm: 1 });
lay('zebra', 0.8, 'k3 k4', { side: 1, north: true, arm: 0 });
lay('zebra', 0.8, 'n3 e2', { side: -1, north: true, arm: -1 });
lay('zebra', 0.8, 'n7 e5', { side: -1, north: true, arm: 1 });
lay('zebra', 0.8, 'g0 g1', { side: -1, north: true, arm: 0 });

// On to the town, and what there is of it.
const onward = (from: number, to: number, way: Way, room: number, lights?: TownLights) => {
  const a = nodes[from], b = nodes[to];
  links.push({ from, to, length: Math.hypot(b.x - a.x, b.z - a.z), way, room, lights });
};
onward(nodeOf('b5'), townNodeOf('square'), 'walk', 0.15);
// Kongelysvej ends in a circle: round it, and over it from the other side.
onward(nodeOf('k0'), townNodeOf('circleEast'), 'walk', 0.2);
onward(nodeOf('k8'), townNodeOf('circleWest'), 'road', 0.5);
for (const { from, to, way, room, lights } of townPieces) onward(names.length + from, names.length + to, way, room, lights);

// The places one can leave the street by on foot, out of everybody's sight.
export const edges = (['w0', 'w28', 'e0', 'e16', 'g4', 'g5', 'h3', 'j3', 'd3'] as Name[]).map(nodeOf).concat(['creekNorth', 'creekWoods', 'creekSouth'].map(townNodeOf));

// The links at each node, one after the other: from starts[node] to starts[node + 1].
const starts = new Uint16Array(nodes.length + 1), nearby = new Uint16Array(links.length * 2);
for (let node = 0, n = 0; node < nodes.length; node++) {
  for (let i = 0; i < links.length; i++) if (links[i].from === node || links[i].to === node) nearby[n++] = i;
  starts[node + 1] = n;
}
export const linkBetween = (a: number, b: number) => {
  for (let i = starts[a]; i < starts[a + 1]; i++) {
    const link = links[nearby[i]];
    if (link.from === b || link.to === b) return nearby[i];
  }
  return -1;
};

// What each way of crossing costs, in metres: a detour somebody makes to stay clear.
const toll = { walk: 0, zebra: 14, road: 6, track: 1 };

// The shortest way over the net. What was blocked of late costs more, each has a
// taste of their own, and so not everybody takes the same one.
export class Router {
  private readonly cost = new Float64Array(nodes.length);
  private readonly before = new Int16Array(nodes.length);
  // The places that have been reached and not been looked at yet.
  private readonly open = new Int16Array(nodes.length);
  // Until when each link is one to avoid.
  readonly blocked = new Float64Array(links.length).fill(-Infinity);

  // Writes the nodes from `from` to `to` in `out` and returns how many there are, or 0
  // if there is no way.
  find(from: number, to: number, out: Int16Array, time: number, taste = 0) {
    const { cost, before, open, blocked } = this;
    cost.fill(Infinity);
    cost[from] = 0;
    before[from] = -1;
    open[0] = from;
    for (let reached = 1; ; ) {
      if (!reached) return 0;
      // The nearest of them next, and of two that are as near the first in the list.
      let pick = 0;
      for (let i = 1; i < reached; i++) {
        const less = cost[open[i]] - cost[open[pick]];
        if (less < 0 || (less === 0 && open[i] < open[pick])) pick = i;
      }
      const at = open[pick];
      if (at === to) break;
      open[pick] = open[--reached];
      for (let i = starts[at]; i < starts[at + 1]; i++) {
        const index = nearby[i], link = links[index], next = link.from === at ? link.to : link.from;
        const whim = 1 + 0.16 * Math.sin(index * 2.7 + taste);
        const through = cost[at] + (link.length + toll[link.way]) * whim + (blocked[index] > time ? 90 : 0);
        if (through >= cost[next]) continue;
        if (cost[next] === Infinity) open[reached++] = next;
        cost[next] = through;
        before[next] = at;
      }
    }
    let count = 0;
    for (let at = to; at >= 0; at = before[at]) count++;
    if (count > out.length) return 0;
    for (let at = to, i = count - 1; at >= 0; at = before[at], i--) out[i] = at;
    return count;
  }
}
export const nearest = (x: number, z: number) => {
  let best = 0, least = Infinity;
  for (let i = 0; i < nodes.length; i++) {
    const d = (nodes[i].x - x) ** 2 + (nodes[i].z - z) ** 2;
    if (d < least) {
      least = d;
      best = i;
    }
  }
  return best;
};
// Which junction a light belongs to.
export const junctionOf = ({ side, north }: Lights) => junctions[(north ? 2 : 0) + (side === 1 ? 0 : 1)];
export const MIDDLE = { x: EAST / 2, z: NORTH / 4 };
