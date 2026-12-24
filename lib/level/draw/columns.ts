// What each column of the screen is under: whose light, how much rain, snow and
// fog, and which backdrop. Worked out once a frame by columns(), and read by
// everything drawn a column or a pixel at a time. The state of the frame is all
// here, and nothing outside writes to it.

import { mod, smooth } from './maths';
import type { At } from './painter';
import { WET_KINDS, type LevelFacts } from '@/lib/level/facts';
import { AHEAD, BASE, BUS_WIDTH, busX, HUD_HEIGHT, LEVEL_WIDTH as W, WATER_TOP, type Level } from '@/lib/level/world';
import type { Light } from '@/lib/shared/light';
import { fillRect, setPixel, type Frame, type Rgb } from '@/lib/shared/pixel';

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
export const PAD = 48;
const SPAN = W + 2 * PAD;
const SKY_FADE = 32, WEATHER_FADE = 30;
export const LIGHT_ORDER: readonly Light[] = ['day', 'dawn', 'dusk', 'night'];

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
export const cols: Columns = {
  light: new Uint8Array(SPAN), lightLeft: new Uint8Array(SPAN), lightRight: new Uint8Array(SPAN), lightShare: new Float32Array(SPAN), lightEdge: new Int16Array(SPAN),
  split: new Uint8Array(W), whole: new Uint8Array(W), stretch: new Int16Array(3 * 64), stretches: 0,
  wet: new Float32Array(SPAN), snow: new Float32Array(SPAN), fog: new Float32Array(SPAN),
  sun: new Float32Array(SPAN), moon: new Float32Array(SPAN),
  surface: new Int16Array(W),
};
const raw = { wet: new Uint8Array(SPAN), snow: new Uint8Array(SPAN), fog: new Uint8Array(SPAN), left: new Uint8Array(SPAN), right: new Uint8Array(SPAN), share: new Float32Array(SPAN), edge: new Int16Array(SPAN) };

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
export const cellOf = (x: number) => {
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

export function columns(l: Level, facts: LevelFacts, light: Light, at: At) {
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

// Where rain lands in each column: the highest ground drawn there, the roof
// of a bus, or the water.
export function surfaces(l: Level, at: At) {
  cols.surface.fill(WATER_TOP);
  const land = (left: number, width: number, top: number) => {
    for (let x = Math.max(0, left); x < Math.min(W, left + width); x++) if (top < cols.surface[x]) cols.surface[x] = top;
  };
  for (const piece of l.grounds) if (!piece.hidden) land(at(piece.x), piece.w, Math.round(piece.top + piece.fall));
  for (const prop of l.props) if (prop.kind === 'bus') land(at(busX(l, prop)), BUS_WIDTH, BASE - prop.height);
}

// The light of one pixel: across an edge, by its diamond.
export const lightAt = (x: number, y: number): Light => {
  const i = cellOf(x);
  return LIGHT_ORDER[tone(x, y) < cols.lightShare[i] ? cols.lightRight[i] : cols.lightLeft[i]];
};
// The column's own light: at an edge, whichever side has more of it.
export const columnLight = (x: number): Light => {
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
export function sceneAt(x: number, pace: number, half: number) {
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
export const sceneShare = (theme: number, x: number, pace: number, half: number) => {
  const here = sceneAt(x, pace, half);
  return (here.left === theme ? 1 - here.share : 0) + (here.right === theme ? here.share : 0);
};

// A run of one column in a colour that depends on the light, taken pixel by
// pixel where two lights meet.
export function paint(frame: Frame, x: number, y0: number, y1: number, colourOf: (light: Light) => Rgb) {
  if (!cols.split[x]) {
    fillRect(frame, x, y0, x + 1, y1, colourOf(LIGHT_ORDER[cols.whole[x]]));
    return;
  }
  for (let y = Math.max(HUD_HEIGHT, y0); y < y1; y++) setPixel(frame, x, y, colourOf(lightAt(x, y)));
}
// How a run of a column is coloured under each light: made once, not once a column.
export const tinted = <T extends Record<Light, readonly Rgb[]>>(tones: T, k: number) => (light: Light) => tones[light][k];
