// The two fuel stations, Circle K and Shell, and the hose while a driver is
// filling up. Where they are is `stations` in lib/street/plan.ts, and what a
// visitor does there is in lib/street/people/wheel.ts.

import { Model } from '@/lib/street/render';
import { stations } from '@/lib/street/plan';
import { turn, white, metal, dark, glass, gold, lamp, asphalt, paving, reflection, letters } from './materials';
import { model, limb } from './shapes';
import { type Actor, obstacle } from './actor';
import { pane } from './building';

export function fuelStations(east: Model, night: boolean, assets?: Actor[]) {
  for (const [i, station] of stations.entries()) {
    const { x, z, angle, width, depth, canopy, name } = station;
    const p = east.at(x, 0, z, angle);
    const brand = i ? gold : 0xc03726;
    p.floor(-width / 2 - 5, 0.08, -depth - 1, width + 12, depth + 25, 0xaaa493, asphalt);
    obstacle(assets, p.at(0, 0, -depth / 2), width, depth);
    p.box(-width / 2, 0, -depth, width, 4.2, depth, i ? 0x756963 : 0xbdb9b2);
    p.box(-width / 2 + 0.5, 4.2, -depth + 0.5, width - 1, 0.17, depth - 1, metal);
    for (let j = 0; j < 3; j++) p.box(-width / 3 + j * 2.7, 4.37, -5, 2, 0.75, 2, 0x88868b);
    for (const a of [-8, -5, -2.8, 1.22, 3.54]) pane(p, a, 0.56, 1.91, 2.1, night);
    p.box(-5, 2.84, 0, 10, 0.99, 0.47, brand);
    p.wall(-3.2, 2.97, 0.5, 6.4, 0.74, i ? 0xa33026 : 0x1fff2cb, letters(name), true);
    p.box(6.6, 0.1, 0.02, 5.1, 3.66, 0.08, 0xa73927);
    p.wall(6.92, 0.1, 0.12, 4.45, 3.12, metal);
    for (let k = 0; k < 4; k++) p.wall(7, 0.5 + k * 0.73, 0.15, 4.25, 0.44, glass, reflection);
    p.wall(7.2, 3.2, 0.16, 3.87, 0.5, white, letters('BILVASK'), true);
    const [across, ahead] = station.forecourt;
    const forecourt = p.at(across, 0, ahead, i ? turn : 0);
    forecourt.box(-canopy / 2, 4.4, -5, canopy, 0.86, 10, brand);
    forecourt.box(-canopy / 2 - 0.02, 4.51, -5.02, canopy + 0.04, 0.29, 10.04, i ? 0xbb3224 : white);
    forecourt.floor(-canopy / 2 + 0.2, 5.27, -4.8, canopy - 0.4, 9.6, 0xc0b8ae, paving);
    for (const u of [-canopy * 0.31, canopy * 0.31]) {
      obstacle(assets, forecourt.at(u, 0, 0), 1.54, 4.8);
      forecourt.box(u - 0.22, 0, -0.2, 0.44, 4.41, 0.4, white);
      forecourt.box(u - 0.77, 0.09, -2.4, 1.54, 0.18, 4.8, metal);
      for (const v of [-1.4, 1.4]) {
        forecourt.box(u - 0.52, 0.25, v - 0.45, 1.04, 1.66, 0.9, brand);
        forecourt.box(u - 0.55, 1.1, v - 0.47, 1.1, 0.64, 0.94, dark);
        forecourt.box(u - 0.5, 1.36, v - 0.51, 1, 0.28, 1.02, white);
      }
    }
    for (const j of [-3.6, 3.8]) {
      p.box(j, 0.1, 0.76, 1.3, 1.48, 0.93, metal);
      for (let k = 0; k < 3; k++) p.box(j + 0.04, 0.3 + k * 0.43, 1.69, 1.22, 0.21, 0.03, k === 1 ? brand : white);
    }
    for (const j of [-14, -11]) p.floor(j, 0.12, 3, 0.11, 5, white);
    const sign = p.at(station.sign[0], 0, station.sign[1]);
    obstacle(assets, sign.at(0, 0, 0.24), 2.52, 0.48);
    sign.box(-1.26, 0.1, 0, 2.52, 5.7, 0.48, metal);
    sign.box(-1.33, 4.21, -0.08, 2.66, 1.66, 0.64, brand);
    sign.wall(-1.12, 4.64, 0.58, 2.24, 0.64, white, letters(i ? 'SHELL' : 'K'), true);
    for (let j = 0; j < 3; j++) sign.wall(-0.9, 1 + j, 0.5, 1.8, 0.51, lamp, letters(['95', '98', 'D'][j]), true);
  }
}

export const hoses = [-1, 1].map((side) =>
  model((m) => {
    // The local horizontal axis runs from the filler towards the pump.
    // Loop the hose behind the driver rather than through their legs.
    const hose = m.at(-1.87, 0, 0, side * turn);
    limb(hose, 1.98, 1.42, 1.78, 0.43, 0, 0.043, dark);
    limb(hose, 1.78, 0.43, 1.37, 0.29, 0, 0.043, dark);
    limb(hose, 1.37, 0.29, 1.08, 0.86, 0, 0.043, dark);
    limb(m, -1.87, 0.86, -1.44, 0.97, side * 1.08, 0.044, dark);
    limb(m, -1.45, 0.96, -1.21, 0.94, side * 1.08, 0.065, 0x299e4b);
    m.box(-1.45, 0.84, side * 0.94 - 0.15, 0.12, 0.095, 0.3, metal);
  }),
);
