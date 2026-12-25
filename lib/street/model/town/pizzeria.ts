// The wing of the Lidl along the allé: a pizzeria, a kiosk and what else is let there, under
// one long canopy, and the bays with red paving between that and the road.
import type { Model } from '@/lib/street/render';
import { ordinary } from '@/lib/street/town/places';
import { distantCars } from '../vehicles';
import { dark, letters, paving, PI, reflection, white } from '../materials';
import { lay } from './ground';
import { put } from './kerbside';

// Where it begins and which way it runs, as the front of the shop has it: see ./lidl.
export const WING = { x: 6.1, z: -12.5, angle: Math.atan2(-4, 28.6) } as const;
const CANOPY = 0x565b64;
// Each with how far along it begins, how wide it is, and what is written over it.
const lets = [[1, 5.6, 'KIOSK'], [7.4, 6, ''], [14.2, 9.4, 'LAGO DI GARDA'], [24.4, 3.6, '']] as const;
export function shops(p: Model, night: boolean) {
  const warm = night ? 0x1ffd89a : 0x5d6f7a, sign = night ? 0x1fff6da : 0xf2efe4;
  for (const [x, w, words] of lets) {
    p.wall(x, 0.05, 0.05, w, 2.85, 0x1f2026);
    // A door between the windows of each.
    const n = Math.round(w / 1.55), pane = w / n;
    for (let i = 0; i < n; i++) p.wall(x + i * pane + 0.07, i === (n >> 1) ? 0.12 : 0.55, 0.08, pane - 0.14, i === (n >> 1) ? 2.6 : 2.15, warm, reflection);
    if (!words) continue;
    const long = words.length * 0.5;
    p.box(x + 0.1, 3.4, 0, long + 0.7, 0.8, 0.14, sign);
    p.wall(x + 0.45, 3.56, 0.16, long, 0.5, words === 'KIOSK' ? 0xb5342c : 0x2d6a3e, letters(words), true);
  }
  p.box(0.6, 3, 0, 27.6, 0.26, 1.7, CANOPY);
  for (const x of [0.7, 7, 13.8, 20.6, 27.9]) p.box(x, 0, 1.55, 0.09, 3, 0.09, dark);
  // Lamps under it.
  for (let x = 2.6; x < 28; x += 3.4) p.floor(x, 2.98, 0.6, 0.5, 0.3, night ? 0x1ffda81 : white);
  // A blind that is let down over the tables.
  p.face([[14.4, 3.02, 1.7], [23.4, 3.02, 1.7], [23.4, 2.55, 2.9], [14.4, 2.55, 2.9]], 0x9a4038, undefined, 1.04);
}

// Along the hedge by the allé, the first of them by the crossing: eight, each across the way
// that one comes along.
const lot = { x: -812.7, z: -661.4, angle: Math.atan2(-0.918, -0.396) } as const, PITCH = 2.5, DEEP = 4.8, BAYS = 8;
const standing: readonly (readonly [bay: number, make: number, backed: boolean])[] = [[0, 3, false], [2, 7, false], [3, 11, true], [5, 1, false], [6, 14, false]];
export function bays(m: Model) {
  const world = (u: number, v: number): [number, number, number] => [lot.x + Math.cos(lot.angle) * u - Math.sin(lot.angle) * v, 0.045, lot.z + Math.sin(lot.angle) * u + Math.cos(lot.angle) * v];
  lay(m, [world(-0.4, -DEEP - 0.3), world(BAYS * PITCH + 0.4, -DEEP - 0.3), world(BAYS * PITCH + 0.4, 0.2), world(-0.4, 0.2)], 0xa8695a, paving);
  const p = m.at(lot.x, 0, lot.z, lot.angle);
  for (let i = 0; i <= BAYS; i++) p.floor(i * PITCH - 0.05, 0.052, -DEEP, 0.1, DEEP, white);
  for (const [bay, make, backed] of standing) {
    const [x, , z] = world((bay + 0.5) * PITCH, -DEEP / 2);
    put(m, distantCars[ordinary[make % ordinary.length]], x, 0.045, z, lot.angle + (backed ? -PI : PI) / 2);
  }
}
