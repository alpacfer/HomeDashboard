// The railway of Vangede in a frame: the cars of its trains, the people at the station, and
// what else moves there: the doors of the lift, the signals and the minutes on the screen.
// Who and where all of them are is lib/street/trains.ts. The parts are in ./trains/:
//
//   shape.ts    the measures and the paint of a car
//   body.ts     its sides, near and far, its doors and what is on its roof
//   nose.ts     the front and the back of the train
//   cabin.ts    the inside, for a camera in there and for whoever looks in, with its own parts
//   places.ts   the measures of that, and good places for a camera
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
import { cabin, screens } from './trains/cabin';
import { cabinLeaf } from './trains/cabin-doors';
import { crowd, FILLS, sitters } from './trains/cabin-seats';
import { under, type Light } from './trains/light';
import { headsign } from './trains/nose';
import { JOIN, within, type Place } from './trains/places';
import { DOORS, FLOOR, type Detail, type End } from './trains/shape';

export { DOOR, EYES, PLACES, ROOM, type Place, type PlaceName } from './trains/places';

// Each made when the first train is seen from so near.
const made = new Map<string, Mesh>();
const once = (key: string, draw: (m: Model) => void) => {
  let mesh = made.get(key);
  if (!mesh) made.set(key, (mesh = model(draw)));
  return mesh;
};
const details: readonly Detail[] = ['close', 'near', 'far'];
// By number, so that no name is put together for a frame.
const bodies: (Mesh | undefined)[] = [], insides: (Mesh | undefined)[] = [], crowds: (Mesh | undefined)[] = [], nexts: (Mesh | undefined)[] = [], signs: (Mesh | undefined)[] = [], sides: (Mesh | undefined)[] = [], leaves: (Mesh | undefined)[] = [], cabinLeaves: (Mesh | undefined)[] = [], reaches: (Mesh | undefined)[] = [];
export const bodyOf = (end: End, detail: Detail, night: boolean) => {
  const i = (details.indexOf(detail) * 3 + end + 1) * 2 + (night ? 1 : 0);
  return (bodies[i] ??= model((m) => body(m, end, detail, night)));
};
// The inside of a car, the same by day and by night: its lamps are always on. `full` is for a
// camera in it, and the other for the rest of that train and for whoever looks in from outside.
export const cabinOf = (end: End, full: boolean) => (insides[(end + 1) * 2 + (full ? 1 : 0)] ??= model((m) => cabin(m, end, full)));
export const crowdOf = (end: End, fill: number) => (crowds[(end + 1) * FILLS + (fill % FILLS)] ??= model((m) => crowd(m, end, fill % FILLS)));
const seated: ReturnType<typeof sitters>[] = [];
export const sittersOf = (end: End, fill: number) => (seated[(end + 1) * FILLS + (fill % FILLS)] ??= sitters(end, fill % FILLS));
// The leaf of a door to the platform as one sees it from in there.
const cabinLeafOf = (half: number, full: boolean) => (cabinLeaves[(half > 0 ? 2 : 0) + (full ? 1 : 0)] ??= model((m) => cabinLeaf(m, -1, half, full)));
// What the screens in there say, before Vangede and after it.
const nextOf = (end: End, way: number, doing: Train['doing']) => (nexts[(end + 1) * 4 + (doing === 'coming' ? 0 : doing === 'standing' ? 1 : way > 0 ? 2 : 3)] ??= model((m) =>
  screens(m, end, doing === 'standing' ? 'LINJE B' : 'NÆSTE STATION', doing !== 'leaving' ? 'VANGEDE' : way > 0 ? 'KILDEBAKKE' : 'DYSSEGÅRD')));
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
// Whoever is in a train sees the cars that are so near with all that is in them, and the
// others in few faces. Somebody so near to an open door is about to get in, and already sees
// it as it is in there.
const FULL = 7.6, STEP = 5.4;
// From so near, whoever sits there is as they would be on a bench outside.
const FACES = 5;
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

// The railway, and how high over the sea the camera is that looks at it. Until somebody says
// so it is above every train, and in none.
export type Seen = Railway & { eyeY?: number };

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
  private doing: Train['doing'] = 'coming';
  private cars = 0;
  private at = NaN;
  private railway!: Seen;
  private light: Light = 'plain';
  private wire = 5;
  readonly key: string;

  constructor(name: string, car: number) {
    this.key = 'train:' + name + ':' + car;
  }

  place(a: Actor, railway: Seen, train: Train, car: number, night: boolean, seconds: number) {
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
    this.cars = train.cars;
    this.at = seconds;
    this.doing = train.doing;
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
  // One half of the door to the platform, as far open as it is.
  private slide(mesh: Mesh, hand: number) {
    const part = this.add(mesh), by = hand * this.opening * (DOORS - 0.06);
    part.x += Math.cos(this.angle) * by;
    part.z += Math.sin(this.angle) * by;
    part.y = sink(part.x, this.high + this.climb * by, part.z);
  }
  // Whether the camera is in this car. `within` is where that ends.
  private holds() {
    const { eyeX, eyeY = Infinity, eyeZ } = this.railway, c = Math.cos(this.angle), s = Math.sin(this.angle), x = eyeX - this.x, z = eyeZ - this.z;
    const ahead = c * x + s * z;
    return Math.abs(ahead) < JOIN && within(ahead, eyeY - this.high - this.climb * ahead, c * z - s * x, this.end);
  }
  // Or in another one of this train, of those that are in this frame.
  private aboard() {
    const all = carriages[this.way as Train['way']];
    for (let i = 0; i < this.cars; i++) if (all[i]?.at === this.at && all[i].holds()) return true;
    return false;
  }
  // What is in the car, and who. Up close everybody is somebody.
  private furnish(full: boolean, light: Light) {
    const { end, fill } = this;
    this.add(under(cabinOf(end, full), light));
    if (!full) {
      this.add(under(crowdOf(end, fill), light));
      return;
    }
    this.add(under(nextOf(end, this.way, this.doing), light));
    const { eyeX, eyeZ } = this.railway, c = Math.cos(this.angle), s = Math.sin(this.angle);
    for (const { x, z, turn, who } of sittersOf(end, fill)) {
      const near = walker(who, POSE.sit), part = this.add(near);
      part.x += c * x - s * z;
      part.z += s * x + c * z;
      part.angle += turn;
      part.y = sink(part.x, this.high + FLOOR + this.climb * x, part.z);
      part.mesh = under((part.x - eyeX) ** 2 + (part.z - eyeZ) ** 2 < FACES * FACES ? near : near.distant!, light === 'indoors' ? light : 'cabin');
      part.pitch = 0;
    }
  }
  readonly assemble = (_: unknown, near: boolean): Instance[] => {
    const { parts, end, night, light, opening, car } = this, { eyeX, eyeZ } = this.railway;
    parts.clear();
    const away = (eyeX - this.x) ** 2 + (eyeZ - this.z) ** 2;
    if (this.aboard()) {
      this.furnish(away < FULL * FULL, 'indoors');
      for (let half = -1; half < 2; half += 2) this.slide(under(cabinLeafOf(half, away < FULL * FULL), 'indoors'), half);
      return parts.close();
    }
    if (!near) {
      this.add(under(this.body, light));
      return parts.close();
    }
    // Asked for only now, since the camera is chosen after everybody has been placed.
    const close = away < (opening ? OPEN * OPEN : CLOSE * CLOSE);
    this.add(under(bodyOf(end, close ? 'close' : 'near', night), light));
    if (close) this.furnish(opening > 0 && away < STEP * STEP, 'plain');
    if (end) this.add(signOf(end, this.way));
    if (!end && car % 2) this.add(sideOf(this.way));
    for (let hand = -1; hand < 2; hand += 2) this.slide(under(leafOf(hand, night), light), hand);
    if (this.flash) this.add(blink());
    if (car === 2) this.add(reachOf(this.wire));
    return parts.close();
  };
}
const carriages = { 1: [] as Carriage[], [-1]: [] as Carriage[] };
const carriageOf = (way: Train['way'], car: number) => (carriages[way][car] ??= new Carriage(way > 0 ? 'farum' : 'city', car));

// How high something is for the renderer, which counts from the land: see above.
const sink = (x: number, y: number, z: number) => y - land(x, z);

// Where in the world a place in a car is: that of the eyes over the sea, and a point a few
// metres on that they look at. For a camera that rides along: `carOn` is asked anew each time.
export type Ride = { x: number; y: number; z: number; atX: number; atY: number; atZ: number };
const seat: Spot = { x: 0, y: 0, z: 0, angle: 0 };
export function ride(train: Train, car: number, place: Place, out: Ride, turn = place.turn, pitch = place.pitch) {
  const climb = carOn(train, car, seat), c = Math.cos(seat.angle), s = Math.sin(seat.angle), far = 4, way = seat.angle + turn;
  out.x = seat.x + c * place.x - s * place.z;
  out.z = seat.z + s * place.x + c * place.z;
  out.y = seat.y + place.y + climb * place.x;
  out.atX = out.x + far * Math.cos(way);
  out.atZ = out.z + far * Math.sin(way);
  out.atY = out.y + far * (climb * Math.cos(turn) - Math.tan(pitch));
  return out;
}

// Whoever hands out actors: the cast of the frame, or a list that is on its way to be drawn.
export type Stage = { place(): Actor };

// The railway in a frame: its trains, and the station if anybody looks at it.
export function trains(stage: Stage, railway: Seen, seconds: number, night: boolean) {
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

