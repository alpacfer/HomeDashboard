// What stands on the pavement or is set down on the road: bus shelters, street
// lamps, traffic lights, and the ramp and crates of the street's events. The
// shelters and lamps are drawn into the block; a mesh the frame places or swaps
// is made once here.

import { HALF_WIDTH, RISE, RUN } from '@/lib/street/events';
import { Model, type Point } from '@/lib/street/render';
import { streetLights, signal } from '@/lib/street/traffic';
import { PI, white, metal, dark, gold } from './materials';
import { model } from './shapes';
import { type Actor, asset, obstacle } from './actor';

// The yellow post where a bus stops.
export function busPost(m: Model, assets?: Actor[]) {
  obstacle(assets, m.at(2.94, 0, 0.56), 0.14, 0.14);
  m.box(2.88, 0.12, 0.5, 0.12, 3, 0.12, metal);
  m.box(2.52, 2.59, 0.48, 0.8, 0.69, 0.15, gold);
  m.box(2.6, 2.69, 0.45, 0.64, 0.21, 0.23, dark);
}

export function shelter(m: Model, assets?: Actor[]) {
  obstacle(assets, m.at(0, 0, 1.58), 4.9, 0.66);
  m.box(-2.4, 0.15, 1.83, 4.8, 2.23, 0.1, 0x657981);
  for (const x of [-2.45, 0, 2.38]) m.box(x, 0.1, 1.8, 0.09, 2.4, 0.21, dark);
  m.box(-2.55, 2.42, 0.25, 5.1, 0.18, 1.91, dark);
  m.box(-1.9, 0.54, 1.27, 3.8, 0.09, 0.51, 0xb78050);
}

export function streetLamps(m: Model, night: boolean, assets?: Actor[]) {
  const shape = (p: Model) => {
    p.box(-0.08, 0, -0.08, 0.16, 7.8, 0.16, metal);
    p.box(-0.14, 0.12, -0.14, 0.28, 0.84, 0.28, dark);
    p.box(0, 7.72, -0.06, 3, 0.1, 0.12, metal);
    p.box(2.42, 7.62, -0.23, 1, 0.16, 0.46, metal);
    p.box(2.48, 7.55, -0.19, 0.88, 0.08, 0.38, night ? 0x1fff2c1 : white);
  };
  const mesh = model(shape);
  const fixture = (p: Model) => {
    if (assets) asset(assets, p, 'pole', 0.28, 0.28, mesh);
    else shape(p);
    if (night) {
      p.light(2.92, 7.56, 0);
      if (assets) assets[assets.length - 1].bulb = p.mesh.lights!.length - 1;
    }
  };
  for (const light of streetLights) fixture(m.at(light.x, 0, light.z, light.angle));
}

function lights(m: Model, phase: number, across: boolean, off = false) {
  const state = signal(phase, across);
  m.box(-0.08, 0.1, -0.08, 0.16, 4.32, 0.16, dark);
  m.box(-0.33, 2.95, -0.16, 0.66, 1.62, 0.35, dark);
  m.at(0, 0, -0.17, PI).wall(-0.25, 3, 0, 0.5, 1.52, 0x353942);
  for (const y of [3.15, 4.27]) m.box(-0.11, y, -0.235, 0.22, 0.11, 0.08, metal);
  m.box(-0.29, 3.01, 0.19, 0.58, 1.49, 0.02, metal);
  for (const [index, colour] of ['red', 'amber', 'green'].entries()) {
    const value = !off && state.colour === colour ? [0x1ff3121, 0x1ffb020, 0x143ff97][index] : 0x25212b;
    m.box(-0.19, 4.03 - index * 0.46, 0.2, 0.38, 0.38, 0.06, value);
  }
  m.box(-0.25, 1.86, -0.14, 0.5, 0.68, 0.3, dark);
  m.wall(-0.14, 2, 0.17, 0.28, 0.4, off ? dark : state.walk ? 0x159ff89 : 0x1ff3825);
}

// A signal with the power gone, and what is left of a post that was hit.
export const deadSignal = model(m => lights(m, 0, false, true));
export const stump = model(m => {
  m.box(-0.15, 0, -0.15, 0.3, 0.55, 0.3, metal);
  m.box(-0.17, 0.35, -0.17, 0.34, 0.11, 0.34, 0xffae24);
  m.wire([0, 0.55, 0], [0.19, 0.84, 0], dark);
});

// Green, green with the walking figure lit, amber and red.
export const lamps = [0, 3, 22, 25].map((t) => model((m) => lights(m, t, false)));
export function lightMesh(t: number, across: boolean) {
  const { colour, walk } = signal(t, across);
  return lamps[colour === 'red' ? 3 : colour === 'amber' ? 2 : walk ? 1 : 0];
}

export const jump = model(m => {
  const w = HALF_WIDTH;
  const strip = (a: number, b: number, colour: number) => {
    const y = (x: number) => RISE * x / RUN;
    m.face([[a, y(a), -w], [b, y(b), -w], [b, y(b), w], [a, y(a), w]], colour);
  };
  for (const s of [-1, 1]) {
    m.face([[0, 0, s*w], [RUN, RISE, s*w], [RUN, 0, s*w]], 0xe87523);
    m.wire([0, 0.03, s*w], [RUN, RISE + 0.03, s*w], white);
  }
  m.face([[RUN, 0, -w], [RUN, 0, w], [RUN, RISE, w], [RUN, RISE, -w]], metal);
  for (let i = 0; i < 3; i++) {
    strip(i * 2, i * 2 + 1.65, 0x40394d);
    strip(i * 2 + 1.65, i * 2 + 2, 0xffbc28);
    for (const s of [-1, 1]) {
      const p = (x: number, z: number): Point => [x, 0.025 + x * RISE / RUN, s*z];
      const a = i * 2;
      m.face([p(a + 0.16, 1), p(a + 0.9, 0), p(a + 1.37, 0), p(a + 0.63, 1)], 0xffda49);
    }
  }
});
export const crate = model(m => {
  m.box(-0.43, 0, -0.43, 0.86, 0.85, 0.86, 0xb66936);
  for (const s of [-1, 1]) {
    m.box(s * 0.28 - 0.05, 0, -0.44, 0.1, 0.87, 0.88, 0xf2bc74);
    m.box(-0.44, 0, s * 0.28 - 0.05, 0.88, 0.865, 0.1, 0x73432a);
  }
});
