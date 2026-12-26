// The S-train at Vangede: line B, both ways, by its own timetable, and everybody at the
// station. This is the way in, and the parts are in ./trains/:
//
//   timetable.ts   when a train calls, and how early or late it is
//   run.ts         one train: how it goes, brakes and starts, its doors, its axles
//   places.ts      what stands where on the platform, the stairs and the hall
//   riders.ts      who comes, and how many at which hour
//   minds.ts       what they decide: where to wait, which door, whether to run
//   walk.ts        how they get about, round things and each other
//   lift.ts        the lift
//   station.ts     all of them, a frame at a time
//
// The trains always run, for they are a few numbers. The people are only there while a
// camera is near enough to see them: `look` says where it is. When one comes, the platform
// has those on it who would have come since the last train. How it all looks is
// lib/street/model/trains.ts, and docs/RAILWAY.md has the whole of it.
import { spotAt } from './town/rail';
import { arriving, createTrain, gone, run, settle, type Train } from './trains/run';
import type { Scene } from './trains/minds';
import { Station } from './trains/station';
import { dayAndMinute, nextCalls, ways, type Call, type Way } from './trains/timetable';

export { stationDoor } from './town/rail';
export { carAt, CAR, carOn, lengthOf, type Train } from './trains/run';
export type { Rider } from './trains/riders';
export { destination, type Way } from './trains/timetable';

// From so near the platform it has people on it, and until so far away it keeps them. The
// haze is complete a little further off.
const NEAR = 225, FAR = 260;
const stand = spotAt(930, 0);
const from = (x: number, z: number) => {
  // To the nearest place of the platform, which is a line of 170 metres.
  const c = Math.cos(stand.angle), s = Math.sin(stand.angle), along = Math.max(-90, Math.min(90, (x - stand.x) * c + (z - stand.z) * s));
  return Math.hypot(x - stand.x - along * c, z - stand.z - along * s);
};

export class Railway {
  // The trains in the picture, one each way at most, and who is at the station.
  readonly trains: Train[] = [];
  readonly station: Station;
  // Whether anybody looks, and from where.
  awake = false;
  eyeX = 0;
  eyeZ = 0;
  // Over the sea. Nobody knows, and nobody is in a train.
  eyeY = Infinity;
  // Whether it rains.
  wet = false;

  private time = NaN;
  private clock = NaN;
  private day = 0;
  private minute = 0;
  private asked = NaN;
  private readonly calls: Record<Way, Call[]> = { 1: [], [-1]: [] };
  // The last train each way that has come in, so that none comes twice.
  private readonly last: Record<Way, number> = { 1: 0, [-1]: 0 };
  private readonly left: Record<Way, number> = { 1: 0, [-1]: 0 };
  private state: number;
  private readonly random = () => {
    this.state = (Math.imul(this.state, 1664525) + 1013904223) >>> 0;
    return this.state / 4294967296;
  };
  private readonly scene: Scene;

  constructor(seed = 0) {
    this.state = (seed * 7919 + 77) >>> 0;
    this.station = new Station(this.random);
    this.scene = { riders: this.station.riders, trains: this.trains, due: (way) => this.due(way), wet: false, random: this.random };
  }

  // Seconds until the next train one way stands at the platform, by the screen.
  due(way: Way) {
    const call = this.calls[way][0];
    return call ? Math.max(0, (call.at - this.clock) / 1000) : Infinity;
  }
  // The minutes on the screen: until the one after, once a train is here.
  minutes(way: Way) {
    return Math.floor(this.due(way) / 60);
  }

  // Where the camera of the picture on screen is, and where that of the next one will be, if
  // it is known: people come for the one and stay until neither can see them. Whether that has
  // filled the station: then who draws this same frame has to place it once more, or everybody
  // would turn up a frame late.
  look(x: number, z: number, nextX = x, nextZ = z, y = Infinity) {
    this.eyeX = x;
    this.eyeZ = z;
    this.eyeY = y;
    const away = Math.min(from(x, z), from(nextX, nextZ));
    if (this.awake) {
      if (away > FAR) {
        this.awake = false;
        this.station.clear();
      }
      return false;
    }
    if (away > NEAR || Number.isNaN(this.clock)) return false;
    this.awake = true;
    this.scene.wet = this.wet;
    const { station, minute, day, scene } = this;
    station.populate(minute, day, (way) => (this.clock - this.left[way]) / 1000, scene);
    for (const train of this.trains) if (train.doing === 'coming' || (train.doing === 'standing' && train.since < 2)) station.fill(train, minute, day);
    return true;
  }

  // On to `seconds`, at the time `now`, in ms since 1970.
  step(seconds: number, now: number, wet = false) {
    const dt = seconds - this.time;
    this.clock = now;
    this.wet = this.scene.wet = wet;
    const minute = Math.floor(now / 60_000);
    if (minute !== this.asked) {
      this.asked = minute;
      ({ day: this.day, minute: this.minute } = dayAndMinute(now));
      for (const way of ways) nextCalls(way, now, 2, this.calls[way]);
    } else for (const way of ways) if (this.calls[way].length && this.calls[way][0].at < now) nextCalls(way, now, 2, this.calls[way]);
    // After a gap, or at the first moment, whatever is under way is worked out from the start.
    if (!(dt >= 0 && dt < 5)) this.begin(now);
    else {
      this.time = seconds;
      this.enter(now);
      for (const train of this.trains) run(train, dt, this.awake ? this.station.waitFor(train) : ALONE);
      if (this.awake) this.station.step(Math.min(dt, 0.2), this.minute, this.day, this.scene);
      this.drop(now);
    }
    this.time = seconds;
    for (let i = 0; i < this.trains.length; i++) settle(this.trains[i]);
  }

  private begin(now: number) {
    this.trains.length = 0;
    this.station.clear();
    this.awake = false;
    for (const way of ways) {
      const [call] = nextCalls(way, now - 110_000, 1), start = call ? call.at - arriving(way, call.cars) * 1000 : Infinity;
      this.left[way] = Math.max(now - 300_000, (this.calls[way][0]?.at ?? now) - 1_200_000);
      this.last[way] = 0;
      if (now < start) continue;
      const train = createTrain(call);
      run(train, (now - start) / 1000, ALONE);
      this.last[way] = call.id;
      if (!gone(train)) this.trains.push(train);
    }
  }
  private enter(now: number) {
    for (const way of ways) {
      const call = this.calls[way][0];
      if (!call || call.id <= this.last[way] || now < call.at - arriving(way, call.cars) * 1000) continue;
      // The one before it is still here: this one waits outside.
      if (this.trains.some((train) => train.way === way)) continue;
      this.last[way] = call.id;
      const train = createTrain(call);
      this.trains.push(train);
      if (this.awake) this.station.fill(train, this.minute, this.day);
    }
  }
  private drop(now: number) {
    let n = 0;
    for (const train of this.trains) {
      if (train.doing === 'leaving' && train.since < 1) this.left[train.way] = now;
      if (!gone(train)) this.trains[n++] = train;
    }
    if (n !== this.trains.length) this.trains.length = n;
  }

  // Somebody from the town goes in at the door of the station, `stationDoor.in`: by their
  // number in who.ts, or anybody. They come down the stairs or the lift, if anybody looks.
  enterStation(who?: number, way?: Way) {
    return this.awake && this.station.enter(who, way);
  }
  // Who has come up from a train and is about to walk out of that door, or nobody.
  leaveStation() {
    return this.station.out.shift();
  }
}
const ALONE = { ready: true, clear: true };
