// The offices between Ellegårdsvej and the railway: a long building of black brick, three
// storeys at the end by the crossing and two in the rest, with a roof on which stonecrop
// grows, and the paved yard behind it.
import { type Model, type Texture, texture } from '@/lib/street/render';
import { land } from '@/lib/street/land';
import { ordinary } from '@/lib/street/town/places';
import { motorwayCars, distantCars } from '../vehicles';
import { brick, lawn, metal, paving, PI, reflection } from '../materials';
import { lay } from './ground';
import { put } from './kerbside';
import type { Work } from './railway';

const BLACK = 0x45413f, RIM = 0x2b2c31, STONECROP = 0x8a6f45, STOREY = 3.3;
// The windows of one storey, to be laid over the brick: two and one by turns, in light frames.
const row: Texture = texture(5.6, (x, y) => {
  const v = (y * 5.6) / STOREY;
  if (v < 26 || v > 96) return 0;
  const pane = (from: number, to: number, bars: readonly number[]) =>
    x < from || x > to ? 0 : x < from + 3 || x > to - 3 || v < 30 || v > 92 || bars.some((at) => Math.abs(x - at) < 1.6) ? 17 : 6 + (v - 30) / 14 + ((x + v) % 40 < 7 ? 3 : 0);
  return pane(8, 68, [38]) || pane(88, 116, []);
});
const PANE = 0xa9b8c0;

const origin = { x: -714.5, z: -670.2, angle: Math.atan2(59.5, 35.4) } as const, LONG = 73.5, DEEP = 10.3, HIGH = 21, STAIRS = 3.6;
function block(m: Model, x: number, long: number, storeys: number, ends: readonly boolean[]) {
  const h = storeys * STOREY + 0.6;
  m.box(x, -3, -DEEP, long, h + 3, DEEP, BLACK, brick);
  for (let i = 0; i < storeys; i++) {
    const y = i * STOREY + 0.2;
    // In whole windows: what is left over at the end stays brick.
    const wide = Math.floor(long / 5.6) * 5.6, from = x + (long - wide) / 2;
    m.wall(from, y, 0.03, wide, STOREY, PANE, row);
    m.at(from + wide, 0, -DEEP - 0.03, PI).wall(0, y, 0, wide, STOREY, PANE, row);
    if (ends[0]) m.at(x - 0.03, 0, -DEEP + 2.3, PI / 2).wall(0, y, 0, 5.6, STOREY, PANE, row);
    if (ends[1]) m.at(x + long + 0.03, 0, -2.3, -PI / 2).wall(0, y, 0, 5.6, STOREY, PANE, row);
  }
  m.box(x - 0.15, h, -DEEP - 0.15, long + 0.3, 0.28, DEEP + 0.3, RIM);
  m.floor(x + 0.35, h + 0.3, -DEEP + 0.35, long - 0.7, DEEP - 0.7, STONECROP, lawn);
}
function building(m: Model, night: boolean) {
  const p = m.level(land(-692, -645)).at(origin.x, 0, origin.z, origin.angle);
  // Along x, with the road on the side of -z.
  block(p, 0, HIGH, 3, [true, false]);
  block(p, HIGH + STAIRS, LONG - HIGH - STAIRS, 2, [false, true]);
  // The stairs between the two are all glass, and light at night.
  const h = 3 * STOREY - 0.2, pane = night ? 0x1c8b98a : 0x7d93a3;
  p.box(HIGH, -3, -DEEP + 0.5, STAIRS, h + 3, DEEP - 1, RIM);
  for (const q of [p.at(HIGH, 0, -0.47), p.at(HIGH + STAIRS, 0, -DEEP + 0.47, PI)]) for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++)
    q.wall(0.12 + i * 1.14, 0.15 + k * 3.2, 0, 1.06, 3.05, pane, reflection);
  p.box(HIGH - 0.4, 2.75, -DEEP - 1.3, STAIRS + 0.8, 0.18, 1.8, RIM);
  for (const x of [6, 13.5]) p.box(x, 3 * STOREY + 0.85, -7, 3.4, 1.5, 3.6, 0x6f7278);
  for (const x of [38, 58]) p.box(x, 2 * STOREY + 0.85, -6.6, 2.6, 1.1, 3, metal);
}
// Slabs where one parks behind the building, and those who work late.
function yard(m: Model) {
  lay(m, [[-712, 0.03, -665.6], [-679.1, 0.03, -605.8], [-685.7, 0.03, -602.2], [-718.6, 0.03, -662]], 0xa79f92, paving);
  const p = m.at(-715.9, 0, -661.4, origin.angle - 0.009);
  for (const [i, u] of [6, 12.4, 25, 38, 44.2, 57].entries()) {
    const x = p.x + p.c * u + p.s * 1.1, z = p.z + p.s * u - p.c * 1.1, make = ordinary[(i * 5 + 2) % ordinary.length];
    put(m, (i % 3 ? motorwayCars : distantCars)[make], x, 0.03, z, origin.angle + (i % 2 ? PI : 0));
  }
}
const at = (x: number, z: number, draw: (m: Model, night: boolean) => void): Work => (m, here, night) => {
  if (here(x, z)) draw(m, night);
};
export const offices: readonly Work[] = [at(-690, -645, building), at(-700, -642, yard)];
