import { mod, between, rnd } from './draw/maths';
import { boxed, post, thick } from './draw/shapes';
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
import { WEEK } from './draw/week';
import { STATIONS, drawPets, atStation } from './draw/stations';
import { eye, NO_EYE } from './draw/hero-stance';
import { GEAR_FOUND, drawGearUnder, drawGearOver } from './draw/hero-gear';
import { drawHero, drawCub } from './draw/hero';
export { TEXT_SCALE, TEXT_HEIGHT, HUD_TEXT_HEIGHT, LIVERY } from './draw/words';
export { windDrift } from './draw/weather';
export { ROOFS } from './draw/ground-skins';
export { crossingView } from './draw/bus-roof';
export { wornBy, drawCoat, upright } from './draw/hero-dress';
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









const STAGED: any = { ... BUS, ... BUS_STOP, ... BOARDING, ... ROOF, ... THINGS, ... FORECAST, ... WEEK, ... STATIONS, ... GEAR_FOUND };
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
