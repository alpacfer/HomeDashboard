// Somebody on a bicycle from across the square, ten pixels tall: the bicycle, whoever is on
// it and both wheels in one mesh, where near by they are six that turn and steer. It keeps
// the height, the outline, the colours and the way the legs go round.

import type { Mesh, Model, Point } from '@/lib/street/render';
import { SEAT } from '@/lib/street/who';
import { dark, green, metal } from '../materials';
import { CHIN, HIP, NECK, kneeOf, onNeck, type Cyclist } from '../people/cyclists';
import { blade, farHair, farLocks, farSkull } from '../people/far';
import { BOTTOM, GEAR, PANEL, SHIN, SKIN, SLEEVE, TOP, UMBRELLA, block, piece, tube } from '../people/shape';
import { LAMP, hoop } from './wheels';

const REAR = -0.54, FRONT = 0.56, HUB = 0.35, TAIL = 0x1ff3427;
function bicycle(m: Model) {
  for (const x of [REAR, FRONT]) hoop(m, 8, 0.33, 0x191921, x, HUB);
  for (const [x, y, u, v] of [[REAR, HUB, 0, 0.32], [0, 0.32, 0.4, 0.73], [0.386, 0.83, -0.15, 0.76], [-0.15, 0.76, REAR, HUB]])
    m.wire([x, y, 0], [u, v, 0], UMBRELLA);
  m.wire([FRONT, HUB, 0], [0.37, 1.05, 0], metal);
  m.wire([0.35, 1.06, -0.26], [0.35, 1.06, 0.26], dark);
  // Its lights, a pixel each.
  m.wire([0.47, 0.91, -0.04], [0.47, 0.91, 0.04], LAMP);
  m.wire([-0.25, 0.86, -0.036], [-0.25, 0.86, 0.036], TAIL);
}
function behind(m: Model, kind: Cyclist['behind'] | 'seat') {
  if (kind === 'crate') {
    block(m, [-0.61, 1.03, 0.2, 0.18], [-0.61, 0.76, 0.21, 0.19], PANEL, { lids: 0 });
    return m.floor(-0.81, 1.03, -0.18, 0.4, 0.36, green);
  }
  if (kind === 'seat') return block(m, [-0.79, 1.28, 0.05, 0.16], [-0.79, 0.78, 0.05, 0.16], metal);
  block(m, [-0.62, 1.26, 0.12, 0.14], [-0.62, 0.8, 0.14, 0.16], GEAR, { lids: 0 });
  block(m, [-0.61, 1.56, 0.13, 0.13], [-0.61, 1.26, 0.11, 0.11], PANEL);
}
function legs(m: Model, step: number, gown: boolean, down: number) {
  for (const side of [-1, 1]) {
    const z = side * 0.131, { knee: [kx, ky], foot: [fx, fy] } = kneeOf(step, side);
    const [knee, foot]: Point[] = side === down ? [[-0.01, 0.55, side * 0.235], [-0.05, 0.06, side * 0.33]] : [[kx, ky, z], [fx, fy, z]];
    blade(m, [HIP.x, HIP.y, z], knee, 0.08, BOTTOM);
    blade(m, knee, foot, 0.06, gown ? BOTTOM : SHIN);
  }
}
function arms(m: Model, wide: number, out: number) {
  for (const side of [-1, 1])
    if (side === out) m.box(0.01, 1.34, Math.min(side * wide, side * 0.8), 0.12, 0.12, 0.8 - wide, SLEEVE);
    else blade(m, [0.071, 1.4, side * wide], [0.369, 1.067, side * 0.211], 0.06, SLEEVE);
}

// The pedals are in every second place: half a pixel of a foot.
export const farSeat = (seat: number) => (seat < SEAT.left ? seat & ~1 : seat);
export function farCyclist(one: Cyclist, seat: number): Mesh {
  const down = seat === SEAT.left ? -1 : seat === SEAT.right ? 1 : 0, out = seat >= SEAT.armRight ? 1 : seat >= SEAT.armLeft ? -1 : 0;
  const step = down ? (down > 0 ? 6 : 14) : out ? 8 * (seat & 1) : seat, gown = one.bottom === 'gown';
  const wide = { small: 0.165, slim: 0.165, medium: 0.18, tall: 0.18 }[one.build as string] ?? 0.21, thick = one.top === 'puffer' ? 0.03 : 0;
  const head = (name: string, draw: (m: Model) => void) =>
    piece('far riding ' + name, (m) => {
      draw(m);
      onNeck(m);
    });
  const mesh: Mesh = [
    ...piece('far bicycle', bicycle),
    ...piece('far body ' + wide + thick, (m) =>
      tube(m, [NECK.x + 0.03, NECK.y + 0.06, 0.14 + thick, wide + thick], [HIP.x, HIP.y - 0.05, 0.14 + thick, wide], TOP, { lids: 1 })),
    ...piece('far pedal ' + step + gown + down, (m) => legs(m, step, gown, down)),
    ...piece('far bars ' + wide + out, (m) => arms(m, wide, out)),
    ...piece('far neck', (m) => blade(m, [0.12, 1.45, 0], [CHIN.x - 0.035, CHIN.y, 0], 0.07, SKIN)),
    ...head('skull', farSkull),
    ...head('hair ' + one.hair + one.hat, (m) => farHair(m, one.hair, one.hat)),
    ...head('locks ' + one.hair + one.hat, (m) => farLocks(m, one.hair, one.hat)),
    ...(one.gear && one.behind !== 'child' ? piece('far gear ' + one.gear, (m) =>
      one.gear === 'backpack' ? tube(m, [-0.13, 1.46, 0.09, 0.15], [-0.35, 1.13, 0.1, 0.15], GEAR, { lids: 1 }) : block(m, [-0.29, 1.22, 0.09, 0.2], [-0.29, 0.98, 0.09, 0.2], GEAR)) : []),
    ...(one.behind ? piece('far behind ' + one.behind, (m) => behind(m, one.behind)) : []),
  ];
  mesh.dyes = one.dyes;
  return mesh;
}
// The bicycle alone, with what stays on it.
export function farBicycle({ behind: kind, dyes }: Cyclist): Mesh {
  const left = kind === 'child' ? 'seat' : kind, mesh: Mesh = [...piece('far bicycle', bicycle), ...(left ? piece('far behind ' + left, (m) => behind(m, left)) : [])];
  mesh.dyes = dyes;
  return mesh;
}
