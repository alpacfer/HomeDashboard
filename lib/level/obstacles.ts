/**
 * The bag's newer obstacles, drawn: a shaft, ropes, a mine cart, a pipe, a
 * boulder, a wrecking ball, a seesaw, barrels, a handrail, steam vents, a
 * drawbridge, a loop, mushrooms, doors, a crab, a pogo stick, and those that
 * belong to one backdrop. Pure: it paints into a frame, like level-draw.ts,
 * which calls it for every prop of these kinds. Where a thing moves, where it
 * is comes from level-world.ts, so a test can ask the same question.
 *
 * Each is drawn once behind her and, for the few she goes into or behind (a
 * pipe, a mine cart, a hole in a wall), once more in front of her.
 */

import {
  seesawHeight, avalancheFront, AVALANCHE_TALL, pipeLift, BASE, boulderX, boulderY, BOULDER_RADIUS, CART_FLOOR, CART_WIDTH_MINE, cartX, crabX, CRAB_TALL, girderX, HUD_HEIGHT, hookX,
  WATER_TOP, wreckAngle, WRECK_BALL, type Level, type Prop,
} from './world';
import { drawLine, fillEllipse, fillRect, FONT_TEXT, setPixel, type Frame, type Rgb } from '@/lib/shared/pixel';
import { PALETTE } from '@/lib/shared/tv-art';

const P = PALETTE;
type Of<K extends Prop['kind']> = Extract<Prop, { kind: K }>;
const mod = (value: number, by: number) => ((value % by) + by) % by;
const between = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
// Where her paws are drawn, from where she is drawn: as level-draw.ts puts them.
const PAWS_X = -2, PAWS_Y = 26;

export const OBSTACLE_KINDS: ReadonlyArray<Prop['kind']> = [
  'shaft', 'swing', 'minecart', 'pipe', 'pool', 'boulder', 'wrecking', 'seesaw', 'blaster', 'rail', 'vent', 'drawbridge', 'loop', 'mushroom', 'mousehole',
  'portal', 'crab', 'pogo', 'chimney', 'toadstool', 'timber', 'girder', 'neon', 'swan', 'hook', 'avalanche', 'skijump', 'chairlift',
];
// Drawn again over her: what she goes into or behind.
export const FRONT_KINDS: ReadonlyArray<Prop['kind']> = ['pipe', 'minecart', 'mousehole'];

// A thick line, a pixel square at every step of it: what is rotated (a plank,
// a felled tree, a barrel) has no holes in it at any angle.
function thick(frame: Frame, x0: number, y0: number, x1: number, y1: number, size: number, colour: Rgb) {
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
  for (let i = 0; i <= steps; i++) {
    const x = Math.round(x0 + (x1 - x0) * i / steps), y = Math.round(y0 + (y1 - y0) * i / steps);
    fillRect(frame, x, y, x + size, y + size, colour);
  }
}
// A puff of steam or smoke, round and soft at its edge.
function puff(frame: Frame, x: number, y: number, r: number, colour: Rgb, edge: Rgb) {
  fillEllipse(frame, x, y, r + 1, r + 1, edge);
  fillEllipse(frame, x, y, r, r, colour);
}

// ---------- what each one is painted in and built of ----------

// The colourways an obstacle can be painted in, one for each of PAINTS in
// level-world.ts, lit side first: a glint, the light, the body and the shade.
type Paint = readonly [Rgb, Rgb, Rgb, Rgb];
export const PAINT: readonly Paint[] = [
  [P.lime, P.leaf, P.green, P.forest],
  [P.blush, P.red, P.wine, P.plum],
  [P.sky, P.azure, P.blue, P.navy],
  [P.cream, P.yellow, P.amber, P.oak],
  [P.white, P.silver, P.grey, P.slate],
  [P.lilac, P.violet, P.purple, P.plum],
  [P.petal, P.pink, P.magenta, P.wine],
  [P.yellow, P.amber, P.orange, P.wine],
];
const paintOf = (paint: number) => PAINT[mod(paint, PAINT.length)];
// What a thing is built of, one for each of TINTS: its top, its body, the
// mortar between its courses, and the light along each course. Brick, grey
// stone, sandstone, stone grown over with moss, red brick and dark stone.
type Material = readonly [Rgb, Rgb, Rgb, Rgb];
export const MATERIALS: readonly Material[] = [
  [P.cream, P.oak, P.bark, P.tan],
  [P.white, P.grey, P.slate, P.silver],
  [P.cream, P.amber, P.oak, P.yellow],
  [P.leaf, P.grey, P.slate, P.silver],
  [P.blush, P.red, P.wine, P.blush],
  [P.lilac, P.purple, P.plum, P.violet],
];
export const materialOf = (tint: number) => MATERIALS[mod(tint, MATERIALS.length)];
// Courses of a material over a face from `x0` to `x1` and `y0` to `y1`, each
// half a block along from the one above, `course` tall and `block` long.
function coursed(frame: Frame, x0: number, y0: number, x1: number, y1: number, [, body, mortar, light]: Material, course = 6, block = 12) {
  fillRect(frame, x0, y0, x1, y1, body);
  for (let y = y0 + course - 1, row = 0; y < y1; y += course, row++) {
    fillRect(frame, x0, y, x1, y + 1, mortar);
    for (let u = x0 + (row % 2) * (block >> 1); u < x1; u += block) {
      fillRect(frame, u, Math.max(y0, y - course + 1), u + 1, y, mortar);
      if (u + 1 < x1) setPixel(frame, u + 1, Math.max(y0, y - course + 1), light);
    }
  }
}

// ---------- cranes ----------

// A crane's paint, lit side first: the light chord, the body and the shade.
type Ramp = readonly [Rgb, Rgb, Rgb];
const craneOf = (paint: number): Ramp => { const [glint, light, body] = paintOf(paint); return [glint, light, body]; };
// The trolley that runs along a jib's bottom chord, on two wheels.
function trolleyAt(frame: Frame, x: number, y: number) {
  fillRect(frame, x - 5, y, x + 6, y + 4, P.ink);
  fillRect(frame, x - 4, y + 1, x + 5, y + 3, P.grey);
  fillRect(frame, x - 4, y + 1, x + 5, y + 2, P.silver);
  for (const w of [x - 3, x + 3]) setPixel(frame, w, y, P.slate);
}
// A lattice tower from `top` down to the ground at `bottom`, `x` its left
// chord: two chords, a strut every panel and a brace across it, and the sky
// through the rest. A flat strip of paint reads as a pole, not a crane.
function craneMast(frame: Frame, x: number, top: number, bottom: number, [light, body, shade]: Ramp) {
  fillRect(frame, x - 1, top, x + 1, bottom, P.ink);
  fillRect(frame, x + 7, top, x + 9, bottom, P.ink);
  fillRect(frame, x, top, x + 1, bottom, light);
  fillRect(frame, x + 1, top, x + 2, bottom, body);
  fillRect(frame, x + 6, top, x + 7, bottom, shade);
  for (let y = top + 8, panel = 0; y < bottom - 2; y += 8, panel++) {
    fillRect(frame, x + 2, y, x + 6, y + 1, P.ink);
    fillRect(frame, x + 2, y + 1, x + 6, y + 2, body);
    // The brace, one way and then the other, up the tower.
    for (let k = 0; k < 6; k++) setPixel(frame, x + 2 + (panel % 2 ? 3 - Math.floor(k * 4 / 6) : Math.floor(k * 4 / 6)), y - 6 + k, shade);
  }
  // Bolted to a block on the ground.
  fillRect(frame, x - 4, bottom - 5, x + 12, bottom, P.ink);
  fillRect(frame, x - 3, bottom - 4, x + 11, bottom, P.grey);
  fillRect(frame, x - 3, bottom - 4, x + 11, bottom - 3, P.silver);
  fillRect(frame, x - 3, bottom - 1, x + 11, bottom, P.slate);
}
// Its jib from `x0` to `x1`, a truss six pixels deep with `y` its top, the
// cab under it at the mast, the apex over the mast with its pendants out to
// the tip, and a counterweight on the short arm.
function craneJib(frame: Frame, x0: number, x1: number, y: number, mast: number, [light, body, shade]: Ramp) {
  // The apex and its pendants, behind the jib.
  const apex = y - 12;
  drawLine(frame, mast + 4, apex, x0 + 2, y, P.slate);
  drawLine(frame, mast + 4, apex, x1 - 2, y, P.slate);
  for (const side of [0, 8]) drawLine(frame, mast + side, y, mast + 4, apex, P.ink);
  fillRect(frame, mast + 3, apex - 1, mast + 6, apex + 2, P.ink);
  setPixel(frame, mast + 4, apex, light);
  fillRect(frame, x0, y, x1, y + 1, P.ink);
  fillRect(frame, x0, y + 5, x1, y + 6, P.ink);
  fillRect(frame, x0, y + 1, x1, y + 2, light);
  fillRect(frame, x0, y + 4, x1, y + 5, shade);
  for (let u = x0, k = 0; u < x1; u += 3, k++) setPixel(frame, u + 1, y + 2 + (k % 2), body);
  for (let u = x0; u < x1; u += 6) fillRect(frame, u, y + 2, u + 1, y + 4, body);
  fillRect(frame, x0 - 1, y, x0, y + 6, P.ink);
  fillRect(frame, x1, y, x1 + 1, y + 6, P.ink);
  // The counterweight, slabs of concrete on the short arm.
  fillRect(frame, x1 - 9, y + 5, x1 + 1, y + 13, P.ink);
  fillRect(frame, x1 - 8, y + 6, x1, y + 12, P.grey);
  fillRect(frame, x1 - 8, y + 6, x1, y + 7, P.silver);
  fillRect(frame, x1 - 8, y + 9, x1, y + 10, P.slate);
  // The cab, hung under the jib on the mast, a face at its window.
  fillRect(frame, mast - 4, y + 5, mast + 5, y + 15, P.ink);
  fillRect(frame, mast - 3, y + 6, mast + 4, y + 14, body);
  fillRect(frame, mast - 3, y + 6, mast + 4, y + 7, light);
  fillRect(frame, mast - 2, y + 8, mast + 3, y + 12, P.azure);
  fillRect(frame, mast - 2, y + 8, mast + 3, y + 9, P.ice);
  setPixel(frame, mast + 1, y + 10, P.skin);
  setPixel(frame, mast + 1, y + 11, P.blue);
}

export function drawObstacle(frame: Frame, l: Level, prop: Prop, at: (x: number) => number, hx: number) {
  const x = at(prop.x), t = l.time;
  switch (prop.kind) {
    case 'shaft': drawShaft(frame, x, prop); break;
    case 'swing': drawSwing(frame, l, x, prop, hx); break;
    case 'minecart': drawTrack(frame, l, x, prop, at); break;
    case 'pool': drawPool(frame, x, prop, t); break;
    case 'boulder': drawBoulder(frame, l, x, prop, at); break;
    case 'wrecking': drawWrecking(frame, l, x, prop); break;
    case 'seesaw': drawSeesaw(frame, l, x, prop); break;
    case 'blaster': drawBlaster(frame, l, x, prop); break;
    case 'rail': drawRail(frame, x, prop); break;
    case 'vent': drawVent(frame, l, x, prop); break;
    case 'drawbridge': drawDrawbridge(frame, l, x, prop); break;
    case 'loop': drawLoop(frame, x, prop); break;
    case 'mushroom': drawMushroom(frame, l, x, prop); break;
    case 'mousehole': fillRect(frame, x + prop.w / 2 - 6, BASE - 14, x + prop.w / 2 + 6, BASE, P.night); break;
    case 'portal': drawPortal(frame, l, x, prop); break;
    case 'crab': drawCrab(frame, l, prop, at); break;
    case 'pogo': drawPogo(frame, l, x, prop); break;
    case 'chimney': drawChimney(frame, x, prop, t); break;
    case 'toadstool': drawToadstool(frame, l, x, prop); break;
    case 'timber': drawTimber(frame, l, x, prop); break;
    case 'girder': drawGirder(frame, l, prop, at); break;
    case 'neon': drawNeon(frame, l, x, prop); break;
    case 'swan': drawSwan(frame, l, x, prop); break;
    case 'hook': drawHook(frame, l, x, prop, at, hx); break;
    case 'avalanche': drawAvalanche(frame, l, prop, at); break;
    case 'skijump': drawSkijump(frame, x, prop); break;
    case 'chairlift': drawChairlift(frame, l, x, prop); break;
    case 'pipe': break;
    default: break;
  }
}

export function drawObstacleFront(frame: Frame, l: Level, prop: Prop, at: (x: number) => number) {
  const x = at(prop.x);
  if (prop.kind === 'pipe') drawPipe(frame, l, x, prop, at);
  if (prop.kind === 'minecart') drawCart(frame, l, prop, at);
  if (prop.kind === 'mousehole') drawMousehole(frame, l, x, prop);
}

// ---------- the general ones ----------

// The near wall of a shaft, hung from above, and the shaft behind it in shadow.
function drawShaft(frame: Frame, x: number, prop: Of<'shaft'>) {
  const bottom = BASE - 24, right = x + prop.w;
  fillRect(frame, x + 10, prop.top, right, BASE, P.plum);
  for (let y = prop.top + 3, row = 0; y < BASE; y += 6, row++) {
    fillRect(frame, x + 10, y, right, y + 1, P.night);
    for (let u = x + 12 + (row % 2) * 6; u < right; u += 12) fillRect(frame, u, y - 5, u + 1, y, P.night);
  }
  const material = materialOf(prop.tint);
  fillRect(frame, x - 1, prop.top - 1, x + 11, bottom + 1, P.ink);
  coursed(frame, x, prop.top, x + 10, bottom, material, 5, 10);
  fillRect(frame, x, prop.top, x + 10, prop.top + 2, P.leaf);
  for (let u = 1; u < 10; u += 3) fillRect(frame, x + u, prop.top + 2, x + u + 1, prop.top + 4 + (u % 2) * 2, P.green);
  fillRect(frame, x, bottom - 2, x + 10, bottom, material[2]);
}

// A rope from a timber over the water: to her paws while she swings on it,
// swinging to meet her before, and swinging on, slower, after she lets go.
function drawSwing(frame: Frame, l: Level, x: number, prop: Of<'swing'>, hx: number) {
  if (prop.bar) {
    for (const post of [x - 14, x + prop.bar + 14]) {
      fillRect(frame, post - 2, prop.y - 4, post + 3, WATER_TOP + 2, P.ink);
      fillRect(frame, post - 1, prop.y - 3, post + 2, WATER_TOP + 2, P.wood);
      fillRect(frame, post - 1, prop.y - 3, post, WATER_TOP + 2, P.oak);
    }
    const [, light, body, shade] = paintOf(prop.paint);
    fillRect(frame, x - 18, prop.y - 6, x + prop.bar + 19, prop.y + 1, P.ink);
    fillRect(frame, x - 17, prop.y - 5, x + prop.bar + 18, prop.y, body);
    fillRect(frame, x - 17, prop.y - 5, x + prop.bar + 18, prop.y - 4, light);
    fillRect(frame, x - 17, prop.y - 1, x + prop.bar + 18, prop.y, shade);
  }
  const on = l.pose === 'rope' && Math.abs(l.x - prop.x) <= prop.reach;
  let ex: number, ey: number;
  if (on) {
    ex = hx + PAWS_X + 1;
    ey = Math.round(l.y) - PAWS_Y;
  } else {
    const wide = Math.asin(Math.min(1, prop.reach / prop.length)), d = l.x < prop.x ? prop.x - prop.reach - l.x : l.x - prop.x - prop.reach;
    const angle = l.x < prop.x ? -wide * Math.cos(d / 10) : wide * Math.cos(d / 12) * Math.max(0, 1 - d / 140);
    ex = x + Math.round(prop.length * Math.sin(angle));
    ey = prop.y + Math.round(prop.length * Math.cos(angle));
  }
  drawLine(frame, x, prop.y, ex, ey, P.oak);
  drawLine(frame, x + 1, prop.y, ex + 1, ey, P.tan);
  fillRect(frame, x - 1, prop.y - 1, x + 3, prop.y + 2, P.slate);
  if (!on) fillRect(frame, ex - 1, ey - 1, ex + 2, ey + 2, P.wood);
}

// Rails on sleepers, broken over a gap, and the buffers at the end.
function drawTrack(frame: Frame, l: Level, x: number, prop: Of<'minecart'>, at: (x: number) => number) {
  const rail = prop.y - 4, gap0 = x + prop.gap, gap1 = gap0 + prop.gapW, end = x + prop.w;
  for (let u = x; u < end; u += 8) if (u + 4 <= gap0 || u >= gap1) fillRect(frame, u, rail + 2, u + 4, prop.y, P.oak);
  for (const [from, to] of [[x, gap0], [gap1, end]] as const) {
    fillRect(frame, from, rail, to, rail + 2, P.grey);
    fillRect(frame, from, rail, to, rail + 1, P.silver);
  }
  // Bent up where they break.
  setPixel(frame, gap0, rail - 1, P.grey);
  setPixel(frame, gap1 - 1, rail - 1, P.grey);
  fillRect(frame, end - 1, prop.y - 16, end + 5, prop.y, P.ink);
  fillRect(frame, end, prop.y - 15, end + 4, prop.y, P.red);
  fillRect(frame, end, prop.y - 11, end + 4, prop.y - 8, P.white);
  fillRect(frame, end - 3, prop.y - 15, end + 1, prop.y - 11, P.slate);
  // The cart, all of it behind her; drawCart puts its near side over her legs.
  const cx = at(cartX(l, prop)), floor = cartFloor(l, prop);
  fillRect(frame, cx - 1, floor - 10, cx + CART_WIDTH_MINE + 1, floor + 5, P.ink);
  fillRect(frame, cx, floor - 9, cx + CART_WIDTH_MINE, floor + 4, paintOf(prop.paint)[3]);
  for (const wheel of [cx + 5, cx + CART_WIDTH_MINE - 5]) {
    fillEllipse(frame, wheel, floor + 5, 3, 3, P.ink);
    setPixel(frame, wheel, floor + 5, P.grey);
  }
  // Sparks off the wheels while it runs.
  if (riding(l, prop) && Math.floor(l.time * 15) % 2) {
    setPixel(frame, cx - 2, floor + 6, P.yellow);
    setPixel(frame, cx - 5, floor + 4, P.orange);
    setPixel(frame, cx - 3, floor + 3, P.white);
  }
}
const riding = (l: Level, prop: Of<'minecart'>) => l.x - 12 > prop.x - 2 && l.x - 12 < prop.x + prop.w - CART_WIDTH_MINE;
// The cart's floor: under her feet while she rides it, and on the rails when not.
const cartFloor = (l: Level, prop: Of<'minecart'>) => riding(l, prop) ? Math.round(l.y) : prop.y - CART_FLOOR;
function drawCart(frame: Frame, l: Level, prop: Of<'minecart'>, at: (x: number) => number) {
  const cx = at(cartX(l, prop)), floor = cartFloor(l, prop);
  fillRect(frame, cx - 1, floor - 7, cx + CART_WIDTH_MINE + 1, floor + 3, P.ink);
  const [glint, light, body, shade] = paintOf(prop.paint);
  fillRect(frame, cx, floor - 6, cx + CART_WIDTH_MINE, floor + 2, body);
  fillRect(frame, cx, floor - 6, cx + CART_WIDTH_MINE, floor - 5, light);
  fillRect(frame, cx, floor - 1, cx + CART_WIDTH_MINE, floor + 2, shade);
  for (let u = 3; u < CART_WIDTH_MINE; u += 6) { setPixel(frame, cx + u, floor - 3, shade); setPixel(frame, cx + u, floor - 4, glint); }
}

// A pipe on the ground, flanged at both ends, that bends up off the ground
// and down again as pipeLift says: a round tube all the way, its shine and
// shade turning with it through every bend, on struts wherever it is off the
// ground, a valve wheel or two on top, and a bulge where she is in it.
const PIPE_R = 13;
function drawPipe(frame: Frame, l: Level, x: number, prop: Of<'pipe'>, at: (x: number) => number) {
  const right = x + prop.w, inside = l.pose === 'pipe', [glint, light, body, shade] = paintOf(prop.paint);
  const bulge = inside ? at(l.x) - x : -999;
  const centre = (u: number) => BASE - PIPE_R - pipeLift(prop, u);
  // Struts under it wherever it is off the ground, behind it.
  for (let u = 8; u < prop.w - 8; u += 16) {
    const lift = pipeLift(prop, u);
    if (lift < 6) continue;
    const under = Math.round(BASE - lift) - 1;
    fillRect(frame, x + u - 1, under, x + u + 3, BASE, P.ink);
    fillRect(frame, x + u, under, x + u + 2, BASE, P.slate);
    setPixel(frame, x + u, under, P.grey);
    fillRect(frame, x + u - 3, BASE - 2, x + u + 5, BASE, P.ink);
  }
  // The tube, a cross-section at a time square to its run: the outline
  // first, then the paint, so no section's edge is left inside the next.
  // From its top edge down: lit, a shine, lit, its body, and shade under it.
  const paintAt = (d: number, u: number) => d < 2 ? light : d < 4 ? (d >= 3 && mod(Math.floor(u), 9) < 5 ? P.white : glint) : d < 8 ? light : d < 18 ? body : shade;
  for (let pass = 0; pass < 2; pass++) {
    for (let u = 0; u < prop.w; u += 0.34) {
      const slope = (centre(u + 0.5) - centre(u - 0.5)), norm = Math.hypot(1, slope), nx = -slope / norm, ny = 1 / norm;
      const r = PIPE_R + (Math.abs(u - bulge) < 7 ? 2 : 0), cx = x + u, cy = centre(u);
      if (Math.abs(slope) < 0.02) {
        // A level run: a column at a time.
        if (Math.abs(u - Math.round(u)) > 0.17) continue;
        const px = x + Math.round(u), top = Math.round(cy - r);
        if (pass === 0) fillRect(frame, px, top - 1, px + 1, Math.round(cy + PIPE_R) + 1, P.ink);
        else for (let y = top; y < Math.round(cy + PIPE_R); y++) setPixel(frame, px, y, paintAt(y - top, u));
        continue;
      }
      for (let s = -r - 1; s <= PIPE_R + 1; s += 0.5) {
        if (pass === 1 && (s <= -r || s >= PIPE_R)) continue;
        setPixel(frame, Math.round(cx + nx * s), Math.round(cy + ny * s), pass === 0 ? P.ink : paintAt(s + r, u));
      }
    }
  }
  // Seams where its lengths are joined, square to it.
  for (let u = 22; u < prop.w - 10; u += 24) {
    const slope = centre(u + 0.5) - centre(u - 0.5), norm = Math.hypot(1, slope), nx = -slope / norm, ny = 1 / norm;
    for (let s = -PIPE_R + 1; s < PIPE_R; s += 0.5) {
      setPixel(frame, Math.round(x + u + nx * s), Math.round(centre(u) + ny * s), shade);
      setPixel(frame, Math.round(x + u + 1 + nx * s), Math.round(centre(u) + ny * s), s < PIPE_R - 4 ? glint : shade);
    }
  }
  // A flange over each end, where it lies on the ground.
  for (const fx of [x - 3, right - 4]) {
    const top = BASE - 2 * PIPE_R, bottom = BASE + 1;
    fillRect(frame, fx - 1, top - 4, fx + 8, bottom, P.ink);
    fillRect(frame, fx, top - 3, fx + 7, bottom - 1, light);
    fillRect(frame, fx, top - 3, fx + 7, top - 2, glint);
    fillRect(frame, fx + 1, top - 2, fx + 3, bottom - 2, glint);
    fillRect(frame, fx + 5, top - 2, fx + 7, bottom - 1, body);
    for (const bolt of [top + 2, Math.round((top + bottom) / 2), bottom - 6]) { setPixel(frame, fx + 5, bolt, shade); setPixel(frame, fx + 5, bolt - 1, P.white); }
  }
  // Valve wheels on top, on a stem.
  for (let k = 1; k <= prop.valves; k++) {
    const u = Math.round(prop.w * k / (prop.valves + 1)), top = Math.round(centre(u) - PIPE_R) - 1, wheel = prop.paint === 1 ? P.yellow : P.red;
    fillRect(frame, x + u - 1, top - 5, x + u + 2, top, P.ink);
    setPixel(frame, x + u, top - 3, P.grey);
    fillRect(frame, x + u - 5, top - 8, x + u + 6, top - 4, P.ink);
    fillRect(frame, x + u - 4, top - 7, x + u + 5, top - 5, wheel);
    setPixel(frame, x + u, top - 6, P.ink);
    setPixel(frame, x + u - 3, top - 7, P.white);
  }
  // A rattle along it, and the dust it shakes out of the ends.
  if (inside && Math.floor(l.time * 12) % 2) {
    const top = Math.round(centre(l.x - prop.x) - PIPE_R);
    for (const end of [x - 6, right + 6]) setPixel(frame, end, BASE - 4 - Math.floor(l.time * 30) % 6, P.silver);
    setPixel(frame, x + bulge - 3, top - 6, P.white);
    setPixel(frame, x + bulge + 4, top - 5, P.white);
  }
}

// Reeds at the banks and lily pads drifting on the water she swims.
function drawPool(frame: Frame, x: number, prop: Of<'pool'>, t: number) {
  for (const bank of [x + 2, x + prop.w - 6]) {
    for (let r = 0; r < 4; r++) {
      const rx = bank + r * 2, tall = 10 + (r * 5) % 7, sway = Math.floor(t * 1.5 + r) % 2;
      drawLine(frame, rx, WATER_TOP, rx + sway, WATER_TOP - tall, P.green);
      fillRect(frame, rx + sway, WATER_TOP - tall - 3, rx + sway + 2, WATER_TOP - tall + 1, P.bark);
    }
  }
  const [glint, flower] = paintOf(prop.paint);
  for (let u = 22 + prop.paint * 3, pad = 0; u < prop.w - 14; u += 26 + (pad * 7) % 13, pad++) {
    const px = x + u + Math.round(Math.sin(t * 0.7 + u) * 3);
    fillEllipse(frame, px, WATER_TOP, 5, 1.5, P.green);
    setPixel(frame, px + 2, WATER_TOP, P.leaf);
    if ((pad + prop.paint) % 2) { setPixel(frame, px - 1, WATER_TOP - 2, flower); setPixel(frame, px - 2, WATER_TOP - 1, flower); setPixel(frame, px, WATER_TOP - 1, glint); }
  }
}

// A boulder off its ledge and after her, turning as it rolls.
function drawBoulder(frame: Frame, l: Level, x: number, prop: Of<'boulder'>, at: (x: number) => number) {
  const [top, stone, mortar, lit] = materialOf(prop.tint);
  fillRect(frame, x - 41, BASE - 31, x - 5, BASE - 26, P.ink);
  fillRect(frame, x - 40, BASE - 30, x - 6, BASE - 27, stone);
  fillRect(frame, x - 40, BASE - 30, x - 6, BASE - 29, top);
  fillRect(frame, x - 37, BASE - 27, x - 15, BASE, mortar);
  fillRect(frame, x - 37, BASE - 27, x - 34, BASE, stone);
  const world = boulderX(l, prop), cx = at(world), cy = Math.round(boulderY(l, prop)), r = BOULDER_RADIUS;
  fillEllipse(frame, cx, cy, r + 1, r + 1, P.ink);
  fillEllipse(frame, cx, cy, r, r, stone);
  fillEllipse(frame, cx - 3, cy - 3, 5, 4, lit);
  const turn = world / r;
  for (let k = 0; k < 3; k++) {
    const a = turn + k * 2.1;
    drawLine(frame, cx + Math.round(Math.cos(a) * 3), cy + Math.round(Math.sin(a) * 3), cx + Math.round(Math.cos(a) * 9), cy + Math.round(Math.sin(a) * 9), mortar);
  }
  // Dust off the ground behind it while it rolls.
  if (cy === BASE - r && world > prop.x && world < prop.x + prop.w) {
    for (let k = 0; k < 3; k++) {
      const age = mod(l.time * 3 + k / 3, 1);
      fillEllipse(frame, cx - r - 2 - age * 14, BASE - 2 - age * 6, 2 - age, 2 - age, age < 0.5 ? P.tan : P.silver);
    }
  }
}

// A crane's ball on its chain, swinging across her way.
function drawWrecking(frame: Frame, l: Level, x: number, prop: Of<'wrecking'>) {
  const mast = x + 56;
  craneMast(frame, mast, prop.y - 1, BASE, craneOf(prop.paint));
  craneJib(frame, x - 6, mast + 22, prop.y - 7, mast, craneOf(prop.paint));
  // The block the chain runs from.
  fillRect(frame, x - 3, prop.y - 2, x + 4, prop.y + 2, P.ink);
  fillRect(frame, x - 2, prop.y - 1, x + 3, prop.y + 1, P.slate);
  const angle = wreckAngle(l, prop), bx = x + Math.round(prop.length * Math.sin(angle)), by = prop.y + Math.round(prop.length * Math.cos(angle));
  for (let k = 0; k < prop.length - WRECK_BALL; k += 3) {
    const cx = x + Math.round(k * Math.sin(angle)), cy = prop.y + Math.round(k * Math.cos(angle));
    fillRect(frame, cx, cy, cx + 2, cy + 2, k % 6 ? P.grey : P.slate);
  }
  fillEllipse(frame, bx, by, WRECK_BALL + 1, WRECK_BALL + 1, P.ink);
  fillEllipse(frame, bx, by, WRECK_BALL, WRECK_BALL, P.slate);
  fillEllipse(frame, bx - 3, by - 3, 3, 3, P.grey);
  setPixel(frame, bx - 4, by - 4, P.silver);
}

// A seesaw: down at her end until the sack lands on the other, and then up.
function drawSeesaw(frame: Frame, l: Level, x: number, prop: Of<'seesaw'>) {
  const holdAt = prop.x - 20, waiting = l.x === holdAt && l.holdLeft > 0, thrown = l.x > holdAt || (l.x === holdAt && l.holdLeft <= 0);
  const fall = waiting ? 1 - l.holdLeft / prop.seconds : thrown ? 1 : 0;
  const left = Math.round(seesawHeight(waiting ? l.holdLeft : thrown ? 0 : prop.seconds)), right = 2 * (BASE - 12) - left;
  fillRect(frame, x - 6, BASE - 12, x + 7, BASE, P.ink);
  const [, light, body] = paintOf(prop.paint);
  for (let row = 0; row < 11; row++) fillRect(frame, x - 5 + Math.floor(row / 2), BASE - 1 - row, x + 6 - Math.floor(row / 2), BASE - row, row % 3 ? body : light);
  thick(frame, x - 25, left - 1, x + 23, right - 1, 3, P.ink);
  thick(frame, x - 24, left, x + 22, right, 2, P.wood);
  drawLine(frame, x - 24, left, x + 23, right, P.tan);
  if (fall > 0) {
    const sy = Math.round(HUD_HEIGHT - 10 + (right - 12 - HUD_HEIGHT + 10) * Math.min(1, (fall * prop.seconds / (prop.seconds - 0.16)) ** 2));
    fillEllipse(frame, x + 18, sy + 6, 7, 6, P.ink);
    fillEllipse(frame, x + 18, sy + 6, 6, 5, P.tan);
    fillRect(frame, x + 16, sy - 2, x + 21, sy + 1, P.oak);
    fillRect(frame, x + 14, sy + 4, x + 23, sy + 9, P.oak);
    fillRect(frame, x + 15, sy + 5, x + 22, sy + 8, P.cream);
    setPixel(frame, x + 17, sy + 6, P.ink); setPixel(frame, x + 20, sy + 6, P.ink);
  }
}

// A barrel she is fired from, turned to where it fires her.
function drawBlaster(frame: Frame, l: Level, x: number, prop: Of<'blaster'>) {
  const loaded = l.hidden && Math.abs(l.x - prop.x) < 1;
  const aim = prop.aim + (prop.y < BASE && !loaded ? Math.sin(l.time * 2.5) * 0.15 : 0);
  const ax = Math.sin(aim), ay = -Math.cos(aim), cx = x, cy = prop.y - 11, [, light, body, shade] = paintOf(prop.paint);
  for (let s = -10; s <= 10; s++) {
    const edge = Math.abs(s) >= 9, band = Math.abs(s) === 5 || Math.abs(s) === 6;
    for (let w = -8; w <= 8; w++) {
      const colour = edge || Math.abs(w) === 8 ? P.ink : band ? P.silver : w < -4 ? light : w > 4 ? shade : body;
      const px = Math.round(cx + ax * s - ay * w), py = Math.round(cy + ay * s + ax * w);
      fillRect(frame, px, py, px + 2, py + 2, colour);
    }
  }
  const mx = Math.round(cx + ax * 10), my = Math.round(cy + ay * 10);
  fillEllipse(frame, mx, my, 5, 5, P.ink);
  // A star on its side, and a puff from its mouth as she leaves it.
  setPixel(frame, Math.round(cx - ay * 2), Math.round(cy + ax * 2), P.yellow);
  if (l.jump?.pose === 'spin' && l.jump.x0 === prop.x && l.x - prop.x < 30 && l.holdLeft <= 0) {
    puff(frame, mx + Math.round(ax * 6), my + Math.round(ay * 6), 4, P.white, P.silver);
  }
  if (loaded && Math.floor(l.time * 8) % 2) setPixel(frame, mx, my, P.amber);
}

// A handrail down from `y0` to `y1`: a steel tube lit along its top, on posts
// bolted to plates, with a cap at each end.
function drawRail(frame: Frame, x: number, prop: Of<'rail'>) {
  const at = (u: number) => Math.round(prop.y0 + (prop.y1 - prop.y0) * u / prop.w);
  for (let u = 4; u < prop.w; u += 26) {
    const top = at(u);
    fillRect(frame, x + u - 2, top, x + u + 3, BASE, P.ink);
    fillRect(frame, x + u - 1, top, x + u + 2, BASE, P.slate);
    fillRect(frame, x + u - 1, top, x + u, BASE, P.grey);
    fillRect(frame, x + u - 4, BASE - 3, x + u + 5, BASE, P.ink);
    fillRect(frame, x + u - 3, BASE - 2, x + u + 4, BASE, P.grey);
    fillRect(frame, x + u - 3, BASE - 2, x + u + 4, BASE - 1, P.silver);
  }
  const [glint, light, body, shade] = paintOf(prop.paint);
  for (let u = 0; u < prop.w; u++) {
    const y = at(u);
    fillRect(frame, x + u, y - 1, x + u + 1, y + 4, P.ink);
    setPixel(frame, x + u, y, u % 7 === 2 ? glint : light);
    setPixel(frame, x + u, y + 1, body);
    setPixel(frame, x + u, y + 2, shade);
  }
  for (const [u, y] of [[0, prop.y0], [prop.w - 1, prop.y1]] as const) {
    fillRect(frame, x + u - 2, y - 2, x + u + 3, y + 5, P.ink);
    fillRect(frame, x + u - 1, y - 1, x + u + 2, y + 4, prop.paint === 3 ? P.red : P.amber);
    setPixel(frame, x + u - 1, y - 1, P.cream);
  }
}

// A grate in the ground, steaming: a wisp before she gets there and a burst
// once she is safely past; the last one blows her up onto the ledge.
function drawVent(frame: Frame, l: Level, x: number, prop: Of<'vent'>) {
  fillRect(frame, x - 9, BASE - 1, x + 9, BASE + 3, P.ink);
  for (let u = -7; u < 8; u += 3) fillRect(frame, x + u, BASE - 1, x + u + 2, BASE + 2, P.grey);
  const d = l.x - prop.x, blowing = prop.lift ? d > -14 && d < 30 : d > 18 && d < 80;
  const height = blowing ? (prop.lift ? 64 : Math.min(48, (d - 18) * 3)) : 8;
  for (let k = 0; k < 6; k++) {
    const rise = mod(l.time * (blowing ? 70 : 14) + k * height / 6, height), r = blowing ? 3 + Math.round(rise / 16) : 1 + Math.round(rise / 6);
    puff(frame, x + Math.round(Math.sin(l.time * 4 + k) * 2), BASE - 3 - rise, r, rise / height < 0.6 ? P.white : P.silver, P.silver);
  }
}

// A moat, a gatehouse, and its bridge let down on chains as she comes.
function drawDrawbridge(frame: Frame, l: Level, x: number, prop: Of<'drawbridge'>) {
  const hinge = x + prop.w, top = BASE - 56;
  const material = materialOf(prop.tint), [flagLit, flag] = paintOf(prop.paint);
  fillRect(frame, hinge - 1, top - 1, hinge + 31, BASE, P.ink);
  coursed(frame, hinge, top, hinge + 30, BASE, material, 6, 10);
  for (let u = 0; u < 30; u += 8) {
    fillRect(frame, hinge + u - 1, top - 6, hinge + u + 5, top, P.ink);
    fillRect(frame, hinge + u, top - 5, hinge + u + 4, top, material[1]);
    fillRect(frame, hinge + u, top - 5, hinge + u + 4, top - 4, material[0]);
  }
  fillRect(frame, hinge + 5, BASE - 31, hinge + 25, BASE, P.ink);
  fillEllipse(frame, hinge + 15, BASE - 30, 9, 6, P.ink);
  fillRect(frame, hinge + 6, BASE - 30, hinge + 24, BASE, P.night);
  fillEllipse(frame, hinge + 15, BASE - 30, 8, 5, P.night);
  for (let u = 8; u < 24; u += 4) fillRect(frame, hinge + u, BASE - 36 + 26 * lowered(l, prop), hinge + u + 1, BASE - 36 + 26 * lowered(l, prop) + 6, P.slate);
  drawLine(frame, hinge + 15, top - 6, hinge + 15, top - 22, P.oak);
  fillRect(frame, hinge + 16, top - 22, hinge + 24, top - 17, flag);
  fillRect(frame, hinge + 16, top - 22, hinge + 24, top - 21, flagLit);
  setPixel(frame, hinge + 24 - Math.floor(l.time * 4) % 2, top - 17, flag);
  const down = lowered(l, prop), angle = Math.PI / 2 * (1 - down);
  const ex = hinge - prop.w * Math.cos(angle), ey = BASE - prop.w * Math.sin(angle);
  // Its outline first and its planks over it, so no plank's edge covers the next.
  for (let pass = 0; pass < 2; pass++) for (let k = 0; k <= prop.w; k++) {
    const px = Math.round(hinge + (ex - hinge) * k / prop.w), py = Math.round(BASE + (ey - BASE) * k / prop.w);
    if (!pass) fillRect(frame, px - 1, py - 1, px + 2, py + 5, P.ink);
    else {
      fillRect(frame, px, py, px + 1, py + 4, k % 7 === 0 ? P.oak : P.wood);
      setPixel(frame, px, py, P.tan);
    }
  }
  for (let k = 0; k < 12; k++) {
    const px = Math.round(hinge + 2 + (ex - hinge - 2) * k / 12), py = Math.round(top + 4 + (ey - top - 4) * k / 12);
    setPixel(frame, px, py, k % 2 ? P.slate : P.silver);
  }
}
// How far down the bridge is: all the way by the time she is a stride short of it.
const lowered = (l: Level, prop: Of<'drawbridge'>) => between((l.x - (prop.x - 102)) / 90, 0, 1) ** 2;

// A loop of track, the ring she runs round inside: a steel rail on its inner
// face, a red track lit from the top left with a tie every few degrees, on
// two raked legs and a footing at the bottom.
function drawLoop(frame: Frame, x: number, prop: Of<'loop'>) {
  const cy = BASE - prop.r, reach = prop.r + 5;
  for (const side of [-1, 1]) {
    const top = cy + 2, foot = x + side * (reach + 10);
    thick(frame, x + side * (reach - 2) - (side < 0 ? 1 : 2), top - 1, foot - 1, BASE - 2, 4, P.ink);
    thick(frame, x + side * (reach - 2) - (side < 0 ? 0 : 1), top, foot, BASE - 2, 2, side < 0 ? P.grey : P.slate);
    fillRect(frame, foot - 4, BASE - 3, foot + 6, BASE, P.ink);
    fillRect(frame, foot - 3, BASE - 2, foot + 5, BASE, P.grey);
  }
  const [lit0, lit1, dim] = paintOf(prop.paint);
  for (let k = 0; k < 720; k++) {
    const a = k * Math.PI / 360, c = Math.cos(a), sn = Math.sin(a);
    // Up and to the left is lit.
    const lit = -c * 0.75 - sn * 0.65, tie = k % 24 < 3;
    for (let r = prop.r + 1; r <= reach; r++) {
      const px = Math.round(x + sn * r), py = Math.round(cy + c * r);
      if (py >= BASE) continue;
      let colour: Rgb;
      if (r === reach) colour = P.ink;
      else if (r === prop.r + 1) colour = lit > 0.55 && k % 9 === 0 ? P.white : P.silver;
      else if (r === prop.r + 2) colour = P.slate;
      else if (tie) colour = dim;
      else colour = lit > 0.35 ? (r === prop.r + 3 ? lit0 : lit1) : lit < -0.35 ? (r === prop.r + 3 ? lit1 : dim) : lit1;
      setPixel(frame, px, py, colour);
    }
  }
  // The footing it stands on.
  fillRect(frame, x - 12, BASE - 3, x + 13, BASE, P.ink);
  fillRect(frame, x - 11, BASE - 2, x + 12, BASE, P.grey);
  fillRect(frame, x - 11, BASE - 2, x + 12, BASE - 1, P.silver);
}

// A mushroom, eaten as she gets to it in a puff of sparkle.
function drawMushroom(frame: Frame, l: Level, x: number, prop: Of<'mushroom'>) {
  const d = l.x - prop.x, size = prop.big ? 2 : 1;
  if (d < 0) {
    const bob = Math.floor(l.time * 3) % 2;
    fillRect(frame, x - 2 * size - 1, BASE - 6 * size - 1, x + 2 * size + 1, BASE, P.ink);
    fillRect(frame, x - 2 * size, BASE - 6 * size, x + 2 * size, BASE, P.cream);
    fillEllipse(frame, x, BASE - 6 * size - bob, 6 * size + 1, 4 * size + 1, P.ink);
    fillEllipse(frame, x, BASE - 6 * size - bob, 6 * size, 4 * size, paintOf(prop.paint)[prop.big ? 2 : 1]);
    fillRect(frame, x - 6 * size, BASE - 6 * size - bob, x + 6 * size + 1, BASE - 5 * size - bob + 1, P.ink);
    for (const [dx, dy] of [[-3, -2], [2, -3], [0, -1]] as const) fillRect(frame, x + dx * size, BASE - 6 * size - bob + dy * size, x + dx * size + size, BASE - 6 * size - bob + dy * size + size, prop.big ? paintOf(prop.paint)[0] : P.white);
    setPixel(frame, x - 1, BASE - 3 * size, P.ink); setPixel(frame, x + 1, BASE - 3 * size, P.ink);
  } else if (d < 30) {
    const age = d / 30;
    for (let k = 0; k < 6; k++) {
      const a = k * Math.PI / 3 + age * 2, r = 4 + age * 14 * size;
      setPixel(frame, Math.round(x + Math.cos(a) * r), Math.round(BASE - 10 * size + Math.sin(a) * r), k % 2 ? P.yellow : P.white);
    }
  }
}
// A wall with a mouse's door in it, drawn over her: she is seen only through the door.
function drawMousehole(frame: Frame, l: Level, x: number, prop: Of<'mousehole'>) {
  const door = x + Math.floor(prop.w / 2), material = materialOf(prop.tint);
  for (let y = prop.top; y < BASE; y++) {
    for (let u = x; u < x + prop.w; u++) {
      if (y >= BASE - 14 && Math.abs(u + 0.5 - door) < 6 && !(y < BASE - 10 && Math.abs(u + 0.5 - door) > 3)) continue;
      const brick = (y - prop.top) % 6 === 5 || (u - x + (Math.floor((y - prop.top) / 6) % 2) * 5) % 10 === 0;
      setPixel(frame, u, y, u === x || u === x + prop.w - 1 || y === prop.top ? P.ink : brick ? material[2] : material[1]);
    }
  }
  fillRect(frame, x, prop.top, x + prop.w, prop.top + 2, P.leaf);
  // The mouse whose door it is, looking out once she has gone through.
  if (l.x > prop.x + prop.w + 4) {
    fillEllipse(frame, door - 2, BASE - 3, 3, 2, P.grey);
    setPixel(frame, door - 4, BASE - 5, P.silver); setPixel(frame, door - 1, BASE - 5, P.silver);
    setPixel(frame, door - 3, BASE - 3, P.ink);
    setPixel(frame, door - 5, BASE - 2, P.pink);
  }
}

// A door on the ground and its twin on top of the wall, swirling.
function drawPortal(frame: Frame, l: Level, x: number, prop: Of<'portal'>) {
  const into = paintOf(prop.paint), out = paintOf(prop.paint + 3);
  for (const [dx, y, colour, swirl] of [[0, BASE, into[2], into[1]], [14, BASE - prop.up, out[2], out[1]]] as const) {
    const cx = x + dx;
    fillRect(frame, cx - 8, y - 24, cx + 8, y, P.ink);
    fillEllipse(frame, cx, y - 24, 8, 5, P.ink);
    fillRect(frame, cx - 7, y - 24, cx + 7, y, colour);
    fillEllipse(frame, cx, y - 24, 7, 4, colour);
    fillRect(frame, cx - 5, y - 23, cx + 5, y, P.night);
    fillEllipse(frame, cx, y - 23, 5, 3, P.night);
    for (let k = 0; k < 10; k++) {
      const a = l.time * 5 + k * 0.7, r = 1 + k * 0.45;
      setPixel(frame, Math.round(cx + Math.cos(a) * r), Math.round(y - 12 + Math.sin(a) * r * 2), k % 2 ? swirl : P.white);
    }
  }
  // Sparkle at both doors while she is between them.
  if (l.hidden || l.pose === 'warp') for (let k = 0; k < 4; k++) {
    const a = l.time * 9 + k * 1.6;
    setPixel(frame, Math.round(x + Math.cos(a) * 10), Math.round(BASE - 12 + Math.sin(a) * 14), P.yellow);
    setPixel(frame, Math.round(x + 14 + Math.cos(a) * 10), Math.round(BASE - prop.up - 12 + Math.sin(a) * 14), P.yellow);
  }
}

// A crab, its claws up, keeping under her; dizzy once it has had enough.
function drawCrab(frame: Frame, l: Level, prop: Of<'crab'>, at: (x: number) => number) {
  const cx = at(crabX(l, prop)), beaten = l.x > prop.x + prop.w + 4, [glint, light, body, shade] = paintOf(prop.paint);
  const squash = !beaten && l.time - l.landedAt < 0.12 && l.x >= prop.x - 1 ? 2 : 0;
  const top = BASE - CRAB_TALL + squash, snap = Math.floor(l.time * 6) % 2;
  for (const side of [-1, 1]) {
    for (let leg = 0; leg < 3; leg++) drawLine(frame, cx + side * (6 + leg * 3), BASE - 6, cx + side * (10 + leg * 3), BASE - (leg % 2), shade);
    const claw = cx + side * 17, cy = BASE - 13 - (beaten ? -6 : snap * 2);
    drawLine(frame, cx + side * 10, BASE - 9, claw, cy + 3, shade);
    fillEllipse(frame, claw, cy, 4, 3, P.ink);
    fillEllipse(frame, claw, cy, 3, 2, light);
    fillRect(frame, claw - 1 + side, cy - 4 + snap, claw + 1 + side, cy - 1, light);
  }
  fillEllipse(frame, cx, top + 9, 14, 9 - squash / 2, P.ink);
  fillEllipse(frame, cx, top + 9, 13, 8 - squash / 2, body === P.wine ? light : body);
  fillEllipse(frame, cx - 3, top + 5, 7, 3, glint);
  fillRect(frame, cx - 13, BASE - 4, cx + 14, BASE, P.ink);
  for (const side of [-1, 1]) {
    const ex = cx + side * 5;
    fillRect(frame, ex, top - 4, ex + 1, top + 1, shade);
    fillEllipse(frame, ex, top - 5, 2, 2, P.white);
    if (beaten) { setPixel(frame, ex - 1, top - 6, P.ink); setPixel(frame, ex + 1, top - 4, P.ink); setPixel(frame, ex + 1, top - 6, P.ink); setPixel(frame, ex - 1, top - 4, P.ink); }
    else setPixel(frame, ex + (l.x < prop.x ? -1 : 0), top - 5, P.ink);
  }
  if (beaten) for (let k = 0; k < 3; k++) {
    const a = l.time * 6 + k * 2.1;
    setPixel(frame, Math.round(cx + Math.cos(a) * 9), Math.round(top - 10 + Math.sin(a) * 3), P.yellow);
  }
}

// A pogo stick: standing where she picks it up, and lying where she leaves it.
function drawPogo(frame: Frame, l: Level, x: number, prop: Of<'pogo'>) {
  const grip = paintOf(prop.paint)[1];
  const draw = (sx: number, sy: number, lying: boolean) => {
    if (lying) {
      fillRect(frame, sx - 13, sy - 3, sx + 13, sy, P.ink);
      fillRect(frame, sx - 12, sy - 2, sx + 12, sy - 1, P.slate);
      fillRect(frame, sx + 6, sy - 3, sx + 10, sy, P.silver);
      fillRect(frame, sx - 13, sy - 5, sx - 11, sy, grip);
      return;
    }
    fillRect(frame, sx - 1, sy - 26, sx + 2, sy, P.ink);
    setPixel(frame, sx, sy - 25, P.slate);
    fillRect(frame, sx, sy - 25, sx + 1, sy - 1, P.slate);
    fillRect(frame, sx - 4, sy - 22, sx + 5, sy - 20, grip);
    for (let y = sy - 8; y < sy - 2; y += 2) fillRect(frame, sx - 1, y, sx + 2, y + 1, P.silver);
  };
  if (l.x < prop.x) draw(x, BASE, false);
  else if (l.x > prop.x + prop.w) draw(x + prop.w + 14, BASE, true);
}

// ---------- the ones that belong to a backdrop ----------

// A brick chimney on the roof, smoking.
function drawChimney(frame: Frame, x: number, prop: Of<'chimney'>, t: number) {
  const top = prop.y - 14, [, body, mortar] = materialOf(prop.tint);
  fillRect(frame, x - 4, top, x + 4, prop.y, P.ink);
  fillRect(frame, x - 3, top + 1, x + 3, prop.y, body);
  for (let y = top + 4; y < prop.y; y += 3) fillRect(frame, x - 3, y, x + 3, y + 1, mortar);
  fillRect(frame, x - 5, top - 2, x + 5, top + 1, P.ink);
  fillRect(frame, x - 4, top - 1, x + 4, top + 1, P.grey);
  for (let k = 0; k < 4; k++) {
    const age = mod(t * 0.6 + k / 4, 1);
    puff(frame, x - Math.round(age * 16), top - 4 - Math.round(age * 26), 1 + Math.round(age * 3), age < 0.5 ? P.silver : P.grey, P.grey);
  }
}

// A toadstool standing in the stream, squashing as she lands on it.
function drawToadstool(frame: Frame, l: Level, x: number, prop: Of<'toadstool'>) {
  const squash = Math.abs(l.x - prop.x) < 4 && l.time - l.landedAt < 0.15 ? 2 : 0, top = prop.y + squash;
  fillRect(frame, x - 4, top + 5, x + 4, WATER_TOP + 2, P.ink);
  fillRect(frame, x - 3, top + 5, x + 3, WATER_TOP + 2, P.cream);
  fillRect(frame, x - 3, top + 5, x - 1, WATER_TOP + 2, P.tan);
  fillEllipse(frame, x, top + 6, 13 + squash, 7, P.ink);
  fillEllipse(frame, x, top + 6, 12 + squash, 6, paintOf(prop.paint)[prop.paint === 4 ? 2 : 1]);
  fillRect(frame, x - 13 - squash, top + 6, x + 14 + squash, top + 9, P.ink);
  fillRect(frame, x - 11 - squash, top + 6, x + 12 + squash, top + 8, P.cream);
  for (const [dx, dy, r] of [[-6, 2, 2], [3, 1, 1.5], [8, 4, 1.5], [-1, 4, 1]] as const) fillEllipse(frame, x + dx, top + dy, r, r, P.white);
  for (let u = -9; u <= 9; u += 3) setPixel(frame, x + u, top + 7, P.tan);
}

// A tree felled across the stream by a beaver, just in time: in leaf, turned
// for autumn, or in blossom.
export const TREES = [[P.forest, P.green, P.leaf], [P.wine, P.orange, P.amber], [P.magenta, P.pink, P.petal]] as const;
function drawTimber(frame: Frame, l: Level, x: number, prop: Of<'timber'>) {
  const fall = between((l.x - (prop.x - 110)) / 100, 0, 1) ** 2, angle = fall * Math.PI / 2;
  const ux = Math.sin(angle), uy = -Math.cos(angle), nx = Math.cos(angle), ny = Math.sin(angle);
  // The trunk lies with its top along the ground once down: its thickness is to
  // the side it falls toward.
  for (let k = 0; k <= prop.w; k += 1) {
    for (let s = 0; s < 7; s++) {
      const px = Math.round(x + ux * k + nx * (s - (fall < 1 ? 3 : 0))), py = Math.round(BASE + uy * k + ny * (s - (fall < 1 ? 3 : 0)));
      fillRect(frame, px, py, px + 2, py + 1, s === 0 || s === 6 ? P.ink : s === 1 ? P.oak : (k + s) % 9 === 0 ? P.wood : P.bark);
    }
  }
  const tx = x + ux * prop.w, ty = BASE + uy * prop.w;
  const [deep, leaf, lit] = TREES[mod(prop.paint, TREES.length)];
  for (const [dx, dy, r, colour] of [[0, 0, 11, deep], [-5, -4, 8, leaf], [4, -2, 7, leaf], [-1, -6, 5, lit]] as const) {
    fillEllipse(frame, tx + dx * (1 - fall) + dy * -fall * 0.5, ty + dy * (1 - fall) + 4 * fall, r, r * (1 - fall * 0.4), colour);
  }
  fillRect(frame, x - 4, BASE - 5, x + 4, BASE, P.ink);
  fillRect(frame, x - 3, BASE - 4, x + 3, BASE, P.oak);
  fillRect(frame, x - 3, BASE - 4, x + 3, BASE - 3, P.tan);
  // The beaver, at the stump: gnawing, and then pleased with itself.
  const bx = x - 14, gnaw = fall < 0.05 && Math.floor(l.time * 8) % 2;
  fillEllipse(frame, bx, BASE - 5, 6, 5, P.ink);
  fillEllipse(frame, bx, BASE - 5, 5, 4, P.bark);
  fillEllipse(frame, bx - 7, BASE - 2, 4, 2, P.wood);
  fillEllipse(frame, bx + 5, BASE - 8 + (gnaw ? 1 : 0), 3, 3, P.bark);
  setPixel(frame, bx + 6, BASE - 9 + (gnaw ? 1 : 0), P.ink);
  fillRect(frame, bx + 7, BASE - 6 + (gnaw ? 1 : 0), bx + 9, BASE - 4 + (gnaw ? 1 : 0), P.white);
  if (gnaw) { setPixel(frame, bx + 11, BASE - 10, P.tan); setPixel(frame, bx + 13, BASE - 7, P.oak); }
}

// A girder hung from a crane, with her on it.
function drawGirder(frame: Frame, l: Level, prop: Of<'girder'>, at: (x: number) => number) {
  const gx = at(girderX(l, prop)), jib = HUD_HEIGHT + 10, mast = at(prop.x + prop.w + 90);
  craneMast(frame, mast, jib + 5, BASE, craneOf(prop.paint + 3));
  craneJib(frame, at(prop.x - 60), mast + 30, jib - 1, mast, craneOf(prop.paint + 3));
  const trolley = gx + 20, hook = prop.y - 14;
  trolleyAt(frame, trolley, jib + 4);
  drawLine(frame, trolley, jib + 7, trolley, hook, P.slate);
  drawLine(frame, trolley, hook, gx + 2, prop.y, P.grey);
  drawLine(frame, trolley, hook, gx + 37, prop.y, P.grey);
  fillRect(frame, trolley - 1, hook - 2, trolley + 2, hook + 1, P.ink);
  fillRect(frame, gx - 1, prop.y - 1, gx + 41, prop.y + 7, P.ink);
  const [glint, light, body, shade] = paintOf(prop.paint);
  fillRect(frame, gx, prop.y, gx + 40, prop.y + 6, body);
  fillRect(frame, gx, prop.y, gx + 40, prop.y + 1, light);
  fillRect(frame, gx, prop.y + 5, gx + 40, prop.y + 6, shade);
  for (let u = 3; u < 40; u += 5) { setPixel(frame, gx + u, prop.y + 3, shade); setPixel(frame, gx + u, prop.y + 2, glint); }
}

// A letter of a neon sign, lit once she has landed on it: grey glass tubes
// in a dark box when off, and when on, the tube's colour with a hot core and
// a glow round it in the box.
const NEON = [P.pink, P.azure, P.lime] as const, NEON_CORE = [P.petal, P.ice, P.cream] as const, NEON_GLOW = [P.wine, P.blue, P.green] as const;
function drawNeon(frame: Frame, l: Level, x: number, prop: Of<'neon'>) {
  const lit = l.x >= prop.x - 1 || (Math.floor(l.time * 3 + prop.skin * 7) % 11 === 0), skin = prop.skin % 3;
  // The pole, and the bracket it holds the box by.
  fillRect(frame, x - 2, prop.y + 21, x + 3, WATER_TOP + 2, P.ink);
  fillRect(frame, x - 1, prop.y + 21, x + 2, WATER_TOP + 2, P.slate);
  fillRect(frame, x - 1, prop.y + 21, x, WATER_TOP + 2, P.grey);
  fillRect(frame, x - 5, prop.y + 22, x + 6, prop.y + 25, P.ink);
  fillRect(frame, x - 4, prop.y + 23, x + 5, prop.y + 24, P.grey);
  // The box: a steel frame lit along its top, and dark inside.
  fillRect(frame, x - 9, prop.y - 1, x + 9, prop.y + 23, P.ink);
  fillRect(frame, x - 8, prop.y, x + 8, prop.y + 22, P.slate);
  fillRect(frame, x - 8, prop.y, x + 8, prop.y + 1, P.silver);
  fillRect(frame, x - 8, prop.y + 1, x - 7, prop.y + 22, P.grey);
  fillRect(frame, x - 7, prop.y + 2, x + 7, prop.y + 21, P.night);
  for (const [bx, by] of [[x - 7, prop.y + 1], [x + 6, prop.y + 1], [x - 7, prop.y + 21], [x + 6, prop.y + 21]] as const) setPixel(frame, bx, by, P.ink);
  const glyph = FONT_TEXT.glyphs[prop.letter] ?? FONT_TEXT.glyphs.O;
  const left = x - glyph[0].length;
  const cells = (paint: (cx: number, cy: number) => void) => glyph.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) if (row[i] === '#') paint(left + i * 2, prop.y + 4 + j * 2);
  });
  if (lit) cells((cx, cy) => fillRect(frame, Math.max(x - 7, cx - 1), Math.max(prop.y + 2, cy - 1), Math.min(x + 7, cx + 3), Math.min(prop.y + 21, cy + 3), NEON_GLOW[skin]));
  cells((cx, cy) => {
    fillRect(frame, cx, cy, cx + 2, cy + 2, lit ? NEON[skin] : P.plum);
    setPixel(frame, cx, cy, lit ? NEON_CORE[skin] : P.slate);
  });
  // Lit, it throws a little of its light on the water under it.
  if (lit) for (let u = -5; u <= 5; u += 2) setPixel(frame, x + u + (Math.floor(l.time * 4) % 2), WATER_TOP + 1, NEON[skin]);
}

// A swan on the water, bobbing, its back a stepping stone.
function drawSwan(frame: Frame, l: Level, x: number, prop: Of<'swan'>) {
  const dip = Math.abs(l.x - prop.x) < 4 && l.time - l.landedAt < 0.15 ? 1 : 0, bob = Math.floor(l.time * 2 + prop.x) % 2, y = prop.y + dip + bob;
  fillEllipse(frame, x - 1, y + 4, 10, 5, P.ink);
  const [feather, wing, beak] = prop.paint ? [P.night, P.plum, P.red] : [P.white, P.silver, P.orange];
  fillEllipse(frame, x - 1, y + 4, 9, 4, feather);
  fillEllipse(frame, x - 3, y + 3, 5, 2, wing);
  fillRect(frame, x - 11, y + 1, x - 8, y + 4, feather);
  fillRect(frame, x + 6, y - 7, x + 9, y + 3, P.ink);
  fillRect(frame, x + 7, y - 6, x + 8, y + 3, feather);
  fillEllipse(frame, x + 9, y - 8, 2.5, 2, feather);
  fillRect(frame, x + 11, y - 8, x + 14, y - 6, beak);
  setPixel(frame, x + 11, y - 8, P.ink);
  setPixel(frame, x + 9, y - 9, prop.paint ? P.white : P.ink);
  for (const side of [-1, 1]) setPixel(frame, x + side * (11 + Math.floor(l.time * 3) % 3), WATER_TOP, P.white);
}

// A crane over the quay, and its hook: in her paws while she rides it.
function drawHook(frame: Frame, l: Level, x: number, prop: Of<'hook'>, at: (x: number) => number, hx: number) {
  const jib = HUD_HEIGHT + 8, mast = x + prop.w + 46;
  craneMast(frame, mast, jib + 5, BASE, craneOf(prop.paint + 1));
  craneJib(frame, x - 36, mast + 30, jib - 1, mast, craneOf(prop.paint + 1));
  const on = l.pose === 'hang' && l.x >= prop.x && l.x <= prop.x + prop.w;
  const kx = on ? hx + PAWS_X + 1 : at(hookX(l, prop)), ky = on ? Math.round(l.y) - PAWS_Y : prop.y;
  trolleyAt(frame, kx, jib + 4);
  drawLine(frame, kx - 1, jib + 7, kx - 1, ky - 8, P.slate);
  drawLine(frame, kx + 1, jib + 7, kx + 1, ky - 8, P.slate);
  // The block, striped for warning, and its hook under it.
  fillRect(frame, kx - 4, ky - 9, kx + 5, ky - 2, P.ink);
  for (let u = -3; u < 4; u++) fillRect(frame, kx + u, ky - 8, kx + u + 1, ky - 3, mod(u, 4) < 2 ? P.yellow : P.amber);
  fillRect(frame, kx - 3, ky - 8, kx + 4, ky - 7, P.cream);
  setPixel(frame, kx, ky - 5, P.ink);
  fillRect(frame, kx - 1, ky - 2, kx + 2, ky + 2, P.ink);
  setPixel(frame, kx, ky - 1, P.grey);
  setPixel(frame, kx, ky, P.grey);
  fillRect(frame, kx - 1, ky + 1, kx + 5, ky + 4, P.ink);
  fillRect(frame, kx, ky + 2, kx + 4, ky + 3, P.silver);
  fillRect(frame, kx + 3, ky - 1, kx + 6, ky + 3, P.ink);
  setPixel(frame, kx + 4, ky, P.grey);
  setPixel(frame, kx + 4, ky + 1, P.grey);
}

// A wall of snow down the mountain, after her and then past her.
function drawAvalanche(frame: Frame, l: Level, prop: Of<'avalanche'>, at: (x: number) => number) {
  const front = at(avalancheFront(l, prop));
  for (let u = 0; u < 90; u++) {
    const px = front - u, tall = Math.round(AVALANCHE_TALL * Math.min(1, u / 10) * (1 - Math.max(0, u - 50) / 80));
    if (px < 0 || px >= 320 || tall <= 0) continue;
    fillRect(frame, px, BASE - tall, px + 1, BASE, P.white);
    setPixel(frame, px, BASE - tall, P.ice);
    if ((u * 7 + Math.floor(l.time * 20)) % 9 === 0) setPixel(frame, px, BASE - tall + 3, P.silver);
  }
  // Billows rolling over and over along its top, and snow thrown up off it.
  for (let k = 0; k < 7; k++) {
    const along = mod(k * 13 + l.time * 40, 84), r = 4 + (k % 3) * 2 - Math.round(along / 30);
    if (r < 2) continue;
    const bx = front - 6 - along, by = BASE - Math.round(AVALANCHE_TALL * Math.min(1, along / 10) * (1 - Math.max(0, along - 50) / 80)) + 2;
    fillEllipse(frame, bx, by, r + 1, r + 1, P.ice);
    fillEllipse(frame, bx - 1, by - 1, r, r, P.white);
  }
  for (let k = 0; k < 10; k++) {
    const age = mod(l.time * 2 + k / 10, 1);
    setPixel(frame, front - 4 - k * 7 + Math.round(age * 6), BASE - AVALANCHE_TALL - 4 - Math.round(age * 14), k % 2 ? P.white : P.ice);
  }
}

// A ski jump's in-run, on its trestle.
function drawSkijump(frame: Frame, x: number, prop: Of<'skijump'>) {
  for (let u = 2; u < prop.w; u += 10) {
    const top = Math.round(prop.y0 + (prop.y1 - prop.y0) * u / prop.w);
    fillRect(frame, x + u, top + 2, x + u + 2, BASE, P.oak);
    if (u + 10 < prop.w) drawLine(frame, x + u, BASE - 2, x + u + 10, Math.round(prop.y0 + (prop.y1 - prop.y0) * (u + 10) / prop.w) + 3, P.wood);
  }
  for (let u = 0; u < prop.w; u++) {
    const top = Math.round(prop.y0 + (prop.y1 - prop.y0) * u / prop.w);
    fillRect(frame, x + u, top, x + u + 1, top + 4, P.ink);
    fillRect(frame, x + u, top, x + u + 1, top + 2, P.white);
    setPixel(frame, x + u, top + 2, P.ice);
  }
  fillRect(frame, x - 1, prop.y0 - 16, x + 1, prop.y0, P.slate);
  fillRect(frame, x + 1, prop.y0 - 16, x + 7, prop.y0 - 12, paintOf(prop.paint)[1]);
}

// A chair of the lift, hung from the cable at `cx`, `cy`: its grip, its
// hanger, a padded back and seat, the bar across the front and a footrest.
type ChairPaint = readonly [Rgb, Rgb, Rgb];
const chairOf = (paint: number): ChairPaint => { const [glint, light, body] = paintOf(paint); return [glint, light, body]; };
const CHAIR_SPACING = 42;
// A chairlift up the valley: the cable, chairs going up it, and hers.
function drawChairlift(frame: Frame, l: Level, x: number, prop: Of<'chairlift'>) {
  const rise = 34, cable = (u: number) => prop.y0 - rise + (prop.y1 - prop.y0) * u / prop.w;
  for (const [u, foot] of [[-8, prop.y0], [prop.w + 6, prop.y1]] as const) {
    const top = Math.round(cable(u)) - 3;
    fillRect(frame, x + u - 2, top, x + u + 3, foot, P.ink);
    fillRect(frame, x + u - 1, top + 1, x + u + 2, foot, P.slate);
    fillRect(frame, x + u - 5, top, x + u + 6, top + 3, P.ink);
    fillEllipse(frame, x + u, top + 1, 3, 3, P.grey);
  }
  drawLine(frame, x - 8, Math.round(cable(-8)), x + prop.w + 16, Math.round(cable(prop.w + 16)), P.ink);
  // One cable. The same seat approaches, carries her and leaves the station.
  const distance = l.x - prop.x;
  const along = distance < 0 ? distance * 1.3 : distance > prop.w ? prop.w + (distance - prop.w) * 1.3 : distance;
  const first = Math.ceil((-24 - along) / CHAIR_SPACING);
  for (let k = first; along + k * CHAIR_SPACING <= prop.w + 24; k++) {
    const u = along + k * CHAIR_SPACING;
    const hx = x + Math.round(u), feet = Math.round(cable(between(u, 0, prop.w))) + rise;
    const cy = Math.round(cable(between(u + 9, -8, prop.w + 16)));
    const [light, body, shade] = chairOf(prop.paint + Math.abs(k % 2) * 2);
    fillRect(frame, hx + 8, cy - 1, hx + 11, cy + 2, P.ink);
    drawLine(frame, hx + 9, cy + 1, hx + 9, feet + 1, P.slate);
    fillRect(frame, hx - 12, feet - 13, hx - 7, feet + 4, P.ink);
    fillRect(frame, hx - 12, feet - 1, hx + 11, feet + 4, P.ink);
    fillRect(frame, hx - 11, feet, hx + 10, feet + 3, body);
    fillRect(frame, hx - 11, feet, hx + 10, feet + 1, light);
    fillRect(frame, hx - 11, feet + 2, hx + 10, feet + 3, shade);
    fillRect(frame, hx - 11, feet - 12, hx - 8, feet + 1, body);
    fillRect(frame, hx - 11, feet - 12, hx - 10, feet + 1, light);
  }
  // Seats enter and leave through the machinery housings. These are in
  // front of the cable but behind the fox on the two platforms.
  for (const side of [-1, 1]) {
    const start = side < 0 ? x - 37 : x + prop.w + 11;
    const floor = side < 0 ? prop.y0 : prop.y1;
    const top = floor - rise - 9;
    fillRect(frame, start, top, start + 26, floor + 4, P.ink);
    fillRect(frame, start + 1, top + 1, start + 25, floor, P.slate);
    fillRect(frame, start + 1, top + 2, start + 25, top + 6, P.red);
    fillRect(frame, start + 1, top + 1, start + 25, top + 2, P.cream);
    fillRect(frame, start + 3, top + 10, start + 23, floor - 4, P.night);
    for (let u = 5; u < 22; u += 4) fillRect(frame, start + u, top + 11, start + u + 2, floor - 5, P.plum);
    const hub = side < 0 ? start + 21 : start + 6;
    fillEllipse(frame, hub, top + 9, 5, 5, P.ink);
    fillEllipse(frame, hub, top + 9, 4, 4, P.grey);
    const angle = along / 5;
    fillEllipse(frame, hub + Math.round(2 * Math.cos(angle)), top + 9 + Math.round(2 * Math.sin(angle)), 1, 1, P.ink);
    fillRect(frame, start, floor, start + 26, floor + 3, P.grey);
  }
}
