// The S-train line that Ellegårdsvej runs beside and Vangedevej crosses: where its middle
// is, off the map (© OpenStreetMap contributors, ODbL), and how high the rails are, off a
// laser scan (© Mapterhorn, terrain of Denmark). Towards the station it is in a cutting.

export const rail: readonly (readonly [x: number, z: number, y: number])[] = [
  [-453.3, 182.7, -4.3], [-454.9, 120.9, -4.4], [-461.4, 44.8, -4.5], [-473.5, -35.3, -4.5], [-489.6, -111.2, -4.1], [-513.2, -194.4, -3.3],
  [-536.4, -260.5, -2.6], [-568, -336.3, -1.8], [-586.8, -375.3, -1.4], [-637, -474.6, -0.7], [-688.6, -577.8, -0.3], [-712.4, -621.8, 0],
  [-754.6, -694.6, 0], [-792, -765, -0.4], [-828.9, -835.3, -0.9], [-889.8, -948.8, -1.6],
];
// From the middle to the foot of the slope on either side, and to the top of it.
export const BED = 5.2, BRINK = 11;
// Between these, by z, the ground beside it is higher than the rails, and is cut away.
export const CUTTING = { from: -478, to: -835 } as const;
