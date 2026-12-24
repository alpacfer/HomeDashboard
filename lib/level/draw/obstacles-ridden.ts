// What she rides, and the tracks she runs along: a raft, a wire, a mine cart,
// a handrail, a loop, a ski jump, a chairlift.

import { between } from './maths';
import type { At, Drawings, Of } from './painter';
import { PAINT, paintOf, rampOf } from './paints';
import { boxed, post, thick } from './shapes';
import { HERO_HEIGHT, HERO_PAWS } from '@/lib/level/art';
import { BASE, CART_FLOOR, CART_WIDTH_MINE, cartX, RIDE_AT, riddenX, type Level } from '@/lib/level/world';
import { drawLine, fillEllipse, fillRect, setPixel, type Frame, type Rgb } from '@/lib/shared/pixel';
import { PALETTE as P } from '@/lib/shared/tv-art';

export const RIDDEN = {
  raft: { ride: drawRaft },
  zip: { street: drawZip },
  // In two: the track and the far side of the cart, and its near side over her legs.
  minecart: { street: drawTrack, front: drawCart },
  rail: { street: drawRail },
  loop: { street: drawLoop },
  skijump: { street: drawSkijump },
  chairlift: { street: drawChairlift },
} satisfies Drawings;

function drawRaft(frame: Frame, l: Level, x: number, prop: Of<'raft'>, at: At) {
  const time = l.time;
  const rx = at(riddenX(l, prop, RIDE_AT.raft)), bob = Math.sin(time * 4) > 0 ? 1 : 0;
  fillRect(frame, rx - 1, BASE + bob, rx + 37, BASE + 6 + bob, P.ink);
  fillRect(frame, rx, BASE + bob, rx + 36, BASE + 5 + bob, P.wood);
  fillRect(frame, rx, BASE + bob, rx + 36, BASE + 1 + bob, P.oak);
  for (let seam = 8; seam < 36; seam += 9) fillRect(frame, rx + seam, BASE + bob, rx + seam + 1, BASE + 5 + bob, P.bark);
  fillRect(frame, rx + 2, BASE - 16 + bob, rx + 3, BASE + bob, P.bark);
  const wave = Math.floor(time * 5) % 2;
  const [glint, flag] = PAINT[prop.paint % PAINT.length];
  fillRect(frame, rx + 3, BASE - 16 + bob, rx + 8, BASE - 11 + bob, flag);
  fillRect(frame, rx + 8, BASE - 16 + bob + wave, rx + 10, BASE - 12 + bob + wave, glint);
}

function drawZip(frame: Frame, l: Level, x: number, prop: Of<'zip'>) {
  for (const [pole, foot] of [[x - 1, BASE - prop.drop], [x + prop.w, BASE]] as const) {
    post(frame, pole, foot - 30, foot, 2, P.wood, P.oak);
    boxed(frame, pole - 2, foot - 33, pole + 4, foot - 29, P.oak);
  }
  drawLine(frame, x, BASE - prop.drop - HERO_HEIGHT + HERO_PAWS[1], x + prop.w, BASE - HERO_HEIGHT + HERO_PAWS[1], P.slate);
}

// Rails on sleepers, broken over a gap, and the buffers at the end.
function drawTrack(frame: Frame, l: Level, x: number, prop: Of<'minecart'>, at: At) {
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
function drawCart(frame: Frame, l: Level, x: number, prop: Of<'minecart'>, at: At) {
  const cx = at(cartX(l, prop)), floor = cartFloor(l, prop);
  fillRect(frame, cx - 1, floor - 7, cx + CART_WIDTH_MINE + 1, floor + 3, P.ink);
  const [glint, light, body, shade] = paintOf(prop.paint);
  fillRect(frame, cx, floor - 6, cx + CART_WIDTH_MINE, floor + 2, body);
  fillRect(frame, cx, floor - 6, cx + CART_WIDTH_MINE, floor - 5, light);
  fillRect(frame, cx, floor - 1, cx + CART_WIDTH_MINE, floor + 2, shade);
  for (let u = 3; u < CART_WIDTH_MINE; u += 6) { setPixel(frame, cx + u, floor - 3, shade); setPixel(frame, cx + u, floor - 4, glint); }
}

// A handrail down from `y0` to `y1`: a steel tube lit along its top, on posts
// bolted to plates, with a cap at each end.
function drawRail(frame: Frame, l: Level, x: number, prop: Of<'rail'>) {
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

// A loop of track, the ring she runs round inside: a steel rail on its inner
// face, a red track lit from the top left with a tie every few degrees, on
// two raked legs and a footing at the bottom.
function drawLoop(frame: Frame, l: Level, x: number, prop: Of<'loop'>) {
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

// A ski jump's in-run, on its trestle.
function drawSkijump(frame: Frame, l: Level, x: number, prop: Of<'skijump'>) {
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
    const [light, body, shade] = rampOf(prop.paint + Math.abs(k % 2) * 2);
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
