// Writes lib/street/town/map.ts, a tile at a time. Part of `npm run town:build`. What
// reads it is lib/street/town/tiles.ts, and the two have to agree on the order.
import { BASE, LOWEST, SIGNS, UNIT } from '../../lib/street/town/code.ts';
import { SIDE } from '../../lib/street/town/tiles.ts';

const digit = (n) => { if (!(n >= 0 && n < BASE)) throw new Error('No sign for ' + n); return SIGNS[n]; };
const one = (v, unit = 1) => digit(Math.max(0, Math.round(v / unit)));
const two = (v, unit = 1) => { const n = Math.max(0, Math.round(v / unit)); return digit(Math.floor(n / BASE)) + digit(n % BASE); };
const turn = (a) => two(((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI), UNIT.angle);

export function write({ ground, houses, streets, parking, hedges, drives, trees }) {
  const tiles = new Map();
  const put = (layer, list, code) => {
    for (const o of list) {
      const i = Math.floor(o.x / SIDE), j = Math.floor(o.z / SIDE), key = i + ',' + j;
      if (!tiles.has(key)) tiles.set(key, ['', '', '', '', '', '']);
      tiles.get(key)[layer] += two(o.x - i * SIDE, UNIT.place) + two(o.z - j * SIDE, UNIT.place) + code(o);
    }
  };
  put(0, houses, (o) => two(o.w, UNIT.size) + two(o.d, UNIT.size) + turn(o.angle) + one(o.style * 2 + Number(o.near)));
  put(1, hedges, (o) => two(o.length, UNIT.size) + turn(o.angle) + one(o.kind));
  put(2, drives, (o) => turn(o.angle) + one(o.length, UNIT.deep));
  put(3, trees, (o) => one(o.kind) + one(o.height, UNIT.deep));
  put(4, streets, (o) => two(o.length, UNIT.size) + turn(o.angle) + one(o.half, UNIT.size) + one(o.kind));
  put(5, parking, (o) => two(o.w, UNIT.size) + two(o.d, UNIT.size) + turn(o.angle));
  const rows = [...tiles].sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, layers]) => "  '" + key + "': [\n" + layers.map((text) => "    '" + text + "',\n").join('') + '  ],\n');
  return '// Written by `npm run town:build`: change scripts/build-town.mjs or what it reads, never this.\n' +
    '// The houses, hedges, driveways, trees, side streets and car parks of each tile, and the\n' +
    '// heights of the ground, as ./tiles and ./heights read them.\n' +
    '// © OpenStreetMap contributors (ODbL), https://www.openstreetmap.org/copyright\n' +
    '// © Mapterhorn, terrain of Denmark, https://mapterhorn.com/attribution\n' +
    "export const ground =\n  '" + [...ground.heights].map((h) => two(h - LOWEST, UNIT.height)).join('') + "';\n" +
    'export const tiles: Record<string, readonly string[]> = {\n' + rows.join('') + '};\n';
}
