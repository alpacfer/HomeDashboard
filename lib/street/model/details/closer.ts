// What is already there and gets a better form close by: leaves that stand out of a hedge,
// the pickets of a fence, the bars of a railing, and the twigs of a tree. It is laid over the
// plain one, which stays as it is.
import { Model, texture, type Mesh, type Texture } from '@/lib/street/render';
import { frontOf, fenceSize } from '@/lib/street/town/fronts';
import type { Hedge, House, Tree } from '@/lib/street/town/tiles';
import { plotOf } from '@/lib/street/town/plots';
import { leaves, PI, white } from '../materials';
import { home } from '../town/homes';
import type { Opening } from '../town/homes/openings';
import { dress, mast } from './doors';
import { cards, chanceOf } from './kit';
import { crown, overgrow } from './leaves';

const none = new Uint8Array(128 * 128);
// Pointed boards of 9 cm with a gap between them, and bars of iron.
const pickets: Texture = { ...texture(1.12, (x, y) => (x % 16 < 10 && y > Math.abs((x % 16) - 4.5) * 1.6 ? 15 + (x % 16 === 9 ? -3 : 0) : 0)), coarse: none };
const bars: Texture = { ...texture(1.2, (x) => (x % 13 < 2 ? 14 : 0)), coarse: none };
// The ends of split sticks, no two as long.
const ends: Texture = { ...texture(1.3, (x, y) => (x % 9 >= 2 && y > (((x / 9) | 0) * 37) % 17 ? 13 : 0)), coarse: none };

// A hedge in lengths, each of which is dressed by itself. They end where the pattern on them
// does.
export function lengths(o: Hedge): [number, number][] {
  const { kind } = frontOf(o), step = kind === 'pickets' ? 4.48 : kind === 'iron' || kind === 'railing' ? 4.8 : kind === 'paling' ? 3.9 : 4.2, n = Math.max(1, Math.round(o.length / step));
  return Array.from({ length: n }, (_, i) => [i * step, i === n - 1 ? o.length : (i + 1) * step]);
}
export function hedge(m: Model, o: Hedge, start = 0, end = o.length) {
  const { kind, height: h, over, luck, seen } = frontOf(o), p = m.at(o.x, 0, o.z, o.angle), half = fenceSize(kind)[1] / 2, green = !seen && luck % 9 === 0 ? 0x86703f : [0x64803c, 0x748b46, 0x557338, 0x7f904e, 0x5f7a45][luck % 5];
  const both = (y: number, high: number, off: number, colour: number, tex: Texture, from = start, to = end) => {
    p.wall(from, y, off, to - from, high, colour, tex);
    p.at(to, 0, -off, PI).wall(0, y, 0, to - from, high, colour, tex);
  };
  const grown = (low: number, top: number, off: number) => overgrow(p, o.length, start, end, low, top, off, green);
  if (kind === 'low' || kind === 'hedge' || kind === 'tall') grown(0, h, half);
  else if (over > h) grown(kind === 'paling' || kind === 'boards' ? h * 0.8 : h, over, 0.32);
  if (kind === 'pickets') both(0.06, h, 0.06, white, pickets);
  else if (kind === 'iron' || kind === 'railing') both(kind === 'iron' ? 0.12 : 0.36, h - (kind === 'iron' ? 0.12 : 0.36), 0.01, 0x2e3138, bars);
  else if (kind === 'paling') both(h - 0.02, 0.14, 0.03, 0x8b7a63, ends);
  else if (kind === 'boards') p.box(start, h, -0.07, end - start, 0.05, 0.14, 0x4a4540);
}

export function tree(m: Model, o: Tree) {
  const r = chanceOf(Math.round(o.x * 11 + o.z * 5)), p = m.at(o.x, 0, o.z), h = o.height;
  if (o.kind === 'spruce' || o.kind === 'column') {
    const w = o.kind === 'column' ? h * 0.32 : h * 0.52;
    return cards(p, 3, w, o.kind === 'column' ? 0 : h * 0.05, h * (o.kind === 'column' ? 1.02 : 0.98), 0x466a44, o.kind === 'column' ? leaves : needles, r.rng());
  }
  const wide = h * { fruit: 1, round: 0.85, birch: 0.55, pine: 0.62, bush: 1.3 }[o.kind], low = h * { fruit: 0.3, round: 0.2, birch: 0.22, pine: 0.42, bush: 0 }[o.kind], colour = r.pick([0x6e8a3f, 0x7d9447, 0x66813f]);
  crown(p, r, h, wide, low, o.kind === 'bush' ? 0 : 4, 0.16, o.kind === 'birch' ? 0xc9c6bb : 0x574032, colour);
}
// The boughs of a spruce, layer upon layer.
const needles: Texture = { ...texture(1, (x, y) => {
  const layer = (y % 20) / 20, half = (y / 128) * 62 * (0.72 + 0.28 * layer) - ((x * 7 + y * 3) % 5);
  return Math.abs(x - 64) < half ? 10 + 5 * layer + ((x * 5 + y * 11) % 7) * 0.5 : 0;
}), coarse: undefined };

// A house from close by: the sills and bars of its windows, what is at its door, its gutters.
// It is built once more to hear where everything is, on a mesh that is then thrown away: every
// step says how many faces it has built like that.
const ENOUGH = 12;
export function* fronts(m: Model, o: House, night: boolean, note: Opening[] = []): Generator<number, void> {
  if (o.style === 'shed' || o.style === 'garage') return;
  const scratch: Mesh = [], plot = plotOf(o);
  scratch.land = m.mesh.land;
  home(new Model(scratch), o, night, note);
  const built = scratch.length;
  scratch.length = 0;
  yield built;
  const eaves = note.find((one) => one.kind === 'eaves');
  for (let i = 0; i < note.length; i += ENOUGH) {
    const last = i + ENOUGH >= note.length;
    dress(note, plot.seed, plot.foot, night, i, last ? note.length : i + ENOUGH);
    if (last && eaves && chanceOf(plot.seed ^ 77).rng() < 0.4) mast(eaves.m, eaves.x + eaves.w / 2, eaves.h - 0.15, (eaves.z - 0.33) / 2, plot.seed);
    for (const face of scratch) m.mesh.push(face);
    scratch.length = 0;
    yield 0;
  }
}
export function house(m: Model, o: House, night: boolean, note: Opening[] = []) {
  for (const steps = fronts(m, o, night, note); !steps.next().done;);
}
