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
  { x: -809.5, z: -643.4, w: 5.8, d: 0.6 }, { x: -805.6, z: -613, w: 0.6, d: 39.4 }, { x: -829.4, z: -593.15, w: 17.2, d: 0.75 },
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
  // The low rail in front of the woods along the allé.
  ...behind('allé', 1, 41, 84, 0.45, 'pickets', 0.75, 3),
  // In front of the offices, but for the way to their door.
  ...behind('avenue', -1, 791, 825, 0.5, 'low', 0.95, DARK), ...behind('avenue', -1, 831, 845, 0.5, 'low', 0.95, DARK),
  // On its wall of blocks along Dalstrøget, and across that the fence of the kindergarten, with
  // hedges round the few places where its people park.
  ...line('low', 1.25, HORNBEAM, [-874, -606.8], [-862, -602.9], [-851, -599.6]), ...line('low', 1.3, HORNBEAM, [-849.4, -598.2], [-836, -594.9], [-821.4, -590.6]),
  ...line('boards', 1.8, 3, [-864.4, -589.4], [-850, -586], [-832, -579.6]), ...line('hedge', 1.7, HORNBEAM, [-865.6, -589.6], [-867.6, -582.4]), ...line('low', 1.1, HORNBEAM, [-879.4, -592], [-880.4, -586.6], [-868.4, -582.6]),
  ...line('low', 1.2, HORNBEAM, [-829, -578.2], [-824.4, -576.8]), ...line('hedge', 1.9, DARK, [-819.4, -575.2], [-814.8, -574.4], [-812.6, -566]), ...line('hedge', 1.5, HORNBEAM, [-832.4, -566], [-831, -562.6], [-820, -559.4]),
  // On the corner of the station in a bed with a low edge.
  ...line('low', 0.9, 3, [-778.6, -649.2], [-771.6, -645.2]),
];

type Row = readonly [kind: Leaf, height: number, ...at: Corner[]];
const rows: readonly Row[] = [
  // Slim hornbeams, along Vangedevej in front of the Lidl and on the lawn at the corner.
  ['slim', 5, [-806.05, -630.5], [-805.75, -622], [-805.6, -613.5], [-805.5, -605], [-805.4, -596.8]],
  ['slim', 6.4, [-808.5, -589.2], [-807, -586.4], [-811.2, -586], [-809.4, -583.4]],
  ['slim', 4.4, [-856.4, -600.2], [-852.6, -599.4], [-866, -604.6]],
  // Large ones past the pizzeria, and young ones on the lawn between the yard and the flats.
  ['round', 8.6, [-828.5, -693], [-834.6, -699.6], [-826.4, -689.2]],
  ['birch', 6.5, [-886, -617], [-877.5, -633], [-869.6, -652]],
  ['fruit', 4, [-881.5, -625.5], [-874.5, -646], [-864.4, -661.4], [-850.4, -686.6], [-845.8, -689.4]],
  ['round', 7.2, [-884, -640], [-874.6, -661], [-867.4, -681], [-851.4, -672.4], [-848, -679.6]],
  // Behind the pizzeria, in the gardens of those who grow something there.
  ['round', 9.4, [-843, -697], [-850.6, -701.4]], ['bush', 2, [-838.6, -694.6], [-846.6, -694.6], [-855.6, -699.4], [-830.4, -690.4]],
  // On the playground across Dalstrøget, and at the corner where cars stop to throw things away.
  ['round', 7.6, [-846.4, -571.4], [-859.4, -575.6], [-864, -568]], ['fruit', 4.4, [-849.4, -575.8], [-862.6, -582.6], [-860, -555], [-832.6, -549]], ['birch', 8, [-868.6, -561], [-852.6, -549.6]],
  ['bush', 1.8, [-846, -583], [-841.6, -581.6], [-836.8, -580.4], [-856.6, -586], [-866.4, -578]],
  ['bush', 1.6, [-868.6, -603.6], [-863.4, -603], [-871, -650], [-866.6, -664]],
  // Under these one sits at the corner of Sønderengen.
  ['round', 12, [-778.4, -594], [-779.2, -585.6], [-773.4, -580.4], [-768.2, -574.6]],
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
const way = (half: number, kind: Lane['kind'], ...corners: readonly Corner[]): Lane[] => corners.slice(1).map(([bx, bz], i) => {
  const [ax, az] = corners[i];
  return { x: ax, z: az, length: Math.hypot(bx - ax, bz - az), angle: Math.atan2(bz - az, bx - ax), half, kind };
});
export const lanes: readonly Lane[] = [
  // Dalstrøget from Vangedevej to where the map has it again, and round the back of the shop.
  ...way(4.3, 'street', [-801.4, -576.6], [-812, -580.2], [-830, -585.9], [-850, -592.2], [-870, -596.8], [-889, -600.6]),
  ...way(2.3, 'path', [-880.4, -600], [-877.4, -613], [-862.4, -637], [-857.2, -651], [-837.5, -688]),
  // On foot past the end of the wing, and between the gardens to the flats.
  ...way(1, 'path', [-838, -689.6], [-826.4, -684.8], [-818, -683.4]), ...way(1, 'path', [-837, -689.6], [-859.5, -702.6]),
  ...way(1.9, 'path', [-661.4, -612.6], [-682.6, -600.8]),
];
