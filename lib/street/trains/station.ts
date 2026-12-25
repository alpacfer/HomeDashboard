// The station at work: who comes down to the platform and waits, gets in and out, and goes
// up again. This moves everybody by one frame. What they want is ./minds, how they walk is
// ./walk, and nobody here knows more than they could see for themselves.
//
// People come out of the hall at the top of the stairs, out of the lift or out of a train,
// and leave the same way: those are the only places where somebody is made or forgotten.
import { edgeAt, halfAt, LIFT, STAIRS } from '../town/rail';
import { grownUp, isSenior, POSE } from '../who';
import { Lift } from './lift';
import { chooseDoor, choosePlace, comeForward, hurries, open, paceOf, passTime, SIT, trainOf, type Random, type Scene } from './minds';
import { DOWN, HALL, passage, UP } from './places';
import { comers, createRider, howMany, leavers, type Rider } from './riders';
import { carAt, type Train, type Wait } from './run';
import type { Way } from './timetable';
import { face, part, seatOf, stride, walk, type Edges } from './walk';

const QUARTER = Math.PI / 2;
// No more than this at once, and so many places to stand by the door of each car.
export const MOST = 34;
const PLACES = [[-1.05, 0.1], [1.05, 0.1], [-0.45, -0.55], [0.45, -0.55], [-1.1, -0.95], [1.1, -0.95]] as const;
const READY = [[0, 0.7], [-0.62, 0.2], [0.62, 0.2], [0, -0.35], [-0.7, -0.7], [0.7, -0.7]] as const;
const { from: foot } = STAIRS, wall = STAIRS.off + STAIRS.half + 0.16;

export class Station {
  readonly riders: Rider[] = [];
  readonly lift = new Lift();
  // Those at the top of the stairs who are about to come down, and those who have just gone
  // out into the town: by their number in who.ts.
  private readonly above: Rider[] = [];
  readonly out: number[] = [];
  private readonly edges: Edges = { right: false, left: false };
  private readonly wait: Wait = { ready: true, clear: true };
  // How many have come and gone, for the tests.
  readonly count = { boarded: 0, alighted: 0, missed: 0, up: 0 };

  constructor(private readonly random: Random) {}

  clear() {
    this.riders.length = this.above.length = this.out.length = 0;
    this.lift.clear();
  }

  // Somebody who is not here yet.
  private stranger() {
    let who = 0;
    for (let i = 0; i < 12; i++) {
      who = grownUp(this.random() * 1e6);
      if (!this.riders.some((p) => p.who === who) && !this.above.some((p) => p.who === who)) break;
    }
    return who;
  }
  private rider(way: Way, aim: Rider['aim'], zone: Rider['zone'], d: number, off: number, who = this.stranger()) {
    const pace = isSenior(who) ? 0.75 + 0.2 * this.random() : 1.1 + 0.45 * this.random();
    const p = createRider(who, way, aim, zone, d, off, pace);
    p.side = this.random() < 0.5 ? 1 : -1;
    p.lift = this.random() < (isSenior(who) ? 0.6 : 0.08);
    return p;
  }

  // Somebody walks in from the street, and wants a train: this one or any other.
  enter(who?: number, way: Way = this.random() < 0.55 ? -1 : 1) {
    if (this.riders.length + this.above.length + this.lift.waiting >= MOST) return false;
    const p = this.rider(way, 'arrives', 'hall', HALL.in, HALL.down, who);
    if (p.lift) this.lift.comes(p);
    else this.above.push(p);
    return true;
  }
  // So many get off this train. They stand at the doors before it comes in.
  fill(train: Train, minute: number, day: number) {
    const count = howMany(leavers(train.way, minute, day), train.id, train.way);
    for (let i = 0; i < count && this.riders.length < MOST; i++) {
      // More of them in the cars that stop near the stairs.
      const luck = this.random(), near = Math.floor(luck * luck * train.cars), car = train.way > 0 ? near : train.cars - 1 - near;
      const place = this.riders.reduce((sum, p) => sum + (p.train === train && p.car === car ? 1 : 0), 0);
      if (place >= READY.length) continue;
      const p = this.rider(train.way, 'alights', 'train', 0, 0);
      [p.ahead, p.aside] = READY[place];
      p.train = train;
      p.car = car;
      p.slot = place;
      this.aboard(p, 0);
      this.riders.push(p);
    }
  }
  // When somebody comes to look, those are there who would have come since the last train.
  populate(minute: number, day: number, since: (way: Way) => number, scene: Scene) {
    for (const way of [1, -1] as const) {
      const count = Math.min(9, Math.round(comers(way, minute, day) * Math.min(9, since(way) / 60) * (0.7 + 0.6 * this.random())));
      for (let i = 0; i < count; i++) {
        const p = this.rider(way, 'waits', 'platform', foot - 3, way);
        choosePlace(p, scene);
        if (p.seat >= 0) {
          const { d, side } = seatOf(p.seat);
          p.toD = p.d = d;
          p.off = side * 0.42;
          p.sits = 2;
          p.angle = side * QUARTER;
        } else {
          p.d = p.toD;
          p.off = p.toOff;
          p.angle = p.look = way * QUARTER;
          if (this.riders.some((q) => Math.hypot(q.d - p.d, q.off - p.off) < 0.9)) continue;
          p.pose = this.random() < 0.5 ? POSE.phone : POSE.stand;
        }
        p.think = 2 + 12 * this.random();
        this.riders.push(p);
      }
    }
  }

  step(dt: number, minute: number, day: number, scene: Scene) {
    const { riders, random, edges, above } = this, { trains, due } = scene;
    edges.right = edges.left = false;
    for (const { way, doing } of trains) if (doing === 'standing') edges[way > 0 ? 'right' : 'left'] = true;
    for (const way of [1, -1] as const) {
      // Most have looked up when it goes. Some are late.
      const time = due(way), much = time > 330 ? 0.5 : time > 45 ? 1.5 : 0.8;
      if (random() < (comers(way, minute, day) * much * dt) / 60) this.enter(undefined, way);
    }
    const next = above[0];
    if (next && !riders.some((p) => p.zone === 'hall' && p.aim === 'arrives' && Math.abs(p.off - next.off) < 0.9)) riders.push(above.shift()!);
    this.lifting(dt);
    for (let i = 0; i < riders.length; i++) this.move(riders[i], dt, scene);
    part(riders, dt, edges);
    let n = 0;
    for (let i = 0; i < riders.length; i++) if (!this.leaves(riders[i])) riders[n++] = riders[i];
    if (n !== riders.length) riders.length = n;
  }

  private lifting(dt: number) {
    const { riders, lift } = this;
    let inside = 0, busy = false, called = false;
    for (let i = 0; i < riders.length; i++) {
      const p = riders[i];
      if (p.zone === 'cage') {
        if (p.aim === 'arrives' || p.d < LIFT.d + 0.6) busy = true;
        else inside++;
      } else if (p.zone === 'passage' && p.aim === 'leaves' && p.d > LIFT.d - 2.4) called = true;
    }
    const event = lift.step(dt, inside, called, busy);
    if (event === 'up') for (const p of riders) {
      if (p.zone === 'cage' && p.aim === 'leaves') p.zone = 'hall';
    }
    if (event === 'down') for (let i = 0; i < 2 && lift.waiting; i++) {
      const p = lift.next()!;
      p.zone = 'cage';
      p.d = LIFT.d + 0.95;
      p.off = LIFT.off + (i ? 0.36 : -0.36);
      p.angle = Math.PI;
      riders.push(p);
    }
  }
  // Whether nobody will miss them any more.
  private leaves(p: Rider) {
    if (p.aim === 'leaves' && p.zone === 'hall' && (p.lift || p.off > HALL.up - 0.12)) {
      this.count.up++;
      this.out.push(p.who);
      if (this.out.length > 12) this.out.shift();
      return true;
    }
    if (p.zone !== 'train' || p.aim !== 'rides') return false;
    return p.train!.doing === 'leaving' && Math.abs(p.train!.d - foot) > 330;
  }

  private move(p: Rider, dt: number, scene: Scene) {
    p.think -= dt;
    switch (p.zone) {
      case 'train': return this.riding(p, dt);
      case 'door': return this.doorway(p, dt);
      case 'cage': return this.caged(p, dt);
      case 'hall': case 'stairs': case 'passage': return this.between(p, dt, scene);
      default: return this.onPlatform(p, dt, scene);
    }
  }

  // Between the platform and the town, either way.
  private between(p: Rider, dt: number, scene: Scene) {
    const { riders, edges } = this, up = p.aim === 'leaves', steep = p.zone === 'stairs' ? 0.62 : 1;
    if (!up && p.think <= 0) {
      p.hurry = hurries(p, scene.trains);
      p.think = 0.5;
    }
    const pace = paceOf(p) * steep, spread = ((p.id % 5) - 2) * 0.17;
    if (p.zone === 'hall') {
      if (up) walk(p, dt, HALL.in, HALL.up, riders, edges, pace);
      else if (walk(p, dt, HALL.in, DOWN + spread, riders, edges, pace) < 0.25) p.zone = 'stairs';
    } else if (p.zone === 'stairs') {
      if (up) {
        if (walk(p, dt, HALL.in, UP + spread, riders, edges, pace) < 0.2) p.zone = 'hall';
      } else {
        walk(p, dt, foot - 0.6, DOWN + spread, riders, edges, pace);
        if (p.d < foot - 0.34) this.arrive(p, scene);
      }
    } else if (up) this.toLift(p, dt);
    else {
      const d = foot - 0.8;
      walk(p, dt, p.d > foot + 2 ? foot + 1 : d, p.d > foot + 2 ? passage(p.d) : wall + 0.9, riders, edges, pace);
      if (p.d < foot - 0.4) this.arrive(p, scene);
    }
  }
  private arrive(p: Rider, scene: Scene) {
    p.zone = 'platform';
    p.aim = 'waits';
    p.think = 0;
    if (!open(trainOf(p, scene.trains))) choosePlace(p, scene);
  }
  // Beside its doors, until those who come with it are out.
  private toLift(p: Rider, dt: number) {
    const { riders, edges, lift } = this;
    let ahead = 0, coming = false, inside = 0;
    for (const q of riders) {
      if (q === p) continue;
      if (q.zone === 'cage') {
        if (q.aim === 'arrives') coming = true;
        else inside++;
      } else if (q.zone === 'passage' && q.aim === 'arrives' && q.d > LIFT.d - 2) coming = true;
      else if (q.zone === 'passage' && q.aim === 'leaves' && q.d > p.d) ahead++;
    }
    const d = LIFT.d - 0.75 - ahead * 0.8, off = LIFT.off + 1.05;
    const rest = walk(p, dt, d, Math.min(off, edgeAt(d) - 0.75), riders, edges);
    if (rest < 0.3) face(p, -0.5, dt);
    if (lift.opening < 0.9 || coming || ahead || inside > 1 || rest > 1) return;
    p.zone = 'cage';
    p.slot = riders.some((q) => q !== p && q.zone === 'cage' && q.slot === 0) ? 1 : 0;
  }
  private caged(p: Rider, dt: number) {
    const { riders, lift } = this;
    if (p.aim === 'arrives') {
      if (lift.opening < 0.92 || (riders.some((q) => q !== p && q.zone === 'cage' && q.aim === 'arrives' && q.d < p.d - 0.02))) return;
      stride(p, dt, LIFT.d - 0.75, LIFT.off, 0.9);
      if (p.d < LIFT.d - 0.4) p.zone = 'passage';
      return;
    }
    // First in front of the doors, then in.
    const straight = p.d < LIFT.d - 0.2 && Math.abs(p.off - LIFT.off) > 0.25;
    if (stride(p, dt, straight ? LIFT.d - 0.55 : LIFT.d + 0.98, LIFT.off + (straight ? 0 : p.slot ? 0.36 : -0.36), 0.9) < 0.05) face(p, Math.PI, dt);
  }

  private onPlatform(p: Rider, dt: number, scene: Scene) {
    const { riders, edges } = this, { trains } = scene;
    if (p.sits) return this.bench(p, dt, scene);
    if (p.aim === 'leaves') {
      const lift = p.lift, off = lift ? wall + 0.75 : UP + ((p.id % 5) - 2) * 0.17;
      const rest = walk(p, dt, foot - 0.62, off, riders, edges, paceOf(p));
      if (lift ? p.off > wall + 0.35 && p.d > foot - 0.9 : rest < 0.35) p.zone = lift ? 'passage' : 'stairs';
      return;
    }
    const train = trainOf(p, trains);
    if (p.aim === 'boards') return this.boarding(p, dt, scene);
    if (open(train)) {
      p.aim = 'boards';
      chooseDoor(p, train!, riders, this.full(train!));
      p.hurry = hurries(p, trains);
      return;
    }
    p.hurry = false;
    // Here it comes.
    if (train && p.think <= 0) comeForward(p, train, scene);
    const rest = walk(p, dt, p.toD, p.toOff, riders, edges);
    if (rest > 0.3) return;
    if (p.seat >= 0) p.sits = 1;
    else {
      if (p.think <= 0) passTime(p, scene);
      if (p.speed < 0.15) face(p, p.look, dt, 3);
    }
  }
  // Sitting down with one's back to the bench, and getting up again.
  private bench(p: Rider, dt: number, scene: Scene) {
    const { d, side } = seatOf(p.seat), out = side * QUARTER;
    if (p.sits === 2) {
      p.angle = out;
      if (trainOf(p, scene.trains)) p.sits = 3;
      else if (p.think <= 0) passTime(p, scene);
      return;
    }
    face(p, out, dt, 6);
    const to = p.sits === 1 ? 0.42 : SIT, turned = Math.cos(p.angle - out) > 0.96;
    if (!turned) return;
    const by = 0.9 * dt, z = side * to - p.off, x = d - p.d, rest = Math.hypot(x, z);
    p.speed = 0;
    if (rest <= by) {
      p.d = d;
      p.off = side * to;
      if (p.sits === 1) {
        p.sits = 2;
        p.think = 8 + 20 * scene.random();
      } else {
        p.sits = 0;
        p.seat = -1;
        p.toD = p.d;
        p.toOff = p.off;
        p.think = 0;
      }
      return;
    }
    // Somebody is right in front: a moment.
    if (p.sits === 3 && this.riders.some((q) => q !== p && !q.sits && Math.hypot(q.d - d, q.off - side * SIT) < 0.5)) return;
    p.d += (x / rest) * by;
    p.off += (z / rest) * by;
  }

  private full = (train: Train) => (car: number) => {
    let n = 0;
    for (const q of this.riders) if (q.train === train && q.car === car && q.aim !== 'alights') n++;
    return n >= PLACES.length;
  };
  private boarding(p: Rider, dt: number, scene: Scene) {
    const { riders, edges } = this, train = p.train!;
    if (!open(train)) {
      // Too late.
      this.count.missed++;
      p.aim = 'waits';
      p.train = undefined;
      p.hurry = false;
      p.toD = p.d;
      p.toOff = p.way * Math.min(Math.abs(p.off), edgeAt(p.d) - 1.25);
      p.look = p.way > 0 ? 0.5 : Math.PI + 0.5;
      p.pose = POSE.stand;
      p.think = 5 + 4 * scene.random();
      return;
    }
    if (p.think <= 0) {
      chooseDoor(p, train, riders, this.full(train));
      p.hurry = hurries(p, scene.trains);
    }
    const door = carAt(train, p.car), side = p.d < door ? -1 : 1, away = Math.hypot(p.d - door, p.off - p.way * edgeAt(door));
    let ahead = 0, first = true, busy = false;
    for (let i = 0; i < riders.length; i++) {
      const q = riders[i];
      if (q === p || q.train !== train || q.car !== p.car) continue;
      if (q.zone === 'door' || (q.zone === 'train' && q.aim === 'alights')) busy = true;
      else if (q.aim === 'boards' && q.zone === 'platform') {
        const other = Math.hypot(q.d - door, q.off - q.way * edgeAt(door));
        if (other < away || (other === away && q.id < p.id)) {
          first = false;
          if (Math.sign(q.d - door) === side) ahead++;
        }
      }
    }
    const rest = walk(p, dt, door + side * (1.2 + 0.62 * ahead), p.way * (edgeAt(door) - 0.62 - 0.12 * ahead), riders, edges, paceOf(p));
    if (rest < 0.4) face(p, p.way * QUARTER + (side * p.way > 0 ? 0.5 : -0.5), dt);
    if (first && !busy && rest < 0.9 && train.opening > 0.8) {
      p.zone = 'door';
      p.hurry = false;
    }
  }

  // Whether somebody is in the way, half a step on.
  private blocked(p: Rider, toD: number, toOff: number) {
    const x = toD - p.d, z = toOff - p.off, far = Math.hypot(x, z) || 1;
    for (let i = 0; i < this.riders.length; i++) {
      const q = this.riders[i];
      if (q === p) continue;
      const u = q.d - p.d, v = q.off - p.off, away = Math.hypot(u, v);
      if (away < 0.62 && (u * x + v * z) / far > 0.25 * away) return true;
    }
    return false;
  }
  // Through a door, in or out, straight across the gap.
  private doorway(p: Rider, dt: number) {
    const train = p.train!, door = carAt(train, p.car), half = halfAt(door), at = (aside: number) => p.way * (half - aside);
    if (p.aim === 'boards') {
      const aside = half - Math.abs(p.off), lined = Math.abs(p.d - door) < 0.18;
      // In front of it first, and then in.
      const to = lined || aside < 1.9 ? 1 : 2.35;
      if (!this.blocked(p, door, at(to))) stride(p, dt, door, at(to), 1.1);
      else p.speed = 0;
      if (aside > 1.15) return;
      p.zone = 'train';
      p.aim = 'rides';
      this.settleIn(p);
      this.count.boarded++;
      this.local(p);
      return;
    }
    const out = 1.86 + 0.95;
    if (!this.blocked(p, door, at(out))) stride(p, dt, door, at(out), 1.1);
    else p.speed = 0;
    if (half - Math.abs(p.off) < out - 0.12) return;
    p.zone = 'platform';
    p.aim = 'leaves';
    p.train = undefined;
    p.think = 1;
    this.count.alighted++;
  }
  // A place to stand in the car they are in, that nobody has.
  private settleIn(p: Rider) {
    p.slot = PLACES.findIndex((_, i) => !this.riders.some((q) => q !== p && q.train === p.train && q.car === p.car && q.aim === 'rides' && q.slot === i));
    if (p.slot < 0) p.slot = p.id % PLACES.length;
  }
  private local(p: Rider) {
    const train = p.train!, door = carAt(train, p.car);
    p.ahead = train.way * (p.d - door);
    p.aside = halfAt(door) - Math.abs(p.off);
  }
  // Where somebody in a train is along the line, for as long as it takes them along.
  private aboard(p: Rider, dt: number) {
    const train = p.train!, d = carAt(train, p.car) + train.way * p.ahead;
    p.d = d;
    p.off = train.way * (halfAt(d) - p.aside);
    if (dt) return;
    p.angle = -train.way * QUARTER;
  }
  private riding(p: Rider, dt: number) {
    const train = p.train!, { way } = train;
    // It left before their turn at the door came, so they ride on to the next station.
    if (p.aim === 'alights' && train.doing === 'leaving') {
      p.aim = 'rides';
      this.settleIn(p);
    }
    if (p.aim === 'alights') {
      this.aboard(p, 1);
      if (train.doing !== 'standing' || train.opening < 0.85) return face(p, -way * QUARTER, dt);
      const door = carAt(train, p.car), half = halfAt(door);
      // Whoever is nearest to the door goes first.
      for (const q of this.riders) if (q !== p && q.train === train && q.car === p.car && q.aim === 'alights') {
        if (q.zone === 'door' ? half - Math.abs(q.off) < 2.2 : q.aside > p.aside || (q.aside === p.aside && q.id < p.id)) return;
      }
      p.zone = 'door';
      return;
    }
    // Getting in further, and then holding on.
    const [ahead, aside] = PLACES[p.slot], x = ahead - p.ahead, z = aside - p.aside, rest = Math.hypot(x, z), by = Math.min(rest, 0.9 * dt);
    if (rest > 0.02) {
      p.ahead += (x / rest) * by;
      p.aside += (z / rest) * by;
      p.walked += by;
      p.speed = 0.9;
      face(p, Math.atan2(-way * z, way * x), dt);
    } else {
      p.speed = 0;
      face(p, p.id % 3 ? -way * QUARTER : p.id % 2 ? 0 : Math.PI, dt);
      p.pose = p.id % 2 ? POSE.phone : POSE.stand;
    }
    this.aboard(p, 1);
  }

  // What the driver of a train sees along its side.
  waitFor(train: Train) {
    const { wait, riders } = this;
    wait.ready = wait.clear = true;
    for (let i = 0; i < riders.length; i++) {
      const p = riders[i];
      if (p.train !== train) continue;
      if (p.zone === 'door') wait.ready = wait.clear = false;
      else if (p.aim === 'alights' || (p.aim === 'boards' && Math.abs(p.d - carAt(train, p.car)) < 11)) wait.ready = false;
    }
    return wait;
  }
}

