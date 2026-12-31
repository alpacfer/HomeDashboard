// Gentofte Rende, the creek between Kongelysvej and the allotments, and what goes along it:
// a way of asphalt for bicycles and people on foot on the side of the allotments, a walk of
// gravel on the other, a crossing of bricks between the two behind the last house of
// Kongelysvej, and the way in from the turning circle there. The lines are off the map
// (© OpenStreetMap contributors, ODbL) and set right on a picture from the air. How it is
// drawn is lib/street/model/town/creek.ts, and where one walks on it ../people/town/net.ts.
type Corner = readonly [x: number, z: number];

// How far it is from the water to the top of the slope, and how deep that lies; and half the
// width of the water, of the asphalt, of the gravel and of the crossing.
export const RIM = 2.9, DEEP = 1.35, WATER = 0.85;
export const HALF = { bike: 1.5, gravel: 1, head: 1.35, bricks: 1.7 } as const;

// From north to south. It is under the ground at the crossing and at Ellegårdsvej.
export const runs: readonly (readonly Corner[])[] = [
  [[-162.5, -379], [-170, -359], [-175, -344], [-189, -304.5], [-203.4, -262.3], [-211.2, -240], [-218.4, -222]],
  [[-223.4, -209.6], [-237.6, -184.6], [-249.4, -164], [-262, -142.6], [-280.6, -111.4]],
  [[-290.4, -92.6], [-301.7, -60.5], [-311, -29], [-320, 13]],
  [[-322, 33], [-327, 59], [-332, 85], [-337, 104], [-343, 116], [-352, 127], [-365, 141], [-388, 159], [-404, 176], [-435, 211]],
];

type Way = { readonly kind: keyof typeof HALF; readonly line: readonly Corner[] };
export const paths = {
  // For bicycles and for those on foot, with lamps along it.
  bikeNorth: { kind: 'bike', line: [[-171, -370], [-177, -353], [-197, -296], [-217, -239], [-226.6, -217.4], [-233, -206], [-245, -183], [-261, -156], [-287.3, -113.2]] },
  bikeSouth: { kind: 'bike', line: [[-297.3, -98.7], [-304.6, -73], [-315.6, -37], [-322.6, -9], [-327.9, 14.7], [-329, 19], [-329.8, 23.5], [-334, 50], [-339, 80], [-347, 105], [-355, 118], [-372, 137], [-400, 161], [-424, 187], [-447, 213]] },
  // Under the trees on the other side.
  gravelNorth: { kind: 'gravel', line: [[-161.6, -363], [-167, -348], [-185, -297.5], [-204, -244], [-213.8, -215], [-232, -184], [-247.4, -157], [-262, -130], [-276, -107.4]] },
  gravelSouth: { kind: 'gravel', line: [[-284, -90.6], [-294.6, -61], [-304.2, -29], [-312.6, 9], [-314.7, 17.6]] },
  bricks: { kind: 'bricks', line: [[-226.6, -217.4], [-213.8, -215]] },
  // Between two gates from the end of Kongelysvej.
  head: { kind: 'head', line: [[-203.6, -167.4], [-210.4, -192], [-213.8, -212]] },
} satisfies Record<string, Way>;
// Where Merianvej crosses it there is only the street.
export const onStreet: Corner = paths.bikeSouth.line[5];
export type PathName = keyof typeof paths;

const away = ([ax, az]: Corner, [bx, bz]: Corner, x: number, z: number) => {
  const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - ax - t * dx, z - az - t * dz);
};
export const from = (line: readonly Corner[], x: number, z: number) => {
  let least = Infinity;
  for (let i = 1; i < line.length; i++) least = Math.min(least, away(line[i - 1], line[i], x, z));
  return least;
};
const all: readonly { half: number; line: readonly Corner[] }[] = [
  ...runs.map((line) => ({ half: RIM, line })), ...Object.values(paths).map(({ kind, line }) => ({ half: HALF[kind], line })),
];
// How far it is to the nearest edge of any of it: less than nothing on it.
export const edgeOf = (x: number, z: number) => {
  let least = Infinity;
  for (const { half, line } of all) least = Math.min(least, from(line, x, z) - half);
  return least;
};
// Whether a place belongs to it, with the green between the water and the two ways.
export const byCreek = (x: number, z: number, margin = 0) => x > -470 && x < -155 && edgeOf(x, z) < 1.2 + margin;

// So many metres apart along a line, with the way that it runs there.
export function spaced(line: readonly Corner[], first: number, every: number, out = 0) {
  const list: { x: number; z: number; angle: number }[] = [];
  let next = first, gone = 0;
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1], [bx, bz] = line[i], far = Math.hypot(bx - ax, bz - az), c = (bx - ax) / far, s = (bz - az) / far;
    for (; next < gone + far; next += every) list.push({ x: ax + c * (next - gone) - s * out, z: az + s * (next - gone) + c * out, angle: Math.atan2(s, c) });
    gone += far;
  }
  return list;
}
// The lamps stand on the side of the allotments, and the benches look at the water.
export const lamps = [...spaced(paths.bikeNorth.line, 16, 31, HALF.bike + 0.5), ...spaced(paths.bikeSouth.line, 14, 31, HALF.bike + 0.5)];
export const benches = [...spaced(paths.gravelNorth.line, 60, 74, -HALF.gravel - 0.55), ...spaced(paths.gravelSouth.line, 38, 80, -HALF.gravel - 0.55)];
