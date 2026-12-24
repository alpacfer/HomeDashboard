// The two that fetch a car: a bed with ramps at its tail and a winch behind the cab,
// and a heavier one that lifts the car up with a crane. What moves when they load is
// here as well, as meshes of its own: ../rescue places them.

import { Model, solid, type Point } from '@/lib/street/render';
import { makes } from '@/lib/street/chassis';
import { dark, metal } from '../materials';
import { model } from '../shapes';
import { words } from '../cars/livery';
import { lightBar } from '../cars/beacons';
import { panel, plastic, shaded, steel, tyre } from '../cars/panel';
import { patchOf } from './cab';
import { BED, CRANE, type Truck } from './plans';

const sheet = 0x8b8f98, black = 0x222129;
// How far the foot of the ramps is behind the tail of the bed.
export const RAMP = 2.9;

// The bed over the wheels, with a stripe along its edge.
function bed(m: Model, half: number, stripe: number, near: boolean) {
  const { tail, head, height: y } = BED, low = y - 0.065;
  m.face([[tail, y, -half], [head, y, -half], [head, y, half], [tail, y, half]], sheet);
  // Two tracks for the wheels, with grooves in them.
  if (near) for (const z of [-0.95, 0.5]) m.face([[tail, y + 0.008, z], [head, y + 0.008, z], [head, y + 0.008, z + 0.45], [tail, y + 0.008, z + 0.45]], steel);
  patchOf(m, tail, low, y, -half, half, shaded(sheet, 0.8));
  const count = near ? 14 : 7, wide = (head - tail) / count, slant = near ? 0.1 : 0;
  for (const hand of [-1, 1]) {
    const z = hand * half, edge = (a: number, b: number, colour: number, out = 0) =>
      m.face([[a, y + 0.05, z + hand * out], [b, y + 0.05, z + hand * out], [b, low, z + hand * out], [a, low, z + hand * out]], colour);
    edge(tail, head, stripe);
    for (let i = 0; i < count; i += 2) {
      const a = tail + i * wide, out = hand * 0.008;
      m.face([[a + slant, y + 0.05, z + out], [a + wide + slant, y + 0.05, z + out], [a + wide, low, z + out], [a, low, z + out]], black);
    }
  }
}

function winch(m: Model, near: boolean) {
  const x = BED.head - 0.16, y = BED.height;
  if (!near) return m.box(x - 0.15, y, -0.3, 0.3, 0.32, 0.6, 0xb8701f);
  m.box(x - 0.16, y, -0.34, 0.34, 0.1, 0.68, black);
  // A drum between two cheeks.
  for (const z of [-0.3, 0.24]) m.box(x - 0.15, y + 0.08, z, 0.3, 0.26, 0.06, 0xb8701f);
  m.box(x - 0.1, y + 0.12, -0.24, 0.2, 0.18, 0.48, metal);
  m.wire([x - 0.1, y + 0.2, 0], [BED.tail + 0.5, y + 0.03, 0], black);
}

// The frame, a chest for tools between the wheels, and what keeps a car out of the cab.
function chassis(m: Model, { make, look, plan }: Truck, near: boolean) {
  const half = make.width / 2 - 0.012, { colour, front, rear, radius } = make, from = -rear + radius + 0.12, to = front - radius - 0.22;
  m.box(BED.tail + 0.04, 0.5, -0.44, 4.6, 0.36, 0.88, dark);
  for (const hand of [-1, 1]) {
    const z = hand * (half - 0.03);
    panel(m, [[from, 0.84, z], [to, 0.84, z], [to, 0.42, z], [from, 0.42, z]], colour);
    // A guard behind the wheel, and the bar with the lamps.
    if (near) panel(m, [[BED.tail + 0.1, 0.84, z], [-rear - radius - 0.1, 0.84, z], [-rear - radius - 0.1, 0.5, z], [BED.tail + 0.1, 0.5, z]], plastic);
  }
  if (near) for (const x of [from, to]) patchOf(m, x, 0.42, 0.84, 0.03 - half, half - 0.03, shaded(colour, 0.7));
  const [name, band] = look.firm ?? ['', colour];
  // They end before the leg of the crane.
  const until = make.style === 'crane' ? CRANE.x - 0.12 : to;
  words(m, name, (from + until) / 2, 0.49, until - from - 0.12, 0.28, half - 0.018, band);
  m.box(-plan.tail + 0.03, 0.5, 0.06 - half, 0.12, 0.3, 2 * half - 0.12, plastic);
}

export function recovery(m: Model, truck: Truck, near: boolean) {
  const { make, plan, look } = truck, half = make.width / 2 - 0.012, y = BED.height, x = BED.head + 0.08;
  chassis(m, truck, near);
  bed(m, half, 0xf0c23a, near);
  winch(m, near);
  // A guard of tubes, as high as the cab.
  const top = plan.cab.line[0][1] + 0.02;
  for (const z of [-0.98, 0.9]) m.box(x, y, z, 0.08, top - y, 0.08, look.dirty ? steel : metal);
  if (near) m.box(x, top - 0.08, -0.98, 0.08, 0.08, 1.96, metal);
  if (near) for (const z of [-0.5, 0, 0.5]) m.wire([x + 0.04, y, z], [x + 0.04, top - 0.08, z], sheet);
  // The ends of the ramps, drawn in under the bed.
  for (const z of [-0.95, 0.5]) patchOf(m, BED.tail - 0.02, y - 0.1, y - 0.03, z, z + 0.45, 0xb0a99b);
  lightBar(m, make.paint, near);
}

const arm = 0xe8b32a;
// The two arms of the crane, each from its joint backwards, the second within the first.
function first(m: Model) {
  m.box(-CRANE.first, -0.11, -0.12, CRANE.first + 0.14, 0.24, 0.24, arm);
  for (const x of [-0.7, -2.4]) m.box(x, -0.12, -0.13, 0.22, 0.26, 0.26, black);
}
function hook(m: Model) {
  m.box(-0.07, -0.2, -0.05, 0.14, 0.22, 0.1, black);
  m.wire([0, -0.2, 0], [0, -0.36, 0], metal);
  m.wire([0, -0.36, 0], [-0.1, -0.44, 0], metal);
  m.wire([-0.1, -0.44, 0], [-0.14, -0.34, 0], metal);
}
export const arms = {
  first: model(first),
  second: model((m) => {
    m.box(-CRANE.second, -0.07, -0.08, CRANE.second, 0.16, 0.16, shaded(arm, 0.82));
    m.box(-CRANE.second - 0.03, -0.09, -0.09, 0.16, 0.2, 0.18, black);
  }),
};

// `open` says that the crane is at work, and its arms are not lying over the bed.
export function crane(m: Model, truck: Truck, near: boolean, open: boolean) {
  const { make } = truck, half = make.width / 2 - 0.012, { x, y } = CRANE;
  chassis(m, truck, near);
  bed(m, half, 0xb32b27, near);
  // The post on its foot, the ram that holds the arm up, and a leg on either side.
  m.box(x - 0.2, BED.height, -0.24, 0.42, 0.34, 0.48, black);
  m.box(x - 0.13, BED.height + 0.34, -0.15, 0.28, y - BED.height - 0.3, 0.3, arm);
  m.box(x - 0.17, y - 0.17, -0.19, 0.34, 0.33, 0.38, shaded(arm, 0.7));
  for (const z of [-half + 0.02, half - 0.18]) m.box(x - 0.1, 0.46, z, 0.2, BED.height + 0.12, 0.16, near ? steel : black);
  if (!open) {
    const at = m.at(x, y, 0);
    first(at);
    hook(m.at(x - CRANE.first + 0.12, y - 0.06, 0));
    if (near) m.wire([x - 0.12, y - 0.75, 0], [x - 0.95, y - 0.1, 0], metal);
  }
  lightBar(m, make.paint, near);
}

// The ramps let down behind the bed, one for the wheels on either side.
export const ramps = model((m) => {
  const { tail, height: y } = BED, foot = tail - RAMP;
  for (const z of [-0.95, 0.5]) {
    const at = (x: number, h: number, w: number): Point => [x, h, z + w];
    m.face([at(tail, y, 0), at(tail, y, 0.45), at(foot, 0.03, 0.45), at(foot, 0.03, 0)], 0xb0a99b);
    for (const w of [0, 0.45]) m.face([at(tail, y, w), at(foot, 0.03, w), at(foot + 0.2, 0.01, w), at(tail, y - 0.14, w)], steel, solid, 0.8);
    for (let i = 1; i < 7; i++) {
      const x = foot + (i * RAMP) / 7, h = (y * i) / 7 + 0.03;
      m.wire(at(x, h, 0.03), at(x, h, 0.42), tyre);
    }
  }
});

// What a car hangs by: a frame over its roof with a strap to each wheel. It begins at the
// foot of the car, as the car does.
export function slings(m: Model, paint: number) {
  const { height, front, rear, track } = makes[paint], y = height + 0.1, x = Math.min(front, 0.9), z = track + 0.14;
  for (const hand of [-1, 1]) {
    m.box(-x, y, hand * z - 0.03, 2 * x, 0.06, 0.06, black);
    for (const [from, to] of [[-x, -rear], [x, front]]) {
      m.wire([from, y, hand * z], [to, 0.5, hand * z], 0xe07f2c);
      m.wire([from, y + 0.04, hand * z], [0, y + 0.22, 0], metal);
    }
  }
  for (const u of [-x, x]) m.box(u - 0.03, y, -z, 0.06, 0.06, 2 * z, black);
  hook(m.at(0, y + 0.62, 0));
}
// How high over the foot of the car the arm that holds it is.
export const reachOf = (paint: number) => makes[paint].height + 0.72;
