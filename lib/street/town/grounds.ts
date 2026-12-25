// What grows on the grounds that the map leaves to those who build there: round the Lidl,
// the station, its car park and the offices, and what goes over them. The map of the town
// has nothing there (`reserved` in scripts/lib/town-place.mjs), so it is all by hand, off
// pictures from the air and from the street: see docs/DETAILS.md. ./tiles adds it to the
// tiles, and from there on it is hedges and trees like any others.
import { along, halfAt, roads, TRACK, WALK, type RoadName } from './roads';
import type { Fence, Hedge, Lane, Leaf, Tree } from './tiles';

type Corner = readonly [x: number, z: number];
// All of one hedge has one colour, and by day it is never one of the brown ones.
const HORNBEAM = 1, DARK = 2, PIECE = 9;
// A hedge from corner to corner, in pieces that are short enough to lie on the ground.
function line(kind: Fence, height: number, luck: number, ...corners: readonly Corner[]): Hedge[] {
  return corners.slice(1).flatMap(([bx, bz], i) => {
    const [ax, az] = corners[i], far = Math.hypot(bx - ax, bz - az), n = Math.ceil(far / PIECE), angle = Math.atan2(bz - az, bx - ax);
    return Array.from({ length: n }, (_, k) => ({ x: ax + ((bx - ax) * k) / n, z: az + ((bz - az) * k) / n, length: far / n, angle, kind, height, luck }));
  });
}
// One that runs behind the pavement, so far back from it.
function behind(name: RoadName, side: 1 | -1, from: number, to: number, back: number, kind: Fence, height: number, luck: number) {
  const road = roads[name], n = Math.ceil(Math.abs(to - from) / PIECE);
  return line(kind, height, luck, ...Array.from({ length: n + 1 }, (_, i): Corner => {
    const d = from + ((to - from) * i) / n, p = along(road, d, side * (halfAt(road, d) + TRACK + WALK + back));
    return [p.x, p.z];
  }));
}

// The clipped hedges on the edge of the car park of the Lidl: people walk round them, and
// whoever drives there keeps off. By the middle of each, and how wide and deep it is.
export const clipped = [
  { x: -809.5, z: -643.4, w: 5.8, d: 0.6 }, { x: -805.6, z: -613, w: 0.6, d: 39.4 }, { x: -822, z: -593.15, w: 32, d: 0.75 },
] as const;
const ends = clipped.map(({ x, z, w, d }): [Corner, Corner] => (w > d ? [[x - w / 2, z], [x + w / 2, z]] : [[x, z - d / 2], [x, z + d / 2]]));

export const hedges: readonly Hedge[] = [
  // Low in front of the cars, with the slim trees standing in it, and along the wall south.
  ...line('low', 0.7, HORNBEAM, ...ends[0]), ...line('low', 0.75, HORNBEAM, ...ends[1]), ...line('low', 1, HORNBEAM, ...ends[2]),
  // Between the allé and the bays in front of the pizzeria.
  ...behind('allé', -1, 13, 46, 0.5, 'low', 1.15, HORNBEAM),
  // Along Vangedevej in front of the car park of the station, and between that and the corner
  // where one sits under the trees.
  ...behind('south', -1, 24, 56, 0.55, 'low', 1.15, HORNBEAM), ...line('hedge', 1.3, HORNBEAM, [-780.4, -602.6], [-760.6, -570.6]),
  // In front of the offices, but for the way to their door.
  ...behind('avenue', -1, 791, 825, 0.5, 'low', 0.95, DARK), ...behind('avenue', -1, 831, 845, 0.5, 'low', 0.95, DARK),
  // On the corner of the station in a bed with a low edge.
  ...line('low', 0.9, 3, [-778.6, -649.2], [-771.6, -645.2]),
];

type Row = readonly [kind: Leaf, height: number, ...at: Corner[]];
const rows: readonly Row[] = [
  // Slim hornbeams, along Vangedevej in front of the Lidl and on the lawn at the corner.
  ['slim', 5, [-806.05, -630.5], [-805.75, -622], [-805.6, -613.5], [-805.5, -605], [-805.4, -596.8]],
  ['slim', 6.4, [-808.5, -589.2], [-807, -586.4], [-811.2, -586], [-809.4, -583.4]],
  ['slim', 5, [-845, -594.6], [-853.5, -597.2]],
  ['round', 6.4, [-828, -589.6], [-837.4, -590.8]],
  // Large ones past the pizzeria, and young ones on the lawn between the yard and the flats.
  ['round', 8.6, [-831.5, -694], [-838, -701], [-846.5, -707]],
  ['birch', 6.5, [-884.5, -612], [-874.5, -636], [-865.4, -654], [-855.5, -671]],
  ['fruit', 4, [-879.5, -622.5], [-873.5, -645], [-860.4, -662.6], [-850, -681]],
  ['round', 8.2, [-884, -640], [-873, -661], [-863, -680]],
  ['bush', 1.6, [-846.8, -596.4], [-858, -599.4], [-871, -650], [-866.6, -664], [-846, -692], [-852, -699]],
  // Under these one sits at the corner of Sønderengen.
  ['round', 9.6, [-778.4, -594], [-779.2, -585.6], [-773.4, -580.4], [-768.2, -574.6]],
  // A belt of them between the car park of the station and the railway.
  ['round', 8.3, [-740.2, -624.6], [-733, -610.6], [-725.8, -596.6], [-718.4, -582.4], [-709, -567]],
  ['birch', 9.2, [-744.6, -632.2], [-729.6, -603.8], [-714.2, -574.8]],
  ['round', 6.6, [-736.8, -617.8], [-722.2, -589.6]],
  ['bush', 2.2, [-742.8, -628.2], [-738.8, -621], [-734.8, -614.2], [-731.4, -607], [-727.6, -600.2], [-724, -593], [-720.6, -586], [-716.4, -578.4], [-711.8, -570.8]],
  // The same across the tracks, behind the offices.
  ['round', 7.8, [-716.7, -652.6], [-709, -638.6], [-701.3, -624.6], [-693.6, -610.6]],
  ['birch', 8.6, [-705, -631.4], [-689.6, -603.6]],
  ['bush', 2.2, [-714.6, -649], [-712.8, -645.4], [-706.8, -635], [-703, -628], [-699, -620.8], [-695.6, -614.4], [-691.4, -607]],
  // In the strips along the forecourt of the station, and on either side of the house.
  ['slim', 4.4, [-722.6, -680.6], [-728.6, -677.2], [-734.6, -673.8]],
  ['round', 4.8, [-768.4, -652.6], [-773.8, -646.9]],
  ['fruit', 4.2, [-712.6, -679.6], [-717.4, -672.6]],
  ['bush', 1.5, [-714.8, -676.4], [-761.6, -641.4], [-766.2, -639.2], [-771.4, -637.6]],
  // The old pines on the corner across from the Lidl, with what comes up under them.
  ['pine', 15.5, [-787, -689], [-781, -696], [-790, -699]],
  ['pine', 13.5, [-776.6, -688], [-795, -708], [-783.4, -706.4]],
  ['birch', 9.4, [-797.4, -699], [-792.6, -712.4], [-787.6, -711.4]],
  ['bush', 1.9, [-783.6, -686.4], [-790.4, -693], [-779.4, -691.6], [-794.6, -701.4], [-799.4, -707.6], [-787, -705.6], [-780.6, -699.6], [-789, -685.8]],
  // North of the bridge, between the road and the first garden.
  ['round', 8, [-736.4, -711.4], [-728.4, -717.4], [-733.4, -721.6]],
  ['birch', 9, [-741, -715.8], [-721.8, -722.4]],
  ['bush', 1.8, [-732.4, -713], [-725.2, -720.4], [-741.4, -706.4], [-737.2, -717.4]],
];
// No two of a row are quite as high.
export const trees: readonly Tree[] = rows.flatMap(([kind, height, ...at]) =>
  at.map(([x, z], i) => ({ kind, x, z, height: height * (1 + (((i * 5) % 7) - 3) * (kind === 'slim' ? 0.015 : 0.05)) })));

// What one drives behind the shop to bring the goods, and behind the offices.
const way = (half: number, ...corners: readonly Corner[]): Lane[] => corners.slice(1).map(([bx, bz], i) => {
  const [ax, az] = corners[i];
  return { x: ax, z: az, length: Math.hypot(bx - ax, bz - az), angle: Math.atan2(bz - az, bx - ax), half, kind: 'path' };
});
export const lanes: readonly Lane[] = [
  ...way(2.3, [-882.4, -601.2], [-878, -614.9], [-867.4, -632.8], [-865.4, -643.4], [-843, -679.8]),
  ...way(1.9, [-661.4, -612.6], [-682.6, -600.8]),
];
