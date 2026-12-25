// The director: which shot is on, for how long, and what comes after it. It is told
// what goes on by the scout in ./stories and picks the shot that shows it best, but
// never the same kind twice in a row, nor the same person. Something that cannot wait,
// a crash or a siren, may cut in.
//
// Most takes are long ones that stay with somebody (./rigs/voyage), and there may be several
// of those in a row about the same one, on a trip across the town (./trips). What was on
// lately counts against whatever is like it (./shown). Whatever comes next out in the town is
// got ready for while the take before it goes on.
//
// A camera that moves is asked for where it will be a moment from now, because its
// pictures are painted ahead: see `Stage`. One that stands still is only named, and
// comes on once its picture is ready and somebody says so with `cut`. Until then the
// camera before it goes on.
import { land } from '@/lib/street/land';
import type { Actor } from '@/lib/street/model';
import type { Camera } from '@/lib/street/render';
import { aim, hash, type Framing } from './framing';
import { between } from './rigs';
import { waysideOf } from './abroad';
import { ease, frame, turn, vehicle, type Eye, type Offer, type Rig, type Stage } from './stage';
import { Scout } from './stories';
import { outskirts, viewpoints } from './viewpoints';

export type Cue = {
  // Where a camera that moves is to be, `ahead` from now, and whether that is the
  // first picture of another shot. Nothing while one that stands still is on.
  moving?: Framing;
  fresh?: boolean;
  // The still shot to get ready for.
  next?: Framing;
  // Where a shot that moves may begin before long, out in the town: see `Stage.near`. What
  // is on goes on in the meantime.
  soon?: Camera;
  // What is on, for the tools.
  shot: string;
};

// How long a still shot is on among moving ones, and how long if there are only still
// ones, as on a device that cannot do better: at least, and how much more at most.
const REST = [7, 4], STAY = [36, 26];
// How soon something that cannot wait may cut in, and how soon after the one before. A
// crash is worth more haste than a siren, but the same shot is not called for again
// within a minute. A long take has time to get somewhere first.
const PATIENCE = 14, LONGER = 22, QUIET = 75, HASTE = 2.5, SPECTACLE = 85, ENOUGH = 60;
// How long before the end of a take one looks for what comes next, how soon one tries again, and
// what a place gains that has been got ready.
const FORESEES = 11, AGAIN = 1.2, READY = 14;
const beside = ({ x, z }: { x: number; z: number }) => aim(x + 8, z + 8, 3, x, z, 1.5);
// How many seconds a place in the town is kept ready for a cut to it, and how far whoever is
// there may go before it is another place.
const WISHED = 25, STRAYED = 25;
// How many shots are tried before the camera stands still.
const TRIES = 14;
// The still shots, those in the town after those on the square.
const stills = [...viewpoints, ...outskirts];
// How much longer a take may be for the end of what somebody says.
const HEARS = 12;
// How far apart two shots may be for the camera to go over from one to the other.
const NEAR = 42, GLIDE = 2.1;

type Take = { rig: Rig; began: number; about?: string; from?: { rig: Rig; began: number; last: Framing; swing?: number } };

export class StreetDirector {
  private last = -Infinity;
  private began = 0;
  private end = 0;
  // When a still shot makes room for one that moves, if there are any.
  private brief = 0;
  private take?: Take;
  // The last picture of the take that is on.
  private held?: Framing;
  private still?: Framing;
  private next?: Framing;
  private idle = 0;
  private alarm = -Infinity;
  private count = 0;
  // Still shots to come before the next one: a rest for the eyes.
  private rest = 3;
  private stood: number[] = [];
  private foresaw = -Infinity;
  // When something that could not wait could not be filmed either.
  private failed = -Infinity;
  private tried = 0;
  private readonly scout = new Scout();
  private shot = '';
  // Who was worth a shot but too far off to cut to at once, a camera beside them, and until
  // when that holds.
  private wish?: { key?: string; camera: Camera; until: number };

  // `only` names a shot to stay with, for the tools.
  constructor(private readonly seed = 0, private readonly only?: string) {}

  // `rolling` is whether pictures of a camera that moves are to be had.
  frame(stage: Stage, rolling = true): Cue {
    const { t } = stage, dt = t - this.last, jumped = dt < 0 || dt > 1;
    if (jumped) this.forget();
    this.last = t;
    const news = this.scout.look(stage);
    const moves = stage.space.ready() && rolling, { take, still } = this;
    const picture = take && this.film(take, stage, jumped ? 0 : dt);
    if (picture) this.held = picture;
    const seen = (take ? this.held : still)?.camera;
    if (seen && !jumped) this.shown.tick(t, dt, seen.x, seen.z);
    if (take) this.shown.now(take.rig.family);
    // The camera of the last take goes on until the next picture is there.
    this.hope(stage);
    if (moves) this.plan(stage);
    const cue = (more: Partial<Cue> = {}): Cue => ({ moving: take && (picture ?? this.held), next: this.next, shot: this.shot, soon: this.wish?.camera, ...more });
    if (this.next) return cue();

    const goesOn = (take ? picture && moves : still) && t < (still && moves ? this.brief : this.end + (stage.talking ? HEARS : 0)) && (stage.talking || !this.stuck(dt));
    const hot = moves && (news || !goesOn) && this.interrupt(stage, !goesOn);
    if (goesOn && !hot) return cue();
    // Whoever is followed through the town would be gone by the end of a rest, unless there is
    // a place ahead of them from where one sees them come.
    const along = moves && !hot && this.rest <= 0 ? this.wayside(stage) : undefined;
    if (moves && (hot || this.only || this.rest > 0 || !this.held || along?.length === 0)) {
      const first = (hot && this.start(stage, hot, !!picture)) || (goesOn || (hot && this.rest <= 0 && this.held) ? undefined : this.start(stage, undefined, !!picture));
      if (first) return cue({ moving: first, fresh: true, shot: this.shot });
      // What could not wait cannot be filmed just now either. Nothing is given up for that.
      this.failed = t;
      if (goesOn) {
        // It is no new shot, but the next try is to be another one.
        this.count--;
        this.tried++;
        return cue();
      }
    }
    this.next = this.stand(stage, moves, along);
    return cue();
  }

  // The still shot is on screen.
  cut(t = this.last) {
    if (!this.next) return;
    this.still = this.next;
    this.next = this.take = this.held = undefined;
    this.shown.rest();
    this.began = t;
    this.brief = t + (this.only ? 1 : REST[0] + (this.salt() % (REST[1] * 10)) / 10);
    this.end = t + STAY[0] + (this.salt() % (STAY[1] * 10)) / 10;
    this.rest = 4 + (this.salt(1) % 3);
    this.shot = 'still';
  }

  private salt(n = 0) {
    return hash(this.seed + this.count * 157 + this.tried * 3571 + n * 7919);
  }

  private get shown() {
    return this.scout.shown;
  }

  private forget() {
    this.take = this.held = this.still = this.next = this.wish = undefined;
    this.stood.length = 0;
    this.scout.abroad.forget();
    this.shown.forget();
    this.alarm = this.foresaw = this.failed = -Infinity;
    this.count = this.idle = this.tried = 0;
    this.rest = 3;
  }

  // One picture of a take, on its way over from the one before if it began with that.
  private film(take: Take, stage: Stage, dt: number): Framing | undefined {
    const picture = this.shoot(take, stage, dt);
    if (picture) picture.about = take.rig.subject?.actor.key;
    return picture;
  }
  private shoot(take: Take, stage: Stage, dt: number): Framing | undefined {
    const { rig, began, from } = take, age = stage.t - began, picture = rig.at(stage, age, dt);
    if (!picture || !from) return picture;
    if (age >= GLIDE) {
      take.from = undefined;
      return picture;
    }
    from.last = from.rig.at(stage, stage.t - from.began, dt) ?? from.last;
    const a = from.last.camera, b = picture.camera, u = ease(age / GLIDE);
    // Both may be turning. Round the way it set out, also once the other is shorter.
    const { swing = 0 } = from, turned = (from.swing = swing + turn(b.angle - a.angle - swing));
    const eye: Eye = { ...between(a, b, u), angle: a.angle + turned * u }, arc = Math.hypot(a.x - b.x, a.z - b.z) * 0.16 * Math.sin(Math.PI * u);
    // Whoever flies along with either of them is still there on the way.
    return frame({ ...eye, height: eye.height + arc }, { cast: [...(from.last.cast ?? []), ...(picture.cast ?? [])] });
  }

  // Whoever is followed waits at a light. Nobody needs to see that for long.
  private stuck(dt: number) {
    const { take, last, began } = this, subject = take?.rig.subject;
    const waits = subject && !take!.rig.patient && subject.speed < 0.4 && take!.rig.name !== 'portrait' && take!.rig.name !== 'soar';
    this.idle = waits ? this.idle + dt : 0;
    return this.idle > 3.2 && last - began > 5;
  }

  // What cannot wait for the end of the shot that is on, unless that is over anyway.
  private interrupt(stage: Stage, over: boolean) {
    const { t } = stage, age = t - this.began, since = t - this.alarm, { shown } = this, now = this.take?.about;
    if (this.only || (age < HASTE && !over) || t - this.failed < AGAIN) return;
    const patient = (over || age >= (this.take?.rig.patient ? LONGER : PATIENCE)) && since >= QUIET;
    const hot = this.scout.urgent(stage).filter(({ hot, about, heat, rig, story }) =>
      hot && (heat >= SPECTACLE ? shown.since(rig) > ENOUGH : patient && (story ? about !== now : !shown.told(about))));
    return hot.length ? hot : undefined;
  }

  // The best shot there is, of what is on offer. The first one that can be set up is on.
  // `alive` is whether the camera of the one before could go on.
  private start(stage: Stage, hot?: Offer[], alive = false) {
    const { t } = stage;
    this.count++;
    const worth = this.ranked(stage, hot ?? this.scout.offers(stage));
    let tries = 0;
    for (const { offer } of worth) {
      if (offer.where && !this.ready(stage, offer.where)) {
        this.wish ??= this.wished(stage, offer);
        continue;
      }
      const rig = offer.make(this.salt(1)), take: Take = { rig, began: t, about: offer.about }, { take: before } = this, about = rig.subject?.actor;
      if (about && stage.near && !stage.near(about.x, about.z)) {
        // Get ready for it, and see next time whether it is still worth it.
        if (!this.wish?.key) this.wish = { key: about.key, camera: beside(about), until: t + WISHED };
        continue;
      }
      if (++tries > TRIES) break;
      const first = rig.at(stage, 0, 0);
      if (first && !about && stage.near && !stage.near(first.camera.x, first.camera.z)) {
        this.wish ??= { camera: first.camera, until: t + WISHED };
        continue;
      }
      if (!first || !sound(stage, rig, first)) continue;
      if (alive && before && !before.from && this.held && this.joins(stage, before.rig, rig, this.held, first)) take.from = { ...before, last: this.held };
      this.take = take;
      this.still = undefined;
      this.began = t;
      this.end = t + rig.length;
      this.idle = 0;
      this.wish = undefined;
      this.shown.begin(offer);
      if (offer.hot) this.alarm = t;
      this.rest--;
      this.shot = rig.name;
      return (this.held = this.film(take, stage, 0) ?? first);
    }
  }

  // What is on offer, the best first.
  private ranked(stage: Stage, offers: readonly Offer[]) {
    const { shown, only } = this;
    return offers.filter(({ rig }) => !only || rig === only).map((offer, i) => ({
      offer, score: offer.heat + shown.bias(offer) + (this.salt(i + 2) % 160) / 10 + (offer.where && this.wish && this.ready(stage, offer.where) ? READY : 0),
    })).sort((a, b) => b.score - a.score);
  }
  private ready({ near }: Stage, { x, z }: { x: number; z: number }) {
    return !near || near(x, z);
  }

  private wished(stage: Stage, { about, where }: Offer) {
    return { key: whereabouts(stage, about) && about, camera: beside(where!), until: stage.t + WISHED };
  }
  // They do not wait for the camera. What it takes for the next place is mostly there by then.
  private hope(stage: Stage) {
    const { wish } = this, { t } = stage;
    if (!wish) return;
    const who = wish.key ? whereabouts(stage, wish.key) : undefined;
    if ((wish.key && !who) || t > wish.until) this.wish = undefined;
    else if (who && Math.hypot(who.x - wish.camera.x, who.z - wish.camera.z) > STRAYED) wish.camera = beside(who);
  }

  // Whether the camera goes over from one shot to the next without a cut. Never into or
  // out of somebody's head, and never through a house.
  private joins({ space }: Stage, a: Rig, b: Rig, from: Framing, to: Framing) {
    if (a.family === 'inside' || b.family === 'inside' || a.family === 'low' || b.family === 'low' || this.salt(9) % 5 > 2) return false;
    const p = from.camera, q = to.camera, far = Math.hypot(p.x - q.x, p.z - q.z), top = Math.max(p.height, q.height) + 0.16 * far;
    return far < NEAR && Math.abs(p.height - q.height) < 30 && space.reach(p.x, p.z, top, q.x, q.z, top) === 1;
  }

  // What is ahead out in the town: the place for the next rest, where whoever is followed will
  // come past by then, or that of a train.
  private plan(stage: Stage) {
    if (this.wish) return;
    const { t, near } = stage, { abroad, paceOf } = this.scout;
    let camera = abroad.soon(stage);
    const star = !camera && near && this.take && this.rest <= 0 ? abroad.out(stage, paceOf) : undefined;
    if (star) {
      const [i] = waysideOf(star, Math.max(0, this.end - t));
      if (i === undefined) return;
      const [x, z, h, tx, tz, ty] = outskirts[i];
      camera = aim(x, z, h, tx, tz, ty);
    }
    if (camera && !near?.(camera.x, camera.z)) this.wish = { camera, until: t + WISHED };
    else if (near && !this.only && this.take && this.rest > 0) this.foresee(stage);
  }
  // Or the place of whatever one would go to if the take were over now.
  private foresee(stage: Stage) {
    const { t } = stage;
    if (this.end - t > FORESEES || t - this.foresaw < AGAIN) return;
    this.foresaw = t;
    const best = this.ranked(stage, this.scout.offers(stage))[0]?.offer;
    if (best?.where && !this.ready(stage, best.where)) this.wish = this.wished(stage, best);
  }
  // The still shots for a rest from whoever is followed through the town, by their number, or
  // nothing if nobody is.
  private wayside(stage: Stage) {
    const star = this.scout.abroad.out(stage, this.scout.paceOf);
    return star && waysideOf(star).map((i) => viewpoints.length + i).filter((i) => !this.stood.includes(i) && this.close(stage, i));
  }
  private close({ near }: Stage, i: number) {
    return i < viewpoints.length || !near || near(stills[i][0], stills[i][1]);
  }

  // The view that stands still with most going on in it, or one of those `along` the way of
  // somebody. A small random bias lets the quieter corners have their turn.
  private stand(stage: Stage, moves: boolean, along?: readonly number[]): Framing {
    this.count++;
    const { actors } = stage, salt = this.salt(), town = moves && !!stage.near;
    let best = -Infinity, selected = 0;
    for (let i = 0; i < (town || along ? stills.length : viewpoints.length); i++) {
      if (along ? !along.includes(i) : this.stood.includes(i) || !this.close(stage, i)) continue;
      const [, , , x, z] = stills[i], score = (hash(salt + i * 701) % 120) + busy(actors, x, z);
      if (score > best) [best, selected] = [score, i];
    }
    this.stood.push(selected);
    if (this.stood.length > 6) this.stood.shift();
    const [x, z, h, tx, tz, ty, overlay] = stills[selected];
    return { camera: aim(x, z, h, tx, tz, ty), overlay };
  }
}

// Where somebody is by name, also while they are in a car.
const whereabouts = ({ outings, actors }: Stage, key: string): { x: number; z: number } | undefined =>
  outings?.find((one) => one.key === key) ?? actors.find((actor) => actor.key === key);

function busy(actors: readonly Actor[], x: number, z: number) {
  let score = 0;
  for (const a of actors) {
    if (!a.kind || a.kind === 'pole' || a.kind === 'parked') continue;
    const d = (a.x - x) ** 2 + (a.z - z) ** 2;
    if (d < 400) score += (1 - d / 400) * (a.service || a.disabled ? 65 : a.intent ? 11 : 3);
  }
  return score;
}

// Whether a take can begin like this: not in a wall nor in somebody's boot, and with
// something to see.
function sound({ space, actors }: Stage, rig: Rig, { camera: { x, z, height } }: Framing) {
  if (!Number.isFinite(x + z + height) || rig.blind?.()) return false;
  if (rig.family === 'inside') return true;
  return !space.stands(x, z, height) && vehicle(actors, x, z, 0.3, rig.subject?.actor) + land(x, z) < height;
}
