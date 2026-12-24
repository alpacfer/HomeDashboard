// The trucks from bridge height, on the budget of ../cars/silhouette: a cab with its
// glass, and whatever makes the load behind it known from afar.

import { Model, solid, type Point } from '@/lib/street/render';
import { white } from '../materials';
import { lightBar } from '../cars/beacons';
import { words } from '../cars/livery';
import { panel, screen, shaded } from '../cars/panel';
import { lamps, tyres } from '../cars/silhouette';
import { widthAt } from './cab';
import { BED, CRANE, type Truck } from './plans';

export function truckSilhouette(m: Model, { make, look, plan: { cab } }: Truck) {
  const { colour, length, width, height, radius, front, rear, style, paint } = make;
  const { line, glass, waist, half, low, door } = cab, back = line[0][0], end = length / 2, wide = width / 2 - 0.012;
  const at = (x: number, y: number, hand: number, out = 0): Point => [x, y, hand * (widthAt(cab, y) + out)];
  const top = line[1][1], sill = line[glass + 1], brow = line[glass];
  for (const hand of [-1, 1]) {
    m.face([[back, low], ...line].map(([x, y]) => at(x, y, hand)), colour, solid, 0.85 + hand * 0.05);
    m.face([[door[0], waist + 0.06], [door[0], top - 0.16], [brow[0] - 0.12, brow[1] - 0.12], [sill[0] - 0.2, waist + 0.06]].map(([x, y]) => at(x, y, hand, 0.014)), look.glass);
  }
  for (let i = 1; i < line.length - 1; i++) {
    const [a, b] = [line[i], line[i + 1]];
    panel(m, [at(...a, -1), at(...a, 1), at(...b, 1), at(...b, -1)], i === glass ? screen : colour);
  }
  const [name, band] = look.firm ?? ['', colour], wall = back - 0.1;
  if (style === 'tow' || style === 'crane') {
    // Its bed, and what stands at the head of it.
    m.box(BED.tail, 0.7, -wide, BED.head - BED.tail, BED.height - 0.7, 2 * wide, 0x8b8f98);
    words(m, name, -0.95, 0.72, 2.6, 0.24, wide + 0.012, band);
    if (style === 'tow') m.box(BED.head, BED.height, -0.98, 0.1, line[0][1] - BED.height, 1.96, shaded(colour, 0.86));
    else for (const [x, y, long, tall] of [[CRANE.x - 0.15, BED.height, 0.3, CRANE.y - BED.height], [CRANE.x - CRANE.first, CRANE.y - 0.1, CRANE.first, 0.24]])
      m.box(x, y, -0.14, long, tall, 0.28, colour);
    lightBar(m, paint, false);
  } else {
    const sick = style === 'ambulance', foot = sick ? 0.5 : style === 'freight' ? 0.98 : 0.62;
    m.box(-end + 0.03, foot, -wide, end + wall, height - foot, 2 * wide, sick ? colour : 0xe9e3ce);
    const middle = (wall - end) / 2;
    if (sick) {
      m.floor(-end + 0.2, height + 0.01, -0.95, end + wall - 0.3, 1.9, white);
      for (const hand of [-1, 1]) for (const x of [-2.9, -1.3, 0.3]) {
        const z = hand * (wide + 0.012);
        m.face([[x, 1.5, z], [x + 0.8, 1.5, z], [x + 0.8, 1.02, z], [x, 1.02, z]], 0x087151);
      }
      lightBar(m, paint, false);
    }
    words(m, sick ? 'AMBULANCE' : name, middle, height * 0.58, Math.min(3.4, end + 0.6), 0.7, wide + 0.012, sick ? 0x087151 : band);
  }
  lamps(m, end - 0.02, half, 0.6, 0.18, 0.16);
  tyres(m, [-rear, front], wide, radius);
}
