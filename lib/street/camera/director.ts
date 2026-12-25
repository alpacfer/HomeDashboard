// The director: which shot is on, for how long, and what comes after it. It is told
// what goes on by the scout in ./stories and picks the shot that shows it best, but
// never the same kind twice in a row, nor the same person. Something that cannot wait,
// a crash or a siren, may cut in.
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
const REST = [9, 6], STAY = [36, 26];
// How soon something that cannot wait may cut in, and how soon after the one before. A
// crash is worth more haste than a siren, but the same shot is not called for again
// within a minute.
const PATIENCE = 5, QUIET = 30, HASTE = 2.5, SPECTACLE = 85, ENOUGH = 60;
// What a shot loses for being of the same family as the last, or about the same one,
// and gains for not having been seen for a while.
const ALIKE = 45, AGAIN = 40, MISSED = 30;
const beside = ({ x, z }: Actor) => aim(x + 8, z + 8, 3, x, z, 1.5);
// How many seconds a place in the town is kept ready for a cut to it, and how far whoever is
// there may go before it is another place.
const WISHED = 25, STRAYED = 25;
// How many shots are tried before the camera stands still.
const TRIES = 12;
// The still shots, those in the town after those on the square.
const stills = [...viewpoints, ...outskirts];
// How far apart two shots may be for the camera to go over from one to the other.
const NEAR = 42, GLIDE = 2.1;

type Take = { rig: Rig; began: number; from?: { rig: Rig; began: number; last: Framing; swing?: number } };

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
  private family?: Rig['family'];
  private readonly told: string[] = [];
  private readonly seen = new Map<string, number>();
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
    // The camera of the last take goes on until the next picture is there.
    this.hope(stage);
    if (moves) this.plan(stage);
    const cue = (more: Partial<Cue> = {}): Cue => ({ moving: take && (picture ?? this.held), next: this.next, shot: this.shot, soon: this.wish?.camera, ...more });
    if (this.next) return cue();

    const goesOn = (take ? picture && moves : still) && t < (still && moves ? this.brief : this.end) && !this.stuck(dt);
    const hot = moves && (news || !goesOn) && this.interrupt(stage, !goesOn);
    if (goesOn && !hot) return cue();
    // Whoever is followed through the town would be gone by the end of a rest, unless there is
    // a place ahead of them from where one sees them come.
    const along = moves && !hot && this.rest <= 0 ? this.wayside(stage) : undefined;
    if (moves && (hot || this.only || this.rest > 0 || !this.held || along?.length === 0)) {
      const first = this.start(stage, hot || undefined, !!picture);
      if (first) return cue({ moving: first, fresh: true, shot: this.shot });
    }
    this.next = this.stand(stage, moves, along);
    return cue();
  }

  // The still shot is on screen.
  cut(t = this.last) {
    if (!this.next) return;
    this.still = this.next;
    this.next = this.take = this.held = this.family = undefined;
    this.began = t;
    this.brief = t + (this.only ? 1 : REST[0] + (this.salt() % (REST[1] * 10)) / 10);
    this.end = t + STAY[0] + (this.salt() % (STAY[1] * 10)) / 10;
    this.rest = 3 + (this.salt(1) % 3);
    this.shot = 'still';
  }

  private salt(n = 0) {
    return hash(this.seed + this.count * 157 + n * 7919);
  }

  private forget() {
    this.take = this.held = this.still = this.next = this.family = this.wish = undefined;
    this.stood.length = this.told.length = 0;
    this.scout.abroad.forget();
    this.seen.clear();
    this.alarm = -Infinity;
    this.count = this.idle = 0;
    this.rest = 3;
  }

  // One picture of a take, on its way over from the one before if it began with that.
  private film(take: Take, stage: Stage, dt: number): Framing | undefined {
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
    const waits = subject && subject.speed < 0.4 && take!.rig.name !== 'portrait' && take!.rig.name !== 'soar';
    this.idle = waits ? this.idle + dt : 0;
    return this.idle > 3.2 && last - began > 5;
  }

  // What cannot wait for the end of the shot that is on, unless that is over anyway.
  private interrupt(stage: Stage, over: boolean) {
    const { t } = stage, age = t - this.began, since = t - this.alarm;
    if (this.only || (age < HASTE && !over)) return;
    const patient = age >= PATIENCE && since >= QUIET;
    const hot = this.scout.urgent(stage).filter(({ hot, about, heat, rig }) =>
      hot && (heat >= SPECTACLE ? t - (this.seen.get(rig) ?? -Infinity) > ENOUGH : patient && !this.told.includes(about)));
    return hot.length ? hot : undefined;
  }

  // The best shot there is, of what is on offer. The first one that can be set up is on.
  // `alive` is whether the camera of the one before could go on.
  private start(stage: Stage, hot?: Offer[], alive = false) {
    const { t } = stage;
    this.count++;
    const all = (hot ?? this.scout.offers(stage)).filter(({ rig }) => !this.only || rig === this.only);
    const worth = all.map((offer, i) => {
      const missed = Math.min(MISSED, (t - (this.seen.get(offer.rig) ?? -Infinity)) / 9);
      const again = this.told.indexOf(offer.about);
      return {
        offer,
        score: offer.heat + missed + (this.salt(i + 2) % 160) / 10 - (offer.family === this.family ? ALIKE : 0) -
          (again >= 0 && !offer.story ? AGAIN + 5 * again : 0),
      };
    }).sort((a, b) => b.score - a.score);
    let tries = 0;
    for (const { offer } of worth) {
      const rig = offer.make(this.salt(1)), take: Take = { rig, began: t }, { take: before } = this, about = rig.subject?.actor;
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
      this.family = rig.family;
      this.seen.set(rig.name, t);
      this.told.push(offer.about);
      if (this.told.length > 4) this.told.shift();
      if (offer.hot) this.alarm = t;
      this.rest--;
      this.shot = rig.name;
      return (this.held = this.film(take, stage, 0) ?? first);
    }
  }

  // They do not wait for the camera. What it takes for the next place is mostly there by then.
  private hope({ t, actors }: Stage) {
    const { wish } = this;
    if (!wish) return;
    const who = wish.key ? actors.find(({ key }) => key === wish.key) : undefined;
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
