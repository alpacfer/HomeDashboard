import { mod, between, rnd } from './draw/maths';
import { TEXT_HEIGHT, wide, words } from './draw/words';
import { boxed, post, thick, puff, lighten } from './draw/shapes';
import { columns, surfaces, paint } from './draw/columns';
import { drawSky, drawFireworks, drawStars, drawSunOrMoon, drawRainbow, drawClouds } from './draw/sky';
import { drawBackdrop } from './draw/backdrop';
import { drawWeather, FOG_BEHIND, drawFog } from './draw/weather';
import { drawHud } from './draw/hud';
import { drawPuffs, drawCoins } from './draw/effects';
import { drawVisitor } from './draw/visitors';
import { PAINT, materialOf } from './draw/paints';
import { drawWater, drawGrounds } from './draw/ground';
import { BUS, drawArrivals } from './draw/bus';
import { BUS_STOP, drawDepartures } from './draw/bus-stop';
import { BOARDING } from './draw/bus-boarding';
import { ROOF, drawBubbles, crossingView, drawDark } from './draw/bus-roof';
import { THINGS, bow } from './draw/things';
import { FORECAST } from './draw/forecast';
import { WEEK, drawWing } from './draw/week';
import { STATIONS, drawPets, atStation } from './draw/stations';
export { TEXT_SCALE, TEXT_HEIGHT, HUD_TEXT_HEIGHT, LIVERY } from './draw/words';
export { windDrift } from './draw/weather';
export { ROOFS } from './draw/ground-skins';
export { crossingView } from './draw/bus-roof';
// Every pixel of the level: the sky and what crosses it, the backdrop each
// section rolled, the ground, the buses with their timetables on their sides
// and whatever is on their roofs, the forecast hours' gates, the week's
// columns, the fox who runs it, and the header and footer. One function,
// drawLevel, paints a 320 x 180 frame from a level and the facts; it is pure,
// so a test can draw any moment and read the pixels back. See docs/LEVEL.md.
//

import {
  BALL_SIZE, COIN, DASH_GHOST, DASH_HEIGHT, DRIVER_HEIGHT, DRIVERS, PASSENGER_HEIGHT, PASSENGERS, DUCK_HEIGHT, HERO, HERO_BALL, HERO_CLIMB, HERO_CART, HERO_CROUCH, HERO_DASH, HERO_DIVE, HERO_DUCK, HERO_HEIGHT, HERO_KONG, HERO_LAUNCH,
  HERO_PAWS, HERO_RUN, HERO_SLIDE, HERO_SURF, HERO_THROUGH, HERO_WAIT, HERO_WIDTH, RUN_STEP, SLIDE_HEIGHT,
  HOLIDAY_HATS, thingSize, thingSprite, UMBRELLA, UMBRELLA_GRIP, WARDROBE, type Coat, type Look, type Piece, type ThingFrame,
} from './art';
import type { SpecialDay } from './calendar';
import { footerCells, WET_KINDS, type LevelFacts, type Outfit, type Sky, type Tone } from './facts';
import {
  AHEAD, BASE, BUS_WIDTH, busLag, busX, CAMERA_X, LIVERY_NONE, COIN_FADE, COLUMN_WIDTH, CYCLE_SECONDS, FOOTER_TOP, GHOST_BUS, GHOST_LOOKS, SLEIGH, WITCH, GRAB, HANG_SECONDS, HUD_HEIGHT, LEVEL_HEIGHT, LEVEL_WIDTH, loopSeconds, PUFF_SECONDS, riddenX, RIDE_AT,
  ROLL_SECONDS, THEMES, thingLift, VAULT_PLANT, thingX, VISITOR_SECONDS, WATER_TOP, type Ground, type Level, type Prop, type Visitor,
  BUS_FRONT_WHEEL, BUS_REAR_WHEEL, DRONE_LOWER, ZIP_MAST, DUCK_CLEAR, HATCH_AT, hatchPop, RACK, BEAM_CARRY, BEAM_TRAVEL, RAMP_LENGTH, rampY, slidOf,
  BOAT_WIDTH, CART_TALL, SNOWBALL_KICK, GLIDE_DROP, GLIDE_UP, PARASOL_TALL, SERPENT_EDGE, weekSink, WEEK_SINK,
  eventNow, onTheHour, cubDistance, truckX, trailY, HABIT_SECONDS, WARDROBE_SECONDS, doorProgress, type Gear, type Habit,
} from './world';
import { drawPet, drawPetNest, drawPetShelter } from './pets';
import { petPosition } from './world';
import { drawDepartureSet } from './departure-scenes';
import { drawClosingDoors, drawWardrobeStation } from './wardrobe';
import { cuckooOut, drawBackEvents, drawSkyEvents, drawTopEvents } from './events';
import { drawObstacle, drawObstacleFront, FRONT_KINDS, materialOf, OBSTACLE_KINDS, PAINT } from './obstacles';
import { drawLine, drawSprite, drawText, fillEllipse, fillRect, FONT_TEXT, setPixel, textWidth, type Frame, type Rgb, type Sprite } from '@/lib/shared/pixel';
import { BUS_ICON, conditionIcon, ICONS, PALETTE } from '@/lib/shared/tv-art';
import type { Light } from '@/lib/shared/light';

const P = PALETTE;
const W = LEVEL_WIDTH;







// A backdrop does not change where the ground does. Every layer of it is a

















// ---------- the things that carry the information ----------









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









const STAGED: any = { ... BUS, ... BUS_STOP, ... BOARDING, ... ROOF, ... THINGS, ... FORECAST, ... WEEK, ... STATIONS };
function drawProp(frame: Frame, l: Level, prop: Prop, at: (x: number) => number, layer: number, hx: number) {
  const x = at(prop.x), time = l.time;
  const staged = STAGED[prop.kind];
  if (staged) { staged[['street', 'ride', 'over'][layer]]?.(frame, l, x, prop, at, hx); return; }
  switch (prop.kind) {
    case 'thing': {
      break;
    }
    case 'beam': drawBeam(frame, x, prop, time); break;
    case 'tunnel': drawTunnel(frame, x, prop, time); break;
    case 'stop': {
      break;
    }
    case 'bus': {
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
  drawArrivals(frame, l, at);
  // On the hour every creature bows, each time the cuckoo comes out.
  bow(onTheHour(facts.clock) && cuckooOut(l.time));
  drawGrounds(frame, l, at);
  LAYERS.forEach((layer, index) => {
    for (const prop of l.props) {
      if (!layer.includes(prop.kind)) continue;
      // A thing is culled by where it is drawn: on a bus, that is not where it is met.
      const x = at(prop.kind === 'thing' ? thingX(l, prop) : prop.x);
      if (x > W + 280 || x < -320 - ('w' in prop ? prop.w : 0)) continue;
      drawProp(frame, l, prop, at, index, hx);
    }
  });
  drawDepartures(frame, l, at);
  drawCoins(frame, l, at);
  drawPuffs(frame, l, at);
  if (eventNow(l) === 'cub' && !l.hidden) drawCub(frame, l, hx);
  drawPets(frame, l, at);
  const { actor, changing } = atStation(frame, l);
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
    if (x < W + 280 && x > -320 - ('w' in prop ? prop.w : 0)) if (STAGED[prop.kind]) STAGED[prop.kind].front?.(frame, l, x, prop, at, hx); else drawObstacleFront(frame, l, prop, at);
  }
  drawBubbles(frame, l, hx);
  drawWeather(frame, l, facts);
  drawTopEvents(frame, l, facts);
  for (const prop of l.props) if (prop.kind === 'dark') drawDark(frame, l, prop, at, l.hidden ? NO_EYE : eye);
  drawHud(frame, l, facts, hud);
}
