// The end of the train: a round red front with one large dark window, the lamps below it and
// where it goes above. The back is the same with red lamps. It is from memory and not from
// a picture: see docs/RAILWAY.md.
import { Model, solid, type Point } from '@/lib/street/render';
import { LAMP, REAR, glint, shaded } from '../cars/panel';
import { dark, PI, reflection } from '../materials';
import { BAND, RED, RINGS, ROOF, SKIRT, type Detail, type End } from './shape';

// For each height of the sides: how far ahead the front is there, and half of its width.
const FRONT = [[5.28, 1], [5.5, 1.16], [5.47, 1.16], [4.98, 1.06], [4.62, 0.84], [4.15, 0.6]] as const;
const WHERE = 4.05;

export function nose(m: Model, end: End, detail: Detail, night: boolean) {
  const at = (ring: number, hand: number): Point => [end * FRONT[ring][0], RINGS[ring][1], hand * FRONT[ring][1]];
  const back = (ring: number, hand: number): Point => [end * WHERE, RINGS[ring][1], hand * RINGS[ring][0]];
  const colours = [SKIRT, RED, detail === 'far' ? BAND : 0x141720, BAND, ROOF];
  for (let i = 0; i < 5; i++) {
    m.face([at(i + 1, -1), at(i + 1, 1), at(i, 1), at(i, -1)], colours[i], i === 2 ? reflection : solid, [0.85, 1.04, 1.1, 1.05, 1.15][i]);
    for (const hand of [-1, 1]) m.face([at(i + 1, hand), back(i + 1, hand), back(i, hand), at(i, hand)], i === 2 ? BAND : colours[i], solid, hand > 0 ? 0.88 : 0.96);
  }
  m.face([at(5, -1), at(5, 1), back(5, 1), back(5, -1)], ROOF, solid, 1.08);
  const lamp = end > 0 ? LAMP.on : REAR.on, x = end * 5.53;
  for (const hand of [-1, 1]) {
    const [a, b] = [hand * 0.62, hand * 1.08];
    m.face([[x, 1.46, a], [x, 1.46, b], [x, 1.26, b], [x, 1.26, a]], lamp);
    if (detail !== 'far') m.face([[x, 1.46, a - hand * 0.24], [x, 1.46, a - hand * 0.05], [x, 1.26, a - hand * 0.05], [x, 1.26, a - hand * 0.24]], end > 0 ? REAR.off : 0xe3ddc9);
  }
  // The one over the window.
  m.face([[end * 4.7, 3.36, -0.15], [end * 4.7, 3.36, 0.15], [end * 4.74, 3.24, 0.15], [end * 4.74, 3.24, -0.15]], end > 0 ? LAMP.on : dark);
  if (detail === 'far') return;
  // Where the coupling is, and a wiper across the glass.
  m.box(end > 0 ? 5.25 : -5.55, 0.5, -0.28, 0.3, 0.34, 0.56, 0x26272d);
  m.wire([end * 5.49, 1.76, 0.1], [end * 5.18, 2.45, -0.5], glint);
  if (detail !== 'close') return;
  // Somebody drives it. One sees the head and shoulders of them against the light behind.
  if (end > 0) m.face([[5.29, 1.85, 0.2], [5.27, 2.08, 0.24], [5.2, 2.16, 0.36], [5.12, 2.42, 0.36], [5.12, 2.42, 0.6], [5.2, 2.16, 0.6], [5.27, 2.08, 0.72], [5.29, 1.85, 0.76]], night ? 0x15b5348 : 0x39404d);
  m.wire([end * 5.51, 1.13, -1.15], [end * 5.51, 1.13, 1.15], shaded(RED));
}

// Where it goes, over the window of the driver: for either end.
export function headsign(m: Model, end: End, words: (text: string) => Parameters<Model['wall']>[6], text: string) {
  const p = m.at(end * 5.0, 0, 0, (-end * PI) / 2), wide = Math.min(1.9, 0.125 * text.length);
  p.wall(-1, 2.86, 0, 2, 0.34, 0x101216);
  p.wall(-wide / 2, 2.91, 0.012, wide, 0.24, 0x1ffb440, words(text), true);
}
