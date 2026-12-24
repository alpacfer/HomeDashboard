// Wheels: a tyre that stays round at any speed with a rim that turns on it, and a
// whole wheel painted flat on the side of what is parked, far away or a truck.

import { Model, solid, type Mesh, type Point } from '@/lib/street/render';
import { PI, metal, white } from '../materials';
import { model } from '../shapes';
import type { Look, Wheels } from './look';
import { chrome, plastic, steel, tyre as rubber } from './panel';

// How far a tyre reaches to either side of its middle, 10 cm in from the side of
// the car: see `track` in lib/street/chassis/makes.ts.
const REACH = 0.09;
const ring = (r: number, depth: number, count = 8, from = 0) =>
  Array.from({ length: count }, (_, i): Point => [r * Math.cos(from + (2 * PI * i) / count), r * Math.sin(from + (2 * PI * i) / count), depth]);

// The wheels of a truck that is far away, and any that do not turn. `z` is where the
// outside of the tyre is, and `lift` how far it is off the road.
export function wheel(m: Model, x: number, z: number, r: number, lift = 0, hub = true) {
  const rim = m.at(x, r + lift, z, z > 0 ? 0 : PI);
  rim.face(ring(r, 0.048), rubber);
  rim.face(ring(r * 0.57, 0.055), 0xb0a99b);
  if (hub) rim.face(ring(r * 0.24, 0.061), metal);
}

const faces: Record<Wheels, number> = { alloy: 0xb0a99b, dark: 0x4a4a54, cap: 0xb0a99b, steel: 0x4a4a54, chrome, aero: 0x8b8f98 };
// The same for a car, where the tyre and the shadow of the arch above it are one shape.
export function paintedWheel(m: Model, x: number, hand: number, half: number, r: number, arch: number, { wheels }: Look) {
  const hub = m.at(x, r, hand * half, hand > 0 ? 0 : PI);
  hub.face(ring(r, 0.005).map(([a, b, z]): Point => (b < -0.01 ? [a, b, z] : [(a * arch) / r, (b * (r + 0.05)) / r, z])), 0x1c1c24);
  if (wheels === 'chrome') hub.face(ring(r * 0.76, 0.012), white);
  hub.face(ring(r * (wheels === 'steel' ? 0.55 : 0.62), 0.018, 6, 0.3), faces[wheels]);
}

const SEGMENTS = 12;
function tyre(r: number) {
  return model((m) => {
    const near = ring(r, REACH, SEGMENTS), far = ring(r, -REACH, SEGMENTS);
    for (let i = 0; i < SEGMENTS; i++) {
      const j = (i + 1) % SEGMENTS;
      m.face([near[i], near[j], far[j], far[i]], 0x292831, solid, 0.8 + (0.18 * near[i][1]) / r);
    }
    m.face(near.slice(0, 7), 0x191920);
    m.face([...near.slice(6), near[0]], 0x191920);
    m.floor(-0.2, 0.006 - r, -0.1, 0.4, 0.2, 0x343039);
  });
}

// Every rim has something on it that shows it going round.
function rim(r: number, kind: Wheels) {
  const depth = REACH + 0.006, at = (angle: number, k: number, out = 0.006): Point => [r * k * Math.cos(angle), r * k * Math.sin(angle), depth + out];
  return model((m) => {
    if (kind === 'chrome') m.face(ring(r * 0.8, depth), white);
    m.face(ring(r * 0.64, depth + 0.002), kind === 'alloy' || kind === 'dark' ? (kind === 'alloy' ? steel : 0x3a3a44) : faces[kind]);
    const spokes = kind === 'alloy' || kind === 'dark' ? 5 : kind === 'aero' ? 4 : kind === 'chrome' ? 2 : 4;
    for (let i = 0; i < spokes; i++) {
      const a = (2 * PI * i) / spokes;
      if (kind === 'alloy' || kind === 'dark')
        m.face([at(a - 0.64, 0.16), at(a - 0.13, 0.6), at(a + 0.19, 0.6), at(a + 0.64, 0.16)], kind === 'alloy' ? 0xd6d2be : 0x8a8a92);
      else if (kind === 'aero') m.face([at(a, 0.2), at(a + 0.25, 0.56), at(a + 0.5, 0.56)], plastic);
      else if (kind === 'chrome') m.face([at(a - 0.12, 0.6), at(a + 0.12, 0.6), at(a + 0.4, 0.22), at(a - 0.4, 0.22)], 0x8f9298);
      else m.face([at(a - 0.2, 0.36), at(a - 0.16, 0.54), at(a + 0.16, 0.54), at(a + 0.2, 0.36)], kind === 'cap' ? steel : 0x191920);
    }
    const hub = r * (kind === 'steel' ? 0.2 : 0.14);
    m.wall(-hub, -hub, depth + 0.012, hub * 2, hub * 2, kind === 'steel' ? 0xb0a99b : metal);
  });
}

// One of each size, and of each kind of rim, made when the first car has it.
const tyres = new Map<number, Mesh>(), rims = new Map<string, Mesh>();
export function wheelsOf(radius: number, kind: Wheels) {
  const key = kind + radius;
  let round = tyres.get(radius), spokes = rims.get(key);
  if (!round) tyres.set(radius, (round = tyre(radius)));
  if (!spokes) rims.set(key, (spokes = rim(radius, kind)));
  return { tyre: round, spokes };
}
