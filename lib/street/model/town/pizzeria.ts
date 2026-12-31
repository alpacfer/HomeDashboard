// The wing of the Lidl along the allé: a kiosk, a pizzeria and what else is let there, under
// one long roof as thin as a board, with a white sign over each.
import type { Model } from '@/lib/street/render';
import { brick, dark, letters, PI, reflection, white } from '../materials';

// Where it begins and which way it runs, as the front of the shop has it: see ./lidl.
export const WING = { x: 6.1, z: -12.5, angle: Math.atan2(-4, 28.6) } as const;
const PALE = 0xc2ad88, FRAME = 0x1f2026;
// Each with how far along it begins, how wide it is, and what is written over it.
const lets = [[0.6, 6.6, 'MUNKE KIOSKEN'], [8, 4.2, ''], [13, 4.6, 'LAGO DI GARDA'], [18.2, 5.2, '']] as const;
export function shops(p: Model, night: boolean) {
  const warm = night ? 0x1ffd89a : 0x56646e, sign = night ? 0x1fff6da : 0xf2efe4;
  for (const [x, w, words] of lets) {
    p.wall(x, 0.05, 0.05, w, 2.85, FRAME);
    // A door between the windows of each.
    const n = Math.round(w / 1.55), pane = w / n;
    for (let i = 0; i < n; i++) p.wall(x + i * pane + 0.07, i === (n >> 1) ? 0.12 : 0.5, 0.08, pane - 0.14, i === (n >> 1) ? 2.6 : 2.05, warm, reflection);
    if (!words) continue;
    const long = words.length * 0.36;
    p.box(x + 0.6, 3.55, 0, long + 0.7, 0.95, 0.12, sign);
    p.wall(x + 0.95, 3.8, 0.14, long, 0.46, 0x3a3d45, letters(words), true);
  }
  // The pizzeria has its name on the glass as well, and lights in it.
  for (const x of [13.3, 18.6]) p.wall(x, 2.5, 0.1, 3.9, 0.3, night ? 0x1ffe9b0 : 0xd9c9a0, letters('LAGO DI GARDA'), true);
  p.box(0.3, 3.02, 0, 24.3, 0.24, 2.1, 0xc6cacc);
  for (let x = 1.6; x < 24; x += 2.8) p.floor(x, 3, 0.8, 0.45, 0.45, night ? 0x1ffda81 : white);
  // At the end it comes forward, with three small windows on the side of the allé.
  p.box(24.6, -1.5, -10.6, 4.3, 6.5, 12.4, PALE, brick);
  p.box(24.5, 5, -10.7, 4.5, 0.12, 12.6, 0xa9adae);
  const end = p.at(28.9, 0, 1.8, -PI / 2);
  for (const z of [1.6, 4.6, 8.4]) {
    end.wall(z, 0.9, 0.04, 1.5, 1.3, dark);
    end.wall(z + 0.08, 0.98, 0.06, 1.34, 1.14, night ? 0x1e9c98a : 0x4d5a63, reflection);
  }
  p.wall(25.6, 0.9, 1.84, 2.2, 1.3, 0x2b2d33);
}
