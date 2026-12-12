// Every pixel of the level: the sky and what crosses it, the backdrop each
// section rolled, the ground, the buses with their timetables on their sides
// and whatever is on their roofs, the forecast hours' gates, the week's
// columns, the fox who runs it, and the header and footer. One function,
// drawLevel, paints a 320 x 180 frame from a level and the facts; it is pure,
// so a test can draw any moment and read the pixels back. See docs/LEVEL.md.
//
// Words in the level are FONT_TEXT at twice its size: fourteen grid pixels,
// which at four screen pixels each is the 56 that Home TV's words are. The
// header and footer are the same font at its own size, half that: they are the
// glance between two buses, and at full size they crowded the level.

import {
  BALL_SIZE, COIN, DASH_GHOST, DASH_HEIGHT, DRIVER_HEIGHT, DRIVERS, PASSENGER_HEIGHT, PASSENGERS, DUCK_HEIGHT, HERO, HERO_BALL, HERO_CLIMB, HERO_CART, HERO_CROUCH, HERO_DASH, HERO_DIVE, HERO_DUCK, HERO_HEIGHT, HERO_KONG, HERO_LAUNCH,
  HERO_PAWS, HERO_RUN, HERO_SLIDE, HERO_SURF, HERO_THROUGH, HERO_WAIT, HERO_WIDTH, RUN_STEP, SLIDE_HEIGHT,
  HOLIDAY_HATS, thingSize, thingSprite, UMBRELLA, UMBRELLA_GRIP, WARDROBE, type Coat, type Look, type Piece, type ThingFrame,
} from './level-art';
import type { SpecialDay } from './level-calendar';
import { footerCells, WET_KINDS, type LevelFacts, type Outfit, type Sky, type Tone } from './level-facts';
import {
  AHEAD, BASE, BUS_WIDTH, busLag, busX, CAMERA_X, LIVERY_NONE, COIN_FADE, COLUMN_WIDTH, CYCLE_SECONDS, FOOTER_TOP, GHOST_BUS, GHOST_LOOKS, SLEIGH, WITCH, GRAB, HANG_SECONDS, HUD_HEIGHT, LEVEL_HEIGHT, LEVEL_WIDTH, loopSeconds, PUFF_SECONDS, riddenX, RIDE_AT,
  ROLL_SECONDS, THEMES, thingLift, VAULT_PLANT, thingX, VISITOR_SECONDS, WATER_TOP, type Ground, type Level, type Prop, type Visitor,
  BUS_FRONT_WHEEL, BUS_REAR_WHEEL, DRONE_LOWER, ZIP_MAST, DUCK_CLEAR, HATCH_AT, hatchPop, RACK, BEAM_CARRY, BEAM_TRAVEL, RAMP_LENGTH, rampY, slidOf,
  BOAT_WIDTH, CART_TALL, SNOWBALL_KICK, GLIDE_DROP, GLIDE_UP, PARASOL_TALL, SERPENT_EDGE, weekSink, WEEK_SINK,
  eventNow, onTheHour, cubDistance, truckX, trailY, HABIT_SECONDS, WARDROBE_SECONDS, doorProgress, type Gear, type Habit,
} from './level-world';
import { drawPet, drawPetNest, drawPetShelter } from './level-pets';
import { petPosition } from './level-world';
import { drawDepartureSet } from './level-departure-scenes';
import { drawClosingDoors, drawWardrobeStation } from './level-wardrobe';
import { cuckooOut, drawBackEvents, drawSkyEvents, drawTopEvents } from './level-events';
import { drawObstacle, drawObstacleFront, FRONT_KINDS, materialOf, OBSTACLE_KINDS, PAINT } from './level-obstacles';
import { drawLine, drawSprite, drawText, fillEllipse, fillRect, FONT_TEXT, setPixel, textWidth, type Frame, type Rgb, type Sprite } from './pixel';
import { BUS_ICON, conditionIcon, ICONS, PALETTE } from './tv-art';
import type { Light } from './tv-script';

const P = PALETTE;
const W = LEVEL_WIDTH;

export type Hud = { clock: string; date: string; light: Light };

export const TEXT_SCALE = 2;
export const TEXT_HEIGHT = FONT_TEXT.height * TEXT_SCALE;
const wide = (text: string) => textWidth(FONT_TEXT, text, TEXT_SCALE);
function words(frame: Frame, text: string, x: number, y: number, colour: Rgb, shadow?: Rgb) {
  return drawText(frame, FONT_TEXT, text, Math.round(x), Math.round(y), colour, { scale: TEXT_SCALE, shadow });
}
const centred = (frame: Frame, text: string, cx: number, y: number, colour: Rgb, shadow?: Rgb) => words(frame, text, cx - wide(text) / 2, y, colour, shadow);
const degrees = (value: number) => value + '°';
// The header's and footer's size.
export const HUD_TEXT_HEIGHT = FONT_TEXT.height;
const smallWide = (text: string) => textWidth(FONT_TEXT, text);
const small = (frame: Frame, text: string, x: number, y: number, colour: Rgb) => drawText(frame, FONT_TEXT, text, Math.round(x), Math.round(y), colour);

// ---------- the sky, and whose sky each column is under ----------

// Top to bottom. The last is the horizon's.
const SKY: Record<Light, readonly Rgb[]> = {
  day: [P.azure, P.sky, P.sky, P.ice],
  dawn: [P.violet, P.lilac, P.blush, P.petal],
  dusk: [P.plum, P.purple, P.magenta, P.orange],
  night: [P.ink, P.night, P.night, P.plum],
};
const CLOUD: Record<Light, readonly [Rgb, Rgb]> = { day: [P.white, P.silver], dawn: [P.white, P.petal], dusk: [P.blush, P.pink], night: [P.purple, P.plum] };

// A forecast hour brings its own sky and weather to the stretch of level it
// owns, so each screen column is under one light and one weather. Where one
// light gives way to the next the two meet in a halftone: diamonds of the
// coming sky, eight pixels apart, that grow until they are all there is. The
// diamonds are fixed to the level, not to the screen, so the edge travels as
// one piece with the ground and no pixel of it ever flickers.
//
// The columns are worked out PAD beyond each edge of the screen, so an edge
// that is arriving is already under way when it comes into view. The arrays
// are kept and reused: a frame allocates nothing for them.
const PAD = 48;
const SPAN = W + 2 * PAD;
const SKY_FADE = 32, WEATHER_FADE = 30;
const LIGHT_ORDER: readonly Light[] = ['day', 'dawn', 'dusk', 'night'];

type Columns = {
  // The light of each column, and across an edge the light on its left, the
  // light on its right, how much of the right-hand one there is, and the
  // column the edge is at.
  light: Uint8Array; lightLeft: Uint8Array; lightRight: Uint8Array; lightShare: Float32Array; lightEdge: Int16Array;
  // For each screen column: whether two lights meet in it, and its light if not.
  split: Uint8Array; whole: Uint8Array;
  // The screen as stretches of columns alike: from, to, and the light they
  // are all under, or -1 where two meet.
  stretch: Int16Array; stretches: number;
  wet: Float32Array; snow: Float32Array; fog: Float32Array;
  // How high the sun and the moon are over each column, in degrees: the real
  // sky now, or a forecast hour's.
  sun: Float32Array; moon: Float32Array;
  // Where rain lands in each screen column: the highest ground, roof or water.
  surface: Int16Array;
};
const cols: Columns = {
  light: new Uint8Array(SPAN), lightLeft: new Uint8Array(SPAN), lightRight: new Uint8Array(SPAN), lightShare: new Float32Array(SPAN), lightEdge: new Int16Array(SPAN),
  split: new Uint8Array(W), whole: new Uint8Array(W), stretch: new Int16Array(3 * 64), stretches: 0,
  wet: new Float32Array(SPAN), snow: new Float32Array(SPAN), fog: new Float32Array(SPAN),
  sun: new Float32Array(SPAN), moon: new Float32Array(SPAN),
  surface: new Int16Array(W),
};
const raw = { wet: new Uint8Array(SPAN), snow: new Uint8Array(SPAN), fog: new Uint8Array(SPAN), left: new Uint8Array(SPAN), right: new Uint8Array(SPAN), share: new Float32Array(SPAN), edge: new Int16Array(SPAN) };

const smooth = (t: number) => t * t * (3 - 2 * t);
// How far along the level the left edge of the screen is: what fixes a
// pattern to the level. Set for each frame.
let scroll = 0;
// The halftone: how late in an edge a pixel goes over to the coming side,
// from the middle of its diamond, first, to the corners of its cell, last.
const CELL_SIZE = 8;
const tone = (x: number, y: number) => (Math.abs(mod(x + scroll, CELL_SIZE) - 3.5) + Math.abs((y & 7) - 3.5) - 0.5) / 7;
// The column a pixel asks how far the edge has come at: the middle of its
// cell for the four columns in the middle of it, and the side of the cell
// for the two at each side, which they share with the two beyond it. So every
// diamond is whole, and no pixel of one sky is ever alone in the other.
const cellOf = (x: number) => {
  const along = mod(x + scroll, CELL_SIZE);
  return Math.max(0, Math.min(SPAN - 1, x - along + (along < 2 ? 0 : along < 6 ? 4 : 8) + PAD));
};

// For each column within `half` of an edge: what is on its left, what is on
// its right, and how much of the right there is: none `half` before the edge,
// all of it `half` after.
function soften(values: Uint8Array, left: Uint8Array, right: Uint8Array, share: Float32Array, edge: Int16Array, half: number) {
  left.set(values);
  right.set(values);
  share.fill(0);
  edge.fill(-1);
  for (let i = 1; i < SPAN; i++) {
    if (values[i] === values[i - 1]) continue;
    const a = values[i - 1], b = values[i];
    for (let j = Math.max(0, i - half); j < Math.min(SPAN, i + half); j++) {
      left[j] = a;
      right[j] = b;
      share[j] = smooth((j - (i - half) + 0.5) / (2 * half));
      edge[j] = i;
    }
  }
}
// How much weather a column has: all of it inside, thinning out across the edge.
function density(values: Uint8Array, out: Float32Array, half: number) {
  soften(values, raw.left, raw.right, raw.share, raw.edge, half);
  for (let i = 0; i < SPAN; i++) out[i] = (raw.left[i] ? 1 - raw.share[i] : 0) + (raw.right[i] ? raw.share[i] : 0);
}

// The backdrop of each stretch of level, by how far ahead of her it starts:
// kept for the frame, and read by every layer of the backdrop at its own pace.
const MAX_SCENES = 16;
const scenes = { count: 0, ahead: new Float64Array(MAX_SCENES), theme: new Uint8Array(MAX_SCENES) };

function columns(l: Level, facts: LevelFacts, light: Light, at: (x: number) => number) {
  const wetNow = facts.kind !== null && WET_KINDS.includes(facts.kind);
  scroll = -at(0);
  cols.light.fill(LIGHT_ORDER.indexOf(light));
  raw.wet.fill(wetNow ? 1 : 0);
  raw.snow.fill(facts.kind === 'snow' ? 1 : 0);
  raw.fog.fill(facts.kind === 'fog' ? 1 : 0);
  // With no clock yet, the sun and moon stand where they always did.
  cols.sun.fill(facts.sky?.sun ?? NaN);
  cols.moon.fill(facts.sky?.moon ?? NaN);
  scenes.count = 0;
  const span = (x0: number, x1: number) => [Math.max(0, Math.min(SPAN, at(x0) + PAD)), Math.max(0, Math.min(SPAN, at(x1) + PAD))];
  for (const prop of l.props) {
    if (prop.kind === 'scenery') {
      // In order of where they start, whatever order they were laid down in.
      let slot = Math.min(scenes.count, MAX_SCENES - 1);
      while (slot > 0 && scenes.ahead[slot - 1] > prop.x - l.x) { scenes.ahead[slot] = scenes.ahead[slot - 1]; scenes.theme[slot] = scenes.theme[slot - 1]; slot--; }
      scenes.ahead[slot] = prop.x - l.x;
      scenes.theme[slot] = prop.theme;
      scenes.count = Math.min(MAX_SCENES, scenes.count + 1);
    } else if (prop.kind === 'weather') {
      const [from, to] = span(prop.x, prop.x + prop.w);
      cols.light.fill(LIGHT_ORDER.indexOf(prop.light), from, to);
      cols.sun.fill(prop.sun ?? NaN, from, to);
      cols.moon.fill(prop.moon ?? NaN, from, to);
      raw.wet.fill(prop.wet ? 1 : 0, from, to);
      raw.snow.fill(prop.snow ? 1 : 0, from, to);
      raw.fog.fill(prop.fog ? 1 : 0, from, to);
    }
  }
  // No weather inside a tunnel.
  for (const prop of l.props) {
    if (prop.kind !== 'dark') continue;
    const [from, to] = span(prop.x, prop.x + prop.w);
    raw.wet.fill(0, from, to);
    raw.snow.fill(0, from, to);
    raw.fog.fill(0, from, to);
  }
  soften(cols.light, cols.lightLeft, cols.lightRight, cols.lightShare, cols.lightEdge, SKY_FADE);
  // Asked for every run of every column: worked out once.
  for (let x = 0; x < W; x++) {
    const i = cellOf(x);
    cols.split[x] = cols.lightLeft[i] !== cols.lightRight[i] ? 1 : 0;
    cols.whole[x] = cols.light[i];
  }
  cols.stretches = 0;
  for (let x = 0, from = 0; x <= W; x++) {
    const was = cols.split[from] ? -1 : cols.whole[from];
    if (x < W && (cols.split[x] ? -1 : cols.whole[x]) === was) continue;
    if (cols.stretches < 64) cols.stretch.set([from, x, was], cols.stretches++ * 3);
    else cols.stretch[cols.stretches * 3 - 2] = x;
    from = x;
  }
  density(raw.wet, cols.wet, WEATHER_FADE);
  density(raw.snow, cols.snow, WEATHER_FADE);
  density(raw.fog, cols.fog, WEATHER_FADE);
  return cols;
}

// The light of one pixel: across an edge, by its diamond.
const lightAt = (x: number, y: number): Light => {
  const i = cellOf(x);
  return LIGHT_ORDER[tone(x, y) < cols.lightShare[i] ? cols.lightRight[i] : cols.lightLeft[i]];
};
// The column's own light: at an edge, whichever side has more of it.
const columnLight = (x: number): Light => {
  const i = x + PAD;
  return LIGHT_ORDER[cols.lightShare[i] > 0.5 ? cols.lightRight[i] : cols.lightLeft[i]];
};

// A backdrop does not change where the ground does. Every layer of it is a
// strip of its own, going by at its own pace, and the change from one
// backdrop to the next is a place on that strip: a far one seen coming from
// a long way off, a near one late. So nothing in a backdrop ever changes
// while it is looked at: it only goes by.
//
// A layer that goes by at `pace` of the ground's speed has the start of a
// stretch `ahead` of her at this screen column: off the right edge while the
// stretch is still being laid down, AHEAD away.
const edgeColumn = (ahead: number, pace: number) => W + 40 + (ahead - AHEAD) * pace;
// What a layer is at a column: the backdrop on the left of the nearest change
// within `half`, the one on its right, and how much of the right one.
const scene = { left: 0, right: 0, share: 0 };
function sceneAt(x: number, pace: number, half: number) {
  let theme = scenes.count ? scenes.theme[0] : 0;
  scene.share = 0;
  for (let k = 1; k < scenes.count; k++) {
    const d = x - edgeColumn(scenes.ahead[k], pace);
    if (d >= half) { theme = scenes.theme[k]; continue; }
    if (d > -half) {
      scene.left = theme;
      scene.right = scenes.theme[k];
      scene.share = smooth((d + half) / (2 * half));
      return scene;
    }
    break;
  }
  scene.left = scene.right = theme;
  return scene;
}
// How much of one backdrop a layer has at a column.
const sceneShare = (theme: number, x: number, pace: number, half: number) => {
  const here = sceneAt(x, pace, half);
  return (here.left === theme ? 1 - here.share : 0) + (here.right === theme ? here.share : 0);
};

// A run of one column in a colour that depends on the light, taken pixel by
// pixel where two lights meet.
function paint(frame: Frame, x: number, y0: number, y1: number, colourOf: (light: Light) => Rgb) {
  if (!cols.split[x]) {
    fillRect(frame, x, y0, x + 1, y1, colourOf(LIGHT_ORDER[cols.whole[x]]));
    return;
  }
  for (let y = Math.max(HUD_HEIGHT, y0); y < y1; y++) setPixel(frame, x, y, colourOf(lightAt(x, y)));
}

function drawSky(frame: Frame) {
  const span = WATER_TOP - HUD_HEIGHT, bands = 4, band = span / bands;
  for (let y = HUD_HEIGHT; y < WATER_TOP; y++) {
    const index = Math.min(bands - 1, Math.floor((y - HUD_HEIGHT) / band));
    // The last rows of a band are a checker of it and the next: a blend in two colours.
    const blend = index < bands - 1 && (index + 1) * band - (y - HUD_HEIGHT) <= 4;
    // A stretch of columns under one light is one run of one colour; where
    // two lights meet, and in the blend, it is taken pixel by pixel.
    for (let k = 0; k < cols.stretches; k++) {
      const from = cols.stretch[k * 3], to = cols.stretch[k * 3 + 1], whole = cols.stretch[k * 3 + 2];
      if (whole >= 0 && !blend) { fillRect(frame, from, y, to, y + 1, SKY[LIGHT_ORDER[whole]][index]); continue; }
      for (let x = from; x < to; x++) {
        const sky = SKY[whole >= 0 ? LIGHT_ORDER[whole] : lightAt(x, y)];
        setPixel(frame, x, y, blend && (x + y) % 2 === 0 ? sky[index + 1] : sky[index]);
      }
    }
  }
}

// Fireworks over the night on New Year's Eve and Day: a rocket goes up, and
// bursts into a ring of sparks that falls and fades.
const SPARKS = [P.red, P.yellow, P.lime, P.azure, P.pink, P.white];
function drawFireworks(frame: Frame, time: number) {
  for (let lane = 0; lane < 3; lane++) {
    const every = 1.7 + lane * 0.4, round = Math.floor((time + lane * 0.6) / every), age = (time + lane * 0.6 - round * every) / every;
    const seed = round * 7 + lane * 131, cx = 30 + Math.floor(rnd(seed) * 260), cy = HUD_HEIGHT + 14 + Math.floor(rnd(seed + 1) * 40);
    const colour = SPARKS[Math.floor(rnd(seed + 2) * SPARKS.length)];
    if (age < 0.3) {
      const ry = Math.round(WATER_TOP - 20 - (WATER_TOP - 20 - cy) * (age / 0.3));
      if (lightAt(cx, ry) === 'night') { setPixel(frame, cx, ry, P.cream); setPixel(frame, cx, ry + 2, P.amber); }
      continue;
    }
    // Sixteen spokes, each a streak of three pixels: a ring of dots alone
    // reads as a smudge from the sofa.
    const t = (age - 0.3) / 0.7, r = 4 + t * 18, fall = Math.round(t * t * 8);
    for (let k = 0; k < 16; k++) {
      if (t > 0.7 && (k + Math.floor(time * 12)) % 2) continue;
      const a = k * Math.PI / 8;
      for (let s = 0; s < 3; s++) {
        const d = r - s * 2.5;
        if (d < 1) break;
        const px = cx + Math.round(Math.cos(a) * d), py = cy + Math.round(Math.sin(a) * d) + fall;
        if (px < 0 || px >= W || py < HUD_HEIGHT || py >= WATER_TOP || lightAt(px, py) !== 'night') continue;
        setPixel(frame, px, py, s === 0 ? (t < 0.5 ? P.white : colour) : s === 1 ? colour : (k % 2 ? colour : P.cream));
      }
    }
  }
}

function drawStars(frame: Frame, time: number) {
  for (let i = 0; i < 44; i++) {
    const x = (i * 53 + 17) % W, y = HUD_HEIGHT + 3 + (i * 29) % 74;
    if (lightAt(x, y) !== 'night' || (i + Math.floor(time * 2)) % 9 === 0) continue;
    setPixel(frame, x, y, i % 5 === 0 ? P.cream : P.lilac);
    if (i % 11 === 0) { setPixel(frame, x + 1, y, P.cream); setPixel(frame, x, y + 1, P.cream); setPixel(frame, x - 1, y, P.cream); setPixel(frame, x, y - 1, P.cream); }
  }
  // Now and then a shooting star, wherever it is night.
  const every = 9, round = Math.floor(time / every), age = (time - round * every) / 0.7;
  if (age >= 1) return;
  const sx = 60 + Math.floor(rnd(round) * 200) - Math.round(age * 60), sy = HUD_HEIGHT + 8 + Math.floor(rnd(round + 7) * 30) + Math.round(age * 24);
  if (lightAt(sx, sy) !== 'night') return;
  for (let k = 0; k < 9; k++) setPixel(frame, sx + k, sy - Math.round(k * 0.4), k < 2 ? P.white : k < 5 ? P.cream : P.lilac);
}

const SUN_X = 266;
// How high in the picture a body this many degrees up is: on the horizon
// behind the hills at none, and near the header at the most the sun climbs
// over Copenhagen, which is about 58 degrees at midsummer. In December it
// barely clears the hills at noon.
const HORIZON = WATER_TOP - 24, SKY_TOP = HUD_HEIGHT + 16;
export const skyY = (degrees: number) => Math.round(Math.max(SKY_TOP, HORIZON - degrees * (HORIZON - SKY_TOP) / 58));
function drawSunOrMoon(frame: Frame, sky: Sky | null) {
  // Where two skies meet over it, each has its own sun or moon, in its own pixels.
  const ends = [cellOf(SUN_X - 12), cellOf(SUN_X + 12)];
  const sides = new Map<number, number>();
  for (const i of ends) {
    const edge = cols.lightEdge[i];
    if (edge < 0) sides.set(cols.light[i], i);
    else { sides.set(cols.light[Math.max(0, edge - 1)], Math.max(0, edge - 1)); sides.set(cols.light[edge], edge); }
  }
  for (const [index, column] of sides) {
    const light = LIGHT_ORDER[index], sun = cols.sun[column], moon = cols.moon[column];
    const clip = sides.size > 1 ? (px: number, py: number) => px >= 0 && px < W && lightAt(px, py) === light : undefined;
    if (light === 'night') {
      if (!sky || Number.isNaN(moon)) {
        fillEllipse(frame, SUN_X, 42, 8, 8, P.cream, clip);
        fillEllipse(frame, SUN_X + 4, 39, 7, 7, SKY.night[0], clip);
      } else if (moon > -2) drawMoon(frame, SUN_X, skyY(moon), sky.lit, sky.waxing, clip);
      // The real moon, if it is up, lit as much as it is and on the side it is.
      continue;
    }
    const y = Number.isNaN(sun) ? (light === 'day' ? 42 : 100) : skyY(sun);
    fillEllipse(frame, SUN_X, y, 11, 11, light === 'day' ? P.cream : P.amber, clip);
    fillEllipse(frame, SUN_X, y, 8, 8, P.yellow, clip);
    fillEllipse(frame, SUN_X - 2, y - 2, 3, 3, P.cream, clip);
  }
}
// A moon `lit` lit, on the right while it waxes and the left as it wanes; the
// dark of it a shade off the sky, so a thin moon still has its round.
const MOON_R = 8;
function drawMoon(frame: Frame, cx: number, cy: number, lit: number, waxing: boolean, clip?: (x: number, y: number) => boolean) {
  for (let dy = -MOON_R; dy <= MOON_R; dy++) {
    const half = Math.sqrt(Math.max(0, MOON_R * MOON_R - dy * dy) + 0.3);
    for (let dx = -Math.floor(half); dx <= Math.floor(half); dx++) {
      if (clip && !clip(cx + dx, cy + dy)) continue;
      const across = (waxing ? dx : -dx) / Math.max(1, half);
      const on = across > 1 - 2 * lit;
      if (on) setPixel(frame, cx + dx, cy + dy, (dx - dy) % 5 === 0 && Math.abs(dx) < 4 ? P.silver : P.cream);
      else if (Math.abs(dx) >= Math.floor(half) || Math.abs(dy) === MOON_R) setPixel(frame, cx + dx, cy + dy, P.purple);
    }
  }
}

// An arc over the hours where the rain stops: six bands, two pixels each,
// standing on the far hills.
const BOW = [P.red, P.orange, P.yellow, P.leaf, P.azure, P.violet];
function drawRainbow(frame: Frame, x: number, w: number) {
  const cx = x + w / 2, r = w / 2, base = WATER_TOP - 20;
  for (let px = Math.max(0, Math.floor(x)); px < Math.min(W, Math.ceil(x + w)); px++) {
    for (let py = Math.max(HUD_HEIGHT, Math.round(base - r)); py < base; py++) {
      const d = Math.hypot(px + 0.5 - cx, py + 0.5 - base), band = Math.floor((r - d) / 2);
      if (band >= 0 && band < BOW.length && lightAt(px, py) !== 'night') setPixel(frame, px, py, BOW[band]);
    }
  }
}

const mod = (value: number, by: number) => ((value % by) + by) % by;
// A whole number per block of the far town, the same every time it is asked.
const hash = (n: number) => (Math.imul(n | 0, 0x9e3779b1) >>> 0) % 100;
// A number in [0, 1) from any whole number, well mixed: for things scattered
// that must not line up.
function rnd(n: number) {
  let h = Math.imul(n | 0, 0x9e3779b1);
  h ^= h >>> 15;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

// The backdrops a section can roll, by number: a town, a forest, a city, a
// harbour, mountains. Each is five strips, farthest first: a pale ridge, the
// hills or peaks or sea, what stands in the middle distance, and the bank.
// Everything in them is two tones: a body and where the light catches it.
const TOWN: Record<Light, readonly [Rgb, Rgb, Rgb]> = {
  day: [P.lilac, P.ice, P.violet], dawn: [P.purple, P.cream, P.plum], dusk: [P.wine, P.amber, P.plum], night: [P.night, P.yellow, P.ink],
};
const DIST: Record<Light, Rgb> = { day: P.sky, dawn: P.lilac, dusk: P.magenta, night: P.plum };
const FAR: Record<Light, readonly [Rgb, Rgb]> = { day: [P.azure, P.blue], dawn: [P.violet, P.purple], dusk: [P.purple, P.plum], night: [P.purple, P.plum] };
const NEAR: Record<Light, readonly [Rgb, Rgb]> = { day: [P.green, P.leaf], dawn: [P.forest, P.green], dusk: [P.plum, P.purple], night: [P.ink, P.night] };
const SAND: Record<Light, readonly [Rgb, Rgb]> = { day: [P.amber, P.cream], dawn: [P.oak, P.tan], dusk: [P.wood, P.oak], night: [P.bark, P.wood] };
const PINE: Record<Light, readonly [Rgb, Rgb]> = { day: [P.forest, P.green], dawn: [P.plum, P.purple], dusk: [P.plum, P.wine], night: [P.ink, P.night] };
const RUSSET: Record<Light, readonly [Rgb, Rgb]> = { day: [P.orange, P.amber], dawn: [P.wine, P.magenta], dusk: [P.wine, P.red], night: [P.night, P.plum] };
const SEA: Record<Light, readonly [Rgb, Rgb, Rgb]> = {
  day: [P.azure, P.sky, P.ice], dawn: [P.lilac, P.blush, P.petal], dusk: [P.magenta, P.pink, P.amber], night: [P.night, P.plum, P.purple],
};
const SNOWCAP: Record<Light, readonly [Rgb, Rgb]> = { day: [P.white, P.silver], dawn: [P.petal, P.blush], dusk: [P.blush, P.pink], night: [P.grey, P.slate] };

// How fast each strip goes by, as a share of the ground's speed, and how wide
// the change from one backdrop to the next is on it.
const DIST_PACE = 0.15, FAR_PACE = 0.25, MID_PACE = 0.4, NEAR_PACE = 0.6;
const FAR_HALF = 30, MID_HALF = 44, NEAR_HALF = 26;

const saw = (u: number, span: number) => Math.abs(mod(u, span) - span / 2) / (span / 2);
const PEAK = 74;
// The top of the far strip at a point, for each backdrop: hills, a skyline of
// peaks, or, for the harbour, none at all: its sea is a strip of its own.
function farTop(theme: number, far: number) {
  if (theme === 4) return WATER_TOP - (46 + 30 * (1 - saw(far, PEAK)) - 10 * saw(far + 19, 31));
  if (theme === 3) return WATER_TOP;
  return WATER_TOP - (34 + 9 * Math.sin(far / 41) + 5 * Math.sin(far / 17 + 2));
}
// And of the pale ridge behind it: higher hills, higher peaks, low islands.
function distTop(theme: number, d: number) {
  if (theme === 4) return WATER_TOP - (56 + 26 * (1 - saw(d, 97)) - 8 * saw(d + 11, 41));
  if (theme === 3) return WATER_TOP - 30 - Math.max(0, 9 * Math.sin(d / 37) + 5 * Math.sin(d / 13) - 4);
  return WATER_TOP - (47 + 8 * Math.sin(d / 53) + 4 * Math.sin(d / 23 + 1));
}

// How much of its height something in the middle distance stands to, by how
// much of its own backdrop there is where it stands: all of it at home, less
// toward the edge of town, and nothing at all once it would be a stub.
const stature = (share: number) => {
  const w = smooth(Math.max(0, Math.min(1, (share - 0.3) / 0.55)));
  return w < 0.25 ? 0 : w;
};

// How a run of a column is coloured under each light: made once, not once a column.
const tinted = <T extends Record<Light, readonly Rgb[]>>(tones: T, k: number) => (light: Light) => tones[light][k];
const wall = tinted(TOWN, 0), lit = tinted(TOWN, 1), roofing = tinted(TOWN, 2);
const pineLit = tinted(PINE, 1), pineDark = tinted(PINE, 0), russetLit = tinted(RUSSET, 1), russetDark = tinted(RUSSET, 0);
const sea = tinted(SEA, 0), wave = tinted(SEA, 1), farBody = tinted(FAR, 0), farShade = tinted(FAR, 1), snowLit = tinted(SNOWCAP, 0), snowShade = tinted(SNOWCAP, 1);
const distant = (light: Light) => DIST[light];

// The lot each backdrop was last asked about: its number, how far into it the
// column is, what its number makes of it, how tall it stands, and when.
const lots: number[][] = Array.from({ length: THEMES }, () => [NaN, 0, 0, 0, NaN]);

// One column of the middle strip of one backdrop. Everything on it is a lot
// of fixed width, and a lot is one thing or nothing, so a house is the same
// house for as long as it is on screen: it is as tall as its own place on the
// strip says, never as tall as the column it is passing.
function drawMiddle(frame: Frame, l: Level, x: number, theme: number) {
  const crawl = l.travel * MID_PACE, street = Math.floor(crawl) + x;
  // A lot is the same lot for every column of it: worked out at its first.
  const lotOf = (wide: number, salt: number) => {
    const block = Math.floor(street / wide), kept = lots[theme];
    if (kept[0] !== block || kept[4] !== crawl) {
      kept[0] = block;
      kept[2] = hash(block + salt);
      kept[3] = stature(sceneShare(theme, block * wide + wide / 2 - crawl, MID_PACE, MID_HALF));
      kept[4] = crawl;
    }
    kept[1] = street - block * wide;
    return kept;
  };
  if (theme === 0) {
    // A town of lots fourteen wide: some are empty, most are a house under a
    // gable, a stepped gable or a flat roof with a chimney, and now and then
    // one is the church.
    const [block, within, lot, weight] = lotOf(14, 0);
    if (!weight || within >= 12) return;
    if (lot >= 60 && lot < 66) {
      if (within < 3 || within > 8) return;
      const top = Math.round(WATER_TOP - 40 * weight), spire = within === 5 || within === 6 ? 12 : within === 4 || within === 7 ? 5 : 0;
      paint(frame, x, top, WATER_TOP, wall);
      if (spire) paint(frame, x, top - Math.round(spire * weight), top, roofing);
      if ((within === 5 || within === 6) && weight > 0.7) paint(frame, x, top + 5, top + 9, lit);
      return;
    }
    if (lot >= 60) return;
    const kind = lot % 3, top = Math.round(WATER_TOP - (18 + (lot % 24)) * weight);
    paint(frame, x, top, WATER_TOP, wall);
    if (kind === 0) paint(frame, x, top - Math.round((5 - Math.floor(Math.abs(within - 5.5))) * weight), top + 1, roofing);
    else if (kind === 1) paint(frame, x, top - Math.round((within < 2 || within > 9 ? 0 : within < 4 || within > 7 ? 3 : 6) * weight), top, wall);
    else paint(frame, x, top, top + 1, roofing);
    if ((within === 2 || within === 3 || within === 8 || within === 9) && weight > 0.6) {
      for (let y = top + 4, row = 0; y < WATER_TOP - 14; y += 7, row++) if (hash(block * 7 + row * 3 + (within > 5 ? 1 : 0)) < 62) paint(frame, x, y, y + 3, lit);
    }
    // A chimney on the flat roofs, and what comes out of it.
    if (kind === 2 && (within === 8 || within === 9) && weight > 0.8) {
      paint(frame, x, top - 4, top, wall);
      for (let puff = 0; puff < 3; puff++) {
        const age = mod(l.time * 0.5 + puff / 3 + lot / 7, 1);
        if (within === 8) setPixel(frame, x + Math.round(age * 6), top - 6 - Math.round(age * 14), age < 0.5 ? P.silver : P.grey);
      }
    }
  } else if (theme === 1) {
    // A forest: pines ten apart, as tall as their lot says, and among them a
    // round tree that has turned.
    const [, within, lot, weight] = lotOf(10, 500);
    if (!weight || lot >= 80) return;
    if (lot % 5 === 0) {
      const tall = (17 + (lot % 9)) * weight, across = (within - 4.5) / 5;
      if (within === 4 || within === 5) paint(frame, x, Math.round(WATER_TOP - tall * 0.5), WATER_TOP, pineDark);
      if (Math.abs(across) >= 1) return;
      const half = tall * 0.36 * Math.sqrt(1 - across * across), middle = WATER_TOP - tall * 0.64;
      paint(frame, x, Math.round(middle - half), Math.round(middle + half), within < 4 ? russetLit : russetDark);
      return;
    }
    const tall = (20 + (lot % 26) - Math.abs(within - 5) * 3) * weight;
    if (tall > 0) paint(frame, x, Math.round(WATER_TOP - tall), WATER_TOP, within < 5 ? pineLit : pineDark);
  } else if (theme === 2) {
    // A city: towers, some with their shoulders set back, their far side in
    // shade, lit windows that come and go, and an aerial here and there.
    const [block, within, lot, weight] = lotOf(17, 900);
    if (!weight || lot >= 85 || within >= 15) return;
    const roof = Math.round(WATER_TOP - (30 + (lot % 38)) * weight);
    const top = lot % 3 === 0 && (within < 3 || within > 11) ? roof + Math.round(9 * weight) : roof;
    paint(frame, x, top, WATER_TOP, within >= 13 ? roofing : wall);
    if (lot % 4 === 0 && within === 7) {
      paint(frame, x, roof - 7, roof, wall);
      if (Math.floor(l.time * 1.5 + lot) % 2) setPixel(frame, x, roof - 8, P.red);
    }
    if (within < 12 && within % 4 !== 0 && within % 4 !== 3 && weight > 0.6) {
      const pane = within >> 2;
      for (let y = top + 3, row = 0; y < WATER_TOP - 12; y += 5, row++) {
        const phase = Math.floor(l.time / 3 + hash(block * 5 + row) / 25);
        if (hash(block * 11 + row * 7 + pane + phase * 17) < 70) paint(frame, x, y, y + 2, lit);
      }
    }
  } else if (theme === 3) {
    // A harbour: a crane, a lighthouse, a warehouse, the masts of what is
    // moored, each on a lot of its own along the quay.
    const [, within, lot, weight] = lotOf(46, 1300);
    if (!weight || lot >= 80) return;
    const kind = lot % 4, up = (tall: number) => Math.round(WATER_TOP - tall * weight);
    if (kind === 0) {
      if (within >= 18 && within < 22) paint(frame, x, up(40), WATER_TOP, wall);
      if (within >= 8 && within < 36) paint(frame, x, up(40), up(40) + 2, wall);
      if (within >= 16 && within < 24) paint(frame, x, up(40) - 4, up(40), roofing);
      if (within >= 8 && within < 12) paint(frame, x, up(40) + 2, up(40) + 6, roofing);
      if (within === 33) paint(frame, x, up(40) + 2, up(40) + 13, roofing);
      if (within >= 32 && within < 35) paint(frame, x, up(40) + 13, up(40) + 16, wall);
    } else if (kind === 1) {
      const taper = within === 19 || within === 26 ? 14 : 0;
      if (within >= 19 && within < 27) paint(frame, x, up(42) + 6 + taper, WATER_TOP, within >= 24 ? roofing : wall);
      if (within >= 18 && within < 28) paint(frame, x, up(42) + 2, up(42) + 6, lit);
      if (within >= 19 && within < 27) paint(frame, x, up(42) - Math.round((4 - Math.abs(within - 22.5)) * 0.8), up(42) + 2, roofing);
    } else if (kind === 2) {
      if (within < 6 || within >= 38) return;
      paint(frame, x, up(15), WATER_TOP, wall);
      paint(frame, x, up(15) - Math.round((8 - Math.abs(within - 21.5) / 2) * weight * 0.7), up(15) + 1, roofing);
      if (within >= 18 && within < 26 && weight > 0.7) paint(frame, x, up(15) + 5, WATER_TOP, roofing);
    } else {
      // A ship tied up: a long hull, three masts, sails furled along the
      // middle one, and a pennant at its head.
      if (within >= 4 && within < 37) paint(frame, x, up(within < 7 || within > 33 ? 7 : 5), WATER_TOP, wall);
      for (const [mast, tall] of [[10, 25], [20, 34], [30, 22]] as const) if (within === mast) paint(frame, x, up(tall), WATER_TOP, roofing);
      if (within >= 14 && within < 27) paint(frame, x, up(22), up(22) + 2, wall);
      if (within > 20 && within < 24 && weight > 0.7) paint(frame, x, up(34), up(34) + 2, lit);
    }
  } else {
    // Under the mountains: a few short pines, and a cabin with its stove lit.
    const [, within, lot, weight] = lotOf(12, 1700);
    if (!weight) return;
    if (lot >= 50 && lot < 58) {
      if (within < 1 || within > 10) return;
      const top = Math.round(WATER_TOP - 22 * weight);
      paint(frame, x, top, WATER_TOP, wall);
      paint(frame, x, top - Math.round((5 - Math.abs(within - 5.5)) * weight), top + 1, roofing);
      if ((within === 4 || within === 5) && weight > 0.7) paint(frame, x, top + 3, top + 6, lit);
      if (within === 8 && weight > 0.8) for (let puff = 0; puff < 3; puff++) {
        const age = mod(l.time * 0.4 + puff / 3 + lot / 7, 1);
        setPixel(frame, x + Math.round(age * 5), top - 6 - Math.round(age * 12), age < 0.5 ? P.silver : P.grey);
      }
      return;
    }
    if (lot >= 50) return;
    const tall = (26 + (lot % 14) - Math.abs(within - 5) * 3.4) * weight;
    if (tall > 14 * weight) paint(frame, x, Math.round(WATER_TOP - tall), WATER_TOP, within < 5 ? pineLit : pineDark);
  }
}

// Clouds, behind whatever crosses the sky: a ghost bus carries a time, and
// nothing drifts in front of that.
function drawClouds(frame: Frame, l: Level, facts: LevelFacts) {
  // More cloud in the sky the more there is in the forecast.
  const cloudy = facts.kind === null || facts.kind === 'clear' ? 2 : facts.kind === 'partly' ? 4 : 7;
  for (let i = 0; i < cloudy; i++) {
    const x = Math.round(mod(i * 97 - l.travel * 0.12 + l.time * (facts.wind?.across ?? 0) * 0.6, W + 120)) - 60, y = 28 + (i * 23) % 44;
    // Across an edge of the sky a cloud is lit by both, each in its own pixels.
    const ends = [cellOf(Math.max(0, x - 18)), cellOf(Math.min(W - 1, x + 18))];
    const lights = [...new Set(ends.flatMap(i => [cols.lightLeft[i], cols.lightRight[i]]))];
    for (const index of lights) {
      const light = LIGHT_ORDER[index], [lit, shade] = CLOUD[light];
      const clip = lights.length > 1 ? (px: number, py: number) => px >= 0 && px < W && lightAt(px, py) === light : undefined;
      fillEllipse(frame, x, y + 3, 16, 4, shade, clip);
      fillEllipse(frame, x - 6, y, 8, 5, lit, clip);
      fillEllipse(frame, x + 5, y - 2, 9, 6, lit, clip);
      fillEllipse(frame, x + 1, y + 2, 14, 3, lit, clip);
    }
  }
}

function drawBackdrop(frame: Frame, l: Level) {
  for (let x = 0; x < W; x++) {
    const there = sceneAt(x, DIST_PACE, FAR_HALF), d = l.travel * DIST_PACE + x;
    const ridge = Math.round(lerp(distTop(there.left, d), distTop(there.right, d), there.share));
    // The harbour's sea, with the hills of whatever is beside it running
    // down into it: a place on the strip, where the land ends.
    const here = sceneAt(x, FAR_PACE, FAR_HALF), a = here.left, b = here.right, t = here.share;
    const far = l.travel * FAR_PACE + x, whole = Math.floor(far);
    const harbour = (a === 3 ? 1 - t : 0) + (b === 3 ? t : 0);
    const horizon = Math.round(WATER_TOP - 34 * smooth(harbour));
    const top = Math.round(lerp(farTop(a, far), farTop(b, far), t));
    // The pale ridge, a long way off: as much of it as shows over what is in front.
    paint(frame, x, ridge, Math.min(top, horizon), distant);
    if (harbour > 0) {
      paint(frame, x, horizon, WATER_TOP, sea);
      paint(frame, x, horizon, horizon + 1, wave);
      // Waves, in rows, each a dash long and slow to go by; and a glint here and there.
      for (let row = 0; row < 4; row++) {
        const y = horizon + 5 + row * 7;
        if (y < WATER_TOP - 8 && mod(whole + row * 17 + Math.floor(l.time * (1 + row * 0.5)), 23) < 5 + row) paint(frame, x, y, y + 1, wave);
      }
      if (harbour > 0.9 && mod(whole + Math.floor(l.time * 2), 13) < 3 && mod(whole, 5) < 2) setPixel(frame, x, horizon + 3 + mod(whole, 3) * 7, SEA[columnLight(x)][2]);
    }
    // The far strip: hills, or peaks with their far side in shade and snow on them.
    if (top < WATER_TOP) {
      paint(frame, x, top, WATER_TOP, farBody);
      const peaks = (a === 4 ? 1 - t : 0) + (b === 4 ? t : 0);
      if (peaks > 0.5) {
        // Each peak has a ridge running down from it, a little to the right:
        // what is right of that is out of the light.
        const within = mod(far, PEAK), summit = farTop(4, far - within + PEAK / 2), snowline = WATER_TOP - 62 - [0, 1, 2, 3, 2, 1][mod(whole, 6)];
        const shaded = Math.round(summit + Math.max(0, (within - PEAK / 2) / 0.45));
        const dark = within > PEAK / 2 ? Math.min(WATER_TOP, Math.max(top, Math.min(shaded, top + 44))) : top;
        if (within > PEAK / 2 && dark > top) paint(frame, x, top, dark, farShade);
        if (top < snowline) {
          paint(frame, x, top, snowline, snowLit);
          if (within > PEAK / 2) paint(frame, x, top, Math.min(snowline, dark), snowShade);
        }
      }
    }
    // Boats on the sea, where it is all sea: part of its strip, so they keep their moorings.
    if (harbour > 0) {
      const boat = Math.floor(whole / 46), within = whole - boat * 46;
      if (hash(boat) < 60 && within < 18 && sceneShare(3, boat * 46 + 9 - l.travel * FAR_PACE, FAR_PACE, FAR_HALF) > 0.99) {
        const deck = WATER_TOP - 34 + (Math.sin(l.time * 2 + boat) > 0.3 ? 1 : 0), mast = 9;
        paint(frame, x, deck - 3, deck + 1, light => light === 'night' ? P.ink : within < 2 || within > 15 ? P.bark : P.wood);
        if (within === mast) paint(frame, x, deck - 18, deck - 3, light => light === 'night' ? P.ink : P.bark);
        else if (within >= 2 && within < mast) {
          const sail = hash(boat * 3) < 50;
          paint(frame, x, Math.round(deck - 3 - (within - 1) * 1.6), deck - 3, light => light === 'night' ? P.slate : sail ? P.white : P.blush);
        }
      }
    }
    // The middle strip: what is left of one backdrop, and what there is yet of the next.
    const middle = sceneAt(x, MID_PACE, MID_HALF), first = middle.left, second = middle.right;
    drawMiddle(frame, l, x, first);
    if (second !== first) drawMiddle(frame, l, x, second);
    // The near bank: grass, or at the harbour a low beach, each with the
    // light along its top.
    const bank = sceneAt(x, NEAR_PACE, NEAR_HALF), near = l.travel * NEAR_PACE + x;
    const sandy = (bank.left === 3 ? 1 - bank.share : 0) + (bank.right === 3 ? bank.share : 0);
    const grassy = Math.round((15 + 5 * Math.sin(near / 29) + 3 * Math.sin(near / 11 + 1)) * (1 - sandy));
    const beach = Math.round((9 + 2 * Math.sin(near / 23)) * sandy);
    const banks: ReadonlyArray<readonly [number, Record<Light, readonly [Rgb, Rgb]>]> = [[grassy, NEAR], [beach, SAND]];
    for (const [height, tones] of grassy > beach ? [banks[1], banks[0]] : banks) {
      if (height < 1) continue;
      paint(frame, x, WATER_TOP - height, WATER_TOP, light => tones[light][0]);
      paint(frame, x, WATER_TOP - height, WATER_TOP - height + 1, light => tones[light][1]);
    }
  }
}

// What crosses the far sky: a balloon, a plane, a skein of geese, an airship, a
// helicopter, a hang glider, a flying saucer. One at a time, behind the hills.
function drawVisitor(frame: Frame, l: Level) {
  const visitor = l.visitor;
  if (!visitor || l.time < visitor.at) return;
  const progress = (l.time - visitor.at) / VISITOR_SECONDS;
  const x = Math.round(W + 40 - progress * (W + 80)), y = visitor.y;
  if (visitor.kind === 0) {
    const bob = Math.round(Math.sin(l.time * 1.5) * 2);
    fillEllipse(frame, x, y + bob, 9, 10, P.ink);
    fillEllipse(frame, x, y + bob, 8, 9, P.red);
    fillRect(frame, x - 3, y - 9 + bob, x + 3, y + 9 + bob, P.yellow);
    fillRect(frame, x - 1, y - 9 + bob, x + 1, y + 9 + bob, P.red);
    drawLine(frame, x - 4, y + 9 + bob, x - 2, y + 14 + bob, P.bark);
    drawLine(frame, x + 4, y + 9 + bob, x + 2, y + 14 + bob, P.bark);
    fillRect(frame, x - 3, y + 14 + bob, x + 4, y + 18 + bob, P.wood);
  } else if (visitor.kind === 1) {
    for (let trail = 8; trail < 70; trail += 1) if (trail % 9 < 6) setPixel(frame, x + trail, y + 1, P.white);
    fillRect(frame, x - 8, y - 1, x + 11, y + 4, P.ink);
    fillRect(frame, x + 6, y - 5, x + 11, y, P.ink);
    fillRect(frame, x - 1, y + 3, x + 7, y + 7, P.ink);
    fillRect(frame, x - 6, y, x + 10, y + 3, P.silver);
    fillRect(frame, x - 7, y + 1, x - 5, y + 3, P.white);
    fillRect(frame, x + 7, y - 4, x + 10, y, P.red);
    fillRect(frame, x, y + 2, x + 6, y + 6, P.grey);
    for (let window = -3; window < 6; window += 2) setPixel(frame, x + window, y + 1, P.azure);
  } else if (visitor.kind === 2) {
    const flap = Math.floor(l.time * 5) % 2;
    for (let goose = 0; goose < 5; goose++) {
      const gx = x + Math.abs(goose - 2) * 9 + goose * 3, gy = y + Math.abs(goose - 2) * 5;
      setPixel(frame, gx, gy, P.ink);
      setPixel(frame, gx + 1, gy, P.ink);
      setPixel(frame, gx - 1, gy - 1 + flap * 2, P.ink);
      setPixel(frame, gx + 2, gy - 1 + flap * 2, P.ink);
    }
  } else if (visitor.kind === 3) {
    fillEllipse(frame, x, y, 18, 6, P.ink);
    fillEllipse(frame, x, y, 17, 5, P.silver);
    fillRect(frame, x - 14, y - 2, x + 12, y - 1, P.white);
    fillRect(frame, x + 14, y - 6, x + 19, y + 6, P.slate);
    fillRect(frame, x - 4, y + 6, x + 5, y + 9, P.slate);
    fillRect(frame, x - 8, y - 1, x + 8, y + 2, P.red);
  } else if (visitor.kind === SLEIGH) {
    // Two reindeer at a gallop, the lead one's nose lit, pulling the nisse's
    // red sleigh with its sack of presents.
    const gallop = Math.floor(l.time * 6) % 2, bob = Math.round(Math.sin(l.time * 3) * 2);
    for (const [index, rx] of [[0, x], [1, x + 14]] as const) {
      const ry = y + bob + (index === gallop ? 1 : 0);
      fillRect(frame, rx - 1, ry - 1, rx + 10, ry + 5, P.ink);
      fillRect(frame, rx, ry, rx + 9, ry + 4, P.wood);
      fillRect(frame, rx, ry + 3, rx + 9, ry + 4, P.oak);
      fillRect(frame, rx - 4, ry - 4, rx, ry, P.ink);
      fillRect(frame, rx - 3, ry - 3, rx, ry, P.wood);
      setPixel(frame, rx - 2, ry - 3, P.ink);
      for (const [ax, ay] of [[-3, -5], [-2, -6], [-4, -6], [-1, -5], [0, -6]] as const) setPixel(frame, rx + ax, ry + ay, P.bark);
      setPixel(frame, rx - 4, ry - 1, index === 0 ? P.red : P.ink);
      for (const leg of [1, 3, 6, 8]) setPixel(frame, rx + leg + (gallop === (leg > 4 ? 1 : 0) ? -1 : 1), ry + 5, P.bark);
    }
    const sx = x + 30, sy = y + bob;
    drawLine(frame, x + 9, sy + 1, sx, sy + 1, P.bark);
    fillRect(frame, sx - 1, sy - 3, sx + 16, sy + 5, P.ink);
    fillRect(frame, sx, sy - 2, sx + 15, sy + 4, P.red);
    fillRect(frame, sx, sy - 2, sx + 15, sy - 1, P.blush);
    drawLine(frame, sx - 3, sy + 6, sx + 16, sy + 6, P.yellow);
    setPixel(frame, sx - 3, sy + 5, P.yellow);
    // The nisse: a red hat, a white beard, and the sack behind him.
    fillRect(frame, sx + 2, sy - 7, sx + 6, sy - 2, P.skin);
    fillRect(frame, sx + 2, sy - 4, sx + 6, sy - 1, P.white);
    fillRect(frame, sx + 2, sy - 10, sx + 7, sy - 7, P.red);
    setPixel(frame, sx + 7, sy - 9, P.white);
    setPixel(frame, sx + 3, sy - 6, P.ink);
    fillEllipse(frame, sx + 11, sy - 4, 4, 4, P.oak);
    setPixel(frame, sx + 11, sy - 8, P.bark);
  } else if (visitor.kind === WITCH) {
    // A witch on a broom, her cape flapping, a cat on the back of it.
    const bob = Math.round(Math.sin(l.time * 2.5) * 3), wy = y + bob, flap = Math.floor(l.time * 5) % 2;
    drawLine(frame, x - 6, wy + 4, x + 18, wy + 2, P.oak);
    fillRect(frame, x + 16, wy, x + 22, wy + 6, P.amber);
    for (let k = 0; k < 3; k++) setPixel(frame, x + 22, wy + 1 + k * 2, P.yellow);
    fillRect(frame, x + 2, wy - 6, x + 9, wy + 3, P.purple);
    fillRect(frame, x + 8, wy - 5 + flap, x + 13, wy + flap, P.plum);
    fillRect(frame, x + 1, wy - 10, x + 5, wy - 6, P.lime);
    setPixel(frame, x + 1, wy - 8, P.ink);
    fillRect(frame, x - 1, wy - 11, x + 8, wy - 10, P.night);
    fillRect(frame, x + 2, wy - 15, x + 6, wy - 11, P.night);
    setPixel(frame, x + 6, wy - 16, P.night);
    fillRect(frame, x + 13, wy - 2, x + 17, wy + 2, P.ink);
    setPixel(frame, x + 14, wy - 3, P.ink);
    setPixel(frame, x + 16, wy - 3, P.ink);
    setPixel(frame, x + 14, wy - 1, P.lime);
  } else if (visitor.kind === GHOST_BUS) {
    drawGhostBus(frame, l, visitor, x, y);
  } else if (visitor.kind === 5) {
    // A helicopter: its rotor a blur one way and then the other, a lamp on its tail.
    const bob = Math.round(Math.sin(l.time * 2) * 2), hy = y + bob, turn = Math.floor(l.time * 12) % 2;
    fillRect(frame, x - (turn ? 12 : 5), hy - 8, x + (turn ? 12 : 5), hy - 7, P.slate);
    fillRect(frame, x - 1, hy - 7, x + 1, hy - 5, P.ink);
    fillEllipse(frame, x, hy, 8, 5, P.ink);
    fillEllipse(frame, x, hy, 7, 4, P.red);
    fillRect(frame, x - 6, hy - 2, x - 1, hy + 1, P.ice);
    fillRect(frame, x + 6, hy - 2, x + 19, hy + 1, P.ink);
    fillRect(frame, x + 6, hy - 1, x + 18, hy, P.red);
    fillRect(frame, x + 16, hy - 5, x + 19, hy - 1, P.ink);
    fillRect(frame, x + 17, hy - 4, x + 18, hy - 1, P.wine);
    if (Math.floor(l.time * 2) % 2) setPixel(frame, x + 19, hy - 5, P.yellow);
    fillRect(frame, x - 6, hy + 6, x + 6, hy + 7, P.ink);
    setPixel(frame, x - 3, hy + 5, P.ink);
    setPixel(frame, x + 3, hy + 5, P.ink);
  } else if (visitor.kind === 6) {
    // A hang glider: a wing in two colours, and whoever is under it.
    const bob = Math.round(Math.sin(l.time * 1.2) * 3), gy = y + bob;
    for (let k = 0; k < 14; k++) {
      const drop = Math.round(Math.abs(k - 4) * 0.6), deep = k < 2 || k > 11 ? 3 : 5;
      fillRect(frame, x - 6 + k * 2, gy - 6 + drop, x - 4 + k * 2, gy - 5 + drop + deep, P.ink);
      fillRect(frame, x - 6 + k * 2, gy - 5 + drop, x - 4 + k * 2, gy - 6 + drop + deep, Math.floor(k / 2) % 2 ? P.yellow : P.red);
    }
    drawLine(frame, x + 3, gy, x + 7, gy + 8, P.ink);
    drawLine(frame, x + 14, gy + 2, x + 10, gy + 8, P.ink);
    fillRect(frame, x + 3, gy + 7, x + 16, gy + 11, P.ink);
    fillRect(frame, x + 4, gy + 8, x + 15, gy + 10, P.azure);
    fillRect(frame, x + 1, gy + 6, x + 5, gy + 11, P.ink);
    fillRect(frame, x + 2, gy + 7, x + 4, gy + 10, P.skin);
    setPixel(frame, x + 2, gy + 8, P.ink);
  } else {
    const wobble = Math.round(Math.sin(l.time * 3) * 3);
    fillEllipse(frame, x, y + wobble, 12, 3, P.ink);
    fillEllipse(frame, x, y + wobble, 11, 2, P.grey);
    fillEllipse(frame, x, y - 3 + wobble, 5, 4, P.sky);
    setPixel(frame, x - 2, y - 5 + wobble, P.ice);
    const lamp = Math.floor(l.time * 4) % 3;
    for (let i = 0; i < 3; i++) setPixel(frame, x - 6 + i * 6, y + 1 + wobble, i === lamp ? P.yellow : P.lime);
  }
}

// A bus that will not come, crossing the sky: pale, with the same blind a
// bus has, its number in its line's colour and where it was going, and in its
// window its time, struck out the way a cancelled time is on the bus itself.
// It faces the way it goes. No two in a row leave the same way: one
// is a ghost with a hem for wheels, one has wings and a halo, one is carried
// off by a saucer, one by balloons, and one has taken off.
function drawGhostBus(frame: Frame, l: Level, visitor: Visitor, x: number, y: number) {
  const look = visitor.look % GHOST_LOOKS, line = visitor.line || visitor.text, box = smallWide(line) + 3;
  const sign = 13, blind = box + (visitor.destination ? 8 + smallWide(visitor.destination) : 0);
  const width = sign + Math.max(blind, smallWide(visitor.clock) + 4) + 5, tall = 25;
  const top = y + Math.round(Math.sin(l.time * 2.2) * 2), bottom = top + tall, right = x + width;
  // What carries it, behind it.
  if (look === 1) {
    const flap = Math.floor(l.time * 4) % 2, wx = x + Math.round(width / 2);
    // A wing swept back from its roof, a feather over a feather, beating; and a halo.
    for (const paint of [0, 1]) for (let k = 0; k < 4; k++) {
      const from = wx - 4 + k * 3, to = from + 15 - k * 2, y0 = top - 3 - k * (flap ? 3 : 2);
      if (!paint) fillRect(frame, from - 1, y0 - 1, to + 1, y0 + 4, P.ink);
      else { fillRect(frame, from, y0, to, y0 + 3, P.white); fillRect(frame, from + 2, y0 + 2, to, y0 + 3, P.silver); }
    }
    fillRect(frame, x + 2, top - 7, x + 11, top - 4, P.ink);
    fillRect(frame, x + 3, top - 6, x + 10, top - 5, P.yellow);
  } else if (look === 2) {
    const sx = x + Math.round(width / 2), sy = top - 13, lamp = Math.floor(l.time * 4) % 3;
    for (let row = sy + 3; row < bottom + 2; row++) {
      const half = 5 + Math.round((row - sy) * 0.55);
      for (let px = sx - half; px <= sx + half; px++) if ((px + row + Math.floor(l.time * 6)) % 4 === 0 && (row & 1) === 0) setPixel(frame, px, row, P.cream);
    }
    fillEllipse(frame, sx, sy, 12, 3, P.ink);
    fillEllipse(frame, sx, sy, 11, 2, P.grey);
    fillEllipse(frame, sx, sy - 3, 5, 4, P.sky);
    setPixel(frame, sx - 2, sy - 5, P.ice);
    for (let i = 0; i < 3; i++) setPixel(frame, sx - 6 + i * 6, sy + 1, i === lamp ? P.yellow : P.lime);
  } else if (look === 3) {
    [P.red, P.yellow, P.azure, P.pink].forEach((colour, index) => {
      const bx = x + 8 + index * Math.round((width - 16) / 3), by = top - 13 - (index % 2) * 4 + Math.round(Math.sin(l.time * 2 + index) * 1.5);
      drawLine(frame, bx, by + 4, x + Math.round(width / 2), top, P.slate);
      fillEllipse(frame, bx, by, 4, 5, P.ink);
      fillEllipse(frame, bx, by, 3, 4, colour);
      setPixel(frame, bx - 1, by - 2, P.white);
    });
  } else if (look === 4) {
    for (let k = 0; k < 4; k++) {
      const age = mod(l.time * 3 + k / 4, 1), size = 3 - Math.round(age * 2);
      fillEllipse(frame, right + 5 + Math.round(age * 18), top + 15 + Math.round(Math.sin(k * 2.1) * 2), size, size, age < 0.3 ? P.yellow : age < 0.6 ? P.orange : P.grey);
    }
    fillRect(frame, right - 1, top + 11, right + 4, top + 20, P.ink);
    fillRect(frame, right, top + 12, right + 3, top + 19, P.slate);
    for (let k = 0; k < 3; k++) fillRect(frame, x + width / 2 - 4 + k * 3, top - 3 + k, x + width / 2 - 1 + k * 3, top, P.ink);
  }
  // The bus: its corners off, the light along its roof, its underside in shade.
  fillRect(frame, x + 1, top - 1, right - 1, bottom + 1, P.ink);
  fillRect(frame, x - 1, top + 2, right + 1, bottom - 1, P.ink);
  fillRect(frame, x, top + 1, right, bottom, P.ink);
  fillRect(frame, x + 1, top, right - 1, bottom, P.lilac);
  fillRect(frame, x, top + 2, right, bottom - 1, P.lilac);
  fillRect(frame, x + 2, top, right - 2, top + 1, P.white);
  fillRect(frame, x + 1, bottom - 2, right - 1, bottom, P.violet);
  // Its windscreen, at the front, with the eyes of it; a door; then the sign.
  fillRect(frame, x + 1, top + 4, x + 8, top + 15, P.ink);
  fillRect(frame, x + 1, top + 5, x + 7, top + 14, P.ice);
  const blink = mod(l.time + visitor.at, 3.3) < 0.15;
  for (const ex of [x + 2, x + 5]) fillRect(frame, ex, top + (blink ? 10 : 7), ex + 1 + (look === 0 ? 1 : 0), top + 11, P.ink);
  fillRect(frame, x + 9, top + 4, x + 12, bottom - 2, P.purple);
  // The blind: number, arrow, destination, as on every sign.
  fillRect(frame, x + sign - 1, top + 2, right - 2, top + 12, P.ink);
  fillRect(frame, x + sign, top + 3, x + sign + box, top + 11, liveryOf(visitor.livery));
  small(frame, line, x + sign + 2, top + 4, P.ink);
  if (visitor.destination) {
    const arrow = x + sign + box + 2;
    for (let k = 0; k < 3; k++) fillRect(frame, arrow + k, top + 5 + k, arrow + k + 1, top + 10 - k, P.white);
    small(frame, visitor.destination, arrow + 5, top + 4, P.amber);
  }
  // The window under it, and the time that is not coming.
  fillRect(frame, x + sign - 1, top + 13, right - 2, bottom - 2, P.navy);
  if (visitor.clock) {
    const cx = x + sign + Math.floor((right - 3 - x - sign - smallWide(visitor.clock)) / 2);
    small(frame, visitor.clock, cx, top + 14, P.white);
    fillRect(frame, cx - 2, top + 17, cx + smallWide(visitor.clock) + 2, top + 18, P.red);
  }
  if (look === 0) {
    // A hem that ripples where its wheels should be, and a wisp or two left behind.
    for (let u = 1; u < width - 1; u++) {
      const hem = (u + Math.floor(l.time * 6)) % 6 < 3 ? 2 : 0;
      fillRect(frame, x + u, bottom, x + u + 1, bottom + 1 + hem, P.violet);
      setPixel(frame, x + u, bottom + 1 + hem, P.ink);
    }
    for (let k = 0; k < 3; k++) fillRect(frame, right + 4 + k * 6, top + 8 + ((k + Math.floor(l.time * 3)) % 2) * 6, right + 8 + k * 6 - k, top + 10 + ((k + Math.floor(l.time * 3)) % 2) * 6, P.lilac);
  } else {
    for (const wheel of [x + 9, right - 8]) {
      fillEllipse(frame, wheel, bottom + 1, 3, 3, P.ink);
      fillRect(frame, wheel - 1, bottom, wheel + 1, bottom + 2, P.grey);
    }
  }
}

function drawWater(frame: Frame, l: Level) {
  for (let x = 0; x < W; x++) {
    paint(frame, x, WATER_TOP, WATER_TOP + 1, light => light === 'night' ? P.blue : P.sky);
    paint(frame, x, WATER_TOP + 1, FOOTER_TOP - 3, light => light === 'night' ? P.navy : P.blue);
    paint(frame, x, FOOTER_TOP - 3, FOOTER_TOP, light => light === 'night' ? P.ink : P.navy);
    const ripple = columnLight(x) === 'night' ? P.blue : P.azure;
    if (mod(x + Math.floor(l.travel) - Math.floor(l.time * 5), 22) < 5) setPixel(frame, x, WATER_TOP + 2, ripple);
    if (mod(x + Math.floor(l.travel) + Math.floor(l.time * 3), 31) < 7) setPixel(frame, x, WATER_TOP + 4, ripple);
  }
  // Every so often a fish leaps, wherever the water shows between the ground.
  const every = 5.5, round = Math.floor(l.time / every), age = (l.time - round * every) / 0.8;
  if (age < 1) {
    const fx = 30 + Math.floor(rnd(round * 3 + 1) * 260) - Math.round(age * 14), fy = WATER_TOP + 3 - Math.round(Math.sin(age * Math.PI) * 13);
    const colour = [P.orange, P.silver, P.pink][round % 3];
    fillRect(frame, fx - 2, fy - 1, fx + 2, fy + 1, colour);
    setPixel(frame, fx - 2, fy - 1, P.ink);
    setPixel(frame, fx + 2, fy - 2 + (age < 0.5 ? 0 : 2), colour);
    setPixel(frame, fx + 3, fy - 2 + (age < 0.5 ? 0 : 2), colour);
    for (const at of [0.06, 0.94]) if (Math.abs(age - at) < 0.1) {
      const sx = 30 + Math.floor(rnd(round * 3 + 1) * 260) - Math.round(at * 14);
      for (const dx of [-3, -2, 2, 3]) setPixel(frame, sx + dx, WATER_TOP - (Math.abs(dx) === 2 ? 2 : 1), P.white);
    }
  }
}

// ---------- the ground ----------

// Drawn a column at a time, by how far along the piece the column is, so the
// texture travels with the ground and not with the screen.
// One column of a kind of ground, `u` along a piece `w` wide, into `out`
// from its top down, `depth` deep.
// What a roof is tiled in, one for each of ROOF_TINTS: the tiles, the lines
// between them and the house front under them.
export const ROOFS = [[P.red, P.wine, P.blush], [P.grey, P.slate, P.cream], [P.green, P.forest, P.cream], [P.amber, P.oak, P.petal]] as const;
function groundColumn(out: Rgb[], skin: Ground['skin'], u: number, w: number, dark: boolean, thin: boolean, depth: number, tint = 0) {
  const col = (y0: number, y1: number, colour: Rgb) => { for (let y = Math.max(0, y0); y < Math.min(depth, y1); y++) out[y] = colour; };
  switch (skin) {
    case 'grass': {
      const deep = soil(col, u, dark);
      col(0, 1, dark ? P.leaf : P.lime);
      col(1, deep - 1, dark ? P.green : P.leaf);
      col(deep - 1, deep, dark ? P.forest : P.green);
      break;
    }
    case 'road':
      col(0, 1, P.grey);
      col(1, 14, P.slate);
      col(14, 99, P.night);
      if (u % 24 < 12) col(6, 8, P.yellow);
      break;
    case 'stone':
      col(0, 2, P.silver);
      col(2, 99, P.grey);
      // Courses all the way down, each half a stone along from the one above.
      for (let y = 7, course = 0; y < depth + 6; y += 6, course++) {
        col(y, y + 1, P.slate);
        if (u % 12 === (course % 2 ? 6 : 0)) col(y - 5, y, P.slate);
        else if (course) col(y - 5, y - 4, P.silver);
      }
      break;
    case 'autumn': {
      const deep = soil(col, u, dark);
      col(0, 1, P.yellow);
      col(1, deep - 1, dark ? P.wine : P.orange);
      col(deep - 1, deep, P.wine);
      if (rnd(u * 7 + 3) < 0.2) col(1, 2, P.amber);
      if (rnd((u >> 1) * 19 + 2) < 0.05) col(deep + 6, deep + 7, P.orange);
      break;
    }
    case 'sand': {
      // Pale and dry on top, in drifts; damp underneath, with a pebble or a
      // shell here and there, none of them in a row.
      const drift = 4 + TURF[(u + 7) % TURF.length], pair = u >> 1;
      col(0, 1, P.cream);
      col(1, drift, P.yellow);
      col(drift, 99, P.amber);
      if (rnd(pair * 5 + 1) < 0.14) { const at = drift + 2 + Math.floor(rnd(pair * 5 + 2) * 26); col(at, at + 1, P.oak); }
      if (rnd(pair * 7 + 3) < 0.06) { const at = drift + 5 + Math.floor(rnd(pair * 7 + 4) * 30); col(at, at + 2, P.orange); }
      if (rnd(pair * 11 + 5) < 0.04) { col(2, 3, P.white); if (u & 1) col(1, 2, P.blush); }
      break;
    }
    case 'cobble': {
      col(0, 1, P.silver);
      col(1, 99, P.grey);
      for (let y = 5, row = 0; y < 34; y += 5, row++) {
        col(y, y + 1, P.slate);
        if ((u + row * 4) % 8 === 0) col(y - 4, y, P.slate);
        if ((u + row * 4) % 8 === 1) col(y - 4, y - 3, P.silver);
      }
      break;
    }
    // A tiled roof over a house front, a window in it every so often.
    case 'roof': {
      const [tile, line, front] = ROOFS[tint % ROOFS.length];
      col(0, 1, P.ink);
      col(1, 12, tile);
      for (let y = 4; y < 12; y += 4) col(y, y + 1, line);
      if ((u + (Math.floor(u / 6) % 2) * 3) % 6 === 0) col(1, 12, line);
      col(12, 14, P.ink);
      col(14, 99, front);
      if (u % 40 >= 12 && u % 40 < 24) { col(18, 30, P.ink); if (u % 40 > 12 && u % 40 < 23) col(19, 29, dark ? P.amber : P.azure); }
      if (u % 40 === 17 || u % 40 === 18) col(19, 29, P.ink);
      break;
    }
    case 'ice': {
      // Snow lying on it, deeper in places; clear ice under that, darker the
      // further down, with the light caught in it on a slant.
      const snow = 2 + Math.max(0, TURF[(u + 3) % TURF.length]);
      col(0, snow, P.white);
      col(snow, 7, P.ice);
      col(7, 16, P.sky);
      col(16, 99, P.azure);
      for (let k = 0; k < 3; k++) {
        const streak = Math.floor((u + k * 37) / 31), along = (u + k * 37) % 31;
        if (rnd(streak * 9 + k) < 0.55 && along < 5) { const at = 9 + k * 9 + Math.floor(rnd(streak * 5 + k) * 6) + along; col(at, at + 2, k ? P.sky : P.ice); }
      }
      break;
    }
    case 'wood':
      if (thin) {
        // A plank: lit along its top, its grain along its middle.
        col(0, 1, P.oak);
        col(1, 99, P.wood);
        if (u % 5 !== 4) col(2, 3, P.bark);
        break;
      }
      // A deck over boards laid across: each course ends where the one above
      // does not, with a nail by every end.
      col(0, 2, P.oak);
      col(2, 3, P.bark);
      col(3, 99, P.wood);
      for (let y = 10, course = 0; y < depth + 7; y += 7, course++) {
        const along = (u + course * 9) % 22;
        col(y, y + 1, P.bark);
        if (along === 0) col(y - 6, y, P.bark);
        else if (along === 2 || along === 20) col(y - 4, y - 3, P.oak);
      }
      break;
    case 'block': {
      // Of what it is built of: blocks all the way down, each course half a
      // block along from the one above, and the top of every block catching
      // the light. Stone is cut longer than brick, and moss grows down from
      // the top of a mossy wall.
      const [top, body, mortar, light] = materialOf(tint), long = tint % 3 === 1 ? 16 : 12, course = tint === 5 ? 7 : 6;
      col(0, 1, top);
      col(1, 99, body);
      for (let y = course, row = 0; y < depth + course; y += course, row++) {
        col(y, y + 1, mortar);
        if (u % long === (row % 2 ? long / 2 : 0)) col(y - course + 1, y, mortar);
        else if (row) col(y - course + 1, y - course + 2, light);
      }
      if (tint === 3) col(1, 2 + Math.max(0, TURF[(u * 3 + 5) % TURF.length] + 1) * 2, P.leaf);
      break;
    }
    case 'crate':
      // Crates stacked into a stair: planks, a seam between crates, a brace across each.
      for (let y = 0; y < depth; y++) {
        const v = y % 14, edge = u === 0 || u === w - 1 || v === 13;
        out[y] = y === 0 ? P.oak : edge ? P.bark : v === u || v === 13 - u ? P.oak : v % 5 === 4 ? P.bark : P.wood;
      }
      break;
    default:
      // A day's column, plain so the day can be written down it.
      col(0, 2, P.lilac);
      col(2, 99, u < 2 ? P.violet : u >= w - 3 ? P.plum : P.purple);
  }
}

// How deep the turf is over the soil at each column: in clumps two or three
// across, never a row of teeth.
const TURF = [0, 0, 1, 1, 1, 0, 0, -1, -1, 0, 1, 1, 0, 0, 0, 1, 1, 0, -1, -1, -1, 0, 0];
// The soil under turf, into a column: a dark line where the turf shades it,
// and pebbles scattered so that no two columns line up. Returns how deep the
// turf over it is.
function soil(col: (y0: number, y1: number, colour: Rgb) => void, u: number, dark: boolean) {
  const deep = 4 + TURF[u % TURF.length], pair = u >> 1;
  col(deep, 99, dark ? P.bark : P.wood);
  col(deep, deep + 1, dark ? P.ink : P.bark);
  if (rnd(pair * 3 + 1) < 0.13) { const at = deep + 4 + Math.floor(rnd(pair * 3 + 2) * 24); col(at, at + 1, dark ? P.wood : P.oak); }
  if (rnd(pair * 5 + 9) < 0.07) { const at = deep + 7 + Math.floor(rnd(pair * 5 + 4) * 30); col(at, at + 2, dark ? P.ink : P.bark); }
  if (rnd(u * 11 + 6) < 0.05) { const at = deep + 3 + Math.floor(rnd(u * 11 + 8) * 40); col(at, at + 1, dark ? P.wood : P.oak); }
  return deep;
}

// Where a piece meets the piece before it the two are let into each other:
// the seam between them steps back and forth going down, three rows at a
// time, the way one kind of ground runs out into another. It is cut into the
// ground itself, so it goes by with it.
const JOIN = 18;
const seamAt = (piece: Ground, y: number) => y < 2 ? JOIN / 2 : 3 + Math.floor(rnd(Math.floor(y / 3) * 31 + piece.w * 7 + piece.top) * 13);
const own: Rgb[] = new Array(FOOTER_TOP).fill(P.ink), before: Rgb[] = new Array(FOOTER_TOP).fill(P.ink);
const FLOWERS = [P.pink, P.yellow, P.white, P.sky];

// Drawn a column at a time, by how far along the piece the column is, so the
// texture travels with the ground and not with the screen.
function drawGround(frame: Frame, piece: Ground, left: number, time: number, joined: Ground | null, sides: readonly [number, number], sink = 0) {
  const top = Math.round(piece.top + piece.fall) + sink, bottom = piece.thin ? top + 5 : FOOTER_TOP, depth = bottom - top;
  const from = Math.max(0, left), to = Math.min(W, left + piece.w);
  for (let x = from; x < to; x++) {
    const u = x - left;
    groundColumn(own, piece.skin, u, piece.w, piece.night, piece.thin, depth, piece.tint || 0);
    // A side that stands clear of what is beside it has the outline everything
    // she can touch has, as far down as it stands clear; so has the underside
    // of a plank.
    const side = u === 0 ? sides[0] : u === piece.w - 1 ? sides[1] : 0;
    for (let y = 1; y < Math.min(depth, side - top); y++) own[y] = P.ink;
    if (piece.thin) own[depth - 1] = P.ink;
    if (joined && u < JOIN) {
      groundColumn(before, joined.skin, joined.w + u, joined.w, joined.night, joined.thin, depth, joined.tint || 0);
      for (let y = 0; y < depth; y++) setPixel(frame, x, top + y, u >= seamAt(piece, y) ? own[y] : before[y]);
    } else for (let y = 0; y < depth; y++) setPixel(frame, x, top + y, own[y]);
    // Blades standing up out of the turf, the longer ones leaning one way and then the other.
    if ((piece.skin === 'grass' || piece.skin === 'autumn') && !piece.thin && u > 1 && u < piece.w - 2) {
      const blade = rnd(u * 11 + 5), leaf = piece.skin === 'autumn' ? P.orange : piece.night ? P.green : P.leaf, tip = piece.skin === 'autumn' ? P.yellow : piece.night ? P.leaf : P.lime;
      if (blade < 0.2) setPixel(frame, x, top - 1, blade < 0.08 ? leaf : tip);
      if (blade < 0.08) setPixel(frame, x + Math.floor(time * 1.6 + u / 9) % 2, top - 2, tip);
    }
    // Flowers in the grass, nodding.
    if (piece.skin === 'grass' && !piece.thin && u % 29 === 13 && u > 2 && u < piece.w - 3) {
      setPixel(frame, x, top - 1, piece.night ? P.green : P.leaf);
      setPixel(frame, x + (Math.floor(time * 1.3 + u) % 3 === 0 ? 1 : 0), top - 2, FLOWERS[Math.floor(u / 29) % FLOWERS.length]);
    }
  }
}

// ---------- the things that carry the information ----------

// A line's own colour: the stripe along its bus, the box its number is in on
// every sign, and the mark beside its name in the footer. None of them is a
// colour a departure is written in, so a green number is never read as on time.
export const LIVERY = [P.leaf, P.pink, P.azure, P.violet, P.silver];
const liveryOf = (index: number) => LIVERY[mod(index, LIVERY.length)];

// How every sign in the level names a bus: its number in a box of its line's
// colour, an arrow, and where it is going. The bus's blind, the shelter's
// board and the stop's flag all say it this way.
const SIGN_HEIGHT = TEXT_HEIGHT + 2;
const headsignWidth = (line: string, destination: string) => wide(line) + 6 + (destination ? 14 + wide(destination) : 0);
function drawHeadsign(frame: Frame, x: number, y: number, line: string, destination: string, colour: Rgb) {
  const box = wide(line) + 6;
  fillRect(frame, x, y, x + box, y + SIGN_HEIGHT, colour);
  words(frame, line, x + 3, y + 1, P.ink);
  if (!destination) return;
  const arrow = x + box + 4;
  for (let k = 0; k < 3; k++) fillRect(frame, arrow + k * 2, y + 3 + k * 2, arrow + k * 2 + 2, y + 13 - k * 2, P.white);
  words(frame, destination, arrow + 10, y + 1, P.amber);
}

// The board is part of the building. Its uprights sit behind the roof.
function drawDepartureScene(frame: Frame, prop: Extract<Prop, { kind: 'departure-set' }>, left: number, l: Level) {
  const { line, destination, times } = prop.board;
  const count = Math.min(12, times.length);
  const width = Math.max(168, headsignWidth(line, destination) + 10);
  const x = left + Math.floor((prop.w - width) / 2);
  const top = HUD_HEIGHT + 5, rows = Math.max(1, Math.ceil(count / 4));
  const h = 22 + rows * 11;
  for (const u of [x + 8, x + width - 12]) {
    post(frame, u, top + h, BASE, 5, P.ink, P.grey);
    fillRect(frame, u - 2, BASE - 5, u + 7, BASE, P.slate);
  }
  drawDepartureSet(frame, prop.scene, left, l.x - prop.x, l.time, l.holdLeft);
  fillRect(frame, x - 1, top - 1, x + width + 1, top + h + 1, P.ink);
  fillRect(frame, x, top, x + width, top + h, P.slate);
  fillRect(frame, x + 2, top + 2, x + width - 2, top + h - 2, P.night);
  drawHeadsign(frame, x + 5, top + 3, line, destination, liveryOf(prop.livery));
  if (!count) small(frame, 'NO TIMES', x + 5, top + 23, P.silver);
  for (let i = 0; i < count; i++) {
    const departure = times[i], tx = x + 6 + i % 4 * 39, y = top + 23 + Math.floor(i / 4) * 11;
    small(frame, departure.clock, tx, y, departure.cancelled ? P.red : departure.late ? P.orange : P.white);
    if (departure.cancelled) fillRect(frame, tx - 1, y + 3, tx + smallWide(departure.clock) + 1, y + 4, P.red);
  }
  for (const u of [x + 1, x + width - 2]) {
    setPixel(frame, u, top + 1, P.silver);
    setPixel(frame, u, top + h - 2, P.grey);
  }
}

// The one outline everything she can touch has, round a box.
function boxed(frame: Frame, x0: number, y0: number, x1: number, y1: number, fill: Rgb) {
  fillRect(frame, x0, y0, x1, y1, P.ink);
  fillRect(frame, x0 + 1, y0 + 1, x1 - 1, y1 - 1, fill);
}
// A post standing on `foot`, `w` across inside its outline, lit down its left.
function post(frame: Frame, x: number, top: number, foot: number, w: number, base: Rgb, lit: Rgb) {
  fillRect(frame, x - 1, top - 1, x + w + 1, foot, P.ink);
  fillRect(frame, x, top, x + w, foot, base);
  fillRect(frame, x, top, x + 1, foot, lit);
}
// A sprite seen through a pane: only what of it is inside the pane is drawn,
// so whoever rides a bus can bob in their seat without ever being seen
// through its bodywork.
function drawBehindGlass(frame: Frame, art: Sprite, x: number, y: number, x0: number, y0: number, x1: number, y1: number) {
  for (let j = 0; j < art.height; j++) for (let i = 0; i < art.width; i++) {
    const colour = art.pixels[j * art.width + i], px = x + i - art.originX, py = y + j - art.originY;
    if (colour && px >= x0 && px < x1 && py >= y0 && py < y1) setPixel(frame, px, py, colour);
  }
}

// The bus, from the back on the left to the cab on the right: four windows a
// deck with the times in them, a door, and a windscreen with its driver at
// the wheel. Over the windows, the destination blind. The roof is flat and
// clear, because she runs along it.
const CELL = 58, DECK_LEFT = 4, DOOR = DECK_LEFT + 4 * CELL + 2, CAB = DOOR + 16;
function drawBus(frame: Frame, x: number, prop: Extract<Prop, { kind: 'bus' }>, driven: number, time: number, arriving = false, lift = 0) {
  // Lifted off the road a pixel or two as a wheel goes over a speed bump.
  const B = BASE - lift;
  const top = B - prop.height, right = x + BUS_WIDTH, stripe = liveryOf(prop.livery);
  const body = prop.night ? P.plum : P.yellow, trim = prop.night ? P.lilac : P.cream;
  const moving = arriving || (driven > prop.x0 && driven < prop.x1), waiting = !arriving && driven <= prop.x0;
  // The body, its corners rounded, the back in shade and a highlight along the roof.
  fillRect(frame, x, top + 2, right, B - 4, P.ink);
  fillRect(frame, x + 1, top + 1, right - 2, top + 2, P.ink);
  fillRect(frame, x + 2, top, right - 4, top + 1, P.ink);
  fillRect(frame, x + 1, top + 2, right - 1, B - 5, body);
  fillRect(frame, x + 2, top + 1, right - 3, top + 3, trim);
  fillRect(frame, x + 1, top + 3, x + 3, B - 5, prop.night ? P.purple : P.amber);
  for (const hatch of [70, 150]) fillRect(frame, x + hatch, top + 1, x + hatch + 16, top + 2, P.amber);
  // The destination blind, amber on black, over the windows by the door;
  // the livery sweeps back from it.
  const blindRight = x + DOOR - 2, blindLeft = blindRight - headsignWidth(prop.board.line, prop.board.destination) - 3;
  if (blindLeft - 8 > x + 6) {
    fillRect(frame, x + 6, top + 7, blindLeft - 4, top + 11, stripe);
    fillRect(frame, x + 6, top + 13, blindLeft - 10, top + 15, stripe);
    for (let k = 0; k < 4; k++) setPixel(frame, blindLeft - 4 + k, top + 10 - k, stripe);
  }
  fillRect(frame, blindLeft - 1, top + 2, blindRight + 1, top + 20, P.slate);
  fillRect(frame, blindLeft, top + 3, blindRight, top + 19, P.ink);
  drawHeadsign(frame, blindLeft, top + 3, prop.board.line, prop.board.destination, stripe);
  // A deck of windows for every four departures, and the times in the windows;
  // the windows with no time in them have passengers.
  for (let row = 0; row < prop.rows; row++) {
    const y = top + 20 + row * 17, times = prop.board.times.slice(row * 4, row * 4 + 4);
    fillRect(frame, x + DECK_LEFT, y, x + DOOR - 2, y + 16, P.navy);
    for (let cell = 0; cell < 4; cell++) {
      const cx = x + DECK_LEFT + cell * CELL, end = cell < 3 ? cx + CELL - 2 : x + DOOR - 3;
      if (cell) fillRect(frame, cx - 1, y, cx, y + 16, body);
      // Every pane has its corners rounded.
      for (const [px, py] of [[cx, y], [end, y], [cx, y + 15], [end, y + 15]] as const) setPixel(frame, px, py, body);
      if (cell < times.length || (!prop.board.times.length && row === 0 && cell < 2)) continue;
      for (let seat = 0; seat < 2; seat++) {
        // A seat from the side: its back, with a rounded head to it, and its
        // cushion. One in three is empty; in the others somebody sits, and
        // is jogged up off the cushion now and then while the bus moves.
        const who = Math.floor(rnd(prop.seed + row * 97 + cell * 13 + seat) * 1000), sx = cx + 5 + seat * 26;
        fillRect(frame, sx, y + 6, sx + 3, y + 16, P.blue);
        fillRect(frame, sx + 1, y + 5, sx + 3, y + 6, P.blue);
        fillRect(frame, sx, y + 6, sx + 1, y + 16, P.azure);
        fillRect(frame, sx + 3, y + 13, sx + 15, y + 16, P.blue);
        fillRect(frame, sx + 3, y + 13, sx + 15, y + 14, P.azure);
        if (who % 3 === 0) continue;
        const rider = PASSENGERS[(who >> 2) % PASSENGERS.length], bob = moving && Math.floor(time * 3 + who) % 4 === 0 ? 1 : 0;
        drawBehindGlass(frame, rider.art, sx + 4, y + 17 - PASSENGER_HEIGHT - bob, cx, y, end + 1, y + 16);
      }
    }
    times.forEach((departure, cell) => {
      const tx = x + DECK_LEFT + cell * CELL + Math.floor((CELL - 1 - wide(departure.clock)) / 2);
      words(frame, departure.clock, tx, y + 1, departure.cancelled ? P.red : departure.late ? P.orange : P.white);
      if (departure.cancelled) fillRect(frame, tx - 2, y + 7, tx + wide(departure.clock) + 2, y + 9, P.red);
    });
  }
  if (!prop.board.times.length) words(frame, 'NO TIMES', x + DECK_LEFT + 6, top + 21, P.grey);
  // The door: two glass leaves that fold open while it waits at the stop.
  const open = moving ? 0 : 3, door = x + DOOR;
  fillRect(frame, door, top + 4, door + 14, B - 5, P.ink);
  fillRect(frame, door + 1, top + 5, door + 13, B - 6, P.night);
  for (const [from, to] of [[door + 1, door + 7 - open], [door + 7 + open, door + 13]] as const) {
    fillRect(frame, from, top + 5, to, B - 6, P.blue);
    fillRect(frame, from, top + 5, from + 1, B - 6, P.azure);
    fillRect(frame, to - 1, top + 5, to, B - 6, P.ink);
  }
  // The windscreen, and who is driving.
  const cab = x + CAB, screen = Math.min(top + 29, B - 16);
  fillRect(frame, cab - 1, top + 3, right - 1, screen + 1, P.ink);
  fillRect(frame, cab, top + 4, right - 2, screen, P.sky);
  fillRect(frame, cab, top + 4, right - 2, top + 6, P.slate);
  // The driver sits a pixel lower than the glass shows, and is jogged up
  // that pixel by the road: never down into the bodywork.
  const driver = DRIVERS[prop.driver % DRIVERS.length];
  const bump = moving && Math.floor(time * 5 + prop.driver) % 3 === 0 ? 1 : 0;
  const shut = mod(time + prop.driver * 0.29, 3.1) < 0.15;
  drawBehindGlass(frame, shut ? driver.shut : driver.open, cab + 1, screen + 1 - DRIVER_HEIGHT - bump, cab, top + 6, right - 2, screen);
  // The dashboard and the wheel, and a wave from the driver whenever the
  // bus stands: an arm up, the hand going from side to side.
  fillRect(frame, cab + 11, screen - 3, right - 2, screen, P.slate);
  fillRect(frame, cab + 11, screen - 3, right - 2, screen - 2, P.grey);
  drawLine(frame, cab + 11, screen - 3, cab + 12, screen - 7, P.ink);
  if (!moving) {
    const side = Math.floor(time * 3) % 2;
    fillRect(frame, cab + 9, screen - 9, cab + 11, screen - 6, driver.sleeve);
    fillRect(frame, cab + 10 + side, screen - 11, cab + 12 + side, screen - 9, driver.sleeve);
    fillRect(frame, cab + 11 + side * 2, screen - 14, cab + 13 + side * 2, screen - 11, driver.hand);
  }
  for (let k = 0; k < 4; k++) setPixel(frame, right - 3 - k, top + 8 + k * 2, P.ice);
  // The mirror, and the lights: a headlamp, an indicator that blinks while it
  // waits to pull out, the tail light, and bumpers fore and aft.
  drawLine(frame, right - 1, top + 6, right + 1, top + 4, P.ink);
  fillRect(frame, right + 1, top + 3, right + 4, top + 11, P.ink);
  fillRect(frame, right + 2, top + 4, right + 3, top + 10, P.slate);
  fillRect(frame, right - 5, B - 15, right - 1, B - 11, P.ink);
  fillRect(frame, right - 4, B - 14, right - 1, B - 12, P.cream);
  if (waiting && Math.floor(time * 2.5) % 2) fillRect(frame, right - 3, B - 17, right - 1, B - 15, P.orange);
  fillRect(frame, x + 1, B - 14, x + 3, B - 11, moving || Math.floor(time * 2) % 2 ? P.red : P.wine);
  // The livery along the bottom, and the skirt.
  fillRect(frame, x + 1, B - 10, right - 1, B - 8, stripe);
  fillRect(frame, x + 1, B - 8, right - 1, B - 5, P.amber);
  fillRect(frame, right - 6, B - 8, right + 1, B - 4, P.slate);
  fillRect(frame, right - 6, B - 8, right + 1, B - 7, P.grey);
  fillRect(frame, x - 1, B - 8, x + 5, B - 4, P.slate);
  fillRect(frame, x - 1, B - 8, x + 5, B - 7, P.grey);
  // Wheels in their arches, standing on the road; they turn by as far as it
  // has driven.
  for (const wheel of [x + 42, right - 40]) {
    const axle = B - 7;
    // Their tops are behind the skirt, so they never cover a time.
    const under = (_: number, py: number) => py >= B - 11;
    fillEllipse(frame, wheel, axle, 8, 8, P.ink, under);
    fillEllipse(frame, wheel, axle, 6, 6, P.night, under);
    fillEllipse(frame, wheel, axle, 3, 3, P.grey);
    fillRect(frame, wheel - 1, axle - 1, wheel + 1, axle + 1, P.silver);
    for (let nut = 0; nut < 3; nut++) {
      const angle = driven / 7 + nut * Math.PI * 2 / 3;
      setPixel(frame, wheel + Math.round(Math.cos(angle) * 2.4 - 0.5), axle + Math.round(Math.sin(angle) * 2.4 - 0.5), P.slate);
    }
  }
  if (moving) {
    for (let puff = 0; puff < 3; puff++) {
      const age = mod(time * 1.6 + puff / 3, 1), size = 1 + Math.round(age * 3);
      fillEllipse(frame, x - 3 - Math.round(age * 18), B - 7 - Math.round(age * 7), size, size, age < 0.5 ? P.silver : P.grey);
    }
  }
}

function drawGate(frame: Frame, x: number, prop: Extract<Prop, { kind: 'gate' }>) {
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

// A day, written down its column: the name, the weather, the high, the low.
function drawDay(frame: Frame, l: Level, x: number, prop: Extract<Prop, { kind: 'day' }>) {
  const sink = weekSink(l, prop.x);
  // Coming up out of the water: foam where it breaks the surface.
  if (sink > 0 && sink < WEEK_SINK) {
    for (let u = -COLUMN_WIDTH / 2 - 2; u < COLUMN_WIDTH / 2 + 2; u += 2) setPixel(frame, x + u + (Math.floor(l.time * 12) % 2), WATER_TOP - 1, P.white);
  }
  if (sink) prop = { ...prop, top: prop.top + sink };
  if (prop.hot) fillRect(frame, x - COLUMN_WIDTH / 2, prop.top, x + COLUMN_WIDTH / 2, prop.top + 2, P.amber);
  centred(frame, prop.day.label, x, prop.top + 5, P.white);
  drawSprite(frame, ICONS[conditionIcon(prop.day.kind)], x - 7, prop.top + 22, TEXT_SCALE);
  centred(frame, degrees(prop.day.high), x + 1, prop.top + 36, prop.hot ? P.yellow : P.amber);
  centred(frame, degrees(prop.day.low), x + 1, prop.top + 52, P.sky);
}

// The bus tunnel: a shelter at a stop, its roof too low to run under, and on
// the roof the stop's departure board: the line's number in its box, the way
// it is going, and when the next one leaves. Glass at the back, a post between
// the panes, and she goes through it on her back or in a dash.
const SHELTER_CLEAR = 20;
function drawGantry(frame: Frame, x: number, prop: Extract<Prop, { kind: 'gantry' }>, time: number) {
  const right = x + prop.w, eaves = BASE - SHELTER_CLEAR, board = eaves - 39;
  // The glass: a rail along its foot, a glint down each pane.
  const panes = 4, pane = (prop.w - 6) / panes;
  fillRect(frame, x + 3, BASE - 5, right - 3, BASE - 4, P.slate);
  fillRect(frame, x + 3, eaves, right - 3, eaves + 1, P.slate);
  for (let k = 0; k < panes; k++) {
    const px = Math.round(x + 3 + k * pane);
    for (const [dx, length] of [[7, 9], [11, 5]] as const) for (let d = 0; d < length; d++) setPixel(frame, px + dx + length - d, eaves + 3 + d, P.ice);
    if (k) post(frame, px - 1, eaves, BASE, 2, P.slate, P.grey);
  }
  post(frame, x + 1, eaves, BASE, 3, P.slate, P.grey);
  post(frame, right - 4, eaves, BASE, 3, P.slate, P.grey);
  // The roof, wider than what stands on it, with a strip of light under its lip.
  const [, roofLit, roof] = PAINT[prop.paint % PAINT.length];
  boxed(frame, x - 4, eaves - 5, right + 4, eaves, roof);
  fillRect(frame, x - 3, eaves - 4, right + 3, eaves - 3, roofLit);
  for (let u = 6; u < prop.w - 4; u += 12) fillRect(frame, x + u, eaves - 2, x + u + 6, eaves - 1, Math.floor(time * 6 + u) % 23 ? P.cream : P.grey);
  // The board on it, on two brackets.
  const sign = headsignWidth(prop.line, prop.destination), half = Math.ceil(Math.max(sign, wide(prop.clock) + 16) / 2) + 5, mid = Math.round(x + prop.w / 2);
  boxed(frame, mid - half - 1, board - 3, mid + half + 1, board + 35, P.slate);
  fillRect(frame, mid - half + 1, board - 1, mid + half - 1, board + 33, P.ink);
  drawHeadsign(frame, Math.round(x + prop.w / 2 - sign / 2), board + 1, prop.line, prop.destination, liveryOf(prop.livery));
  // The next one: a clock's face, and the time.
  const clock = wide(prop.clock) + 16, cx = Math.round(x + prop.w / 2 - clock / 2), cy = board + 26;
  fillEllipse(frame, cx + 5.5, cy + 0.5, 5.5, 5.5, P.white);
  fillEllipse(frame, cx + 5.5, cy + 0.5, 3.5, 3.5, P.ink);
  fillRect(frame, cx + 5, cy - 2, cx + 6, cy + 1, P.white);
  fillRect(frame, cx + 5, cy, cx + 8, cy + 1, P.white);
  words(frame, prop.clock, cx + 16, board + 19, P.white);
}

// What the cannon throws her over: steel teeth on a plate, a bed of fire, or brambles.
function drawSpikes(frame: Frame, x: number, prop: Extract<Prop, { kind: 'spikes' }>, time: number) {
  const kind = prop.skin % 3;
  for (let u = 0; u < prop.w; u++) {
    const px = x + u;
    if (kind === 0) {
      const height = 3 + Math.round(6 - Math.abs((u % 8) - 3.5) * 1.6);
      setPixel(frame, px, BASE - height - 1, P.ink);
      fillRect(frame, px, BASE - height, px + 1, BASE - 2, u % 8 < 4 ? P.silver : P.grey);
      if (u % 8 === 3) setPixel(frame, px, BASE - height, P.white);
      fillRect(frame, px, BASE - 2, px + 1, BASE, P.slate);
    } else if (kind === 1) {
      // Tongues of flame seven across, each leaping on its own beat over a bed of coals.
      const tongue = Math.floor(u / 7), within = u % 7, beat = Math.floor(time * 7 + tongue * 3);
      const reach = 6 + Math.floor(rnd(tongue * 31 + beat * 17) * 5), lean = (beat + tongue) % 2;
      const height = Math.max(2, Math.round(reach * (1 - Math.abs(within - 3 - lean) / 4)));
      fillRect(frame, px, BASE - height, px + 1, BASE, P.red);
      fillRect(frame, px, BASE - height + 1, px + 1, BASE, P.orange);
      if (height > 4) fillRect(frame, px, BASE - height + 3, px + 1, BASE, P.yellow);
      if (height > 7) fillRect(frame, px, BASE - height + 6, px + 1, BASE, P.cream);
      setPixel(frame, px, BASE - 1, u % 3 ? P.wine : P.bark);
      // An ember goes up from every other tongue.
      const age = mod(time * 1.1 + rnd(tongue * 7), 1);
      if (within === 3 && tongue % 2 === 0) setPixel(frame, px + Math.round(Math.sin(age * 9 + tongue) * 2), BASE - 12 - Math.round(age * 14), age < 0.5 ? P.yellow : P.orange);
    } else {
      // Brambles: lumps of thorn bush, a thorn every few pixels and a berry here and there.
      const lump = 5 + Math.round(3 * Math.abs(Math.sin((u + prop.skin % 7) * Math.PI / 11)));
      setPixel(frame, px, BASE - lump - 1, P.ink);
      fillRect(frame, px, BASE - lump, px + 1, BASE, P.green);
      setPixel(frame, px, BASE - lump, P.leaf);
      fillRect(frame, px, BASE - 2, px + 1, BASE, P.forest);
      if (u % 5 === 2) { setPixel(frame, px, BASE - lump - 1, P.cream); setPixel(frame, px, BASE - lump - 2, P.ink); }
      if (rnd(u * 7 + prop.skin) < 0.12) setPixel(frame, px, BASE - 3 - Math.floor(rnd(u + prop.skin) * 2), P.red);
    }
  }
  if (kind !== 1) for (const end of [x - 1, x + prop.w]) fillRect(frame, end, BASE - (kind ? 6 : 4), end + 1, BASE, P.ink);
}

// Across her way at head height, its underside at `y`, and standing on the
// ground: a log slung from a timber frame, a pipe that goes up and over, a
// roadworks height bar on chains from a steel one, bunting between two poles,
// a tree with a branch out over the way. Nothing hangs from the sky. Over a
// bus the same thing stands at the roadside, and the bus drives in front of
// its legs.
function drawBeam(frame: Frame, x0: number, prop: Extract<Prop, { kind: 'beam' }>, time: number) {
  const { w, y } = prop, kind = prop.skin % 5;
  // What is slung on ropes or chains sways a pixel either way; its frame does not.
  const x = x0 + (kind === 0 || kind === 2 ? Math.round(Math.sin(time * 1.7 + prop.skin) * 1.2) : 0), right = x + w;
  const near = x0 - 6, far = x0 + w + 4, head = y - 24;
  if (kind === 0 || kind === 2) {
    const [base, lit] = kind ? [P.slate, P.grey] : [P.wood, P.oak];
    post(frame, near, head, BASE, 2, base, lit);
    post(frame, far, head, BASE, 2, base, lit);
    boxed(frame, near - 3, head - 3, far + 5, head + 1, base);
    fillRect(frame, near - 2, head - 2, far + 4, head - 1, lit);
  }
  if (kind === 0) {
    for (const rope of [x + 3, right - 4]) fillRect(frame, rope, head + 1, rope + 1, y - 7, P.tan);
    fillRect(frame, x, y - 8, right, y, P.ink);
    fillRect(frame, x + 1, y - 7, right - 1, y - 1, P.wood);
    fillRect(frame, x + 1, y - 7, right - 1, y - 6, P.oak);
    for (let u = 5; u < w - 3; u += 7) fillRect(frame, x + u, y - 4, x + u + 3, y - 3, P.bark);
    fillEllipse(frame, right - 1, y - 4, 2, 3, P.oak);
    setPixel(frame, right - 1, y - 4, P.bark);
  } else if (kind === 1) {
    // One pipe, up out of the ground, across and down again, with a valve on top.
    const legs = [x0 - 8, x0 + w + 2];
    for (const leg of legs) {
      boxed(frame, leg, y - 8, leg + 6, BASE, P.grey);
      fillRect(frame, leg + 1, y - 7, leg + 2, BASE, P.silver);
      fillRect(frame, leg + 4, y - 7, leg + 5, BASE, P.slate);
      boxed(frame, leg - 1, BASE - 4, leg + 7, BASE, P.slate);
    }
    boxed(frame, legs[0], y - 8, legs[1] + 6, y, P.grey);
    fillRect(frame, legs[0] + 1, y - 7, legs[1] + 5, y - 6, P.silver);
    fillRect(frame, legs[0] + 5, y - 2, legs[1] + 1, y - 1, P.slate);
    for (const leg of legs) fillRect(frame, leg + 2, y - 2, leg + 4, y + 1, P.grey);
    fillRect(frame, legs[0] + 1, y - 2, legs[0] + 2, y + 1, P.silver);
    fillRect(frame, legs[1] + 4, y - 6, legs[1] + 5, y + 1, P.slate);
    for (const collar of [x0 - 1, x0 + w - 1]) boxed(frame, collar, y - 9, collar + 3, y + 1, P.slate);
    const valve = x0 + Math.floor(w / 2);
    fillRect(frame, valve, y - 11, valve + 1, y - 8, P.ink);
    boxed(frame, valve - 3, y - 13, valve + 4, y - 10, P.red);
  } else if (kind === 2) {
    for (const chain of [x + 2, right - 3]) for (let cy = head + 1; cy < y - 9; cy++) setPixel(frame, chain, cy, (cy - head) % 2 ? P.silver : P.slate);
    fillRect(frame, x, y - 9, right, y, P.ink);
    for (let u = 1; u < w - 1; u++) for (let v = 1; v < 8; v++) setPixel(frame, x + u, y - 9 + v, mod(u + v, 8) < 4 ? P.yellow : P.ink);
    // A warning lamp at each end of the frame, one and then the other.
    const lit = Math.floor(time * 2.5) % 2;
    for (const [lamp, on] of [[near - 1, lit === 0], [far - 1, lit === 1]] as const) boxed(frame, lamp, head - 7, lamp + 4, head - 3, on ? P.orange : P.wine);
  } else if (kind === 3) {
    // A string of flags between two striped poles.
    const string = y - 9, poles = [x - 5, right + 2];
    for (const pole of poles) {
      post(frame, pole, string - 4, BASE, 2, P.white, P.white);
      for (let cy = string - 2; cy < BASE - 2; cy += 6) fillRect(frame, pole, cy, pole + 2, cy + 3, P.red);
      boxed(frame, pole - 1, string - 8, pole + 3, string - 4, P.yellow);
    }
    drawLine(frame, poles[0] + 2, string, poles[1] - 1, string, P.ink);
    const flags = [P.red, P.yellow, P.azure, P.leaf, P.pink];
    for (let u = 0, flag = 0; u + 5 <= w; u += 6, flag++) {
      for (let v = 0; v < 8; v++) {
        // Each flag flutters on its own beat, its tip swinging.
        const half = Math.max(0, 2 - Math.floor(v / 3)), flutter = v > 4 && Math.floor(time * 6 + flag) % 2 ? 1 : 0;
        fillRect(frame, x + u + 2 - half + flutter, string + 1 + v, x + u + 3 + half + flutter, string + 2 + v, flags[(flag + prop.skin) % flags.length]);
      }
    }
  } else {
    // A tree at the side of the way, and its lowest bough out over her head:
    // one crown of leaves in three tones, a limb off the trunk, and the bough
    // a mass of the same leaves, never a string of them.
    const [dim, leaf, lit] = prop.skin % 2 ? [P.forest, P.green, P.leaf] : [P.wine, P.orange, P.amber];
    const trunk = x0 - 18, fork = y - 15, middle = trunk + 2.5;
    const foliage = (blobs: ReadonlyArray<readonly [number, number, number, number]>) => {
      for (const [cx, cy, rx, ry] of blobs) fillEllipse(frame, cx, cy, rx + 1, ry + 1, P.ink);
      for (const [cx, cy, rx, ry] of blobs) fillEllipse(frame, cx, cy, rx, ry, dim);
      for (const [cx, cy, rx, ry] of blobs) fillEllipse(frame, cx - 0.5, cy - 1, rx - 0.5, ry - 1, leaf);
      for (const [cx, cy, rx, ry] of blobs) fillEllipse(frame, cx - rx * 0.3, cy - ry * 0.4, rx * 0.4, ry * 0.3, lit);
    };
    post(frame, trunk, y - 28, BASE, 5, P.wood, P.oak);
    fillRect(frame, trunk + 3, y - 28, trunk + 5, BASE, P.bark);
    for (let cy = y - 4; cy < BASE - 6; cy += 9) fillRect(frame, trunk + 1, cy, trunk + 3, cy + 1, P.bark);
    boxed(frame, trunk - 3, BASE - 3, trunk + 8, BASE, P.wood);
    fillRect(frame, trunk + 4, BASE - 2, trunk + 7, BASE - 1, P.bark);
    // The limb, thick where it leaves the trunk, down into the bough.
    const out = x0 + 3 - (trunk + 5);
    for (let u = 0; u <= out; u++) {
      const ly = fork + Math.round(u * 7 / out), thick = u < out / 2 ? 3 : 2;
      fillRect(frame, trunk + 5 + u, ly - 1, trunk + 6 + u, ly + thick + 1, P.ink);
      fillRect(frame, trunk + 5 + u, ly, trunk + 6 + u, ly + thick, P.wood);
      setPixel(frame, trunk + 5 + u, ly + thick - 1, P.bark);
    }
    foliage([[middle, y - 39, 13, 9], [middle - 11, y - 32, 8, 7], [middle + 12, y - 33, 9, 7], [middle + 1, y - 28, 13, 6]]);
    // The bough: a few rounds of leaves run together, stirring one at a time.
    const rounds: [number, number, number, number][] = [];
    for (let u = 1, round = 0; u < w + 4; u += 6, round++) {
      rounds.push([x + u + (Math.floor(time * 2.5 + round) % 4 === 0 ? 1 : 0), y - (round % 2 ? 6.5 : 5.5), round % 2 ? 6 : 5, round % 2 ? 5 : 4]);
    }
    foliage(rounds);
  }
}

// A low roof over a stretch of ground, dashed through, cut away along its near
// side so she is seen inside: a hollow log with moss and a toadstool on it, a
// concrete culvert with a collar at each end, a hedge clipped into a tunnel.
const TUNNELS: ReadonlyArray<readonly [Rgb, Rgb, Rgb, Rgb]> = [
  [P.bark, P.wood, P.oak, P.bark],
  [P.slate, P.grey, P.silver, P.night],
  [P.forest, P.green, P.leaf, P.forest],
];
function drawTunnel(frame: Frame, x: number, prop: Extract<Prop, { kind: 'tunnel' }>, time: number) {
  const kind = prop.skin % TUNNELS.length, [shade, base, light, inside] = TUNNELS[kind], w = prop.w, right = x + w;
  const roof = BASE - 34, under = BASE - 17, wall = kind === 1 ? 5 : 4;
  // The hedge's top is clipped into a row of rounds; the others have their corners off.
  if (kind === 2) for (let u = 5; u < w; u += 10) fillEllipse(frame, Math.min(x + u, right - 5), roof + 4, 7, 7, P.ink);
  fillRect(frame, x + 2, roof - 1, right - 2, roof, P.ink);
  fillRect(frame, x - 1, roof + 2, right + 1, BASE, P.ink);
  fillRect(frame, x, roof + 1, right, BASE, P.ink);
  fillRect(frame, x + 1, roof, right - 1, roof + 1, P.ink);
  // Inside, and the roof over it.
  fillRect(frame, x + wall, under, right - wall, BASE, inside);
  fillRect(frame, x, roof + 2, right, under - 1, base);
  fillRect(frame, x + 2, roof, right - 2, roof + 1, light);
  fillRect(frame, x + 1, roof + 1, right - 1, roof + 3, light);
  fillRect(frame, x, under - 4, right, under - 1, shade);
  // Its two ends, which are its walls, and the mouth rounded at each.
  for (const end of [x, right - wall]) {
    fillRect(frame, end, roof + 3, end + wall, BASE, base);
    fillRect(frame, end, roof + 3, end + 1, BASE, light);
    fillRect(frame, end + wall - 1, under - 1, end + wall, BASE, shade);
  }
  for (const [corner, way] of [[x + wall, 1], [right - wall - 1, -1]] as const) {
    fillRect(frame, Math.min(corner, corner + way), under - 1, Math.max(corner, corner + way) + 1, under, P.ink);
    setPixel(frame, corner, under, P.ink);
  }
  fillRect(frame, x + wall, under - 1, right - wall, under, P.ink);
  if (kind === 0) {
    // Bark in broken lines, a knot, moss along the top and a toadstool in it.
    for (let u = 6; u < w - 8; u += 9) fillRect(frame, x + u, roof + 5 + (u % 2) * 4, x + u + 5, roof + 6 + (u % 2) * 4, shade);
    const knot = x + Math.round(w * 0.62);
    fillEllipse(frame, knot, roof + 8, 3, 3, shade);
    fillEllipse(frame, knot, roof + 8, 1.5, 1.5, base);
    for (let u = 8; u < w - 12; u += 27) {
      fillRect(frame, x + u, roof - 1, x + u + 11, roof + 1, P.leaf);
      fillRect(frame, x + u + 1, roof + 1, x + u + 9, roof + 2, P.green);
      setPixel(frame, x + u + 3, roof - 2, P.leaf);
    }
    const cap = x + Math.round(w * 0.3);
    fillRect(frame, cap + 1, roof - 4, cap + 3, roof - 1, P.white);
    boxed(frame, cap - 2, roof - 8, cap + 6, roof - 3, P.red);
    setPixel(frame, cap, roof - 6, P.white);
    setPixel(frame, cap + 3, roof - 7, P.white);
  } else if (kind === 1) {
    // Cast in lengths, a collar at each end, a stain under one of the joints.
    for (let u = 22; u < w - 12; u += 22) fillRect(frame, x + u, roof + 1, x + u + 1, under - 1, shade);
    for (const collar of [x - 2, right - 5]) {
      boxed(frame, collar, roof - 3, collar + 7, BASE, base);
      fillRect(frame, collar + 1, roof - 2, collar + 2, BASE, light);
      fillRect(frame, collar + 5, roof - 2, collar + 6, BASE, shade);
    }
    for (let k = 0; k < 4; k++) setPixel(frame, x + 23 + (k % 2), roof + 4 + k * 2, P.slate);
    for (let u = 12; u < w - 10; u += 14) setPixel(frame, x + u, under + 3 + (u % 3) * 4, P.plum);
  } else {
    // Leaves catching the light, and a flower here and there.
    for (let u = 2; u < w - 2; u++) {
      const at = rnd(u * 13 + prop.skin);
      if (at < 0.3) setPixel(frame, x + u, roof - 1 + Math.floor(at * 40), at < 0.06 ? P.lime : light);
      else if (at > 0.94) setPixel(frame, x + u, roof + 2 + Math.floor((at - 0.94) * 150), u % 2 ? P.pink : P.white);
    }
  }
  // Water drips from the roof inside.
  const age = mod(time * 0.8 + prop.skin / 7, 1), drip = x + 10 + (prop.skin % Math.max(1, prop.w - 20));
  if (age < 0.6) setPixel(frame, drip, under + Math.round(age * age * 46), P.sky);
  else if (age < 0.7) { setPixel(frame, drip - 1, BASE - 1, P.sky); setPixel(frame, drip + 1, BASE - 1, P.sky); }
}

// A circus cannon, leaning the way it throws her: a blue barrel with brass
// bands and a red mouth on a wooden carriage, its fuse alight while she is
// inside, and smoke at its mouth as she leaves.
function drawCannon(frame: Frame, l: Level, x: number, prop: Extract<Prop, { kind: 'barrel' }>) {
  const away = l.x - prop.x, fired = l.jump?.pose === 'spin' && away < 30 && l.holdLeft <= 0, loaded = l.hidden && l.holdLeft > 0 && Math.abs(away) < 1;
  // It kicks back as it fires.
  const kick = fired && away < 10 ? 1 : 0;
  boxed(frame, x - 16, BASE - 8, x + 3, BASE - 2, P.wood);
  fillRect(frame, x - 15, BASE - 7, x + 2, BASE - 6, P.oak);
  fillRect(frame, x - 16, BASE - 2, x - 12, BASE, P.ink);
  for (let h = 5; h <= 31; h++) {
    const y = BASE - 1 - h + kick, left = x - 8 + Math.floor((h - 5) / 2) - kick;
    const inset = h === 5 ? 2 : h === 6 ? 1 : 0, flare = h >= 27 ? 1 : 0, lo = left + inset - flare, hi = left + 12 - inset + flare;
    fillRect(frame, lo - 1, y, hi + 1, y + 1, P.ink);
    if (h === 5 || h === 31) continue;
    const paint = PAINT[(prop.paint + 2) % PAINT.length], mouth = PAINT[(prop.paint + 3) % PAINT.length];
    const [lit, body, dim] = h >= 27 ? [mouth[1], mouth[2], mouth[3]] : h === 9 || h === 10 || h === 19 || h === 20 ? [P.cream, P.yellow, P.amber] : [paint[1], paint[2], paint[3]];
    fillRect(frame, lo, y, hi, y + 1, body);
    fillRect(frame, lo, y, lo + 2, y + 1, lit);
    fillRect(frame, hi - 3, y, hi, y + 1, dim);
    // The dark of its mouth, and a star on its side.
    if (h === 30) fillRect(frame, lo + 2, y, hi - 2, y + 1, P.ink);
    if (h === 14 || h === 16) setPixel(frame, left + 5, y, P.yellow);
    if (h === 15) fillRect(frame, left + 4, y, left + 7, y + 1, P.yellow);
  }
  // The wheel, in front of the barrel.
  const wheel = x - 4, axle = BASE - 6;
  fillEllipse(frame, wheel, axle, 6, 6, P.ink);
  fillEllipse(frame, wheel, axle, 5, 5, P.oak);
  fillEllipse(frame, wheel, axle, 3.5, 3.5, P.bark);
  fillRect(frame, wheel - 4, axle - 1, wheel + 4, axle + 1, P.oak);
  fillRect(frame, wheel - 1, axle - 4, wheel + 1, axle + 4, P.oak);
  fillRect(frame, wheel - 1, axle - 1, wheel + 1, axle + 1, P.silver);
  // The fuse at its breech, and the spark on it.
  for (const [dx, dy] of [[-10, -10], [-11, -11], [-11, -12]] as const) setPixel(frame, x + dx - kick, BASE + dy + kick, P.tan);
  if (loaded) {
    const spark = Math.floor(l.time * 14) % 2, sx = x - 11, sy = BASE - 14;
    setPixel(frame, sx, sy, P.white);
    for (const [dx, dy] of spark ? [[1, 0], [-1, 0], [0, 1], [0, -1]] as const : [[1, 1], [-1, -1], [1, -1], [-1, 1]] as const) setPixel(frame, sx + dx * (1 + spark), sy + dy * (1 + spark), spark ? P.yellow : P.orange);
  }
  if (fired) {
    const mx = x + 12, my = BASE - 35;
    if (away < 8) { fillEllipse(frame, mx, my, 6, 6, P.yellow); fillEllipse(frame, mx, my, 3, 3, P.cream); }
    fillEllipse(frame, mx + 5 + Math.round(away / 4), my - 2 - Math.round(away / 5), 6, 4, P.white);
    fillEllipse(frame, mx - 5, my + 2 - Math.round(away / 6), 4, 3, P.silver);
  }
}

// One step lighter up its own ramp, for every colour: light falling on a thing
// is the thing a shade lighter, and still a colour of the palette. A lamp's
// glow is made of this and never of a pattern of dots laid over the picture.
const LIGHTER = new Map<number, Rgb>(([
  [P.ink, P.night], [P.night, P.plum], [P.plum, P.purple], [P.purple, P.violet], [P.violet, P.lilac], [P.lilac, P.silver],
  [P.wine, P.magenta], [P.magenta, P.pink], [P.pink, P.blush], [P.blush, P.petal], [P.petal, P.white],
  [P.red, P.orange], [P.orange, P.amber], [P.amber, P.yellow], [P.yellow, P.cream], [P.cream, P.white],
  [P.forest, P.green], [P.green, P.leaf], [P.leaf, P.lime], [P.lime, P.cream],
  [P.navy, P.blue], [P.blue, P.azure], [P.azure, P.sky], [P.sky, P.ice], [P.ice, P.white],
  [P.tan, P.skin], [P.skin, P.cream], [P.bark, P.wood], [P.wood, P.oak], [P.oak, P.tan],
  [P.slate, P.grey], [P.grey, P.silver], [P.silver, P.white],
] as ReadonlyArray<readonly [Rgb, Rgb]>).map(([from, to]) => [(from[0] << 16) | (from[1] << 8) | from[2], to]));
function lighten(frame: Frame, x: number, y: number) {
  if (x < 0 || x >= W || y < HUD_HEIGHT || y >= FOOTER_TOP) return;
  const at = (y * frame.width + x) * 4, to = LIGHTER.get((frame.data[at] << 16) | (frame.data[at + 1] << 8) | frame.data[at + 2]);
  if (to) setPixel(frame, x, y, to);
}

// A street lantern on a post. Its light is what is round it made lighter:
// twice over close to the glass, once further out, and a pool on the ground
// at its foot. It gutters now and then.
function drawLamp(frame: Frame, x: number, foot: number, time: number, seed: number) {
  const head = foot - 34, reach = Math.floor(time * 9 + seed) % 17 === 0 ? 7 : 11;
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

// ---------- getting on and off a bus, and its roof ----------

// A lamp post she is sprung up onto, its lamp the perch the wire leaves from.
function drawPylon(frame: Frame, x: number, y: number, time: number) {
  // The mast the wire is made fast to, as high as her paws are on it.
  fillRect(frame, x, y + HERO_PAWS[1] - HERO_HEIGHT - 1, x + 2, y, P.slate);
  fillRect(frame, x - 1, y + HERO_PAWS[1] - HERO_HEIGHT - 2, x + 3, y + HERO_PAWS[1] - HERO_HEIGHT, P.ink);
  fillRect(frame, x - 1, y + 4, x + 2, BASE, P.slate);
  fillRect(frame, x - 1, y + 4, x, BASE, P.grey);
  fillRect(frame, x - 3, BASE - 3, x + 4, BASE, P.slate);
  fillRect(frame, x - 6, y, x + 7, y + 4, P.ink);
  fillRect(frame, x - 5, y + 1, x + 6, y + 3, P.grey);
  fillRect(frame, x - 5, y + 1, x + 6, y + 2, P.silver);
  fillRect(frame, x - 4, y + 4, x + 5, y + 6, P.ink);
  fillRect(frame, x - 3, y + 4, x + 4, y + 5, Math.floor(time * 7) % 13 ? P.yellow : P.amber);
}
// The wire from the lamp to the roof, at the height of her paws on it, until
// she is down; then its loose end hangs from the lamp.
function drawWire(frame: Frame, l: Level, x: number, prop: Extract<Prop, { kind: 'wire' }>, at: (x: number) => number) {
  const paw = HERO_PAWS[1] - HERO_HEIGHT;
  if (!prop.bus) return;
  // The bus's mast, a pennant on it, carried along with the bus.
  const mast = at(busX(l, prop.bus)) + ZIP_MAST, lift = arrivalLift(l, prop.bus), roof = BASE - prop.bus.height - lift, tip = prop.y1 + paw - 1 - lift;
  fillRect(frame, mast - 1, tip, mast + 1, roof, P.slate);
  fillRect(frame, mast + 1, tip, mast + 6, tip + 3, prop.bus.livery % 2 ? P.red : P.azure);
  setPixel(frame, mast + 6 + (Math.floor(l.time * 6) % 2), tip + 1, prop.bus.livery % 2 ? P.red : P.azure);
  if (l.x < prop.x + prop.w + 4 && !busLag(l, prop.bus)) drawLine(frame, x + 1, prop.y0 + paw, mast, tip + 1, P.slate);
  else drawLine(frame, x + 1, prop.y0 + paw, x + 4, prop.y0 + paw + 12, P.slate);
}
const AWNINGS: ReadonlyArray<readonly [Rgb, Rgb]> = [[P.red, P.white], [P.leaf, P.white], [P.azure, P.white], [P.pink, P.cream], [P.amber, P.cream]];
// A shop front by the stop, its striped awning a trampoline: it dips as she
// leaves it.
function drawAwning(frame: Frame, l: Level, x: number, prop: Extract<Prop, { kind: 'awning' }>) {
  const [stripe, plain] = AWNINGS[prop.skin % AWNINGS.length], after = l.x - prop.x;
  const dip = after >= 0 && after < 24 ? Math.round(3 * (1 - after / 24)) : 0, y = prop.y + dip;
  // The shop under it: a wall, a lit window with a cat in it, a door.
  fillRect(frame, x - 16, prop.y + 4, x + 17, BASE, P.ink);
  fillRect(frame, x - 15, prop.y + 5, x + 16, BASE, prop.skin % 2 ? P.blush : P.cream);
  fillRect(frame, x - 12, prop.y + 9, x + 2, BASE - 6, P.ink);
  fillRect(frame, x - 11, prop.y + 10, x + 1, BASE - 7, P.yellow);
  fillRect(frame, x - 11, BASE - 9, x + 1, BASE - 7, P.oak);
  fillRect(frame, x - 6, BASE - 12, x - 2, BASE - 9, P.slate);
  setPixel(frame, x - 6, BASE - 13, P.slate);
  setPixel(frame, x - 3, BASE - 13, P.slate);
  fillRect(frame, x + 5, Math.max(prop.y + 9, BASE - 16), x + 13, BASE, P.ink);
  fillRect(frame, x + 6, Math.max(prop.y + 10, BASE - 15), x + 12, BASE, P.wood);
  setPixel(frame, x + 10, BASE - 8, P.yellow);
  // The awning, in stripes, with a scalloped edge.
  fillRect(frame, x - 18, y - 1, x + 19, y + 5, P.ink);
  for (let u = -17; u < 18; u++) {
    const colour = mod(u, 6) < 3 ? stripe : plain;
    fillRect(frame, x + u, y, x + u + 1, y + 4, colour);
    if (mod(u, 6) === 1 || mod(u, 6) === 4) setPixel(frame, x + u, y + 4, colour);
  }
}
// A flying saucer: it waits over the road, beams her up, and lets her go over
// the back of the bus; then it is off up and away.
function drawSaucer(frame: Frame, l: Level, x: number, prop: Extract<Prop, { kind: 'saucer' }>) {
  const after = l.x - prop.x, gone = Math.max(0, after - BEAM_CARRY);
  const cx = x + Math.round(Math.max(0, after) + gone * 0.6);
  const cy = prop.y - HERO_HEIGHT - 7 - Math.round(gone * 0.9) + Math.round(Math.sin(l.time * 3));
  if (cy < HUD_HEIGHT - 12) return;
  if (after >= 0 && after < BEAM_TRAVEL) {
    const fade = 1 - gone / (BEAM_TRAVEL - BEAM_CARRY);
    const bottom = Math.round(cy + 4 + (l.y - cy - 4) * fade);
    for (let y = cy + 4; y < bottom; y++) {
      const half = 3 + Math.floor((y - cy) / 5);
      for (let dx = -half; dx <= half; dx++) if ((dx + y + Math.floor(l.time * 12)) % 3 === 0) setPixel(frame, cx + dx, y, (y + Math.floor(l.time * 20)) % 6 < 3 ? P.lime : P.cream);
    }
  }
  fillEllipse(frame, cx, cy, 15, 4, P.ink);
  fillEllipse(frame, cx, cy, 14, 3, P.grey);
  fillRect(frame, cx - 13, cy - 1, cx + 14, cy, P.silver);
  fillEllipse(frame, cx, cy - 4, 6, 5, P.ink);
  fillEllipse(frame, cx, cy - 4, 5, 4, P.sky);
  setPixel(frame, cx - 2, cy - 6, P.white);
  // Someone small and green at the controls.
  fillRect(frame, cx - 1, cy - 4, cx + 2, cy - 1, P.leaf);
  setPixel(frame, cx + 1, cy - 3, P.ink);
  const lamp = Math.floor(l.time * 6) % 4;
  for (let i = 0; i < 4; i++) setPixel(frame, cx - 9 + i * 6, cy + 1, i === lamp ? P.yellow : P.lime);
}
const TARPS: ReadonlyArray<readonly [Rgb, Rgb, Rgb]> = [[P.forest, P.green, P.leaf], [P.navy, P.blue, P.azure], [P.wine, P.red, P.orange], [P.bark, P.wood, P.oak]];
// A lorry coming the other way, cab first: she lands on its tarp, which
// dents, and bounces off it.
function drawTruck(frame: Frame, l: Level, prop: Extract<Prop, { kind: 'truck' }>, at: (x: number) => number) {
  const cx = at(truckX(prop, l.x));
  if (cx < -80 || cx > W + 80) return;
  const [shade, base, light] = TARPS[prop.skin % TARPS.length], after = l.x - prop.x;
  const dent = after >= 0 && after < 18 ? Math.round(4 * (1 - after / 18)) : 0, top = prop.y;
  // The bed and its tarp, bowed over hoops.
  fillRect(frame, cx - 27, top, cx + 28, BASE - 8, P.ink);
  fillRect(frame, cx - 26, top + 1, cx + 27, BASE - 9, base);
  fillRect(frame, cx - 26, top + 1, cx + 27, top + 3, light);
  for (let u = -18; u < 27; u += 11) fillRect(frame, cx + u, top + 3, cx + u + 1, BASE - 9, shade);
  if (dent) { fillRect(frame, cx - 6, top, cx + 7, top + dent, P.ink); fillRect(frame, cx - 5, top + dent - 1, cx + 6, top + dent + 1, shade); }
  fillRect(frame, cx - 27, BASE - 9, cx + 28, BASE - 6, P.slate);
  // Ropes lashing the tarp down between the hoops.
  for (let u = -24; u < 27; u += 11) { setPixel(frame, cx + u + 2, BASE - 10, shade); setPixel(frame, cx + u + 3, BASE - 11, shade); }
  // The cab, on the left: it is coming this way. White, shaded low, a driver
  // at the window, a mirror out, a grille and a bumper.
  fillRect(frame, cx - 46, top + 4, cx - 27, BASE - 6, P.ink);
  fillRect(frame, cx - 45, top + 5, cx - 28, BASE - 7, P.white);
  fillRect(frame, cx - 45, BASE - 13, cx - 28, BASE - 7, P.silver);
  fillRect(frame, cx - 30, top + 5, cx - 28, BASE - 7, P.silver);
  fillRect(frame, cx - 45, top + 6, cx - 37, top + 14, P.sky);
  fillRect(frame, cx - 45, top + 6, cx - 37, top + 7, P.ice);
  setPixel(frame, cx - 44, top + 8, P.white);
  fillRect(frame, cx - 40, top + 10, cx - 38, top + 12, P.skin);
  fillRect(frame, cx - 40, top + 9, cx - 37, top + 10, P.blue);
  fillRect(frame, cx - 40, top + 12, cx - 37, top + 14, P.leaf);
  fillRect(frame, cx - 36, top + 7, cx - 35, BASE - 8, P.grey);
  fillRect(frame, cx - 49, top + 7, cx - 46, top + 12, P.ink);
  fillRect(frame, cx - 48, top + 8, cx - 47, top + 11, P.grey);
  for (let y = BASE - 12; y < BASE - 8; y += 2) fillRect(frame, cx - 45, y, cx - 42, y + 1, P.slate);
  fillRect(frame, cx - 48, BASE - 8, cx - 40, BASE - 5, P.ink);
  fillRect(frame, cx - 47, BASE - 7, cx - 41, BASE - 6, P.grey);
  fillRect(frame, cx - 47, BASE - 12, cx - 45, BASE - 10, Math.floor(l.time * 4) % 2 ? P.cream : P.yellow);
  for (const wheel of [cx - 38, cx + 6, cx + 19]) {
    fillEllipse(frame, wheel, BASE - 4, 5, 5, P.ink);
    fillEllipse(frame, wheel, BASE - 4, 3, 3, P.grey);
    setPixel(frame, wheel + (Math.floor(truckX(prop, l.x) / 3) % 2 ? 1 : -1), BASE - 4, P.slate);
  }
}

// A bridge low over the road: a deck of stone, brick or riveted steel with a
// parapet on it, and sparks off it as she passes under flat to the roof.
const DECKS: ReadonlyArray<readonly [Rgb, Rgb, Rgb]> = [[P.slate, P.grey, P.silver], [P.wine, P.red, P.orange], [P.navy, P.blue, P.azure]];
// Its piers stand beside the road, behind the bus; the deck is over it.
function drawPiers(frame: Frame, x: number, prop: Extract<Prop, { kind: 'overpass' }>) {
  const [shade, base] = DECKS[prop.skin % DECKS.length];
  for (const pier of [x + 2, x + prop.w - 8]) {
    fillRect(frame, pier, prop.y, pier + 6, BASE, P.ink);
    fillRect(frame, pier + 1, prop.y, pier + 5, BASE, base);
    fillRect(frame, pier + 4, prop.y, pier + 5, BASE, shade);
  }
}
function drawOverpass(frame: Frame, l: Level, x: number, hx: number, prop: Extract<Prop, { kind: 'overpass' }>, time: number) {
  const [shade, base, light] = DECKS[prop.skin % DECKS.length], right = x + prop.w, y = prop.y;
  // The parapet on top, rails on posts, and a lamp at one end.
  fillRect(frame, x - 2, y - 26, right + 2, y - 24, P.ink);
  fillRect(frame, x - 1, y - 25, right + 1, y - 24, light);
  for (let u = 0; u <= prop.w; u += 5) fillRect(frame, x + u, y - 24, x + u + 1, y - 18, shade);
  fillRect(frame, x + 3, y - 36, x + 4, y - 26, P.slate);
  fillRect(frame, x + 1, y - 38, x + 6, y - 36, P.yellow);
  fillRect(frame, x, y - 18, right, y, P.ink);
  fillRect(frame, x + 1, y - 17, right - 1, y - 1, base);
  fillRect(frame, x + 1, y - 17, right - 1, y - 15, light);
  for (let u = 4; u < prop.w - 2; u += 7) for (let v = y - 12; v < y - 2; v += 5) setPixel(frame, x + u + ((v >> 2) % 2) * 3, v, prop.skin % 3 === 2 ? P.silver : shade);
  if (l.pose === 'duck' && l.x >= prop.x - 6 && l.x <= prop.x + prop.w + 4) {
    for (let k = 0; k < 8; k++) {
      const age = mod(time * 5 + k / 8, 1), sx = hx + 4 - Math.round(age * 16) - k, sy = y + 1 + Math.round(age * age * 10) - (k % 3);
      fillRect(frame, sx, sy, sx + (age < 0.5 ? 2 : 1), sy + 1, k % 2 ? P.yellow : P.white);
      if (age < 0.5) setPixel(frame, sx + 2, sy - 1, P.amber);
    }
  }
}
// A car wash the bus drives through: its frame stands behind the road; its
// roller spins over the roof, ducked under, and water rains off it.
function drawWashFrame(frame: Frame, x: number, prop: Extract<Prop, { kind: 'wash' }>) {
  for (const post of [x - 4, x + prop.w + 1]) {
    fillRect(frame, post, prop.y - 14, post + 4, BASE, P.ink);
    fillRect(frame, post + 1, prop.y - 13, post + 3, BASE, P.azure);
  }
  fillRect(frame, x - 4, prop.y - 16, x + prop.w + 5, prop.y - 11, P.ink);
  fillRect(frame, x - 3, prop.y - 15, x + prop.w + 4, prop.y - 12, P.sky);
  const sign = 'WASH';
  small(frame, sign, x + prop.w / 2 - smallWide(sign) / 2, prop.y - 15 - 8, P.white);
}
// Whether a pixel already drawn is this colour.
function same(frame: Frame, x: number, y: number, colour: Rgb) {
  const i = (y * frame.width + x) * 4;
  return frame.data[i] === colour[0] && frame.data[i + 1] === colour[1] && frame.data[i + 2] === colour[2];
}
const BRISTLES = [P.navy, P.blue, P.azure, P.sky, P.azure, P.blue];
function drawWashRoller(frame: Frame, x: number, prop: Extract<Prop, { kind: 'wash' }>, time: number) {
  const cy = prop.y - 7, spin = Math.floor(time * 18);
  for (let u = 0; u < prop.w; u++) {
    // A drum of bristles turning: bands that roll down its face, round at its ends.
    const end = Math.min(u, prop.w - 1 - u), r = end < 2 ? 5 : 7;
    for (let v = -r; v <= r; v++) setPixel(frame, x + u, cy + v, Math.abs(v) === r ? P.ink : BRISTLES[mod(v + spin + (u >> 2), BRISTLES.length)]);
    // Tufts flicking off its underside, water dripping to the roof, and foam on it.
    if (mod(u * 3 + spin, 5) === 0) setPixel(frame, x + u, cy + r + 1, P.sky);
    const drop = mod(time * 2.3 + rnd(u), 1);
    if (u % 4 === 2) setPixel(frame, x + u, prop.y + 2 + Math.round(drop * (DUCK_CLEAR - 4)), P.ice);
    if (mod(u, 7) < 4) fillRect(frame, x + u, prop.y + DUCK_CLEAR - 2 - (u % 7 === 1 ? 1 : 0), x + u + 1, prop.y + DUCK_CLEAR, u % 3 ? P.white : P.ice);
  }
  fillRect(frame, x - 3, cy - 1, x, cy + 2, P.slate);
  fillRect(frame, x + prop.w, cy - 1, x + prop.w + 3, cy + 2, P.slate);
}
// Out of the wash with a coat of bubbles, which drift off her for a few seconds.
function drawBubbles(frame: Frame, l: Level, hx: number) {
  for (const prop of l.props) {
    if (prop.kind !== 'wash') continue;
    const after = l.x - (prop.x + prop.w);
    if (after < -prop.w || after > 330) continue;
    const many = after < 0 ? 3 : Math.round(7 * (1 - after / 330));
    for (let k = 0; k < many; k++) {
      const age = mod(l.time * 0.6 + k * 0.37, 1), r = 1 + (k % 2);
      const bx = hx - 8 + Math.round(rnd(k * 7 + Math.floor(l.time * 0.6 + k * 0.37)) * 18) - Math.round(age * 10), by = Math.round(l.y) - 6 - Math.round(age * 26);
      fillEllipse(frame, bx, by, r, r, P.white);
      if (r > 1) setPixel(frame, bx, by, P.ice);
    }
  }
}
// A speed bump across the road, in hazard stripes.
function drawBump(frame: Frame, x: number) {
  fillRect(frame, x - 6, BASE - 2, x + 7, BASE, P.ink);
  for (let u = -5; u < 6; u++) fillRect(frame, x + u, BASE - (Math.abs(u) < 4 ? 3 : 2), x + u + 1, BASE, mod(u, 4) < 2 ? P.yellow : P.ink);
}
// The rear lane merges into the road as the bus stops.
function arrivalLift(l: Level, bus: Extract<Prop, { kind: 'bus' }>) {
  return Math.min(7, Math.round(busLag(l, bus) / 4));
}

// How far a bus is lifted as one of its wheels goes over a speed bump.
function bumped(l: Level, driven: number) {
  for (const prop of l.props) {
    if (prop.kind !== 'bump') continue;
    for (const wheel of [BUS_REAR_WHEEL, BUS_FRONT_WHEEL]) {
      const off = Math.abs(driven + wheel - prop.x);
      if (off < 6) return off < 3 ? 2 : 1;
    }
  }
  return 0;
}
// A red light beside the road, over the roof by the cab, which the bus stands
// at; and a duck and her ducklings crossing the near lane while it does.
function drawSignal(frame: Frame, l: Level, x: number, prop: Extract<Prop, { kind: 'signal' }>) {
  const px = x + SIGNAL_AT, head = prop.y - 30, waiting = l.x === prop.x && l.holdLeft > 0, before = l.x < prop.x;
  fillRect(frame, px, head + 18, px + 2, BASE, P.slate);
  fillRect(frame, px - 3, head, px + 5, head + 20, P.ink);
  const lit = before || (waiting && l.holdLeft > 0.35) ? 0 : waiting ? 1 : 2;
  [[P.red, P.wine], [P.amber, P.bark], [P.lime, P.forest]].forEach(([on, off], k) => fillRect(frame, px - 2, head + 1 + k * 6, px + 4, head + 6 + k * 6, k === lit ? on : off));
  if (!waiting) return;
  const elapsed = prop.seconds - l.holdLeft;
  for (let k = 0; k < 4; k++) {
    // Each bird walks in from the right and clears the lane before amber.
    const progress = (elapsed - k * 0.13) / 0.84;
    if (progress < 0 || progress >= 1) continue;
    const step = Math.floor(progress * 10) % 2;
    const mum = k === 0, dx = px + 52 - Math.round(progress * 46), dy = BASE - 8 + Math.round(progress * 36) - step;
    const w = mum ? 7 : 4, h = mum ? 5 : 3, body = mum ? P.white : P.yellow;
    fillRect(frame, dx - 1, dy - h - 1, dx + w + 1, dy + 1, P.ink);
    fillRect(frame, dx, dy - h, dx + w, dy, body);
    fillRect(frame, dx - 2, dy - h - 3, dx + 1, dy - h + 1, P.ink);
    fillRect(frame, dx - 1, dy - h - 2, dx, dy - h, body);
    setPixel(frame, dx - 2, dy - h - 1, P.orange);
    setPixel(frame, dx + 1 + step, dy, P.orange);
  }
}
// Look past the mirror on approach. Keep the view steady through a pair
// of nearby signals, then ease back without reversing the scroll.
const SIGNAL_AT = BUS_WIDTH - RIDE_AT.bus + 10;
export function crossingView(l: Level) {
  let distance = 150;
  for (const prop of l.props) {
    if (prop.kind === 'signal') distance = Math.min(distance, Math.abs(l.x - prop.x));
  }
  const p = Math.min(1, (150 - distance) / 95);
  return Math.round(44 * p * p * (3 - 2 * p));
}
// A passenger who pops out of the roof hatch as she comes along it, and waves.
function drawHatch(frame: Frame, l: Level, prop: Extract<Prop, { kind: 'hatch' }>, at: (x: number) => number) {
  const roof = BASE - prop.bus.height - arrivalLift(l, prop.bus), cx = at(busX(l, prop.bus)) + HATCH_AT, pop = hatchPop(l, prop);
  fillRect(frame, cx - 8, roof - 2, cx + 8, roof, P.ink);
  fillRect(frame, cx - 7, roof - 1, cx + 7, roof, P.slate);
  if (!pop) return;
  // One of the riders, as the windows have them, up through the roof as far
  // as their shoulders; they wave with a hand of their own colour.
  const rider = PASSENGERS[prop.skin % PASSENGERS.length].art, rx = cx - Math.floor(rider.width / 2) + 1, ry = roof - 2 - pop;
  drawBehindGlass(frame, rider, rx + rider.originX, ry + rider.originY, cx - 8, HUD_HEIGHT, cx + 8, roof - 2);
  if (pop >= 10 && Math.floor(l.time * 4) % 2) {
    const hand = rider.pixels[5 * rider.width + Math.floor(rider.width / 2)] ?? P.skin;
    fillRect(frame, cx + 5, ry - 1, cx + 8, ry + 5, P.ink);
    fillRect(frame, cx + 6, ry, cx + 7, ry + 5, hand);
  }
  // The lid, flipped up behind them.
  fillRect(frame, cx + 7, roof - 9, cx + 9, roof, P.slate);
}
// A drone that lowers a parcel onto the rack and then is off up and away.
function drawDrone(frame: Frame, l: Level, t: Extract<Prop, { kind: 'thing' }>, cx: number, parcelTop: number) {
  const raw = RIDE_AT.bus + (t.x - l.x) * (1 + t.rush), away = Math.max(0, RACK - raw);
  const dx = cx + Math.round(away * 0.6), dy = parcelTop - 6 - Math.round(away * 0.7) - (thingLift(l, t) >= DRONE_LOWER ? Math.round(Math.sin(l.time * 4)) : 0);
  if (dy < HUD_HEIGHT) return;
  if (!away) drawLine(frame, dx, dy + 2, cx, parcelTop, P.slate);
  fillRect(frame, dx - 4, dy - 1, dx + 5, dy + 3, P.ink);
  fillRect(frame, dx - 3, dy, dx + 4, dy + 2, P.grey);
  setPixel(frame, dx, dy + 1, Math.floor(l.time * 3) % 2 ? P.red : P.lime);
  const spin = Math.floor(l.time * 20) % 2;
  for (const arm of [-6, 6]) {
    fillRect(frame, dx + arm - (arm < 0 ? 0 : 1), dy - 2, dx + arm + (arm < 0 ? 1 : 0), dy, P.slate);
    fillRect(frame, dx + arm - 3 + spin, dy - 3, dx + arm + 3 - spin, dy - 2, P.silver);
  }
}

// A share of the pixels of a patch, evenly spread: how a headlamp's beam thins
// out along itself. It is laid from the lamp, so it goes with the bus.
const BEAM = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(value => (value + 0.5) / 16);
// A tunnel the bus drives through: dark but for the lamps going by, the lit
// windows with the times in them, the bus's headlamps, and her eyes.
function drawDark(frame: Frame, l: Level, prop: Extract<Prop, { kind: 'dark' }>, at: (x: number) => number, eye: readonly number[]) {
  const left = at(prop.x), right = at(prop.x + prop.w);
  if (right < 0 || left >= W) return;
  const bus = l.props.find(candidate => candidate.kind === 'bus' && candidate.x0 < prop.x && candidate.x1 > prop.x);
  const bx = bus && bus.kind === 'bus' ? at(busX(l, bus)) : -9999, btop = bus && bus.kind === 'bus' ? BASE - bus.height : 0, rows = bus && bus.kind === 'bus' ? bus.rows : 0;
  const deckBottom = btop + 20 + rows * 17;
  // The destination blind is lit too, from where it starts along the bus.
  const blindLeft = bus && bus.kind === 'bus' ? DOOR - 2 - headsignWidth(bus.board.line, bus.board.destination) - 4 : DOOR;
  for (let x = Math.max(0, left); x < Math.min(W, right); x++) {
    // The hill it goes through, over the ceiling.
    for (let y = HUD_HEIGHT; y < prop.y; y++) setPixel(frame, x, y, mod(x + Math.floor(l.travel) + (y >> 2) * 3, 9) === 0 || (y & 3) === 0 ? P.slate : P.grey);
    const u = x - bx;
    for (let y = prop.y; y < FOOTER_TOP; y++) {
      // The windows, but not the bus between them; and the blind over them.
      const windows = (u >= DECK_LEFT && u < DOOR - 2 && y >= btop + 20 && y < deckBottom && !same(frame, x, y, P.yellow))
        || (u >= blindLeft && u <= DOOR - 1 && y >= btop + 2 && y < btop + 20);
      const lamps = (u >= BUS_WIDTH - 5 && u < BUS_WIDTH - 1 && y >= BASE - 15 && y < BASE - 11) || (u >= 1 && u < 3 && y >= BASE - 14 && y < BASE - 11);
      if (!windows && !lamps) setPixel(frame, x, y, y === BASE ? P.night : P.ink);
    }
    // A lamp on the ceiling every so often, going by.
    const lamp = mod(x - left + Math.floor(l.travel), 46);
    if (lamp < 6) {
      fillRect(frame, x, prop.y, x + 1, prop.y + 2, P.orange);
      if (lamp > 0 && lamp < 5 && (x & 1)) setPixel(frame, x, prop.y + 4, P.amber);
    }
  }
  // The headlamps' beam on the road ahead.
  for (let k = 0; k < 70; k++) {
    const x = bx + BUS_WIDTH + k;
    if (x < Math.max(0, left) || x >= Math.min(W, right)) continue;
    for (let dy = -Math.floor(k / 6); dy <= Math.floor(k / 9); dy++) if (BEAM[((dy + 16) & 3) * 4 + (k & 3)] > 0.45 + k / 140) setPixel(frame, x, BASE - 13 + dy, k < 24 ? P.cream : P.yellow);
  }
  // The mouths of the tunnel, at either end.
  for (const end of [left, right - 5]) {
    if (end + 5 < 0 || end >= W) continue;
    fillRect(frame, end, prop.y - 6, end + 5, BASE, P.ink);
    fillRect(frame, end + 1, prop.y - 5, end + 4, BASE, P.silver);
  }
  // Two eyes in the dark.
  if (eye[0] > left + 5 && eye[0] < right - 5) {
    fillRect(frame, eye[0], eye[1], eye[0] + 1, eye[1] + 2, P.white);
    setPixel(frame, eye[0] - 2, eye[1], P.white);
    setPixel(frame, eye[0] - 2, eye[1] + 1, P.white);
  }
}

// ---------- the forecast hours, by their weather ----------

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
function drawPond(frame: Frame, l: Level, x: number, prop: Extract<Prop, { kind: 'pond' }>) {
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
function drawIcicles(frame: Frame, l: Level, x: number, prop: Extract<Prop, { kind: 'icicles' }>) {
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
function drawSnowball(frame: Frame, l: Level, prop: Extract<Prop, { kind: 'snowball' }>, at: (x: number) => number) {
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
function drawSprinkler(frame: Frame, l: Level, x: number, prop: Extract<Prop, { kind: 'sprinkler' }>) {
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
function drawCart(frame: Frame, l: Level, x: number, prop: Extract<Prop, { kind: 'cart' }>) {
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
function drawCloud(frame: Frame, x: number, prop: Extract<Prop, { kind: 'cloud' }>) {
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
function drawFlood(frame: Frame, l: Level, x: number, prop: Extract<Prop, { kind: 'flood' }>) {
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
function drawBoat(frame: Frame, l: Level, prop: Extract<Prop, { kind: 'boat' }>, at: (x: number) => number) {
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
function drawSlope(frame: Frame, x: number, prop: Extract<Prop, { kind: 'slope' }>) {
  for (let u = 0; u < prop.w; u++) {
    const top = Math.round(prop.y0 + (prop.y1 - prop.y0) * u / prop.w);
    fillRect(frame, x + u, top, x + u + 1, prop.y1, P.ice);
    setPixel(frame, x + u, top, P.white);
    if (u % 7 === 3) setPixel(frame, x + u, top + 3, P.sky);
  }
}
// Warm air rising off a sunny patch, and the leaves it carries up.
function drawThermal(frame: Frame, l: Level, x: number, prop: Extract<Prop, { kind: 'thermal' }>) {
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

// ---------- the week ----------

// What is on a column's top, by the day's weather, risen with the column.
function drawSummit(frame: Frame, l: Level, x: number, prop: Extract<Prop, { kind: 'summit' }>) {
  const top = prop.top + weekSink(l, prop.x), half = COLUMN_WIDTH / 2, time = l.time;
  switch (prop.what) {
    case 'parasol': {
      // A beach parasol she lands on and is thrown off; it dips under her.
      const after = l.x - prop.x, dip = after >= -1 && after < 18 ? Math.round(2 * (1 - Math.max(0, after) / 18)) : 0;
      const y = top - PARASOL_TALL + dip, [stripe, plain] = prop.x % 2 ? [P.red, P.white] : [P.azure, P.white];
      fillRect(frame, x, y + 2, x + 1, top, P.silver);
      fillRect(frame, x + 1, y + 2, x + 2, top, P.grey);
      const rows: ReadonlyArray<readonly [number, number]> = [[0, 5], [1, 9], [2, 12], [3, 12]];
      for (const [v, span] of rows) {
        fillRect(frame, x - span - 1, y + v - 1, x + span + 2, y + v + 1, P.ink);
      }
      for (const [v, span] of rows) {
        for (let u = -span; u <= span; u++) setPixel(frame, x + u, y + v, mod(u + 64, 8) < 4 ? stripe : plain);
      }
      for (let u = -12; u <= 12; u += 4) setPixel(frame, x + u, y + 4, mod(u + 64, 8) < 4 ? stripe : plain);
      break;
    }
    case 'snowcap':
      fillRect(frame, x - half, top, x + half, top + 3, P.white);
      fillRect(frame, x - half, top + 3, x + half, top + 4, P.ice);
      for (let u = -half + 2; u < half - 1; u += 5) fillRect(frame, x + u, top + 4, x + u + 2, top + 5 + (u & 3 ? 2 : 0), P.white);
      fillRect(frame, x - half, top - 1, x - half + 5, top, P.white);
      fillRect(frame, x + half - 6, top - 1, x + half, top, P.white);
      break;
    case 'waterfall': {
      // A spring on the top that spills over the far edge and down into the sea.
      fillRect(frame, x + 6, top, x + half - 1, top + 2, P.azure);
      fillRect(frame, x + 8, top, x + half - 1, top + 1, P.sky);
      for (let y = top; y < WATER_TOP; y++) {
        for (let u = 0; u < 4; u++) setPixel(frame, x + half - 1 + u, y, mod(y - Math.floor(time * 40) + u * 3, 7) < 3 ? P.white : u === 3 ? P.azure : P.sky);
      }
      for (let i = 0; i < 3; i++) fillEllipse(frame, x + half + 1 + (i - 1) * 3, WATER_TOP - 1 - (Math.floor(time * 8 + i) % 2), 2, 1, P.white);
      break;
    }
    case 'picnic':
      // A blanket, a basket, an apple and a sandwich.
      for (let u = 7; u < half - 1; u++) for (let v = 0; v < 2; v++) setPixel(frame, x + u, top - 1 + v, ((u >> 1) + v) % 2 ? P.red : P.white);
      fillRect(frame, x + 15, top - 5, x + 20, top - 1, P.ink);
      fillRect(frame, x + 16, top - 4, x + 19, top - 1, P.wood);
      fillRect(frame, x + 16, top - 4, x + 19, top - 3, P.oak);
      setPixel(frame, x + 16, top - 6, P.bark);
      setPixel(frame, x + 18, top - 6, P.bark);
      setPixel(frame, x + 17, top - 7, P.bark);
      setPixel(frame, x + 10, top - 2, P.red);
      setPixel(frame, x + 10, top - 3, P.leaf);
      fillRect(frame, x + 12, top - 3, x + 14, top - 1, P.cream);
      setPixel(frame, x + 12, top - 2, P.leaf);
      break;
    case 'lighthouse': {
      // Red and white, tapering, its lamp turning: the beam swings one way and the other.
      const lx = x - 17;
      for (let v = 0; v < 30; v++) {
        const w = 4 - Math.floor(v / 12), y = top - 1 - v;
        fillRect(frame, lx - w - 1, y, lx + w + 1, y + 1, P.ink);
        fillRect(frame, lx - w, y, lx + w, y + 1, Math.floor(v / 5) % 2 ? P.red : P.white);
      }
      fillRect(frame, lx - 4, top - 32, lx + 4, top - 30, P.ink);
      fillRect(frame, lx - 3, top - 37, lx + 3, top - 32, P.ink);
      fillRect(frame, lx - 2, top - 36, lx + 2, top - 32, P.yellow);
      for (let v = 0; v < 4; v++) fillRect(frame, lx - 4 + v, top - 41 + v, lx + 4 - v, top - 40 + v, v ? P.red : P.ink);
      const turn = Math.cos(time * 1.3), reach = Math.round(Math.abs(turn) * 64), way = turn > 0 ? 1 : -1, ly = top - 34;
      for (let u = 3; u < reach; u++) {
        const spread = 1 + Math.floor(u / 9);
        for (let dv = -spread; dv <= spread; dv++) {
          if (dv === 0) setPixel(frame, lx + way * u, ly, P.cream);
          else if ((u + dv) % 2 === 0 && Math.abs(dv) < spread) setPixel(frame, lx + way * u, ly + dv, P.cream);
        }
      }
      break;
    }
  }
}
// A rope bridge between two columns: a deck of planks, posts, and a rope rail
// sagging between them.
function drawRope(frame: Frame, l: Level, x: number, prop: Extract<Prop, { kind: 'rope' }>) {
  const y = prop.y + weekSink(l, prop.x + prop.w + COLUMN_WIDTH / 2), w = prop.w;
  for (let u = 0; u < w; u++) {
    fillRect(frame, x + u, y, x + u + 1, y + 3, u % 4 === 3 ? P.ink : u % 4 === 0 ? P.oak : P.wood);
    setPixel(frame, x + u, y + 3, P.ink);
  }
  for (const post of [x - 1, x + w - 1]) fillRect(frame, post, y - 10, post + 2, y, P.bark);
  for (let u = 0; u <= w; u++) {
    const sag = Math.round(4 * Math.sin(Math.PI * u / w));
    setPixel(frame, x + u, y - 10 + sag, P.oak);
    if (u % 4 === 2) fillRect(frame, x + u, y - 9 + sag, x + u + 1, y, P.wood);
  }
}
// A sea serpent arched over the water between two columns, its back where she
// runs, its tail going down into the sea and its head resting on the far column.
function drawSerpent(frame: Frame, l: Level, x: number, prop: Extract<Prop, { kind: 'serpent' }>) {
  const sink = weekSink(l, prop.x + prop.w + SERPENT_EDGE), { w, h } = prop;
  const back = (u: number) => { const p = Math.max(0, Math.min(1, u / w)); return Math.round(prop.y0 + (prop.y1 - prop.y0) * p - 4 * h * p * (1 - p)) + sink; };
  // The tail, going down into the water, its tip curled out of it.
  const tail = back(3);
  fillRect(frame, x + 1, tail, x + 9, WATER_TOP, P.ink);
  fillRect(frame, x + 2, tail, x + 8, WATER_TOP, P.green);
  fillRect(frame, x + 6, tail, x + 8, WATER_TOP, P.lime);
  for (let v = tail + 4; v < WATER_TOP; v += 4) fillRect(frame, x + 3, v, x + 5, v + 1, P.forest);
  // The back she runs along: green, a yellow belly, scales, a ridge of fins.
  for (let u = 0; u <= w; u++) {
    const y = back(u);
    fillRect(frame, x + u, y, x + u + 1, y + 10, P.ink);
    fillRect(frame, x + u, y + 1, x + u + 1, y + 7, P.green);
    fillRect(frame, x + u, y + 7, x + u + 1, y + 9, P.lime);
    setPixel(frame, x + u, y + 1, P.leaf);
    if (u % 4 === 1) setPixel(frame, x + u, y + 4, P.forest);
    if (u % 4 === 3) setPixel(frame, x + u, y + 3, P.forest);
    if (u % 6 === 2 && u > 4 && u < w - 4) { setPixel(frame, x + u, y - 1, P.orange); setPixel(frame, x + u + 1, y - 1, P.ink); }
  }
  // The head, resting its chin on the far column, looking back at her, its
  // tongue flicking out now and then.
  const hy = back(w), hx = x + w;
  fillRect(frame, hx - 2, hy, hx + 9, hy + 9, P.ink);
  fillRect(frame, hx - 1, hy + 1, hx + 8, hy + 7, P.green);
  fillRect(frame, hx - 1, hy + 6, hx + 8, hy + 8, P.lime);
  setPixel(frame, hx - 1, hy + 1, P.leaf);
  fillRect(frame, hx + 1, hy - 2, hx + 5, hy + 2, P.ink);
  fillRect(frame, hx + 2, hy - 1, hx + 4, hy + 1, P.white);
  setPixel(frame, hx + 2, hy, mod(l.time, 3.1) < 0.15 ? P.white : P.ink);
  setPixel(frame, hx + 7, hy + 3, P.forest);
  if (Math.floor(l.time * 2) % 3 === 0) { setPixel(frame, hx + 9, hy + 6, P.red); setPixel(frame, hx + 10, hy + 6, P.red); setPixel(frame, hx + 11, hy + 5, P.red); setPixel(frame, hx + 11, hy + 7, P.red); }
}
// A whale between two columns. Its spout lifts her from one to the other; the
// rest of the time it blows now and then.
function drawWhale(frame: Frame, l: Level, x: number, prop: Extract<Prop, { kind: 'whale' }>, hx: number) {
  const y = WATER_TOP;
  for (let dy = -6; dy <= 1; dy++) {
    for (let dx = -15; dx <= 15; dx++) {
      const d = (dx / 15) ** 2 + ((dy - 1) / 7) ** 2;
      if (d > 1) continue;
      setPixel(frame, x + dx, y + dy, d > 0.8 ? P.ink : dy < -4 ? P.azure : P.blue);
    }
  }
  setPixel(frame, x + 9, y - 3, P.white);
  setPixel(frame, x + 9, y - 2, P.ink);
  fillRect(frame, x + 10, y, x + 15, y + 1, P.navy);
  // The tail, up out of the water behind it.
  const flap = Math.floor(l.time * 2) % 2;
  fillRect(frame, x - 19, y - 4 - flap, x - 16, y, P.ink);
  fillRect(frame, x - 22, y - 7 - flap, x - 19, y - 4 - flap, P.blue);
  fillRect(frame, x - 16, y - 7 - flap, x - 13, y - 4 - flap, P.blue);
  const blowing = l.pose === 'lift' && l.x >= prop.x0 && l.x < prop.x1;
  const hole = x + 2;
  if (blowing) {
    const feet = Math.round(l.y) + 1;
    for (let v = y - 6; v > feet; v--) {
      const along = (y - 6 - v) / Math.max(1, y - 6 - feet), cx = Math.round(hole + (hx - hole) * along);
      fillRect(frame, cx - 2, v, cx + 3, v + 1, mod(v + Math.floor(l.time * 30), 5) < 2 ? P.white : P.sky);
    }
    for (let i = 0; i < 6; i++) setPixel(frame, hx - 6 + i * 2 + (Math.floor(l.time * 10) % 2), feet - 1 - (i % 3), P.white);
  } else if (mod(l.time, 2.4) < 0.5) {
    const puff = Math.round(mod(l.time, 2.4) * 16);
    fillRect(frame, hole, y - 6 - puff, hole + 1, y - 6, P.sky);
    fillEllipse(frame, hole, y - 7 - puff, 3, 2, P.white);
  }
}
// The weekend's bunting, on a pole on each of its two columns.
const BUNTING = [P.red, P.yellow, P.azure, P.leaf, P.pink, P.orange];
function drawBunting(frame: Frame, l: Level, x: number, prop: Extract<Prop, { kind: 'bunting' }>) {
  const a = x + 18, b = x + prop.w - 18;
  const ya = prop.y + weekSink(l, prop.x), yb = prop.y + weekSink(l, prop.x + prop.w);
  fillRect(frame, a, ya, a + 1, prop.top0 + weekSink(l, prop.x), P.bark);
  fillRect(frame, b, yb, b + 1, prop.top1 + weekSink(l, prop.x + prop.w), P.bark);
  for (let u = 0, flag = 0; u <= b - a; u++) {
    const y = Math.round(ya + (yb - ya) * u / (b - a) + 6 * Math.sin(Math.PI * u / (b - a)));
    setPixel(frame, a + u, y, P.slate);
    if (u % 6 === 3 && u < b - a - 2) {
      const flutter = Math.floor(l.time * 5 + flag) % 2;
      for (let v = 1; v <= 4; v++) fillRect(frame, a + u - 2 + Math.floor(v / 2), y + v, a + u + 3 - Math.floor(v / 2) + (v === 4 ? flutter : 0), y + v + 1, BUNTING[flag % BUNTING.length]);
      flag++;
    }
  }
}
// A hang-glider's wing, its bar at (`px`, `py`): a long red sail with a yellow
// stripe and the frame down to the bar.
function drawWing(frame: Frame, px: number, py: number) {
  const nose = px + 16, back = px - 18;
  for (let x = back; x <= nose; x++) {
    const t = (nose - x) / (nose - back), y0 = Math.round(py - 14 - 5 * t), y1 = Math.round(py - 12 + 3 * t);
    fillRect(frame, x, y0, x + 1, y1 + 1, P.ink);
    if (y1 - y0 > 1) fillRect(frame, x, y0 + 1, x + 1, y1, x % 6 < 2 ? P.yellow : P.red);
  }
  drawLine(frame, px, py, px + 1, py - 11, P.slate);
  drawLine(frame, px - 5, py, px + 1, py - 11, P.slate);
  fillRect(frame, px - 6, py, px + 4, py + 1, P.slate);
}
// The glider parked on the warmest column until she takes it, and flying on
// by itself after she lets go of it.
function drawGlider(frame: Frame, l: Level, prop: Extract<Prop, { kind: 'glider' }>, at: (x: number) => number) {
  const paws = HERO_PAWS[1] - HERO_HEIGHT, sink = weekSink(l, prop.x);
  if (l.x < prop.x) {
    const px = at(prop.x) - HERO_WIDTH / 2 + HERO_PAWS[0];
    drawWing(frame, px, prop.y + paws + sink);
    // Its legs, down to the column.
    fillRect(frame, px - 6, prop.y + paws + sink, px - 5, prop.y + sink, P.slate);
    fillRect(frame, px + 3, prop.y + paws + sink, px + 4, prop.y + sink, P.slate);
    return;
  }
  const off = l.x - (prop.land - GLIDE_DROP);
  if (off < 0) return;
  drawWing(frame, at(prop.land - GLIDE_DROP + off * 2.2) - HERO_WIDTH / 2 + HERO_PAWS[0], Math.round(prop.y - GLIDE_UP + paws - off * 0.8));
}

// Extend from the stopped bus while she runs across the last deck.
function drawRamp(frame: Frame, front: number, height: number, distance: number) {
  const reach = Math.min(RAMP_LENGTH, Math.floor((distance + 84) * 1.2));
  if (reach <= 0 || front >= W || front + reach < 0) return;
  for (let u = 0; u <= reach; u++) {
    const x = front + u, y = Math.round(rampY(height, u));
    if (u % 22 === 11) {
      fillRect(frame, x - 1, y, x + 2, BASE, P.ink);
      fillRect(frame, x, y, x + 1, BASE, P.slate);
    }
    fillRect(frame, x, y, x + 1, y + 6, P.ink);
    fillRect(frame, x, y + 1, x + 1, y + 5, P.orange);
    fillRect(frame, x, y, x + 1, y + 2, P.cream);
    setPixel(frame, x, y + 4, u % 6 < 3 ? P.amber : P.wine);
  }
}

function drawProp(frame: Frame, l: Level, prop: Prop, at: (x: number) => number, layer: number, hx: number) {
  const x = at(prop.x), time = l.time;
  switch (prop.kind) {
    case 'thing': {
      const landed = prop.squashAt !== null && l.x >= prop.squashAt;
      // Wings beat faster than feet shuffle; a hovering flyer bobs up a pixel.
      const flying = prop.cls === 'flyer';
      // Every few seconds, a blink: each on its own beat.
      // Asleep, eyes shut; bowing on the hour, eyes shut and a pixel down.
      const bows = bowing && !landed && !prop.rush && !prop.carried;
      const blink = prop.asleep || bows || (prop.wiggle || prop.cls === 'snowman') && mod(time + prop.skin * 0.37, 3.3) < 0.16;
      const pose: ThingFrame = landed ? 'flat' : blink ? 'blink' : prop.wiggle && Math.floor(time * (flying ? 8 : 3) + prop.skin) % 2 ? 1 : 0;
      const size = thingSize(prop.cls, prop.skin, pose);
      const lift = Math.round(thingLift(l, prop)) + (flying && !prop.rush && Math.floor(time * 2 + prop.skin) % 2 ? 1 : 0) - (bows ? 1 : 0);
      // A case slid off the back of its bus is gone.
      if (prop.carried && prop.rush && slidOf(l, prop) < -12) break;
      const art = thingSprite(prop.cls, prop.skin, prop.ramp, pose, prop.rush > 0 && !flying);
      const cx = at(thingX(l, prop)), top = Math.round(prop.y) - lift - size.height - (prop.carried ? arrivalLift(l, prop.carried) : 0);
      drawSprite(frame, art, cx - Math.floor(size.width / 2), top);
      if (prop.drone) drawDrone(frame, l, prop, cx, top);
      if (prop.asleep && !landed) drawSnore(frame, cx + Math.floor(size.width / 2), top, time + prop.skin);
      break;
    }
    case 'beam': drawBeam(frame, x, prop, time); break;
    case 'tunnel': drawTunnel(frame, x, prop, time); break;
    case 'stop': {
      // The stop's flag: a bus, and the line that calls here.
      const half = Math.max(8, Math.ceil(smallWide(prop.line) / 2) + 3);
      post(frame, x, BASE - 30, BASE, 2, P.grey, P.silver);
      boxed(frame, x + 1 - half - 1, BASE - 53, x + 1 + half + 1, BASE - 31, P.yellow);
      drawSprite(frame, BUS_ICON, x - 4, BASE - 50);
      small(frame, prop.line, x + 1 - smallWide(prop.line) / 2, BASE - 42, P.ink);
      break;
    }
    case 'bus': {
      const driven = busX(l, prop);
      if (prop.ramp) drawRamp(frame, at(prop.x1 + BUS_WIDTH), prop.height, l.x - prop.x1 - BUS_WIDTH);
      if (!busLag(l, prop)) drawBus(frame, at(driven), prop, driven, time, false, bumped(l, driven));
      break;
    }
    case 'rainbow': break;
    case 'pet-nest':
      drawPetNest(frame, x, BASE, prop.encounter, time);
      break;
    case 'pet-shelter':
      drawPetShelter(frame, x, BASE, prop.encounter, time, petPosition(l, prop) !== null);
      break;
    case 'wardrobe': {
      const distance = l.x - prop.x, inside = distance === 0 && l.pose === 'change';
      const closed = inside && l.hidden;
      const flash = inside ? Math.abs(l.holdLeft - WARDROBE_SECONDS / 2) < 0.14 : distance > 0 && distance < 20;
      drawWardrobeStation(frame, x, BASE, prop.station, prop.w, prop.trim, closed, flash, inside ? doorProgress(l.holdLeft) : 0);
      if (closed && prop.station === 'laundromat') {
        const angle = (WARDROBE_SECONDS - l.holdLeft) * 12;
        drawSprite(frame, HERO_BALL[Math.floor(angle * 2) % 4], x - 7 + Math.round(3 * Math.cos(angle)), BASE - 24 + Math.round(2 * Math.sin(angle)));
      }
      break;
    }
    case 'gear':
      if (l.x < prop.x) drawGearItem(frame, prop.item, x, BASE, time);
      else if (l.x >= prop.x + prop.w) drawGearItem(frame, prop.item, at(prop.x + prop.w), BASE, time);
      break;
    case 'spring': {
      // It shoots up as she leaves it and wobbles down again.
      const after = l.x - prop.x;
      const sprung = after > 0 && after < 60 ? Math.max(0, Math.round((4 * Math.cos(after / 4) + 1) * (1 - after / 60))) : 0;
      boxed(frame, x - 7, prop.y - 3, x + 7, prop.y, P.slate);
      for (let coil = 0; coil < 2 + sprung / 2; coil++) {
        fillRect(frame, x - 4 + (coil % 2) * 2, prop.y - 4 - coil * 2, x + 3 + (coil % 2) * 2, prop.y - 3 - coil * 2, P.silver);
        fillRect(frame, x - 4 + (coil % 2) * 2, prop.y - 5 - coil * 2, x + 3 + (coil % 2) * 2, prop.y - 4 - coil * 2, P.slate);
      }
      boxed(frame, x - 8, prop.y - 8 - sprung, x + 8, prop.y - 4 - sprung, P.red);
      fillRect(frame, x - 7, prop.y - 7 - sprung, x + 7, prop.y - 6 - sprung, P.blush);
      break;
    }
    case 'gate': drawGate(frame, x, prop); break;
    case 'lamp': drawLamp(frame, x, prop.y, time, prop.x); break;
    case 'puddle':
      fillRect(frame, x - 8, prop.y, x + 8, prop.y + 2, P.azure);
      fillRect(frame, x - 5, prop.y, x - 1, prop.y + 1, P.sky);
      // Rings where the rain lands in it.
      if (x >= 0 && x < W && cols.wet[x + PAD] > 0.5) {
        for (let ring = 0; ring < 2; ring++) {
          const age = mod(time * 1.7 + ring * 0.5 + prop.x / 13, 1), r = 1 + Math.round(age * 5), cx = x - 3 + ring * 6;
          if (age < 0.8) { setPixel(frame, cx - r, prop.y, P.white); setPixel(frame, cx + r, prop.y, P.white); }
        }
      }
      break;
    case 'day': drawDay(frame, l, x, prop); break;
    case 'barrel': drawCannon(frame, l, x, prop); break;
    case 'spikes': drawSpikes(frame, x, prop, time); break;
    case 'gantry': drawGantry(frame, x, prop, time); break;
    case 'raft': {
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
      break;
    }
    case 'zip':
      for (const [pole, foot] of [[x - 1, BASE - prop.drop], [x + prop.w, BASE]] as const) {
        post(frame, pole, foot - 30, foot, 2, P.wood, P.oak);
        boxed(frame, pole - 2, foot - 33, pole + 4, foot - 29, P.oak);
      }
      drawLine(frame, x, BASE - prop.drop - HERO_HEIGHT + HERO_PAWS[1], x + prop.w, BASE - HERO_HEIGHT + HERO_PAWS[1], P.slate);
      break;
    case 'tag':
      if (prop.line) {
        // A bus's sign, as its blind has it.
        const half = Math.ceil(headsignWidth(prop.line, prop.text) / 2) + 3;
        boxed(frame, x - half - 1, prop.y - 3, x + half + 1, prop.y + SIGN_HEIGHT + 3, P.slate);
        fillRect(frame, x - half + 1, prop.y - 1, x + half - 1, prop.y + SIGN_HEIGHT + 1, P.ink);
        drawHeadsign(frame, x - half + 3, prop.y, prop.line, prop.text, liveryOf(prop.livery ?? LIVERY_NONE));
      } else centred(frame, prop.text, x, prop.y, P.white, P.ink);
      break;
    case 'pylon': drawPylon(frame, x, prop.y, time); break;
    case 'wire': drawWire(frame, l, x, prop, at); break;
    case 'awning': drawAwning(frame, l, x, prop); break;
    case 'saucer': drawSaucer(frame, l, x, prop); break;
    case 'truck': drawTruck(frame, l, prop, at); break;
    case 'overpass': if (layer === 0) drawPiers(frame, x, prop); else drawOverpass(frame, l, x, hx, prop, time); break;
    case 'wash': if (layer === 0) drawWashFrame(frame, x, prop); else drawWashRoller(frame, x, prop, time); break;
    case 'bump': drawBump(frame, x); break;
    case 'signal': drawSignal(frame, l, x, prop); break;
    case 'hatch': drawHatch(frame, l, prop, at); break;
    case 'pond': drawPond(frame, l, x, prop); break;
    case 'icicles': drawIcicles(frame, l, x, prop); break;
    case 'snowball': drawSnowball(frame, l, prop, at); break;
    case 'sprinkler': drawSprinkler(frame, l, x, prop); break;
    case 'cart': drawCart(frame, l, x, prop); break;
    case 'cloud': drawCloud(frame, x, prop); break;
    case 'flood': drawFlood(frame, l, x, prop); break;
    case 'boat': drawBoat(frame, l, prop, at); break;
    case 'slope': drawSlope(frame, x, prop); break;
    case 'thermal': drawThermal(frame, l, x, prop); break;
    case 'summit': drawSummit(frame, l, x, prop); break;
    case 'rope': drawRope(frame, l, x, prop); break;
    case 'serpent': drawSerpent(frame, l, x, prop); break;
    case 'whale': drawWhale(frame, l, x, prop, hx); break;
    case 'bunting': drawBunting(frame, l, x, prop); break;
    case 'glider': drawGlider(frame, l, prop, at); break;
    case 'weather': case 'scenery': case 'dark': break;
    default: drawObstacle(frame, l, prop, at, hx); break;
  }
}

// ---------- the fox ----------

// How long a move's way in and way out are drawn for, in pixels of it.
const EASE_IN = 7, EASE_OUT = 6;

// What she wears for the weather, set on her head wherever a pose has put it:
// `gx`, `gy` is where the corner of her head's grid is on the screen. The look
// changes every minute among those for the weather, so a week of rain is not
// one hat. With it, her breath in the cold, drips off a brim in a downpour,
// or a lamp's beam ahead of her in the fog.
function drawOutfit(frame: Frame, worn: Look | null, gx: number, gy: number, time: number) {
  if (!worn) return;
  if (worn.beam) {
    // A cone of light: what it falls on a shade lighter, and two near the lamp.
    for (let k = 1; k < 36; k++) {
      const half = 1 + Math.floor(k / 5);
      for (let dy = -half; dy <= half; dy++) {
        lighten(frame, gx + 15 + k, gy + 3 + dy);
        if (k < 16 && Math.abs(dy) < half) lighten(frame, gx + 15 + k, gy + 3 + dy);
      }
    }
  }
  for (const piece of worn.pieces) drawSprite(frame, piece.art, gx + piece.dx, gy + piece.dy);
  if (worn.breath) {
    // A puff from her nose every second or so, drifting up and back as she runs on.
    const age = mod(time, 1.3) / 0.7;
    if (age < 1) {
      const bx = gx + 16 - Math.round(age * 5), by = gy + 6 - Math.round(age * 4), size = age < 0.4 ? 1 : 2;
      fillRect(frame, bx, by, bx + size, by + size, age < 0.6 ? P.white : P.silver);
      if (age > 0.3) setPixel(frame, bx + 2, by - 1, P.silver);
    }
  }
  if (worn.drips) {
    // Off both ends of the brim, one after the other.
    for (const [end, beat] of [[-1, 0], [14, 0.5]] as const) {
      const age = mod(time * 1.8 + beat, 1);
      if (age < 0.7) setPixel(frame, gx + end, gy + 5 + Math.round(age * age * 14), P.sky);
    }
  }
}

// Her coat: the fur and cream of her body, inside `box` on the sprite's own
// grid, drawn over in the coat's colours and pattern. Her head, her tail and
// her legs stay her own.
export type Box = readonly [x0: number, y0: number, x1: number, y1: number];
export function drawCoat(frame: Frame, art: Sprite, x: number, y: number, coat: Coat, box: Box) {
  const [x0, y0, x1, y1] = box;
  for (let j = 0; j < art.height; j++) {
    const gy = j - art.originY;
    if (gy < y0 || gy > y1) continue;
    for (let i = 0; i < art.width; i++) {
      const gx = i - art.originX, fur = art.pixels[j * art.width + i];
      if (gx < x0 || gx > x1 || (fur !== P.orange && fur !== P.cream)) continue;
      setPixel(frame, x + gx, y + gy, coatColour(coat, gx - x0, gy - y0, fur === P.cream));
    }
  }
}
function coatColour(coat: Coat, u: number, v: number, front: boolean): Rgb {
  switch (coat.pattern) {
    case 'gloss': return (u + v) % 6 === 0 ? P.white : front ? coat.light : coat.main;
    case 'puffer': return v % 3 === 2 ? coat.shade : front ? coat.light : coat.main;
    case 'stripes': return v % 3 === 1 ? coat.shade : front ? coat.light : coat.main;
    case 'check': return ((u >> 1) + (v >> 1)) % 2 ? coat.shade : front ? coat.light : coat.main;
    case 'hivis': return v === 3 || v === 4 ? coat.trim : front ? coat.light : coat.main;
    case 'buttons': return front && v % 2 === 1 && u % 4 === 2 ? coat.trim : front ? coat.light : coat.main;
    case 'toggles': return front && v % 3 === 1 && u % 4 === 1 ? coat.trim : front ? coat.light : coat.main;
    case 'zip': return front && u % 4 === 3 ? coat.trim : front ? coat.light : coat.main;
    default: return front ? coat.light : coat.main;
  }
}
// The coat on a pose that stands up, from where its head is: below her chin,
// in front of her tail, above her legs.
export const upright = (art: Sprite, hx: number, hy: number): Box => [hx + 4, hy + 11, 99, art.height - art.originY - 5];

// A bubble over her head while she waits for a late bus: how late it is.
function drawLateBubble(frame: Frame, l: Level, hx: number, top: number) {
  const bus = l.props.find(prop => prop.kind === 'bus' && prop.waitX === l.x);
  const scene = l.props.find(prop => prop.kind === 'departure-set' && prop.x + 20 === l.x);
  const first = scene?.kind === 'departure-set' ? scene.board.times.find(time => !time.cancelled) : undefined;
  const delay = bus?.kind === 'bus' ? bus.late : first?.late ? Math.max(1, first.delay ?? 0) : 0;
  if (!delay) return;
  const text = '+' + delay + ' MIN', width = wide(text) + 8, x = hx - 4, y = top - 26;
  fillRect(frame, x - 1, y - 1, x + width + 1, y + TEXT_HEIGHT + 5, P.ink);
  fillRect(frame, x, y, x + width, y + TEXT_HEIGHT + 4, P.cream);
  for (let k = 0; k < 3; k++) fillRect(frame, x + 3 + k, y + TEXT_HEIGHT + 4 + k, x + 7 - k, y + TEXT_HEIGHT + 5 + k, k === 2 ? P.ink : P.cream);
  words(frame, text, x + 4, y + 2, P.orange);
}

// What she is wearing now stays the same until the next station. On a
// holiday its hat replaces hers: every look on a named day and every other
// look in a season. The looks with a holiday hat are made once
// and kept, so a frame makes nothing.
const festive = new Map<Look, Map<Piece, Look>>();
const BARE: Look = { pieces: [], coat: null, breath: false, drips: false, beam: false };
export function wornBy(l: Level, outfit: Outfit, special: SpecialDay | null = null): Look | null {
  const wornOutfit = l.dressed ? l.dressed.outfit : outfit, wornDay = l.dressed ? l.dressed.special : special;
  const looks = wornOutfit ? WARDROBE[wornOutfit] : null;
  const worn = looks ? looks[mod(l.wardrobeChanges + l.wardrobe, looks.length)] : null;
  const hat = wornDay ? HOLIDAY_HATS[wornDay.kind] : null;
  if (!hat || (wornDay?.season && mod(l.wardrobeChanges, 2) === 1)) return worn;
  const base = worn ?? BARE;
  let made = festive.get(base);
  if (!made) festive.set(base, made = new Map());
  let look = made.get(hat);
  if (!look) made.set(hat, look = { ...base, pieces: [...base.pieces.filter(piece => !piece.hat), hat] });
  return look;
}

// Where her eye was last drawn, for the dark of a tunnel: none in a pose with no face.
const eye = [-99, 0], NO_EYE = [-99, 0] as const;
// A drawing turned upside down, as she is at the top of a loop: `x`, `y` is
// its top left corner as drawn.
function drawTurned(frame: Frame, art: Sprite, x: number, y: number) {
  for (let j = 0; j < art.height; j++) for (let i = 0; i < art.width; i++) {
    const colour = art.pixels[j * art.width + i];
    if (colour) setPixel(frame, x + art.width - 1 - i, y + art.height - 1 - j, colour);
  }
}
// A drawing at half its size, each pixel the most of the four it stands for:
// outline where two or more are outline, and nothing where three are nothing.
function drawHalf(frame: Frame, art: Sprite, x: number, y: number) {
  for (let j = 0; j + 1 < art.height; j += 2) for (let i = 0; i + 1 < art.width; i += 2) {
    let filled = 0, inked = 0, colour: Rgb | null = null;
    for (let k = 0; k < 4; k++) {
      const c = art.pixels[(j + (k >> 1)) * art.width + i + (k & 1)];
      if (!c) continue;
      filled++;
      if (c === P.ink) inked++;
      else if (!colour) colour = c;
    }
    if (filled >= 2) setPixel(frame, x + i / 2, y + j / 2, inked >= 2 || !colour ? P.ink : colour);
  }
}
const SWIM_WATER = (light: Light) => light === 'night' ? P.navy : P.blue;
const SWIM_TOP = (light: Light) => light === 'night' ? P.blue : P.sky;

// Whether creatures are bowing this frame: set once a frame by drawLevel.
let bowing = false;

// Zs going up off a creature asleep, one after another.
function drawSnore(frame: Frame, x: number, top: number, t: number) {
  for (let k = 0; k < 2; k++) {
    const age = mod(t * 0.6 + k * 0.5, 1), zx = x + 1 + Math.round(age * 6), zy = top - 3 - Math.round(age * 10), big = k === 0 && age > 0.5;
    const s = big ? 4 : 3;
    fillRect(frame, zx, zy, zx + s + 1, zy + 1, P.white);
    drawLine(frame, zx + s, zy, zx, zy + s, P.white);
    fillRect(frame, zx, zy + s, zx + s + 1, zy + s + 1, P.white);
  }
}

// A fox cub following her, half her size, a few steps behind, jumping where
// she jumped a moment ago.
// Thirteen samples of both axes keep her on the route through speed changes.
const CUB_LAG = 13;
function drawCub(frame: Frame, l: Level, hx: number) {
  const feet = Math.round(trailY(l, CUB_LAG)), art = HERO_RUN[Math.floor(l.travel / RUN_STEP) % HERO_RUN.length].art;
  drawHalf(frame, art, hx - Math.round(cubDistance(l, CUB_LAG)) - Math.floor(art.width / 4), feet - Math.ceil(art.height / 2));
}

function drawHero(frame: Frame, l: Level, hx: number, outfit: Outfit = null, special: SpecialDay | null = null) {
  // In a pipe and between two doors she is not seen at all.
  if (l.hidden || l.pose === 'pipe' || l.pose === 'warp') return;
  // Up a shaft she is drawn against one wall and then the other.
  const kick = l.pose === 'kick' && l.jump ? l.jump : null, kicked = kick ? Math.max(0, Math.min(1, (l.x - kick.x0) / (kick.x1 - kick.x0))) : 0;
  if (kick) hx += Math.round((kick.dx0 ?? 0) + ((kick.dx1 ?? 0) - (kick.dx0 ?? 0)) * kicked);
  const feet = Math.round(l.y), left = hx - HERO_WIDTH / 2, top = feet - HERO_HEIGHT;
  const worn = wornBy(l, outfit, special);
  // Every pose is drawn on the standing fox's grid: this corner is all of
  // them's. `head` is where that pose puts her head's grid, for her hat, and
  // `box` where her body is, for her coat.
  eye[0] = -99;
  const draw = (art: Sprite, x: number, y: number, head: readonly [number, number], box: Box = upright(art, head[0], head[1])) => {
    eye[0] = x + head[0] + 10;
    eye[1] = y + head[1] + 5;
    drawSprite(frame, art, x, y);
    if (worn?.coat) drawCoat(frame, art, x, y, worn.coat, box);
    drawOutfit(frame, worn, x + head[0], y + head[1], l.time);
  };
  const put = (art: Sprite, lift = 0, head: readonly [number, number] = [0, 0], box?: Box) => draw(art, left, top - lift, head, box);
  if (l.pose === 'wait') {
    put(HERO_WAIT[Math.floor(l.time * 4) % 2]);
    drawLateBubble(frame, l, hx, top);
    return;
  }
  if (l.pose === 'yawn' || l.pose === 'sneeze' || l.pose === 'shake' || l.pose === 'wave') {
    drawHabit(frame, l, l.pose, 1 - l.holdLeft / HABIT_SECONDS[l.pose], left, top, put, draw);
    return;
  }
  if (l.pose === 'change') {
    put(HERO_CROUCH, 0, [0, 3]);
    return;
  }
  if (l.pose === 'beam') {
    const released = l.jump && l.x - l.jump.x0 > BEAM_CARRY;
    put(released ? HERO.fall : HERO.up);
    return;
  }
  if (l.pose === 'slide' && l.jump?.pose === 'slide') {
    if (l.zoneIn < 5) put(HERO_CROUCH, 0, [0, 3]);
    else {
      draw(HERO_CART, left, feet - 14, [0, 0], [1, 8, 99, 11]);
      drawLine(frame, hx + 2, feet - 4, hx + 8, feet - 2, P.ink);
      fillRect(frame, hx + 7, feet - 4, hx + 10, feet - 1, P.ink);
    }
    return;
  }
  if (l.pose === 'slide') {
    // Down onto her back legs first, and up again off her haunches.
    if (l.zoneIn < EASE_IN) { put(HERO_THROUGH, 0, [0, 4]); return; }
    if (l.zoneLeft < EASE_OUT) { put(HERO_CROUCH, 0, [0, 3]); return; }
    draw(HERO_SLIDE, left - 6, feet - SLIDE_HEIGHT, [0, 0], [3, 9, 99, 12]);
    // What she kicks up.
    if (Math.floor(l.time * 10) % 2) { setPixel(frame, left - 9, feet - 1, P.white); setPixel(frame, left - 12, feet - 3, P.silver); }
    return;
  }
  if (l.pose === 'dash') {
    // She dives into it and pushes up out of it.
    if (l.zoneIn < EASE_IN || l.zoneLeft < EASE_OUT) { put(HERO_DIVE, 0, [1, 5]); return; }
    // Low and quick: where she was a moment ago behind her, and the air streaming past.
    const dx = left - 8, dy = feet - DASH_HEIGHT;
    drawSprite(frame, DASH_GHOST, dx - 16, dy);
    drawSprite(frame, DASH_GHOST, dx - 8, dy);
    const flow = Math.floor(l.time * 30) % 6;
    for (const [row, length] of [[4, 9], [8, 6], [11, 11]] as const) fillRect(frame, dx - 30 + flow * 2 - row, feet - row, dx - 30 + flow * 2 - row + length, feet - row + 1, P.white);
    draw(HERO_DASH, dx, dy, [10, 0], [5, 8, 99, 12]);
    return;
  }
  // Down flat on a bus roof, under what comes at her head.
  if (l.pose === 'duck' && l.jump?.pose === 'duck') {
    // A seated tuck leaves room for the ears below the subway pipe.
    draw(HERO_CART, left, feet - 14, [0, 0], [1, 8, 99, 11]);
    return;
  }
  if (l.pose === 'duck' && !l.airborne) {
    draw(HERO_DUCK, left, feet - DUCK_HEIGHT, [0, 0], [2, 6, 99, 8]);
    return;
  }
  const hpx = left + HERO_PAWS[0], hpy = top + HERO_PAWS[1];
  if (drawObstaclePose(frame, l, hx, left, top, feet, kicked, put, draw)) return;
  if (l.pose === 'swing') {
    // From a bus's wing mirror, swaying, before she lets go.
    const p = 1 - l.holdLeft / 0.45;
    const sway = Math.round(-5 * Math.sin(2 * Math.PI * p));
    draw(HERO.up, left + sway, top - Math.round(sway * sway / 10), [0, 0]);
    drawLine(frame, hpx, hpy, hpx + sway, hpy + 4, P.ink);
    fillRect(frame, hpx - 1, hpy - 1, hpx + 2, hpy + 1, P.cream);
    return;
  }
  if (l.pose === 'hang') {
    fillRect(frame, hpx - 1, hpy - 1, hpx + 3, hpy + 1, P.slate);
    put(HERO.up);
    return;
  }
  if (l.pose === 'float') {
    if (l.weather?.wet) {
      drawSprite(frame, UMBRELLA, hpx + 1 - UMBRELLA_GRIP[0], hpy - UMBRELLA_GRIP[1]);
    } else {
      const bunch: ReadonlyArray<readonly [number, number, Rgb, Rgb]> = [[-8, -20, P.red, P.blush], [1, -26, P.yellow, P.cream], [9, -19, P.azure, P.ice]];
      for (const [dx, dy] of bunch) drawLine(frame, hpx + 1, hpy, hpx + 1 + dx, hpy + dy + 5, P.slate);
      for (const [dx, dy, colour, shine] of bunch) {
        fillEllipse(frame, hpx + 1 + dx, hpy + dy, 5, 6, P.ink);
        fillEllipse(frame, hpx + 1 + dx, hpy + dy, 4, 5, colour);
        setPixel(frame, hpx + dx - 1, hpy + dy - 2, shine);
      }
    }
    put(HERO.up);
    return;
  }
  // Under the hang-glider, and dropping once she has let go of it.
  if (l.pose === 'glide' && l.jump) {
    if (l.jump.x1 - l.x < GLIDE_DROP) put(HERO.fall);
    else {
      drawWing(frame, hpx, hpy);
      put(HERO.up);
    }
    return;
  }
  // Up a thermal, arms up, turning slowly in the warm air.
  if (l.pose === 'lift') {
    put(HERO.up, 0);
    for (let i = 0; i < 3; i++) {
      const turn = l.time * 5 + i * 2.1;
      setPixel(frame, hx + Math.round(Math.cos(turn) * 12), top + 12 + Math.round(Math.sin(turn) * 4), i % 2 ? P.cream : P.white);
    }
    return;
  }
  // Down a slope on skis, crouched, poles back, snow off the tails.
  if (l.pose === 'ski' && l.jump) {
    const slope = (l.jump.y1 - l.jump.y0) / (l.jump.x1 - l.jump.x0), surf = HERO_SURF[0];
    draw(surf, left, top + HERO.stand.height - surf.height, [0, 2]);
    for (let d = -10; d <= 10; d++) setPixel(frame, hx + d, feet + Math.round(d * slope), d === 10 ? P.wine : P.red);
    drawLine(frame, hpx + 1, hpy + 2, hpx - 8, feet - 1 - Math.round(8 * slope), P.slate);
    if (Math.floor(l.time * 12) % 2) { setPixel(frame, hx - 12, feet - 2 - Math.round(10 * slope), P.white); setPixel(frame, hx - 15, feet - 4 - Math.round(12 * slope), P.ice); }
    return;
  }
  const move = l.jump;
  // Over a thing on her paws. The arc is where the lowest of her is, and each
  // drawing is as tall as the arc is high where it is shown, so her head goes
  // over level: a dive up to the thing, flat out across it with her paws on
  // it, her knees pulled through, her legs swung down, and onto her feet.
  if (l.pose === 'vault' && move) {
    const across = move.x1 - move.x0 - move.up - move.down, over = l.x - move.x0 - move.up, off = over - across;
    // How far she has come down off the top: her legs are let down that far
    // before the arc has dropped her, so her head does not bob as they come.
    const sunk = Math.round(l.y - (move.y0 - move.h));
    if (over < 0) put(HERO_DIVE, 0, [1, 5]);
    else if (over < across * VAULT_PLANT) put(HERO_KONG[0], 0, [2, 7], [-3, 15, 99, 18]);
    else if (off < move.down * 0.3) put(HERO_KONG[1], 0, [2, 7], [-3, 15, 99, 18]);
    else if (move.y1 - l.y > 3) put(HERO_THROUGH, Math.min(0, sunk - 3), [0, 4]);
    else put(HERO_CROUCH, 0, [0, 3]);
    return;
  }
  // Up a ledge: the leap at it, and then each drawing set down from the
  // ledge's corner, where her paws have hold of it.
  if (l.pose === 'climb' && move) {
    if (move.ladder) {
      // Stay on the rungs through the vertical part, then step onto the lip.
      const p = (l.x - move.x0) / (move.x1 - move.x0);
      const shift = Math.round((move.x1 - move.x0) * (Math.min(0.5, p * 2.5) + Math.max(0, p - 0.8) * 2.5 - p));
      const phase = Math.floor((move.y0 - l.y) / 6) % 2;
      if (p > 0.82) {
        draw(HERO_CROUCH, left + shift, top, [0, 3]);
      } else {
        draw(HERO_RUN[phase ? 1 : 5].art, left + shift, top, [0, 0]);
        const paw = hx + shift + 4, rung = move.y1 + Math.round((feet - 12 - move.y1) / 6) * 6;
        drawLine(frame, paw - 2, feet - 9, paw + 1, rung, P.ink);
        fillRect(frame, paw, rung - 1, paw + 3, rung + 1, P.cream);
      }
      return;
    }
    const grab = move.x1 - GRAB;
    if (l.x < grab) {
      put(l.x - move.x0 < 6 ? HERO_LAUNCH : HERO.rise);
      return;
    }
    const pulled = (l.x - grab) / GRAB;
    const which = l.holdLeft > HANG_SECONDS / 2 ? 0 : l.holdLeft > 0 || pulled < 0.25 ? 1 : pulled < 0.6 ? 2 : 3, hold = HERO_CLIMB[which];
    const cx = hx + Math.round(move.x1 - l.x) - hold.dx - HERO_WIDTH / 2, cy = Math.round(move.y1) + hold.drop - HERO_HEIGHT;
    draw(hold.art, cx, cy, [which === 3 ? 1 : 0, 0]);
    return;
  }
  const progress = move ? Math.max(0, Math.min(1, (l.x - move.x0) / (move.x1 - move.x0))) : 0;
  // Fired from a barrel, or the second of a run of jumps: curled up and turning.
  // And along the ground, once over, out of a long drop.
  const rolling = l.pose === 'roll';
  if (rolling || l.pose === 'spin' || (l.airborne && l.chain > 0 && l.pose !== 'arch' && move?.from === undefined)) {
    const turn = rolling ? (l.time - l.landedAt) / ROLL_SECONDS : progress * (l.pose === 'spin' ? 3 : 1);
    const art = HERO_BALL[Math.floor(turn * 4) % 4];
    // The last and first turns touch the surface between linked jumps.
    const tuck = rolling ? 0 : Math.round(4 * Math.sin(Math.PI * progress));
    const cy = feet - BALL_SIZE / 2 - tuck;
    if (rolling) {
      if (Math.floor(l.time * 15) % 2) { setPixel(frame, hx - 10, feet - 1, P.white); setPixel(frame, hx - 13, feet - 3, P.silver); }
    } else for (let trail = 1; trail <= 3; trail++) setPixel(frame, hx - 6 - trail * 4, cy + trail * 2 - 2, trail % 2 ? P.cream : P.yellow);
    drawSprite(frame, art, hx - BALL_SIZE / 2, cy - BALL_SIZE / 2);
    return;
  }
  if (l.airborne && move && l.pose !== 'arch') {
    // By how fast she is rising or falling, not by how far along she is: a
    // jump down off a roof is nearly all fall, and one up onto a spring all rise.
    const speed = (move.y1 - move.y0 - 4 * move.h * (1 - 2 * progress)) / Math.max(1, 4 * move.h + Math.abs(move.y1 - move.y0));
    const falling = Math.floor(l.time * 10) % 2 ? HERO.drop : HERO.fall;
    put(l.x - move.x0 < 6 && speed < 0 ? HERO_LAUNCH : speed < -0.3 ? HERO.rise : speed > 0.3 ? falling : HERO.jump);
    return;
  }
  if (l.time === 0) {
    put(HERO.stand);
    return;
  }
  // Gathered just before she springs, and squashed for a moment as she lands
  // or comes up out of a roll.
  const next = l.jumps[0], since = l.time - l.landedAt - (l.landing === 'roll' ? ROLL_SECONDS : 0);
  const sprung = next && (next.pose === 'run' || next.pose === 'vault' || next.pose === 'climb') && next.x0 - l.x >= 0 && next.x0 - l.x < 4;
  if ((since >= 0 && since < 0.1) || sprung) {
    put(HERO_CROUCH, 0, [0, 3]);
    return;
  }
  // Riding a moving bus she does not run: she surfs it, her scarf snapping in the wind.
  if (l.pose === 'surf') {
    const surf = HERO_SURF[Math.floor(l.time * 7) % 2], sy = top + HERO.stand.height - surf.height;
    draw(surf, left, sy, [0, 2]);
    return;
  }
  // Back to her own size, in a puff.
  for (const zone of l.zones) {
    if ((zone.pose !== 'tiny' && zone.pose !== 'giant') || l.x < zone.x1 || l.x - zone.x1 > 10) continue;
    const age = (l.x - zone.x1) / 10;
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4 + age;
      setPixel(frame, Math.round(hx + Math.cos(a) * (6 + age * 10)), Math.round(feet - 11 + Math.sin(a) * (6 + age * 10)), k % 2 ? P.yellow : P.white);
    }
  }
  const index = Math.floor(l.travel / RUN_STEP) % HERO_RUN.length, stride = HERO_RUN[index];
  // The last drawing of each step carries her head a pixel lower. On her toes
  // past a creature asleep she is a pixel up, and shushes.
  const toes = l.pose === 'tiptoe' && !l.airborne ? 1 : 0;
  // On a board she rides it crouched; on skates she glides a step at a time.
  const riding = !l.airborne && (l.pose === 'tiptoe' || l.pose === 'run') ? gearOn(l) : null;
  if (riding === 'skateboard') {
    const surf = HERO_SURF[Math.floor(l.time * 4) % 2];
    draw(surf, left, top + HERO.stand.height - surf.height - BOARD_LIFT, [0, 2]);
    return;
  }
  const skating = riding === 'skates';
  put(mod(l.time, 3.7) < 0.14 ? stride.blink : skating ? HERO_RUN[index < 4 ? 1 : 5].art : stride.art, stride.lift + toes + (skating ? SKATE_LIFT : 0), [0, index % 4 === 3 ? 1 : 0]);
  if (toes) for (let k = 0; k < 3; k++) if (mod(l.time * 2, 3) >= k) setPixel(frame, hx + 9 + k * 2, top - 3 - k, P.white);
}

// Her habits, stopped on the flat for a moment: `p` is how far through it she is.
function drawHabit(frame: Frame, l: Level, habit: Habit, p: number, left: number, top: number, put: Put, draw: Draw) {
  const shut = () => setPixel(frame, left + 10, top + 5, P.orange);
  switch (habit) {
    // Arms up in a long stretch, eyes shut, mouth wide.
    case 'yawn': {
      if (p < 0.15 || p > 0.85) { put(HERO.stand); return; }
      put(HERO.up);
      shut();
      const wide = p > 0.3 && p < 0.7 ? 1 : 0;
      fillRect(frame, left + 11, top + 7, left + 15, top + 10 + wide, P.ink);
      fillRect(frame, left + 12, top + 8, left + 14, top + 9 + wide, P.wine);
      if (p > 0.4) for (let k = 0; k < 3; k++) setPixel(frame, left + 17 + k, top + 2 - k + (k % 2), P.white);
      return;
    }
    // Head back, eyes shut, and then all at once.
    case 'sneeze': {
      if (p < 0.55) {
        put(HERO.stand, 1 + Math.round(p * 2));
        shut();
        return;
      }
      if (p < 0.75) {
        put(HERO_CROUCH, 0, [0, 3]);
        // A spray that fans out the further it goes.
        const far = Math.round((p - 0.55) * 30);
        for (let k = 0; k < 9; k++) setPixel(frame, left + 17 + Math.floor(k / 3) * 3 + far, top + 8 + ((k % 3) - 1) * (1 + Math.floor(k / 3)), k % 2 ? P.ice : P.white);
        return;
      }
      put(HERO.stand);
      return;
    }
    // A shake from nose to tail, water flying off both sides.
    case 'shake': {
      const shaking = p > 0.1 && p < 0.9, side = shaking ? (Math.floor(l.time * 20) % 2 ? 1 : -1) : 0;
      draw(HERO.stand, left + side, top, [0, 0]);
      if (shaking) {
        for (let k = 0; k < 10; k++) {
          const a = k * 0.63 + p * 4, r = 10 + ((k * 3 + Math.floor(p * 12)) % 6);
          setPixel(frame, left + 8 + Math.round(Math.cos(a) * r) + side, top + 12 + Math.round(Math.sin(a) * r * 0.7), k % 2 ? P.white : P.ice);
        }
      }
      return;
    }
    // Both paws up to the sofa, swaying, and a heart.
    case 'wave': {
      const sway = Math.round(Math.sin(p * Math.PI * 6));
      if (p < 0.1 || p > 0.9) { put(HERO.stand); return; }
      put(HERO.stand);
      // One paw up and going to and fro.
      const px = left + 16 + sway, py = top + 5;
      drawLine(frame, left + 11, top + 13, px, py + 2, P.ink);
      drawLine(frame, left + 12, top + 13, px + 1, py + 2, P.orange);
      fillRect(frame, px - 1, py - 1, px + 3, py + 3, P.ink);
      fillRect(frame, px, py, px + 2, py + 2, P.cream);
      const hy = top - 12 - Math.round(p * 6), hx = left + 6;
      for (const [dx, dy] of [[0, 0], [1, 0], [3, 0], [4, 0], [0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [1, 2], [2, 2], [3, 2], [2, 3]] as const) setPixel(frame, hx + dx, hy + dy, P.red);
      setPixel(frame, hx, hy, P.blush);
      return;
    }
  }
}

// The gear she is using now, if any: found at the start of a stretch and
// left at its end. On a climb or a roll it rides on her back.
function gearOn(l: Level): Gear | null {
  if (l.pose === 'pipe' || l.pose === 'warp') return null;
  for (const prop of l.props) if (prop.kind === 'gear' && l.x >= prop.x && l.x < prop.x + prop.w) return prop.item;
  return null;
}
const BOARD_LIFT = 3, SKATE_LIFT = 2;
// What goes under or behind her: the board, the skates, the jetpack.
function drawGearUnder(frame: Frame, l: Level, hx: number) {
  const gear = gearOn(l);
  if (!gear || l.hidden) return;
  const feet = Math.round(l.y);
  if (l.pose !== 'run' && l.pose !== 'tiptoe') {
    // Strap the item to her back when both paws are busy.
    const move = l.jump;
    if (move && (l.pose === 'loop' || l.pose === 'kick')) {
      const p = (l.x - move.x0) / (move.x1 - move.x0);
      hx += Math.round(l.pose === 'loop' ? (move.h - 7) * Math.sin(p * Math.PI * 2) : (move.dx0 ?? 0) * (1 - p) + (move.dx1 ?? 0) * p);
    }
    const low = l.pose === 'loop' || l.pose === 'duck' || l.pose === 'dash' || l.pose === 'tiny' || l.pose === 'roll';
    const y = l.pose === 'loop' && move
      ? Math.round(move.y0 - move.h + (move.h - 7) * Math.cos(2 * Math.PI * (l.x - move.x0) / (move.x1 - move.x0))) + 4
      : feet - (low ? 2 : 4);
    if (gear === 'skateboard') {
      const h = low ? 8 : 15;
      fillRect(frame, hx - 10, y - h, hx - 7, y, P.ink);
      fillRect(frame, hx - 9, y - h + 1, hx - 8, y - 1, P.red);
      for (const v of [y - 3, y - h + 1]) fillRect(frame, hx - 12, v, hx - 10, v + 2, P.ink);
    } else drawGearItem(frame, gear, hx - 8, y, l.time, false);
    return;
  }
  if (gear === 'skateboard') {
    const y = l.airborne ? feet : feet - BOARD_LIFT;
    fillRect(frame, hx - 10, y, hx + 11, y + 2, P.ink);
    fillRect(frame, hx - 9, y, hx + 10, y + 1, P.red);
    setPixel(frame, hx - 10, y - 1, P.ink);
    setPixel(frame, hx + 10, y - 1, P.ink);
    for (const wheel of [hx - 6, hx + 6]) { fillRect(frame, wheel - 1, y + 2, wheel + 2, y + 3, P.ink); setPixel(frame, wheel, y + 2, P.grey); }
    if (!l.airborne && Math.floor(l.time * 10) % 2) setPixel(frame, hx - 14, y + 1, P.silver);
  }
  if (gear === 'skates') {
    const y = l.airborne ? feet : feet - SKATE_LIFT;
    for (const sx of [hx - 6, hx + 1]) {
      fillRect(frame, sx, y - 1, sx + 5, y + 1, P.white);
      fillRect(frame, sx, y + 1, sx + 5, y + 2, P.ink);
      setPixel(frame, sx + 1, y + 1, P.magenta);
      setPixel(frame, sx + 3, y + 1, P.magenta);
    }
  }
  if (gear === 'jetpack') {
    const left = hx - HERO_WIDTH / 2, top = feet - HERO_HEIGHT;
    fillRect(frame, left - 3, top + 10, left + 4, top + 20, P.ink);
    fillRect(frame, left - 2, top + 11, left, top + 19, P.grey);
    fillRect(frame, left + 1, top + 11, left + 3, top + 19, P.grey);
    fillRect(frame, left - 2, top + 11, left + 3, top + 12, P.red);
    // Fire under it in the air, a pilot light on the ground.
    const long = l.airborne ? 3 + (Math.floor(l.time * 20) % 3) : 1;
    for (let k = 0; k < long; k++) {
      setPixel(frame, left - 1, top + 20 + k, k < 1 ? P.yellow : k < 3 ? P.orange : P.red);
      setPixel(frame, left + 2, top + 20 + k, k < 1 ? P.yellow : k < 3 ? P.orange : P.red);
    }
  }
}
// An umbrella over her in the rain.
function drawGearOver(frame: Frame, l: Level, hx: number) {
  if ((l.pose !== 'run' && l.pose !== 'tiptoe') || gearOn(l) !== 'umbrella' || l.hidden) return;
  const left = hx - HERO_WIDTH / 2, top = Math.round(l.y) - HERO_HEIGHT;
  const hpx = left + 12, hpy = top - 2;
  drawLine(frame, hpx + 1, hpy, hpx + 1, top + 13, P.slate);
  drawSprite(frame, UMBRELLA, hpx + 1 - UMBRELLA_GRIP[0], hpy - UMBRELLA_GRIP[1]);
}
// What she finds, where she finds it, and where she leaves it.
function drawGearItem(frame: Frame, item: Gear, x: number, y: number, time: number, glint = true) {
  switch (item) {
    case 'skateboard':
      fillRect(frame, x - 8, y - 4, x + 9, y - 2, P.ink);
      fillRect(frame, x - 7, y - 4, x + 8, y - 3, P.red);
      for (const wheel of [x - 5, x + 5]) fillRect(frame, wheel - 1, y - 2, wheel + 2, y, P.ink);
      break;
    case 'skates':
      for (const sx of [x - 6, x + 1]) {
        fillRect(frame, sx, y - 7, sx + 4, y - 2, P.ink);
        fillRect(frame, sx + 1, y - 6, sx + 3, y - 2, P.white);
        fillRect(frame, sx, y - 2, sx + 6, y, P.ink);
        setPixel(frame, sx + 1, y - 1, P.magenta);
        setPixel(frame, sx + 4, y - 1, P.magenta);
      }
      break;
    case 'umbrella':
      drawLine(frame, x - 6, y - 1, x + 5, y - 9, P.ink);
      drawLine(frame, x - 5, y - 1, x + 6, y - 9, P.red);
      drawLine(frame, x - 4, y - 1, x + 6, y - 8, P.red);
      setPixel(frame, x - 7, y - 2, P.slate);
      break;
    case 'jetpack':
      fillRect(frame, x - 5, y - 11, x + 4, y, P.ink);
      fillRect(frame, x - 4, y - 10, x - 1, y - 1, P.grey);
      fillRect(frame, x, y - 10, x + 3, y - 1, P.grey);
      fillRect(frame, x - 4, y - 10, x + 3, y - 9, P.red);
      break;
  }
  // It glints, to be found.
  if (glint && Math.floor(time * 3) % 3 === 0) { setPixel(frame, x + 6, y - 12, P.white); setPixel(frame, x + 5, y - 12, P.yellow); setPixel(frame, x + 7, y - 12, P.yellow); setPixel(frame, x + 6, y - 13, P.yellow); setPixel(frame, x + 6, y - 11, P.yellow); }
}

// The poses of the bag's newer obstacles. True when it has drawn her.
type Put = (art: Sprite, lift?: number, head?: readonly [number, number], box?: Box) => void;
type Draw = (art: Sprite, x: number, y: number, head: readonly [number, number], box?: Box) => void;
function drawObstaclePose(frame: Frame, l: Level, hx: number, left: number, top: number, feet: number, kicked: number, put: Put, draw: Draw) {
  const move = l.jump, progress = move ? Math.max(0, Math.min(1, (l.x - move.x0) / (move.x1 - move.x0))) : 0;
  switch (l.pose) {
    // Off a wall: the push, and the dust it leaves on the wall.
    case 'kick': {
      put(kicked < 0.3 ? HERO_LAUNCH : HERO.rise);
      if (move && kicked < 0.45 && move.dx0 !== undefined && move.dx1 !== undefined && move.dx1 !== move.dx0) {
        const way = Math.sign(move.dx1 - move.dx0), wall = hx - Math.round((move.dx1 - move.dx0) * kicked) - way * 9;
        setPixel(frame, wall, feet - 3, P.white);
        setPixel(frame, wall - way, feet - 6, P.silver);
        setPixel(frame, wall, feet - 9, P.white);
      }
      return true;
    }
    case 'rope': put(HERO.up); return true;
    // Head and back out of the water, paddling, the water over the rest of her.
    case 'swim': {
      const bob = Math.floor(l.time * 4) % 2, dx = left - 8, dy = feet - DASH_HEIGHT - 2 + bob;
      draw(HERO_DASH, dx, dy, [10, 0], [5, 8, 99, 12]);
      for (let x = dx - 4; x < dx + 30; x++) {
        const wave = mod(x + Math.floor(l.time * 10), 6) < 3 ? 0 : 1;
        paint(frame, x, WATER_TOP + wave, feet + 3, SWIM_WATER);
        paint(frame, x, WATER_TOP + wave, WATER_TOP + wave + 1, SWIM_TOP);
      }
      const stroke = Math.floor(l.time * 5) % 2;
      fillRect(frame, hx + 6 + stroke * 3, WATER_TOP - 2 - stroke, hx + 8 + stroke * 3, WATER_TOP, P.orange);
      for (let k = 1; k <= 3; k++) setPixel(frame, dx - 4 - k * 4 + (Math.floor(l.time * 10) + k) % 2, WATER_TOP - (k % 2), P.white);
      return true;
    }
    // Down a rail on her feet, crouched, sparks off it behind her.
    case 'grind': {
      const surf = HERO_SURF[0];
      draw(surf, left, top + HERO.stand.height - surf.height, [0, 2]);
      for (let k = 0; k < 5; k++) {
        const age = mod(l.time * 5 + k / 5, 1);
        setPixel(frame, hx - 6 - Math.round(age * 16), feet - 1 - Math.round(age * 7) + (k % 2) * 3, k % 3 === 0 ? P.white : k % 2 ? P.yellow : P.orange);
      }
      return true;
    }
    // Round a loop: on her feet at the bottom, curled up up the sides, and
    // upside down at the top.
    case 'loop': {
      if (!move) return false;
      const a = 2 * Math.PI * progress, s = Math.sin(a), c = Math.cos(a);
      const centre = hx + Math.round((move.x0 + move.x1) / 2 - l.x);
      const fx = centre + Math.round(move.h * s);
      const stride = HERO_RUN[Math.floor(l.time * 14) % HERO_RUN.length].art;
      if (c > 0.96) draw(stride, fx - HERO_WIDTH / 2 + Math.round((progress < 0.5 ? -1 : 1) * 6 * (c - 0.96) / 0.04), top, [0, 0]);
      else if (c < -0.96) drawTurned(frame, stride, fx - Math.ceil(stride.width / 2), feet);
      else drawSprite(frame, HERO_BALL[Math.floor(progress * 16) % 4], centre + Math.round((move.h - BALL_SIZE / 2) * s) - BALL_SIZE / 2, move.y0 - move.h + Math.round((move.h - BALL_SIZE / 2) * c) - BALL_SIZE / 2);
      return true;
    }
    // Small: half her size, running twice as fast on her little legs.
    case 'tiny': {
      const stride = HERO_RUN[Math.floor(l.travel * 2 / RUN_STEP) % HERO_RUN.length];
      drawHalf(frame, stride.art, hx - HERO_WIDTH / 4, feet - HERO_HEIGHT / 2 - Math.floor(stride.lift / 2));
      return true;
    }
    // Big: twice her size, the ground shaking under each step.
    case 'giant': {
      const step = Math.floor(l.travel / (RUN_STEP * 2)), stride = HERO_RUN[step % HERO_RUN.length];
      drawSprite(frame, stride.art, hx - HERO_WIDTH, feet - HERO_HEIGHT * 2 - stride.lift * 2, 2);
      if (step % 4 === 0) for (const side of [-1, 1]) setPixel(frame, hx + side * (10 + Math.floor(l.time * 20) % 3), feet - 1, P.silver);
      return true;
    }
    // On a pogo stick, the spring squashed as it lands and takes off.
    case 'pogo': {
      const squash = !move || progress < 0.12 || progress > 0.88 ? 3 : 0, lift = 10 - squash, sx = hx - 1;
      put(move && progress < 0.5 ? HERO.rise : HERO.jump, lift);
      fillRect(frame, sx - 1, top - lift + 12, sx + 2, feet, P.ink);
      fillRect(frame, sx, top - lift + 12, sx + 1, feet - 1, P.slate);
      fillRect(frame, sx - 5, top - lift + 12, sx + 6, top - lift + 14, P.red);
      fillRect(frame, sx - 4, feet - lift - 1, sx + 5, feet - lift + 1, P.ink);
      for (let y = feet - 7 + squash; y < feet - 1; y += 2) fillRect(frame, sx - 1, y, sx + 2, y + 1, P.silver);
      return true;
    }
    // Off the end of a ski jump, leaning out over her skis.
    case 'soar': {
      put(HERO.jump);
      drawLine(frame, hx - 10, feet + 1, hx + 11, feet - 3, P.red);
      setPixel(frame, hx + 12, feet - 4, P.wine);
      for (let k = 0; k < 3; k++) setPixel(frame, hx - 14 - k * 5 - Math.floor(l.time * 20) % 3, top + 6 + k * 5, P.white);
      return true;
    }
    // Sitting, on a chairlift; braced, for what is about to happen.
    case 'ride': {
      draw(HERO_CART, left, feet - 14, [0, 0], [1, 8, 99, 11]);
      const swing = Math.round(Math.sin(l.time * 6) * 2);
      for (const leg of [1, 5]) {
        drawLine(frame, hx + leg, feet - 2, hx + leg + swing, feet + 4, P.ink);
        fillRect(frame, hx + leg + swing, feet + 3, hx + leg + swing + 3, feet + 5, P.ink);
      }
      return true;
    }
    case 'brace': put(HERO_CROUCH, 0, [0, 3]); return true;
    default: return false;
  }
}

// Dust where she leaves the ground, and a burst either side where she lands.
function drawPuffs(frame: Frame, l: Level, at: (x: number) => number) {
  for (const puff of l.puffs) {
    const age = (l.time - puff.at) / PUFF_SECONDS, x = at(puff.x), y = Math.round(puff.y);
    const spread = Math.round(2 + age * 9), size = age < 0.5 ? 2 : 1;
    const colour = age < 0.4 ? P.white : P.silver;
    if (puff.landing) {
      for (const side of [-1, 1]) fillEllipse(frame, x + side * spread, y - 1 - Math.round(age * 3), size, size, colour);
    } else {
      fillEllipse(frame, x - spread, y - 1 - Math.round(age * 4), size, size, colour);
      if (age < 0.6) setPixel(frame, x - Math.round(spread / 2), y - 1, P.silver);
    }
  }
}

// A coin: turning, glinting now and then; once taken, it flies up spinning
// fast and bursts into a star.
function drawCoins(frame: Frame, l: Level, at: (x: number) => number) {
  for (const piece of l.coins) {
    const x = at(piece.x);
    if (x < -12 || x > W + 12) continue;
    if (piece.taken) {
      const age = (l.time - piece.takenAt) / COIN_FADE, rise = Math.round(16 * (1 - (1 - age) * (1 - age))), y = Math.round(piece.y) - rise;
      if (age < 0.55) {
        const turn = Math.floor(l.time * 24) % 3;
        drawSprite(frame, COIN[turn], x - 3 + turn, y - 3);
      } else {
        const burst = Math.round((age - 0.55) * 14);
        setPixel(frame, x, y, P.white);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          for (let k = 1; k <= 1 + burst; k++) setPixel(frame, x + dx * k, y + dy * k, k > burst ? P.yellow : P.cream);
          setPixel(frame, x + (dx + dy) * (2 + burst), y + (dy - dx) * (2 + burst), P.cream);
        }
      }
      continue;
    }
    const turn = [0, 1, 2, 1][mod(Math.floor(l.time * 6 + piece.x / 8), 4)];
    drawSprite(frame, COIN[turn], x - 3 + turn, Math.round(piece.y) - 3);
    if (mod(l.time * 0.7 + piece.x / 37, 2.2) < 0.12) {
      setPixel(frame, x + 2, Math.round(piece.y) - 5, P.white);
      setPixel(frame, x + 1, Math.round(piece.y) - 5, P.cream);
      setPixel(frame, x + 3, Math.round(piece.y) - 5, P.cream);
      setPixel(frame, x + 2, Math.round(piece.y) - 6, P.cream);
      setPixel(frame, x + 2, Math.round(piece.y) - 4, P.cream);
    }
  }
}

// ---------- weather in front of everything ----------

// Rain in three depths: far drops short and dim and slow to cross, near ones
// long and bright and quick. Every drop falls from a new place each time
// round, slanted by the wind, and a near one splashes where it lands.
const DROPS = 150;
const RAIN: Record<'day' | 'night', readonly (readonly [Rgb, Rgb])[]> = {
  day: [[P.sky, P.sky], [P.ice, P.sky], [P.white, P.ice]],
  night: [[P.blue, P.blue], [P.azure, P.blue], [P.sky, P.azure]],
};
// How far a falling drop moves sideways for every pixel it falls, from the
// wind: rightward when it blows east. With no wind known, the slant it always had.
export function windDrift(facts: LevelFacts) {
  if (!facts.wind) return -0.3;
  return Math.max(-1.2, Math.min(1.2, facts.wind.across * 0.07));
}
function drawRain(frame: Frame, l: Level, drift: number) {
  const span = FOOTER_TOP - HUD_HEIGHT;
  for (let i = 0; i < DROPS; i++) {
    const depth = i % 3, speed = 125 + depth * 55 + rnd(i * 13) * 30, length = 2 + depth * 2;
    const fall = l.time * speed + rnd(i * 7) * span, round = Math.floor(fall / span), y = HUD_HEIGHT + Math.floor(fall - round * span);
    const seed = i * 131 + round * 977;
    const x = Math.floor(mod(rnd(seed) * (W + 60) - l.travel * (0.3 + depth * 0.3) + (y - HUD_HEIGHT) * drift, W + 60)) - 30;
    if (x < 0 || x >= W || rnd(seed + 1) >= cols.wet[x + PAD]) continue;
    const [head, tail] = RAIN[columnLight(x) === 'night' ? 'night' : 'day'][depth], ground = cols.surface[x];
    if (y >= ground) {
      // Down: a near drop splashes for a frame or two, a far one is simply gone.
      if (depth === 2 && y - ground < 12) {
        const wide = y - ground < 6 ? 1 : 2;
        setPixel(frame, x - wide, ground - 1 - (wide - 1), head);
        setPixel(frame, x + wide, ground - 1 - (wide - 1), head);
        if (wide === 1) setPixel(frame, x, ground - 2, tail);
      }
      continue;
    }
    // In a gale the drops are longer: streaks.
    const streak = length + Math.round(Math.abs(drift) * 3);
    for (let k = 0; k < streak && y - k >= HUD_HEIGHT; k++) setPixel(frame, x - Math.round(k * drift), y - k, k < 2 ? head : tail);
  }
}

// Snow in two depths, drifting from side to side, each flake from a new place every fall.
const FLAKES = 80;
function drawSnow(frame: Frame, l: Level, drift: number) {
  const span = FOOTER_TOP - HUD_HEIGHT;
  for (let i = 0; i < FLAKES; i++) {
    const near = i % 2, speed = 14 + near * 12 + rnd(i * 3) * 8;
    const fall = l.time * speed + rnd(i * 5) * span, round = Math.floor(fall / span), y = HUD_HEIGHT + Math.floor(fall - round * span);
    const seed = i * 71 + round * 613;
    const sway = Math.round(Math.sin(l.time * (1 + rnd(seed + 2)) + i) * (2 + near * 2));
    const x = Math.floor(mod(rnd(seed) * (W + 40) - l.travel * (0.3 + near * 0.5) + (y - HUD_HEIGHT) * (drift + 0.3) * 1.5, W + 40)) - 20 + sway;
    if (x < 0 || x >= W || rnd(seed + 1) >= cols.snow[x + PAD] || y >= cols.surface[x]) continue;
    if (near) fillRect(frame, x, y, x + 2, y + 2, P.white);
    else setPixel(frame, x, y, P.silver);
  }
}

// Leaves coming down over a forest, turning as they fall.
function drawLeaves(frame: Frame, l: Level, drift: number) {
  const span = FOOTER_TOP - HUD_HEIGHT;
  for (let i = 0; i < 14; i++) {
    const fall = l.time * (16 + rnd(i) * 10) + rnd(i * 9) * span, round = Math.floor(fall / span), y = HUD_HEIGHT + Math.floor(fall - round * span);
    const seed = i * 53 + round * 331;
    const x = Math.floor(mod(rnd(seed) * (W + 40) - l.travel * 0.8 + (y - HUD_HEIGHT) * (drift + 0.3) * 2, W + 40)) - 20 + Math.round(Math.sin(l.time * 2 + i) * 5);
    if (x < 0 || x >= W || y >= cols.surface[x] || rnd(seed + 1) >= sceneShare(1, x, MID_PACE, MID_HALF)) continue;
    const colour = [P.orange, P.amber, P.red, P.yellow][i % 4];
    const flat = Math.floor(l.time * 3 + i) % 2;
    setPixel(frame, x, y, colour);
    setPixel(frame, x + (flat ? 1 : 0), y + (flat ? 0 : 1), colour);
  }
}

// Wind you can see: streaks of air going over, more and longer the harder it
// blows, from a fresh breeze up. Only in the sky, behind nothing.
export const STREAKS_FROM = 6;
function drawGusts(frame: Frame, l: Level, facts: LevelFacts) {
  const wind = facts.wind;
  if (!wind || wind.speed < STREAKS_FROM) return;
  const count = Math.min(14, Math.round((wind.speed - STREAKS_FROM) * 1.5) + 3), pace = 40 + Math.abs(wind.across) * 14, way = wind.across >= 0 ? 1 : -1;
  for (let i = 0; i < count; i++) {
    const span = W + 80, length = 8 + Math.round(rnd(i * 5) * 10 + (wind.gust - wind.speed));
    const run = l.time * pace * (0.8 + rnd(i * 3) * 0.4) + rnd(i * 11) * span, round = Math.floor(run / span);
    const x = way > 0 ? Math.floor(run - round * span) - 40 : W + 40 - Math.floor(run - round * span);
    const y = HUD_HEIGHT + 8 + Math.floor(rnd(i * 7 + round * 13) * 70);
    // A little curl at the head of some, as air goes round.
    for (let k = 0; k < length; k++) {
      const px = x - way * k;
      if (px < 0 || px >= W || y >= cols.surface[px]) continue;
      setPixel(frame, px, y + (k > length - 3 && i % 3 === 0 ? -1 : 0), k < 3 ? P.white : P.ice);
    }
  }
}

function drawWeather(frame: Frame, l: Level, facts: LevelFacts) {
  const drift = windDrift(facts);
  drawGusts(frame, l, facts);
  drawLeaves(frame, l, drift);
  drawRain(frame, l, drift);
  drawSnow(frame, l, drift);
  // Fog in front of everything is only a few threads of it: what carries
  // the times is never hidden.
  drawFog(frame, l, FOG_FRONT, 1);
}

// Fog: banks of it lying across the backdrop, long and round-ended, each
// drifting at its own pace, thick where the fog is and thinning to nothing
// across its edge. Drawn solid, in two tones: nothing in it flickers.
const FOG: Record<'day' | 'night', readonly [Rgb, Rgb]> = { day: [P.silver, P.white], night: [P.slate, P.grey] };
type Bank = readonly [y: number, deep: number, pace: number, period: number];
const FOG_BEHIND: readonly Bank[] = [[58, 5, 0.2, 150], [78, 7, 0.3, 190], [98, 8, 0.45, 170], [120, 10, 0.6, 230], [136, 8, 0.8, 200]];
const FOG_FRONT: readonly Bank[] = [[70, 1, 1.1, 130], [104, 1, 1.25, 170]];
function drawFog(frame: Frame, l: Level, banks: readonly Bank[], salt: number) {
  for (let x = 0; x < W; x++) {
    const fog = cols.fog[x + PAD];
    if (fog <= 0) continue;
    const [body, lit] = FOG[columnLight(x) === 'night' ? 'night' : 'day'];
    banks.forEach(([y, deep, pace, period], k) => {
      const u = x + l.travel * pace + l.time * (3 + k * 2) + k * 61, bank = Math.floor(u / period), within = u - bank * period;
      const length = period * (0.45 + 0.4 * rnd(bank * 13 + k + salt * 100));
      if (within >= length) return;
      const rows = Math.round(deep * Math.min(1, Math.sin(Math.PI * within / length) * 1.8) * fog);
      if (rows < 1) return;
      const top = y + Math.floor((deep - rows) / 2) + Math.floor(rnd(bank * 7 + k) * 5);
      fillRect(frame, x, top, x + 1, top + rows, body);
      if (rows > 1) setPixel(frame, x, top, lit);
    });
  }
}

// ---------- header and footer ----------

const TONES: Record<Tone, Rgb> = { time: P.amber, later: P.lilac, good: P.lime, late: P.orange, bad: P.red, none: P.grey };
const FOOTER_ROW = 9;

function drawHud(frame: Frame, l: Level, facts: LevelFacts, hud: Hud) {
  fillRect(frame, 0, 0, W, HUD_HEIGHT, P.ink);
  fillRect(frame, 0, HUD_HEIGHT - 1, W, HUD_HEIGHT, P.plum);
  small(frame, hud.clock, 4, 2, P.white);
  // On a holiday the date takes turns with its name.
  const naming = facts.special !== null && !facts.special.season && Math.floor(l.time / 4) % 2 === 1;
  const date = naming && facts.special ? facts.special.label : hud.date;
  small(frame, date, (W - smallWide(date)) / 2, 2, naming ? P.yellow : P.lilac);
  if (facts.temperature !== null) {
    const temperature = degrees(facts.temperature), x = W - 4 - smallWide(temperature);
    small(frame, temperature, x, 2, P.amber);
    drawSprite(frame, ICONS[conditionIcon(facts.kind, hud.light === 'night')], x - 10, 2);
  }
  fillRect(frame, 0, FOOTER_TOP, W, LEVEL_HEIGHT, P.ink);
  fillRect(frame, 0, FOOTER_TOP, W, FOOTER_TOP + 1, P.plum);
  // Four cells, two by two, all there all the time: a name on the left of
  // each and, from the right, as many of its times as there is room for.
  footerCells(facts).forEach((cell, index) => {
    const left = 4 + (index % 2) * (W / 2), y = FOOTER_TOP + 2 + Math.floor(index / 2) * FOOTER_ROW;
    small(frame, cell.label, left, y, P.white);
    // A bus's line has its colour beside its name, the one on its bus.
    if (index < facts.boards.length) fillRect(frame, left - 3, y, left - 1, y + HUD_TEXT_HEIGHT, liveryOf(index));
    const room = W / 2 - 8 - smallWide(cell.label) - 6;
    let fit = 0, used = 0;
    for (const value of cell.values) {
      const needs = smallWide(value.text) + (fit ? 6 : 0);
      if (used + needs > room) break;
      used += needs;
      fit += 1;
    }
    let x = left + W / 2 - 8 - used;
    for (const value of cell.values.slice(0, fit)) x += small(frame, value.text, x, y, TONES[value.tone]) + 6;
  });
  // How far round the minute it is.
  fillRect(frame, 0, LEVEL_HEIGHT - 1, W, LEVEL_HEIGHT, P.plum);
  fillRect(frame, 0, LEVEL_HEIGHT - 1, Math.round(W * loopSeconds(l) / CYCLE_SECONDS), LEVEL_HEIGHT, P.pink);
}

// ---------- the frame ----------

// Behind her, in this order; the things she rides are drawn over the street
// furniture they drive past.
// What rides on a bus's roof or flies over it is drawn over the bus; what is
// hung across the road stands behind it.
// The car wash is in two: its frame behind the bus, its roller over it.
const LAYERS: ReadonlyArray<ReadonlyArray<Prop['kind']>> = [
  ['gate', 'lamp', 'stop', 'zip', 'gantry', 'tunnel', 'day', 'puddle', 'spikes', 'barrel', 'spring', 'tag', 'beam', 'pylon', 'wire', 'awning', 'wash', 'bump', 'signal', 'overpass',
    'pond', 'icicles', 'sprinkler', 'cart', 'cloud', 'flood', 'slope', 'thermal', 'summit', 'rope', 'serpent', 'whale', 'bunting', 'gear', 'wardrobe', 'pet-nest', 'pet-shelter', ...OBSTACLE_KINDS],
  ['bus', 'raft', 'boat'],
  ['thing', 'overpass', 'wash', 'hatch', 'saucer', 'truck', 'snowball', 'glider'],
];

// Where rain lands in each column: the highest ground drawn there, the roof
// of a bus, or the water.
function surfaces(l: Level, at: (x: number) => number) {
  cols.surface.fill(WATER_TOP);
  const land = (left: number, width: number, top: number) => {
    for (let x = Math.max(0, left); x < Math.min(W, left + width); x++) if (top < cols.surface[x]) cols.surface[x] = top;
  };
  for (const piece of l.grounds) if (!piece.hidden) land(at(piece.x), piece.w, Math.round(piece.top + piece.fall));
  for (const prop of l.props) if (prop.kind === 'bus') land(at(busX(l, prop)), BUS_WIDTH, BASE - prop.height);
}

// The piece a piece of ground runs on from, if it meets it level and is drawn
// differently: the one its first columns are blended with.
function joinedTo(l: Level, piece: Ground): Ground | null {
  if (piece.thin || piece.hidden || piece.fall) return null;
  for (const other of l.grounds) {
    if (other !== piece && !other.hidden && !other.thin && !other.fall && other.top === piece.top && other.x + other.w === piece.x
      && (other.skin !== piece.skin || other.night !== piece.night)) return other;
  }
  return null;
}

// How far down each side of a piece stands clear: to the top of the ground
// that meets it there, or all the way where there is none; nowhere at all
// where its neighbour is as high as it is.
const clear: [number, number] = [0, 0];
function clearSides(l: Level, piece: Ground): readonly [number, number] {
  if (piece.thin) {
    // Planks laid end to end are one plank: only its two ends are ends.
    clear[0] = clear[1] = FOOTER_TOP;
    for (const other of l.grounds) {
      if (other === piece || !other.thin || other.hidden || other.fall || piece.fall || other.top !== piece.top) continue;
      if (other.x + other.w === piece.x) clear[0] = 0;
      if (piece.x + piece.w === other.x) clear[1] = 0;
    }
    return clear;
  }
  clear[0] = clear[1] = FOOTER_TOP;
  for (const other of l.grounds) {
    if (other === piece || other.hidden || other.thin) continue;
    const beside = Math.round(other.top + other.fall);
    if (Math.abs(other.x + other.w - piece.x) < 1) clear[0] = Math.min(clear[0], beside);
    if (Math.abs(piece.x + piece.w - other.x) < 1) clear[1] = Math.min(clear[1], beside);
  }
  return clear;
}

export function drawLevel(frame: Frame, l: Level, facts: LevelFacts, hud: Hud) {
  // Whole pixels from her, not from the origin: everything that stands still
  // moves by the same step, and what she rides does not move at all.
  // She is where she always is but for the few pixels she is eased ahead or
  // behind, and the level is placed from her.
  const hx = CAMERA_X + Math.round(l.lead) - crossingView(l);
  const at = (x: number) => Math.round(x - l.x) + hx;
  columns(l, facts, hud.light, at);
  surfaces(l, at);
  drawSky(frame);
  drawStars(frame, l.time);
  if (facts.special?.kind === 'new-years-eve' || facts.special?.kind === 'new-years-day') drawFireworks(frame, l.time);
  drawSunOrMoon(frame, facts.sky);
  for (const prop of l.props) if (prop.kind === 'rainbow') drawRainbow(frame, at(prop.x), prop.w);
  drawClouds(frame, l, facts);
  drawVisitor(frame, l);
  drawSkyEvents(frame, l, facts, hud.light);
  drawBackdrop(frame, l);
  drawWater(frame, l);
  drawBackEvents(frame, l, facts, at, hx, hud.light);
  drawFog(frame, l, FOG_BEHIND, 0);
  // Arrivals use the far lane, behind the pavement, stairs and boarding props.
  for (const prop of l.props) {
    if (prop.kind !== 'bus' || prop.waitX === null) continue;
    const start = at(prop.waitX) - 120, end = at(prop.x0 + BUS_WIDTH);
    if (start >= W || end < 0) continue;
    fillRect(frame, start, BASE - 7, end, BASE, P.slate);
    fillRect(frame, start, BASE - 7, end, BASE - 6, P.grey);
    for (let x = start; x < end - 10; x += 24) fillRect(frame, x, BASE - 3, x + 9, BASE - 2, P.silver);
    if (l.x === prop.waitX && busLag(l, prop)) {
      const driven = busX(l, prop);
      drawBus(frame, at(driven), prop, driven, l.time, true, arrivalLift(l, prop));
    }
  }
  // On the hour every creature bows, each time the cuckoo comes out.
  bowing = onTheHour(facts.clock) && cuckooOut(l.time);
  for (const piece of l.grounds) {
    const left = at(piece.x);
    if (!piece.hidden && left < W && left + piece.w > 0) drawGround(frame, piece, left, l.time, joinedTo(l, piece), clearSides(l, piece), piece.skin === 'column' ? weekSink(l, piece.x + piece.w / 2) : 0);
  }
  LAYERS.forEach((layer, index) => {
    for (const prop of l.props) {
      if (!layer.includes(prop.kind)) continue;
      // A thing is culled by where it is drawn: on a bus, that is not where it is met.
      const x = at(prop.kind === 'thing' ? thingX(l, prop) : prop.x);
      if (x > W + 280 || x < -320 - ('w' in prop ? prop.w : 0)) continue;
      drawProp(frame, l, prop, at, index, hx);
    }
  });
  for (const prop of l.props) {
    if (prop.kind !== 'departure-set') continue;
    const left = at(prop.x);
    if (left < W && left + prop.w > 0) drawDepartureScene(frame, prop, left, l);
  }
  drawCoins(frame, l, at);
  drawPuffs(frame, l, at);
  if (eventNow(l) === 'cub' && !l.hidden) drawCub(frame, l, hx);
  for (const prop of l.props) {
    if (prop.kind !== 'pet-nest' && prop.kind !== 'pet-shelter') continue;
    const position = petPosition(l, prop);
    if (!position) continue;
    const px = at(position.x);
    if (px >= -12 && px <= W + 12) drawPet(frame, px, position.y, prop.encounter, position.pose, l.time, position.settle);
  }
  let actor = frame;
  let changing: Extract<Prop, { kind: 'wardrobe' }> | undefined;
  for (const prop of l.props) {
    if (prop.kind !== 'wardrobe' || Math.abs(prop.x - l.x) > 16) continue;
    const rim = prop.station === 'mimic-chest' ? 19 : prop.station === 'laundromat' ? 8 : 5;
    if (l.pose === 'change') changing = prop;
    const sink = changing && prop.station === 'mimic-chest' ? Math.round(5 * doorProgress(l.holdLeft)) : 0;
    actor = { ...frame, height: BASE - rim - sink };
  }
  drawGearUnder(actor, l, hx);
  drawHero(actor, l, hx, facts.outfit, facts.special);
  drawGearOver(actor, l, hx);
  if (changing) drawClosingDoors(frame, hx, BASE, changing.station, changing.trim, doorProgress(l.holdLeft));
  // She goes into the cannon behind it, and comes out of its mouth.
  for (const prop of l.props) if (prop.kind === 'barrel' && l.x > prop.x - 16 && l.x < prop.x + 9) drawProp(frame, l, prop, at, 0, hx);
  // What she goes into or behind, over her.
  for (const prop of l.props) {
    if (!FRONT_KINDS.includes(prop.kind)) continue;
    const x = at(prop.x);
    if (x < W + 280 && x > -320 - ('w' in prop ? prop.w : 0)) drawObstacleFront(frame, l, prop, at);
  }
  drawBubbles(frame, l, hx);
  drawWeather(frame, l, facts);
  drawTopEvents(frame, l, facts);
  for (const prop of l.props) if (prop.kind === 'dark') drawDark(frame, l, prop, at, l.hidden ? NO_EYE : eye);
  drawHud(frame, l, facts, hud);
}
