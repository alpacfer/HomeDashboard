// Everything that grows, from lib/street/plan/greenery.ts, and the grass strips
// between the roads and the houses.

import type { Model } from '@/lib/street/render';
import { beds, hedges, specimens, trees } from '@/lib/street/plan/greenery';
import { green, lawn } from './materials';
import { tree } from './shapes';
import { type Actor, obstacle } from './actor';
import { bough, woods } from './town/gardens';

const olive = 0x6f8a3c, moss = 0x5a7634;

export function hedgeRows(m: Model, assets?: Actor[]) {
  for (const { height, width, line } of hedges)
    for (let i = 1; i < line.length; i++) {
      const [x, z] = line[i - 1], [u, v] = line[i], length = Math.hypot(u - x, v - z);
      const row = m.at(x, 0, z, Math.atan2(v - z, u - x));
      row.box(0, 0, -width / 2, length, height, width, height > 3 ? 0x4f6a2f : 0x5f7a37, lawn);
      if (Math.hypot(x, z) < 110) obstacle(assets, row.at(length / 2, 0, 0), length, width);
    }
}

// So far round the corner block a tree is worth all its parts. There are three hundred beyond that,
// and the television has little time to spare for corners.
const ROUND = 110;
function farTree(m: Model, h: number, colour: number, crown: number, low = h * 0.21) {
  const trunk = crown > 9 ? 0.75 : 0.32;
  for (const turn of [0, Math.PI / 2]) m.at(0, 0, 0, turn).wall(-trunk / 2, 0, 0, trunk, h * 0.5, 0x574032);
  bough(m, 0, crown, low, h * 1.01, colour);
}

// A trunk stops a car. Those far off nobody drives into.
export function plantTrees(m: Model, assets?: Actor[]) {
  for (const [i, [x, z, crown, height, clear]] of trees.entries()) {
    const colour = [green, olive, moss][i % 3];
    if (Math.hypot(x + 20, z + 60) < ROUND) tree(m.at(x, 0.06, z), height, colour, crown, clear);
    else farTree(m.at(x, 0.06, z, i), height, colour, crown, clear);
    // The trunk, as wide as tree() makes it.
    if (Math.hypot(x - 18, z) < 140) obstacle(assets, m.at(x, 0, z), crown > 9 ? 0.75 : 0.32, crown > 9 ? 0.75 : 0.32);
  }
  woods(m, specimens);
  for (const { kind, x, z } of specimens) if (kind !== 'bush') obstacle(assets, m.at(x, 0, z), 0.3, 0.3);
}

// Low shrubs behind a kerb of cobbles.
export function shrubBeds(m: Model, assets?: Actor[]) {
  for (const [x, z, width, depth, angle, sapling] of beds) {
    const bed = m.at(x, 0, z, angle);
    bed.box(-width / 2 - 0.2, 0.05, -depth / 2 - 0.2, width + 0.4, 0.16, depth + 0.4, 0x9c968c);
    bed.box(-width / 2, 0.1, -depth / 2, width, 0.52, depth, 0x64803a, lawn);
    for (const [u, w] of [[-0.3, 0.42], [0.12, 0.5]])
      bed.box(u * width, 0.6, -depth * 0.32, width * w, 0.26, depth * 0.62, u < 0 ? 0x76913f : 0x567033, lawn);
    if (sapling) tree(m.at(x, 0.2, z), 5, green, 3);
    obstacle(assets, bed, width, depth);
  }
}
