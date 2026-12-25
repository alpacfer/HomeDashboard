// What the railway goes under: the station house, its forecourt and Vangedevej, which are
// one long low hall to a train; the road at the end of the line, where the trains are out of
// the picture; and the way for people under the tracks at Ellegårdsvej.
import { Model, solid, type Point } from '@/lib/street/render';
import { land } from '@/lib/street/land';
import { BED, brinkAt, DECK, edgeAt, FLOOR, GATE, halfAt, LENGTH, LIFT, STAIRS, TUNNEL, underpass } from '@/lib/street/town/rail';
import { asphalt, brick, lawn } from '../materials';
import { beside, daylight, pieces, sea, STONES, underLamps, type Here } from './railway';

const CONCRETE = 0xa39e94, INSIDE = 0x8f8a82, CEILING = 0x77736d, BULB = 0x1fff2c8, GLOW = 0x17a6748;

// A wall from one place by the line to another, from this height above the rails to that.
function wall(m: Model, d0: number, off0: number, d1: number, off1: number, low: number, high: number | readonly [number, number], colour: number, shade = 1, stuff = solid) {
  const [a, b] = typeof high === 'number' ? [high, high] : high;
  m.face([beside(d0, off0, a), beside(d1, off1, b), beside(d1, off1, low), beside(d0, off0, low)], colour, stuff, shade);
}

// The sides of an opening, and the wall over it: what holds back the slopes on either side.
function portal(m: Model, d: number, top: (off: number) => number, over: number, left?: readonly [number, number][]) {
  const high = TUNNEL.high, open = halfAt(d) + BED;
  for (const side of [-1, 1] as const) {
    const edge = side * open, out = side * (brinkAt(d, side) + 0.5);
    wall(m, d, edge, d, out, -STONES, [Math.max(top(edge), high), top(out)], CONCRETE, side > 0 ? 0.92 : 0.98);
  }
  for (const [from, to] of left ?? [[-open, open]]) {
    wall(m, d, from, d, to, high, over, CONCRETE, 0.98);
    // The edge that the rain runs off.
    wall(m, d - 0.02, from, d - 0.02, to, high, high + 0.16, 0x5e5a55);
  }
}

// At the station: the opening for each track, and between them what the stairs and the lift
// stand on.
function pier(deep: Model) {
  const high = TUNNEL.high, d = TUNNEL.from, end = edgeAt(d), sides = [STAIRS.off - STAIRS.half - 0.2, end] as const, back = d + 3;
  const south = halfAt(d) + BED;
  portal(deep, d + 0.03, () => 6.2, FLOOR, [[-south, sides[0]], [STAIRS.off + STAIRS.half + 0.2, south]]);
  // With the doorway of the lift in it.
  const { off, half } = LIFT, lintel = DECK + 2.12;
  wall(deep, d, sides[0], d, off - half, -STONES, high, INSIDE, 0.96);
  wall(deep, d, off + half, d, sides[1], -STONES, high, INSIDE, 0.96);
  wall(deep, d, off - half, d, off + half, lintel, high, INSIDE, 0.96);
  for (const side of [-1, 1]) wall(deep, d - 0.03, off + side * half, d - 0.03, off + side * (half + 0.14), DECK, lintel + 0.14, 0x5b6067);
  wall(deep, d - 0.03, off - half, d - 0.03, off + half, lintel, lintel + 0.14, 0x5b6067);
  wall(deep, d - 0.04, off - 0.24, d - 0.04, off + 0.24, lintel + 0.25, lintel + 0.6, 0x1e8e2d0);
  wall(deep, d, sides[0], back, sides[0], -STONES, high, INSIDE, 0.5);
  // The track beside it closes in already.
  wall(deep, d, sides[1], back, edgeAt(back), -STONES, high, INSIDE, 0.5);
  wall(deep, back, sides[0], back, edgeAt(back), -STONES, high, INSIDE, 0.35);
}

export function tunnel(m: Model, here: Here, night: boolean) {
  const deep = sea(m), [x, , z] = beside((TUNNEL.from + TUNNEL.to) / 2, 0, 0);
  if (!here(x, z)) return;
  const high = TUNNEL.high;
  for (const { from, to, bay } of pieces) {
    if (bay < 0 || from >= GATE.from) continue;
    const a = halfAt(from) + BED, b = halfAt(to) + BED, shade = daylight(bay);
    deep.face([beside(from, -a, high), beside(to, -b, high), beside(to, b, high), beside(from, a, high)], CEILING, solid, shade * 0.8);
    for (const side of [-1, 1]) {
      wall(deep, from, side * a, to, side * b, -STONES, high, INSIDE, shade * (side > 0 ? 1.02 : 0.94), brick);
      // A lamp on the wall in every bay, and what it lights up round itself.
      const middle = (from + to) / 2, off = side * ((a + b) / 2 - 0.05);
      wall(deep, middle - 1.6, off, middle + 1.6, off, 1.2, 3.5, GLOW, 0.55 + 0.45 * shade);
      wall(deep, middle - 0.45, off * 0.993, middle + 0.45, off * 0.993, 2.55, 2.75, BULB);
    }
    // The columns stand between the tracks.
    if (bay > 0) {
      const p = beside(from, 0, 0), q = beside(to, 0, 0), post = deep.at(p[0], p[1], p[2], Math.atan2(q[2] - p[2], q[0] - p[0]));
      const n = m.mesh.length;
      for (const side of bay < 5 ? [-1, 1] : [0]) post.box(-0.25, -STONES, side * 1.7 - 0.25, 0.5, high + STONES, 0.5, CONCRETE);
      for (let i = n; i < m.mesh.length; i++) m.mesh[i].shade *= shade;
    }
  }
  underLamps(deep, night, () => pier(deep));
  // And on the other side of the road.
  portal(deep, TUNNEL.to + 0.1, (at) => {
    const p = beside(TUNNEL.to, at, 0);
    return land(p[0], p[2]) - p[1] + 0.02;
  }, 6.15);
}

// The end of the line: a road goes over it on a bank of earth, and behind that is nothing.
export function gate(m: Model, here: Here) {
  const { from, high } = GATE, middle = beside(from, 0, 0);
  if (!here(middle[0], middle[2])) return;
  const deep = sea(m), half = halfAt(from) + BED, top = high + 1.15, to = LENGTH - 0.4;
  const ground = (d: number, off: number): Point => {
    const p = beside(d, off, 0);
    return [p[0], land(p[0], p[2]) - 0.02, p[2]];
  };
  for (const side of [-1, 1]) {
    const wide = side * (half + 1.6);
    wall(deep, from, side * half, from, wide, -STONES, top, CONCRETE, 0.95);
    wall(deep, from, side * half, to, side * half, -STONES, high, INSIDE, 0.3);
    // What holds the bank back beside the tracks.
    deep.face([beside(from, wide, top - 0.1), ground(from - 9, wide), ground(from, wide), beside(from, wide, -STONES)], CONCRETE, solid, side > 0 ? 0.7 : 0.8);
    // The bank, from the road down to the fields: its face, and the way up along the road.
    deep.face([beside(from, wide, top - 0.1), ground(from + 2, side * 40), ground(from - 9, side * 26), ground(from - 9, wide)], 0x6d7f42, lawn, side > 0 ? 0.92 : 0.84);
    deep.face([beside(from, wide, top - 0.1), beside(to, wide, top - 0.1), ground(to, side * 42), ground(from + 2, side * 40)], 0x778b48, lawn, 1);
  }
  wall(deep, from, -half, from, half, high, top, CONCRETE, 0.98);
  wall(deep, from - 0.02, -half, from - 0.02, half, high, high + 0.16, 0x5e5a55);
  wall(deep, to, -half, to, half, -STONES, high, 0x141318, 0.4);
  deep.face([beside(from, -half, high), beside(to, -half, high), beside(to, half, high), beside(from, half, high)], CEILING, solid, 0.25);
  deep.face([beside(from, -half - 1.6, top), beside(to, -half - 1.6, top), beside(to, half + 1.6, top), beside(from, half + 1.6, top)], 0x777078);
  wall(deep, from, -half - 1.6, from, half + 1.6, top, top + 1.05, 0x9b978f, 1);
}

// Steps from one height up to another. Along x, from 0 to `long`, so many metres wide.
export function steps(p: Model, long: number, low: number, high: number, half: number, colour: number, tall = 0.17) {
  const count = Math.max(1, Math.round((high - low) / tall)), run = long / count, rise = (high - low) / count;
  for (let i = 0; i < count; i++) {
    const x = i * run, y = low + (i + 1) * rise;
    p.face([[x, y, -half], [x, y, half], [x, y - rise, half], [x, y - rise, -half]], colour, solid, 0.72);
    p.face([[x, y, -half], [x + run, y, -half], [x + run, y, half], [x, y, half]], colour, solid, 1);
  }
}

// Under the tracks at Ellegårdsvej: down some steps on the side of the houses, through a
// tunnel that is lit day and night, and up to the road between two walls.
export function footTunnel(m: Model, here: Here) {
  const [[ax, az], [bx, bz]] = underpass.steps, [, [cx, cz]] = underpass.tunnel, [, [dx, dz]] = underpass.path;
  if (!here((bx + cx) / 2, (bz + cz) / 2)) return;
  const deep = sea(m), { half, floor, fall } = underpass, room = 2.3;
  // The paths that lead there, on the ground.
  for (const [[x0, z0], [x1, z1]] of [underpass.west, [underpass.path[1], underpass.path[2]]] as const) {
    const p = m.at(x0, 0, z0, Math.atan2(z1 - z0, x1 - x0)), long = Math.hypot(x1 - x0, z1 - z0);
    p.floor(0, 0.016, -half + 0.2, long, 2 * half - 0.4, 0x8d8785, asphalt);
  }
  const going = (x0: number, z0: number, x1: number, z1: number) => ({ p: deep.at(x0, 0, z0, Math.atan2(z1 - z0, x1 - x0)), long: Math.hypot(x1 - x0, z1 - z0) });
  const earth = (p: Model, x: number, z: number) => land(p.x + p.c * x - p.s * z, p.z + p.s * x + p.c * z);
  // The walls of a cutting, up to a little over the ground, with a rail on them.
  const sides = (p: Model, long: number, from: number, to: number) => {
    for (const side of [-1, 1]) for (let i = 0; i < 2; i++) {
      const [x0, x1] = [(i * long) / 2, ((i + 1) * long) / 2], [y0, y1] = [x0, x1].map((x) => earth(p, x, side * half) + 0.12), under = (x: number) => from + (x / long) * (to - from);
      p.face([[x0, y0, side * half], [x1, y1, side * half], [x1, under(x1) - 0.1, side * half], [x0, under(x0) - 0.1, side * half]], CONCRETE, solid, side > 0 ? 0.8 : 0.95);
      for (const up of [0.55, 1]) p.wire([x0, y0 + up, side * (half + 0.06)], [x1, y1 + up, side * (half + 0.06)], 0x4d5a63);
      p.wire([x0, y0, side * (half + 0.06)], [x0, y0 + 1, side * (half + 0.06)], 0x4d5a63);
    }
  };
  const west = going(bx, bz, ax, az), top = land(ax, az) + 0.02;
  steps(west.p, west.long, floor, top, half, 0xb9b4aa, 0.2);
  sides(west.p, west.long, floor, top);
  const under = going(bx, bz, cx, cz), bays = 4;
  for (let i = 0; i < bays; i++) {
    const [x0, x1] = [(i * under.long) / bays, ((i + 1) * under.long) / bays], [y0, y1] = [x0, x1].map((x) => floor - (x / under.long) * fall), shade = i === 0 || i === bays - 1 ? 0.6 : 0.45;
    under.p.face([[x0, y0, -half], [x1, y1, -half], [x1, y1, half], [x0, y0, half]], 0x8d8785, solid, shade);
    under.p.face([[x0, y0 + room, -half], [x1, y1 + room, -half], [x1, y1 + room, half], [x0, y0 + room, half]], 0xb9b4aa, solid, shade * 0.9);
    for (const side of [-1, 1]) under.p.face([[x0, y0 + room, side * half], [x1, y1 + room, side * half], [x1, y1, side * half], [x0, y0, side * half]], [0xc9b98f, 0x8fb0a8, 0xc98f7a, 0x9aa7c0][i], solid, shade * 1.2);
    under.p.face([[(x0 + x1) / 2 - 0.5, (y0 + y1) / 2 + room - 0.03, -0.1], [(x0 + x1) / 2 + 0.5, (y0 + y1) / 2 + room - 0.03, -0.1], [(x0 + x1) / 2 + 0.5, (y0 + y1) / 2 + room - 0.03, 0.1], [(x0 + x1) / 2 - 0.5, (y0 + y1) / 2 + room - 0.03, 0.1]], BULB);
  }
  // Over the mouth at either end.
  for (const [x, y] of [[0, floor], [under.long, floor - fall]] as const) {
    const high = Math.max(earth(under.p, x, 0), y + room) + 0.35;
    under.p.face([[x, high, -half - 0.3], [x, high, half + 0.3], [x, y + room, half + 0.3], [x, y + room, -half - 0.3]], CONCRETE, solid, 0.95);
    for (const up of [0.55, 1]) under.p.wire([x, high + up, -half], [x, high + up, half], 0x4d5a63);
  }
  const up = going(cx, cz, dx, dz), out = land(dx, dz) + 0.02;
  up.p.face([[0, floor - fall, -half], [up.long, out, -half], [up.long, out, half], [0, floor - fall, half]], 0x8d8785, solid);
  sides(up.p, up.long, floor - fall, out);
}
