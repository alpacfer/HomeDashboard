// What stands on the pavement or is set down on the road: bus shelters, street
// lamps, traffic lights, and the crates of the street's events. The
// shelters and lamps are drawn into the block; a mesh the frame places or swaps
// is made once here.

import { Model, type Mesh, type Point } from '@/lib/street/render';
import { streetLights, signal } from '@/lib/street/traffic';
import { PI, turn, white, metal, dark, gold, letters } from './materials';
import { levels, limb, model } from './shapes';
import { type Actor, asset, obstacle } from './actor';
import { farSign, sign, signsOn } from './signs';
import { aside, closeBy } from './details/aside';
import { waiting } from './details/flats';
import { block } from './people/shape';

// The post of a bus stop with its flag, which names it to both sides. The road is
// on the side of -z, here and at a shelter.
export function busPost(m: Model, assets?: Actor[]) {
  obstacle(assets, m.at(0, 0, 0.56), 0.14, 0.14);
  m.box(-0.06, 0.12, 0.5, 0.12, 3.3, 0.12, metal);
  m.wire([0, 0.12, 0.56], [0, 3.4, 0.56], metal);
  m.box(-0.5, 2.42, 0.49, 1, 0.94, 0.14, gold);
  for (const angle of [0, PI]) {
    const flag = m.at(0, 0, 0.56, angle);
    flag.wall(-0.44, 2.88, 0.08, 0.88, 0.38, dark);
    flag.wall(-0.36, 2.93, 0.1, 0.72, 0.28, gold, letters('BUS'), true);
    // The timetable, at eye height.
    flag.wall(-0.2, 1.3, 0.08, 0.4, 0.58, white);
    flag.wall(-0.14, 1.36, 0.1, 0.28, 0.34, 0x657981);
  }
}

// Glass in a dark frame, a bench, and a poster that is lit after dark.
export function shelter(m: Model, night: boolean, assets?: Actor[]) {
  obstacle(assets, m.at(0, 0, 1.58), 4.9, 0.66);
  obstacle(assets, m.at(-2.44, 0, 0.94), 0.12, 0.64);
  for (const x of [-2.36, 0.05]) m.box(x, 0.36, 1.85, 2.31, 1.98, 0.06, 0x7f99a2);
  for (const x of [-2.45, -0.04, 2.36]) m.box(x, 0.1, 1.8, 0.09, 2.34, 0.18, dark);
  for (const y of [0.28, 2.34]) m.box(-2.45, y, 1.82, 4.9, 0.08, 0.12, dark);
  m.box(-2.55, 2.42, 0.25, 5.1, 0.2, 1.91, 0x8d929a);
  m.box(-1.9, 0.36, 1.27, 3.4, 0.09, 0.51, 0xb78050);
  aside(m, 0.2, 0.26, (m) => {
    for (const x of [-1.6, 1.1]) m.box(x, 0.1, 1.42, 0.09, 0.26, 0.2, metal);
  });
  closeBy(m, waiting);
  // The poster, across the end that the buses leave by.
  m.box(-2.5, 0.3, 0.62, 0.12, 1.95, 1.18, dark);
  for (const [x, angle] of [[-2.37, -turn], [-2.51, turn]]) {
    const poster = m.at(x, 0, 1.21, angle);
    poster.wall(-0.5, 0.44, 0, 1, 1.68, night ? 0x1f2e6c4 : 0xe9e0c8);
    poster.wall(-0.36, 0.62, 0.02, 0.72, 0.72, night ? 0x1d2583c : 0xc4523a);
    poster.wall(-0.36, 1.5, 0.02, 0.72, 0.36, night ? 0x12f6f9e : 0x2f6f9e);
  }
}

// A galvanised pole on a dark foot, a bracket that rises to the head, and the
// lamp under it. Both have a wire down the middle: from across the street they
// are thinner than a pixel, and would come and go from one row to the next.
const pole = 0x676b75;
export function lampPost(p: Model, night: boolean) {
  p.box(-0.17, 0, -0.17, 0.34, 0.92, 0.34, dark);
  p.box(-0.19, 0.92, -0.19, 0.38, 0.07, 0.38, metal);
  p.box(-0.085, 0.98, -0.085, 0.17, 6.4, 0.17, pole);
  p.wire([0, 0.5, 0], [0, 7.35, 0], pole);
  const bend: [number, number][] = [[0, 7.3], [0.55, 7.68], [2.5, 7.76]];
  for (let i = 0; i < 2; i++) {
    const [x, y] = bend[i], [u, v] = bend[i + 1];
    limb(p, x, y, u, v, 0, 0.06, pole);
    p.wire([x, y, 0], [u, v, 0], pole);
  }
  p.box(2.36, 7.66, -0.25, 1.12, 0.17, 0.5, 0x8d929a);
  p.box(2.44, 7.56, -0.2, 0.96, 0.1, 0.4, night ? 0x1fff2c1 : white);
}
// The pole is less than a pixel wide from here on, and a wire is what is left of it.
const THIN = 55;
function farLamp(p: Model, night: boolean) {
  p.box(-0.17, 0, -0.17, 0.34, 0.96, 0.34, dark);
  p.box(2.36, 7.64, -0.25, 1.12, 0.19, 0.5, 0x8d929a);
  p.wire([2.44, 7.6, 0], [3.4, 7.6, 0], night ? 0x1fff2c1 : white);
  p.wire([0, 0.5, 0], [0, 7.3, 0], pole);
  p.wire([0, 7.3, 0], [0.55, 7.68, 0], pole);
  p.wire([0.55, 7.68, 0], [2.5, 7.76, 0], pole);
}

export function streetLamps(m: Model, night: boolean, assets?: Actor[]) {
  // One mesh for every post with the same signs, or none.
  const meshes = new Map<string, Mesh>();
  for (const [i, { x, z, angle }] of streetLights.entries()) {
    const signs = signsOn[i], key = signs.join(), p = m.at(x, 0, z, angle);
    const shape = (p: Model) => {
      lampPost(p, night);
      for (const [kind, y] of signs) sign(p, kind, y);
    };
    if (assets) {
      let mesh = meshes.get(key);
      if (!mesh) meshes.set(key, (mesh = levels(model(shape), THIN, model((p) => {
        farLamp(p, night);
        for (const [kind, y] of signs) farSign(p, kind, y);
      }))));
      asset(assets, p, 'pole', 0.28, 0.28, mesh);
    } else shape(p);
    if (night) {
      p.light(2.92, 7.56, 0);
      if (assets) assets[assets.length - 1].bulb = p.mesh.lights!.length - 1;
    }
  }
}

// A traffic light. The head stands on a black board with a white edge, which is
// what shows of it from the side and from behind. Lamps are eight-sided under a
// hood, and those that are off keep a trace of their colour.
const colours = ['red', 'amber', 'green'] as const;
const shining = [0x1ff3121, 0x1ffb020, 0x143ff97], unlit = [0x56282d, 0x57452a, 0x24493d];
const round = (p: Model, y: number, r: number, d: number, colour: number) =>
  p.face(Array.from({ length: 8 }, (_, i): Point =>
    [r * Math.cos((i + 0.5) * PI / 4), y + r * Math.sin((i + 0.5) * PI / 4), d]), colour);
function lights(m: Model, phase: number, across: boolean, off = false) {
  const state = signal(phase, across);
  m.box(-0.15, 0.1, -0.15, 0.3, 0.1, 0.3, metal);
  m.box(-0.08, 0.1, -0.08, 0.16, 4.4, 0.16, pole);
  m.wire([0, 0.1, 0], [0, 4.5, 0], pole);
  // The board, the housing and its three lamps.
  m.box(-0.41, 2.86, 0.02, 0.82, 1.84, 0.05, white);
  m.box(-0.36, 2.91, 0.01, 0.72, 1.74, 0.07, dark);
  m.box(-0.24, 2.97, -0.2, 0.48, 1.62, 0.4, 0x343842);
  for (const [index, colour] of colours.entries()) {
    const y = 4.3 - index * 0.52, on = !off && state.colour === colour;
    round(m, y, 0.2, 0.215, on ? shining[index] : unlit[index]);
    m.box(-0.2, y + 0.18, 0.2, 0.4, 0.05, 0.2, dark);
  }
  // The one for people on foot, red over green, for both sides of the crossing.
  m.box(-0.19, 1.86, -0.17, 0.38, 0.74, 0.34, dark);
  for (const angle of [0, PI]) {
    const p = m.at(0, 0, 0, angle);
    round(p, 2.41, 0.14, 0.185, off || state.walk ? unlit[0] : 0x1ff3825);
    round(p, 2.06, 0.14, 0.185, off || !state.walk ? unlit[2] : 0x159ff89);
  }
  // The button to ask for it.
  m.box(-0.1, 1.02, -0.13, 0.2, 0.27, 0.26, gold);
}

// The same from where the post is a line and a lamp is three pixels across: its board and
// housing, the three lamps, and the one that is lit of those for people on foot.
const square = (p: Model, y: number, r: number, d: number, colour: number) => p.wall(-r, y - r, d, 2 * r, 2 * r, colour);
function farLights(m: Model, phase: number, across: boolean, off = false) {
  const state = signal(phase, across);
  m.wire([0, 0.1, 0], [0, 4.5, 0], pole);
  m.wall(-0.41, 2.86, 0.045, 0.82, 1.84, white);
  for (const z of [0.01, 0.08]) m.wall(-0.36, 2.91, z, 0.72, 1.74, dark);
  m.box(-0.24, 2.97, -0.2, 0.48, 1.62, 0.4, 0x343842);
  for (const [index, colour] of colours.entries())
    square(m, 4.3 - index * 0.52, 0.18, 0.215, !off && state.colour === colour ? shining[index] : unlit[index]);
  m.box(-0.19, 1.86, -0.17, 0.38, 0.74, 0.34, dark);
  block(m, [0, 1.29, 0.13, 0.1], [0, 1.02, 0.13, 0.1], gold, { lids: 0 });
  if (!off) for (const angle of [0, PI]) square(m.at(0, 0, 0, angle), state.walk ? 2.06 : 2.41, 0.125, 0.185, state.walk ? 0x159ff89 : 0x1ff3825);
}
const signalOf = (phase: number, off = false) =>
  levels(model((m) => lights(m, phase, false, off)), THIN, model((m) => farLights(m, phase, false, off)));

// A signal with the power gone, and what is left of a post that was hit.
export const deadSignal = signalOf(0, true);
export const stump = model(m => {
  m.box(-0.15, 0, -0.15, 0.3, 0.55, 0.3, metal);
  m.box(-0.17, 0.35, -0.17, 0.34, 0.11, 0.34, 0xffae24);
  m.wire([0, 0.55, 0], [0.19, 0.84, 0], dark);
});

// Green, green with the walking figure lit, amber and red.
export const lamps = [0, 3, 22, 25].map((t) => signalOf(t));
export function lightMesh(t: number, across: boolean) {
  const { colour, walk } = signal(t, across);
  return lamps[colour === 'red' ? 3 : colour === 'amber' ? 2 : walk ? 1 : 0];
}

export const crate = model(m => {
  m.box(-0.43, 0, -0.43, 0.86, 0.85, 0.86, 0xb66936);
  for (const s of [-1, 1]) {
    m.box(s * 0.28 - 0.05, 0, -0.44, 0.1, 0.87, 0.88, 0xf2bc74);
    m.box(-0.44, 0, s * 0.28 - 0.05, 0.88, 0.865, 0.1, 0x73432a);
  }
});
