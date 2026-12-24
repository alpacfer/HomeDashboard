import { columns, surfaces } from './draw/columns';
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
import { UNDER } from './draw/obstacles-under';
import { THROUGH } from './draw/obstacles-through';
import { THROWN } from './draw/obstacles-thrown';
import { RIDDEN } from './draw/obstacles-ridden';
import { WATER } from './draw/obstacles-water';
import { CRANES } from './draw/obstacles-cranes';
import { HAZARDS } from './draw/obstacles-hazards';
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





















const STAGED: any = { ... BUS, ... BUS_STOP, ... BOARDING, ... ROOF, ... THINGS, ... FORECAST, ... WEEK, ... STATIONS, ... GEAR_FOUND, ... UNDER, ... THROUGH, ... THROWN, ... RIDDEN, ... WATER, ... CRANES, ... HAZARDS };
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
    case 'gate': drawGate(frame, x, prop); break;
    case 'lamp': drawLamp(frame, x, prop.y, time, prop.x); break;
    case 'puddle':
      break;
    case 'day': drawDay(frame, l, x, prop); break;
    case 'barrel': drawCannon(frame, l, x, prop); break;
    case 'spikes': drawSpikes(frame, x, prop, time); break;
    case 'gantry': drawGantry(frame, x, prop, time); break;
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
