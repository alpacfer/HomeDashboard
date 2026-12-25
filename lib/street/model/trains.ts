// The railway of Vangede in a frame: the cars of its trains, the people at the station, and
// what else moves there: the doors of the lift, the signals and the minutes on the screen.
// Who and where all of them are is lib/street/trains.ts. The parts are in ./trains/:
//
//   shape.ts    the measures and the paint of a car
//   body.ts     its sides, near and far, its doors and what is on its roof
//   nose.ts     the front and the back of the train
//   inside.ts   the seats, and who sits there
//   light.ts    the same in a tunnel, and under the lamps of the platform
//
// None of it takes part in the physics, so an actor here has no `kind`. The renderer adds
// the height of the land to every actor, and the land knows nothing of the cutting. What
// is down here therefore gives its height over the sea less that of the land: `sink` does
// that, and nothing else in here should.
import type { Instance, Mesh, Model } from '@/lib/street/render';
import { land } from '@/lib/street/land';
import { edgeAt, GATE, halfAt, LIFT, PLATFORM, railAt, spotAt, TUNNEL, type Spot } from '@/lib/street/town/rail';
import { carAt, carOn, destination, type Railway, type Rider, type Train } from '@/lib/street/trains';
import { CAGE, deckAt, screenAt } from '@/lib/street/trains/places';
import { shown } from '@/lib/street/trains/run';
import { isChild, isSenior, POSE } from '@/lib/street/who';
import type { Actor } from './actor';
import { letters, PI } from './materials';
import { Parts } from './parts';
import { walker } from './people';
import { model } from './shapes';
import { SCREEN, signalAt } from './town/platform';
import { wireAt } from './town/railway';
import { body, leaf, pantograph, warning } from './trains/body';
import { inside } from './trains/inside';
import { under, type Light } from './trains/light';
import { headsign } from './trains/nose';
import { DOORS, FLOOR, type Detail, type End } from './trains/shape';

// Each made when the first train is seen from so near.
const made = new Map<string, Mesh>();
const once = (key: string, draw: (m: Model) => void) => {
  let mesh = made.get(key);
  if (!mesh) made.set(key, (mesh = model(draw)));
  return mesh;
};
const FILLS = 6;
const details: readonly Detail[] = ['close', 'near', 'far'];
// By number, so that no name is put together for a frame.
const bodies: (Mesh | undefined)[] = [], insides: (Mesh | undefined)[] = [], signs: (Mesh | undefined)[] = [], sides: (Mesh | undefined)[] = [], leaves: (Mesh | undefined)[] = [], reaches: (Mesh | undefined)[] = [];
export const bodyOf = (end: End, detail: Detail, night: boolean) => {
  const i = (details.indexOf(detail) * 3 + end + 1) * 2 + (night ? 1 : 0);
  return (bodies[i] ??= model((m) => body(m, end, detail, night)));
};
export const insideOf = (end: End, fill: number) => (insides[(end + 1) * FILLS + (fill % FILLS)] ??= model((m) => inside(m, end, fill % FILLS)));
const wayOf = (way: number) => (way > 0 ? destination[1] : destination[-1]);
const signOf = (end: End, way: number) => (signs[(end + 1) * 2 + (way > 0 ? 1 : 0)] ??= model((m) => headsign(m, end, letters, 'B ' + wayOf(way))));
const sideOf = (way: number) => (sides[way > 0 ? 1 : 0] ??= model((m) => {
  const text = 'B ' + wayOf(way), wide = 0.1 * text.length;
  for (const hand of [-1, 1]) {
    const p = m.at(0, 0, hand * 1.72, hand > 0 ? 0 : PI);
    p.wall(-wide / 2 - 0.1, 2.98, 0, wide + 0.2, 0.25, 0x101216);
    p.wall(-wide / 2, 3.01, 0.012, wide, 0.19, 0x1ffb440, letters(text), true);
  }
}));
const leafOf = (hand: number, night: boolean) => (leaves[(hand > 0 ? 2 : 0) + (night ? 1 : 0)] ??= model((m) => leaf(m, hand, night)));
const REACHES = 5;
const reachOf = (high: number) => {
  const i = Math.max(0, Math.min(REACHES, Math.round((high - 4.8) / 0.05)));
  return (reaches[i] ??= model((m) => pantograph(m, 4.8 + i * 0.05)));
};
const blink = () => once('warning', warning);

// From so near one sees the inside through the windows, and a little further off if the doors
// are open. Beyond that they are panes.
const CLOSE = 17, OPEN = 24;
const spot: Spot = { x: 0, y: 0, z: 0, angle: 0 };
// The light a place by the tracks is in.
export function lightAt(d: number, night: boolean): Light {
  const under = (d > TUNNEL.from && d < TUNNEL.to) || d > GATE.from;
  if (!night) {
    if (!under) return 'plain';
    return d < TUNNEL.from + 9 || (d > TUNNEL.to - 9 && d < TUNNEL.to) ? 'dusk' : 'dark';
  }
  if (under) return d > GATE.from ? 'plain' : 'glow';
  return d > PLATFORM.from - 4 && d < TUNNEL.from ? 'lit' : d > PLATFORM.from - 16 && d < TUNNEL.from ? 'glow' : 'plain';
}

// A car of a train for one frame. There is one for each, used again for the next train, and
// `assemble` is asked for its parts by the renderer once it is known to be in view.
class Carriage {
  private readonly parts = new Parts();
  private body!: Mesh;
  private x = 0;
  private y = 0;
  private z = 0;
  private angle = 0;
  private high = 0;
  private climb = 0;
  private end: End = 0;
  private way = 1;
  private car = 0;
  private fill = 0;
  private opening = 0;
  private flash = false;
  private night = false;
  private railway!: Railway;
  private light: Light = 'plain';
  private wire = 5;
  readonly key: string;

  constructor(name: string, car: number) {
    this.key = 'train:' + name + ':' + car;
  }

  place(a: Actor, railway: Railway, train: Train, car: number, night: boolean, seconds: number) {
    this.railway = railway;
    this.climb = carOn(train, car, spot);
    this.high = spot.y;
    const d = carAt(train, car);
    this.x = a.x = spot.x;
    this.z = a.z = spot.z;
    this.angle = a.angle = spot.angle;
    this.y = a.y = sink(spot.x, spot.y, spot.z);
    this.end = car === 0 ? 1 : car === train.cars - 1 ? -1 : 0;
    this.way = train.way;
    this.car = car;
    this.fill = train.id + car * 5;
    this.opening = train.opening;
    this.flash = train.closing && train.opening > 0 && Math.floor(seconds * 4) % 2 === 0;
    this.night = night;
    this.light = lightAt(d, night);
    this.wire = wireAt(d);
    a.key = this.key;
    a.id = car === 0 ? (train.way > 0 ? 'train-farum' : 'train-city') : undefined;
    a.assemble = this.assemble;
    a.mesh = this.body = bodyOf(this.end, 'far', night);
  }

  private add(mesh: Mesh) {
    const part = this.parts.add(mesh);
    part.x = this.x;
    part.y = this.y;
    part.z = this.z;
    part.angle = this.angle;
    part.pitch = this.climb;
    return part;
  }
  readonly assemble = (_: unknown, near: boolean): Instance[] => {
    const { parts, end, night, light, opening, car } = this, { eyeX, eyeZ } = this.railway;
    parts.clear();
    if (!near) {
      this.add(under(this.body, light));
      return parts.close();
    }
    // Asked for only now, since the camera is chosen after everybody has been placed.
    const close = (eyeX - this.x) ** 2 + (eyeZ - this.z) ** 2 < (opening ? OPEN * OPEN : CLOSE * CLOSE);
    this.add(under(bodyOf(end, close ? 'close' : 'near', night), light));
    if (close) this.add(insideOf(end, this.fill));
    if (end) this.add(signOf(end, this.way));
    if (!end && car % 2) this.add(sideOf(this.way));
    const c = Math.cos(this.angle), s = Math.sin(this.angle);
    for (let hand = -1; hand < 2; hand += 2) {
      const part = this.add(under(leafOf(hand, night), light)), by = hand * opening * (DOORS - 0.06);
      part.x += c * by;
      part.z += s * by;
      part.y = sink(part.x, this.high + this.climb * by, part.z);
    }
    if (this.flash) this.add(blink());
    if (car === 2) this.add(reachOf(this.wire));
    return parts.close();
  };
}
const carriages = { 1: [] as Carriage[], [-1]: [] as Carriage[] };
const carriageOf = (way: Train['way'], car: number) => (carriages[way][car] ??= new Carriage(way > 0 ? 'farum' : 'city', car));

// How high something is for the renderer, which counts from the land: see above.
const sink = (x: number, y: number, z: number) => y - land(x, z);

// Whoever hands out actors: the cast of the frame, or a list that is on its way to be drawn.
export type Stage = { place(): Actor };

// The railway in a frame: its trains, and the station if anybody looks at it.
export function trains(stage: Stage, railway: Railway, seconds: number, night: boolean) {
  for (const train of railway.trains) for (let car = 0; car < train.cars; car++) {
    if (shown(carAt(train, car))) carriageOf(train.way, car).place(stage.place(), railway, train, car, night, seconds);
  }
  if (railway.awake) station(stage, railway, night);
}
// Who and what is at the station: also for a frame whose camera has only just come there.
export function station(stage: Stage, railway: Railway, night: boolean) {
  const { riders, lift } = railway.station;
  for (let i = 0; i < riders.length; i++) person(stage, riders[i], night);
  doors(stage, lift.opening, night);
  signals(stage, railway);
  screen(stage, railway);
}

// Somebody on the platform, on the stairs or in a train.
const names = Array.from({ length: 256 }, (_, i) => 'traveller:' + i);
function person(stage: Stage, p: Rider, night: boolean) {
  const a = stage.place(), riding = p.zone === 'train' || (p.zone === 'door' && edgeAt(p.d) + 0.1 < Math.abs(p.off));
  spotAt(p.d, p.off, spot);
  // Over the sea: the floor of the train, a step up from the platform.
  const y = riding ? railAt(p.d) + FLOOR : p.zone === 'cage' ? deckAt(LIFT.d - 1, LIFT.off) : deckAt(p.d, p.off);
  a.x = spot.x;
  a.z = spot.z;
  a.y = sink(spot.x, y, spot.z);
  a.angle = spot.angle + p.angle;
  // They walk by the metres they have come, so that no foot slides.
  const step = p.sits === 2 ? POSE.sit : p.sits ? POSE.stand : p.speed > 0.12
    ? Math.floor(p.walked * (isChild(p.who) ? 7.2 : isSenior(p.who) ? 8 : 5.6)) & 7 : p.pose;
  a.mesh = under(walker(p.who, step), night ? 'lit' : 'plain');
  a.look = p.who;
  a.step = step;
  a.key = names[p.id & 255];
}

// The two halves of the doors of the lift.
const panel = (hand: number) => once('lift' + hand, (m) => {
  m.wall(hand < 0 ? -LIFT.half : 0, 0, 0, LIFT.half, CAGE.high, 0xb7bcc0);
  m.wall(hand < 0 ? -0.04 : 0, 0, 0.01, 0.04, CAGE.high, 0x5b6067);
});
const halves = [-1, 1] as const;
function doors(stage: Stage, opening: number, night: boolean) {
  for (const hand of halves) {
    const a = stage.place(), d = LIFT.d + 0.05;
    // They look back along the platform, and slide into the wall.
    spotAt(d, LIFT.off - hand * opening * (LIFT.half - 0.04), spot);
    a.mesh = under(hand < 0 ? panel(-1) : panel(1), night ? 'lit' : 'plain');
    a.x = spot.x;
    a.z = spot.z;
    a.y = sink(spot.x, deckAt(LIFT.d - 1, LIFT.off), spot.z);
    a.angle = spot.angle + PI / 2;
  }
}

// Red, until the train at the platform is about to shut its doors, and then green for it until
// its front has gone past.
const lampOf = (green: boolean) => once('signal' + green, (m) => {
  const y = green ? 3.72 : 3.32;
  m.face(Array.from({ length: 6 }, (_, i) => [0.13, y + 0.13 * Math.sin((i * PI) / 3), 0.13 * Math.cos((i * PI) / 3)]), green ? 0x13ce08a : 0x1ff3b2c);
});
function signals(stage: Stage, { trains }: Railway) {
  for (const { d, side } of signalAt) {
    let green = false;
    for (const { way, doing, since, d: at } of trains) if (way === side && way * (d - at) > 0) green ||= doing === 'leaving' || (doing === 'standing' && since > 9);
    const a = stage.place();
    spotAt(d, side * (halfAt(d) + 2.45), spot);
    a.mesh = green ? lampOf(true) : lampOf(false);
    a.x = spot.x;
    a.z = spot.z;
    a.y = sink(spot.x, spot.y - 0.2, spot.z);
    // The driver who is to see it comes from the platform.
    a.angle = spot.angle + (side > 0 ? PI : 0);
  }
}

// The minutes on the screen, in its two rows, on either face of it.
const minutes: (Mesh | undefined)[] = [];
const minutesOf = (row: number, count: number) => (minutes[row * 32 + count] ??= model((m) => {
  const text = count > 30 ? '--' : count ? count + ' MIN' : 'NU', wide = 0.115 * text.length;
  for (const turned of [0, PI]) {
    const p = m.at(0, SCREEN.up, 0, PI / 2 + turned);
    p.wall(SCREEN.wide / 2 - 0.15 - wide, SCREEN.rows[row], SCREEN.deep / 2 + 0.02, wide, 0.24, 0x1ffb440, letters(text), true);
  }
}));
function screen(stage: Stage, railway: Railway) {
  for (let row = 0; row < 2; row++) {
    const way = row ? -1 : 1;
    let here = false;
    for (const train of railway.trains) here ||= train.way === way && train.doing !== 'leaving' && Math.abs(train.d - screenAt) < 160;
    const a = stage.place();
    spotAt(screenAt, 0, spot);
    a.mesh = minutesOf(row, here ? 0 : Math.min(31, Math.max(1, Math.ceil(railway.due(way) / 60) || 31)));
    a.x = spot.x;
    a.z = spot.z;
    a.y = sink(spot.x, deckAt(screenAt, 0), spot.z);
    a.angle = spot.angle;
  }
}

