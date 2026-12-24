// The forecast hours: the gate that says what each will be, and what stands in
// it by its weather. HOURS in lib/level/world.ts is what an hour can roll.

import { cols, PAD } from './columns';
import { mod } from './maths';
import type { At, Drawings, Of } from './painter';
import { boxed, lighten, post } from './shapes';
import { degrees, small, TEXT_SCALE, wide, words } from './words';
import { BOAT_WIDTH, CART_TALL, DUCK_CLEAR, FOOTER_TOP, LEVEL_WIDTH as W, RIDE_AT, riddenX, SNOWBALL_KICK, type Level } from '@/lib/level/world';
import { drawSprite, fillEllipse, fillRect, setPixel, type Frame, type Rgb } from '@/lib/shared/pixel';
import { conditionIcon, ICONS, PALETTE as P } from '@/lib/shared/tv-art';

export const FORECAST = {
  gate: { street: drawGate },
  lamp: { street: drawLamp },
  puddle: { street: drawPuddle },
  pond: { street: drawPond },
  icicles: { street: drawIcicles },
  snowball: { over: drawSnowball },
  sprinkler: { street: drawSprinkler },
  cart: { street: drawCart },
  cloud: { street: drawCloud },
  flood: { street: drawFlood },
  boat: { ride: drawBoat },
  slope: { street: drawSlope },
  thermal: { street: drawThermal },
} satisfies Drawings;

function drawGate(frame: Frame, l: Level, x: number, prop: Of<'gate'>) {
  const temperature = degrees(prop.hour.temperature);
  const width = Math.max(wide(prop.hour.clock), 18 + wide(temperature)) + 8, y = prop.top - 70;
  post(frame, x + Math.round(width / 2) - 1, y + 36, prop.top, 3, P.wood, P.oak);
  // The board: one outline, a cream edge with its corners off, and the night inside.
  fillRect(frame, x, y - 1, x + width, y + 37, P.ink);
  fillRect(frame, x - 1, y, x + width + 1, y + 36, P.ink);
  fillRect(frame, x, y, x + width, y + 36, P.cream);
  fillRect(frame, x + 1, y + 1, x + width - 1, y + 35, P.night);
  for (const [cx, cy] of [[x, y], [x + width - 1, y], [x, y + 35], [x + width - 1, y + 35]] as const) setPixel(frame, cx, cy, P.ink);
  words(frame, prop.hour.clock, x + 4, y + 3, P.white);
  drawSprite(frame, ICONS[conditionIcon(prop.hour.kind, prop.hour.night)], x + 4, y + 20, TEXT_SCALE);
  words(frame, temperature, x + 22, y + 19, prop.hour.temperature <= 0 ? P.sky : P.amber);
}

// A street lantern on a post. Its light is what is round it made lighter:
// twice over close to the glass, once further out, and a pool on the ground
// at its foot. It gutters now and then.
function drawLamp(frame: Frame, l: Level, x: number, { x: seed, y: foot }: Of<'lamp'>) {
  const head = foot - 34, reach = Math.floor(l.time * 9 + seed) % 17 === 0 ? 7 : 11;
  for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach + 1; dx++) {
    const from = (dx - 0.5) * (dx - 0.5) + dy * dy;
    if (from > reach * reach) continue;
    lighten(frame, x + dx, head + dy);
    if (from <= 30) lighten(frame, x + dx, head + dy);
  }
  for (const [row, half] of [[0, 14], [1, 11], [2, 7]] as const) for (let dx = -half; dx <= half + 1; dx++) lighten(frame, x + dx, foot + row);
  post(frame, x, foot - 29, foot - 2, 2, P.slate, P.grey);
  boxed(frame, x - 2, foot - 4, x + 4, foot, P.slate);
  fillRect(frame, x - 1, head - 6, x + 3, head - 5, P.ink);
  fillRect(frame, x - 3, head - 5, x + 5, head - 3, P.ink);
  boxed(frame, x - 2, head - 4, x + 4, head + 4, P.cream);
  fillRect(frame, x - 1, head, x + 3, head + 3, P.yellow);
  setPixel(frame, x, head - 2, P.white);
}

function drawPuddle(frame: Frame, l: Level, x: number, prop: Of<'puddle'>) {
  fillRect(frame, x - 8, prop.y, x + 8, prop.y + 2, P.azure);
  fillRect(frame, x - 5, prop.y, x - 1, prop.y + 1, P.sky);
  // Rings where the rain lands in it.
  if (x >= 0 && x < W && cols.wet[x + PAD] > 0.5) {
    for (let ring = 0; ring < 2; ring++) {
      const age = mod(l.time * 1.7 + ring * 0.5 + prop.x / 13, 1), r = 1 + Math.round(age * 5), cx = x - 3 + ring * 6;
      if (age < 0.8) { setPixel(frame, cx - r, prop.y, P.white); setPixel(frame, cx + r, prop.y, P.white); }
    }
  }
}

// A penguin, standing with its feet at `y` and facing `face` (1 right, -1
// left), waddling on `step`, or flat on its belly sliding.
function drawPenguin(frame: Frame, x: number, y: number, face: number, step: number, belly: boolean, scarf: Rgb | null) {
  if (belly) {
    fillEllipse(frame, x, y - 3, 6, 3, P.ink);
    fillRect(frame, x - 4, y - 2, x + 5, y - 1, P.white);
    setPixel(frame, x + face * 3, y - 5, P.white);
    setPixel(frame, x + face * 6, y - 3, P.orange);
    setPixel(frame, x - face * 6, y - 3, P.orange);
    return;
  }
  fillEllipse(frame, x, y - 6, 4, 6, P.ink);
  fillEllipse(frame, x + face, y - 5, 2, 4, P.white);
  setPixel(frame, x + face * 2, y - 10, P.white);
  setPixel(frame, x + face * 4, y - 9, P.orange);
  setPixel(frame, x + face * 5, y - 9, P.orange);
  if (scarf) fillRect(frame, x - 3, y - 8, x + 4, y - 7, scarf);
  setPixel(frame, x - 2 + step, y, P.orange);
  setPixel(frame, x + 1 + step, y, P.orange);
}
// Penguins going round the frozen pond behind her, one on its belly.
function drawPond(frame: Frame, l: Level, x: number, prop: Of<'pond'>) {
  const y = prop.y, time = l.time;
  // Where the blades have been.
  for (let u = 6; u < prop.w - 6; u++) if ((u >> 2) % 3 !== 1) setPixel(frame, x + u, y + 2 + Math.round(Math.sin(u / 9)), P.white);
  for (let i = 0; i < 3; i++) {
    const span = prop.w - 16, along = (time * (14 + i * 5) + i * 37) % (2 * span), out = along < span;
    const px = x + 8 + Math.round(out ? along : 2 * span - along);
    drawPenguin(frame, px, y, out ? 1 : -1, Math.floor(time * 6 + i) % 2, i === 2, i === 0 ? P.red : null);
  }
}
// A frosted stone arch, icicles hanging from it to `y`: dashed under.
function drawIcicles(frame: Frame, l: Level, x: number, prop: Of<'icicles'>) {
  const { y, w } = prop, ground = y + DUCK_CLEAR;
  for (const post of [x, x + w - 5]) {
    fillRect(frame, post, y - 9, post + 5, ground, P.ink);
    fillRect(frame, post + 1, y - 9, post + 4, ground, P.grey);
    fillRect(frame, post + 1, y - 9, post + 2, ground, P.silver);
  }
  fillRect(frame, x - 2, y - 10, x + w + 2, y - 3, P.ink);
  fillRect(frame, x - 1, y - 9, x + w + 1, y - 4, P.grey);
  fillRect(frame, x - 1, y - 10, x + w + 1, y - 8, P.white);
  for (let u = 1; u < w; u += 5) fillRect(frame, x + u, y - 6, x + u + 2, y - 5, P.slate);
  // The icicles, long and short, and a drop now and then off the longest.
  for (let u = 1, n = 0; u < w - 1; u += 3, n++) {
    const long = n % 3 === 1 ? 3 : n % 2 ? 2 : 1;
    fillRect(frame, x + u, y - 3, x + u + 2, y - 3 + long, P.ice);
    setPixel(frame, x + u, y - 3 + long, P.white);
  }
  const age = mod(l.time * 0.7 + prop.x / 11, 1);
  if (age < 0.5) setPixel(frame, x + 4 + 9, y + Math.round(age * age * 4 * DUCK_CLEAR), P.sky);
}
// The snowball: still until she nudges it, then rolling ahead of her at twice
// her pace, growing, over the snowman, and to pieces.
function drawSnowball(frame: Frame, l: Level, x: number, prop: Of<'snowball'>, at: At) {
  const travel = Math.max(0, l.x - (prop.x - SNOWBALL_KICK)) * prop.roll, burst = travel - prop.reach - 40;
  if (burst > 30) return;
  const r = 3 + Math.min(8, Math.floor(travel / 6)), cx = at(prop.x + Math.min(travel, prop.reach + 40));
  if (burst > 0) {
    // Burst: lumps flying apart and down.
    for (let i = 0; i < 6; i++) {
      const dx = Math.round((i - 2.5) * burst * 0.5), dy = Math.round(-burst * 0.6 + burst * burst * 0.025 + (i % 2) * 3);
      fillEllipse(frame, cx + dx, prop.y - r + dy, 2, 2, i % 2 ? P.white : P.silver);
    }
    return;
  }
  const cy = prop.y - r - 1, turn = travel / Math.max(3, r);
  fillEllipse(frame, cx, cy, r + 1, r + 1, P.ink);
  fillEllipse(frame, cx, cy, r, r, P.white);
  fillEllipse(frame, cx + 1, cy + 2, r - 2, r - 2, P.silver);
  fillEllipse(frame, cx - 1, cy - 1, r - 2, r - 2, P.white);
  // A lump of grass rolled up in it, going round.
  setPixel(frame, cx + Math.round(Math.cos(turn) * (r - 2)), cy + Math.round(Math.sin(turn) * (r - 2)), P.leaf);
  setPixel(frame, cx - Math.round(Math.cos(turn) * (r - 3)), cy - Math.round(Math.sin(turn) * (r - 3)), P.ice);
}
// A garden sprinkler, its jet swinging from side to side.
function drawSprinkler(frame: Frame, l: Level, x: number, prop: Of<'sprinkler'>) {
  const y = prop.y, swing = Math.sin(l.time * 1.6);
  for (let k = 0; k < 14; k++) {
    const p = mod(k / 14 + l.time * 0.9, 1), dx = Math.round(swing * 34 * p), dy = Math.round(4 * 24 * p * (1 - p));
    fillRect(frame, x + dx, y - 7 - dy, x + dx + 2, y - 5 - dy, P.azure);
    setPixel(frame, x + dx, y - 7 - dy, P.white);
  }
  fillRect(frame, x - 5, y - 4, x + 6, y, P.ink);
  fillRect(frame, x - 4, y - 3, x + 5, y, P.green);
  fillRect(frame, x - 4, y - 3, x + 5, y - 2, P.leaf);
  fillRect(frame, x - 1, y - 7, x + 2, y - 3, P.ink);
  setPixel(frame, x, y - 6, P.silver);
  // A wet patch, glinting.
  for (let u = -14; u <= 14; u += 7) setPixel(frame, x + u, y, Math.floor(l.time * 3 + u) % 3 ? P.azure : P.white);
}
const SCOOPS = [P.pink, P.cream, P.wood, P.lime];
// An ice-cream cart on two wheels, its striped canopy the top she hops onto:
// it dips under her.
function drawCart(frame: Frame, l: Level, x: number, prop: Of<'cart'>) {
  const { y, w } = prop, roof = y - CART_TALL, on = l.x >= prop.x && l.x < prop.x + w && !l.airborne;
  const dip = on ? 1 : 0;
  // The body, its sign, the wheels.
  fillRect(frame, x, y - 12, x + w, y - 3, P.ink);
  fillRect(frame, x + 1, y - 11, x + w - 1, y - 4, P.cream);
  fillRect(frame, x + 1, y - 5, x + w - 1, y - 4, P.blush);
  small(frame, 'ICE', x + Math.round(w / 2) - 8, y - 11, P.red);
  for (const wheel of [x + 6, x + w - 7]) {
    fillEllipse(frame, wheel, y - 3, 3, 3, P.ink);
    fillEllipse(frame, wheel, y - 3, 2, 2, P.grey);
    setPixel(frame, wheel, y - 3, P.slate);
  }
  // Cones on the counter, under the canopy, a scoop each.
  for (let i = 0; i < 3; i++) {
    const cx = x + 7 + i * 8;
    fillRect(frame, cx, y - 14, cx + 2, y - 12, P.amber);
    fillEllipse(frame, cx + 1, y - 15, 2, 1, SCOOPS[(i + Math.floor(prop.x)) % SCOOPS.length]);
  }
  for (const post of [x + 1, x + w - 2]) fillRect(frame, post, roof + 3, post + 1, y - 12, P.slate);
  fillRect(frame, x - 2, roof - 1 + dip, x + w + 2, roof + 4 + dip, P.ink);
  for (let u = -1; u < w + 1; u++) {
    const colour = mod(u, 6) < 3 ? P.pink : P.white;
    fillRect(frame, x + u, roof + dip, x + u + 1, roof + 3 + dip, colour);
    if (mod(u, 6) === 1 || mod(u, 6) === 4) setPixel(frame, x + u, roof + 3 + dip, colour);
  }
}
// A cloud low enough to stand on, its top at `y`.
function drawCloud(frame: Frame, l: Level, x: number, prop: Of<'cloud'>) {
  const { y, w } = prop, cx = x + Math.round(w / 2);
  fillEllipse(frame, cx, y + 3, Math.round(w / 2) + 3, 4, P.ink);
  fillEllipse(frame, cx - 4, y + 1, 4, 3, P.ink);
  fillEllipse(frame, cx + 3, y + 1, 5, 3, P.ink);
  fillEllipse(frame, cx, y + 3, Math.round(w / 2) + 2, 3, P.white);
  fillEllipse(frame, cx - 4, y + 1, 3, 2, P.white);
  fillEllipse(frame, cx + 3, y + 1, 4, 2, P.white);
  fillRect(frame, cx - Math.round(w / 2), y + 5, cx + Math.round(w / 2) + 1, y + 6, P.silver);
}
// A flooded street: water from `y` down, rippling, the rain ringing on it.
function drawFlood(frame: Frame, l: Level, x: number, prop: Of<'flood'>) {
  const { y, w } = prop;
  fillRect(frame, x, y, x + w, FOOTER_TOP, P.blue);
  fillRect(frame, x, y + 4, x + w, FOOTER_TOP, P.navy);
  for (let u = 0; u < w; u++) {
    const crest = mod(u + Math.floor(l.time * 8), 10);
    setPixel(frame, x + u, y, crest < 4 ? P.sky : P.azure);
    if (crest === 6) setPixel(frame, x + u, y + 2, P.azure);
  }
  for (let ring = 0; ring < 3; ring++) {
    const age = mod(l.time * 1.5 + ring * 0.37, 1), r = 1 + Math.round(age * 4), cx = x + 10 + ((ring * 23 + Math.floor(l.time * 1.5 + ring * 0.37) * 17) % Math.max(1, w - 20));
    if (age < 0.8) { setPixel(frame, cx - r, y + 1, P.white); setPixel(frame, cx + r, y + 1, P.white); }
  }
}
// A paper boat, folded from a page, its sail behind her.
function drawBoat(frame: Frame, l: Level, x: number, prop: Of<'boat'>, at: At) {
  const bx = at(riddenX(l, prop, RIDE_AT.boat)), y = prop.y + (Math.sin(l.time * 3) > 0 ? 1 : 0), mid = bx + Math.round(BOAT_WIDTH / 2);
  for (let v = 0; v <= 12; v++) {
    const half = Math.round(v * 0.55);
    fillRect(frame, mid - half - 1, y - 13 + v, mid + half + 2, y - 12 + v, P.ink);
    if (v) fillRect(frame, mid - half, y - 13 + v, mid + half + 1, y - 12 + v, v % 4 === 2 ? P.silver : P.white);
  }
  for (let v = 0; v < 7; v++) {
    const inset = Math.round(v * 0.8);
    fillRect(frame, bx + inset - 1, y - 1 + v, bx + BOAT_WIDTH - inset + 1, y + v, P.ink);
    if (v < 6) fillRect(frame, bx + inset, y - 1 + v, bx + BOAT_WIDTH - inset, y + v, v === 0 ? P.white : v < 3 ? P.cream : P.silver);
  }
  // A line of the page's writing on the side.
  for (let u = 6; u < BOAT_WIDTH - 6; u += 2) setPixel(frame, bx + u, y + 2, P.grey);
}
// Snow banked into a slope from one hour down to the next, colder one.
function drawSlope(frame: Frame, l: Level, x: number, prop: Of<'slope'>) {
  for (let u = 0; u < prop.w; u++) {
    const top = Math.round(prop.y0 + (prop.y1 - prop.y0) * u / prop.w);
    fillRect(frame, x + u, top, x + u + 1, prop.y1, P.ice);
    setPixel(frame, x + u, top, P.white);
    if (u % 7 === 3) setPixel(frame, x + u, top + 3, P.sky);
  }
}
// Warm air rising off a sunny patch, and the leaves it carries up.
function drawThermal(frame: Frame, l: Level, x: number, prop: Of<'thermal'>) {
  const bottom = prop.y0, top = prop.y1 - 34;
  // A grate in the ground, hot underneath.
  fillRect(frame, x + 2, bottom - 1, x + 18, bottom + 3, P.ink);
  for (let u = 3; u < 17; u += 2) fillRect(frame, x + u, bottom, x + u + 1, bottom + 2, Math.floor(l.time * 4 + u) % 3 ? P.orange : P.amber);
  for (let lane = 0; lane < 3; lane++) {
    const lx = x + 4 + lane * 6;
    for (let y = bottom - 2; y > top; y--) {
      const wave = Math.round(Math.sin((y + l.time * 40) / 5 + lane) * 2);
      if (mod(y + Math.floor(l.time * 30) + lane * 4, 9) < 5) fillRect(frame, lx + wave, y, lx + wave + 2, y + 1, (y + lane) % 3 ? P.cream : P.yellow);
    }
  }
  for (let i = 0; i < 3; i++) {
    const rise = mod(l.time * 18 + i * 17, bottom - top), lx = x + Math.round(prop.w / 2 + Math.sin(l.time * 3 + i * 2) * (prop.w / 3));
    fillRect(frame, lx, bottom - rise, lx + 2, bottom - rise + 1, i % 2 ? P.orange : P.leaf);
  }
}
