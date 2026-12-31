// The director: what the camera films, for how long, and what comes after it. There is one
// camera and one take, from the first picture to the last: it never cuts. A shot is only told
// where it would like the camera to be. The camera itself is carried by ./operator, which
// goes there as fast as somebody could, and over from one shot to the next along ./passage,
// clear of whatever is in between (./guard).
//
// The film stays in one place for a while and then goes on to the next (./journey). What
// goes on there is told by the scout in ./stories, and where one could look from by ./finder.
// To get to another place it goes along with somebody who is on their way there, or it flies.
//
// It makes up its mind and then sticks to it. Before a shot is over the next few are tried out
// without anybody seeing it: each says what the picture would be, ./compose says what that is
// worth, and the best one is on next. Whoever is in the picture already is the first choice, so
// that one shot hands over to the other, and a way that begins where the camera is needs no
// going there at all. Then it stays, for a quarter of a minute at the least, and until the last
// word if somebody talks. A shot may end before its time, when somebody goes in at a door: there
// is always another one ready for that, so that the camera never has to look about for one.
//
// It is asked where the camera will be a moment from now, because its pictures are painted
// ahead: see `Stage`. When there is nobody to paint them for a while, it stands where it
// is until there is, and goes on from there.
import { land } from '@/lib/street/land';
import type { Actor } from '@/lib/street/model';
import type { Camera } from '@/lib/street/render';
import { depthOf, judge, livesIn, sees } from './compose';
import { Finder } from './finder';
import { hash, type Framing } from './framing';
import { driven, ground, Guard, postAt, within } from './guard';
import { beyond, busiest, Journey, whereOf, type Spot } from './journey';
import { Operator } from './operator';
import { passage, type Leg, type Speed } from './passage';
import { Rests } from './rests';
import { boards } from './rigs/aboard';
import { hover, travel } from './rigs/roam';
import { clamp, frame, openAbove, tallness, vehicle, type Eye, type Offer, type Rig, type Stage, type Subject } from './stage';
import { Scout } from './stories';

export type Cue = {
  // Where the camera is to be, `ahead` from now, and whether it has just set out for
  // another shot. Nothing while it stands still.
  moving?: Framing;
  fresh?: boolean;
  // Where it will be once it has got to the shot that it is on its way to: a place to get
  // ready, seconds before anybody sees it.
  soon?: Camera;
  // The still picture to get ready for.
  next?: Framing;
  // What is on, for the tools.
  shot: string;
};

// How long a still shot is on if there are no others: at least, and how much more at most.
const STAY = [36, 26] as const;
// How soon something that cannot wait may have the camera, and how soon after the one before. A
// crash is worth more haste than a siren, but the same shot is not called for again within a
// minute. A long take has time to get somewhere first.
const PATIENCE = 18, LONGER = 24, QUIET = 75, HASTE = 5, SPECTACLE = 85, ENOUGH = 60;
// How long before the end of a shot it looks for the next one, how soon it tries again if there
// was none, how many are tried out in one frame, how many in all, and how many good ones do.
// And how often it looks for one to have ready, and how much longer a shot may take if none of
// them will do, in seconds.
const GRACE = 3, EARLIER = 2.4, AGAIN = 0.6, AT_ONCE = 2, TRIES = 14, ENOUGH_GOOD = 9, READY = 4;
// What it gains that whom it is about is in the picture already: one sees then why it goes there.
const HANDS_OVER = 24;
// Somebody who is indoors after so many metres is nobody to begin with, and loses that much.
const GOING = 17, GOES_IN = 45;
// How long one stays with somebody at the least, and how much longer than the shot was made for.
const STICKS = 20, MORE = 1.35;
// How far off a shot may be, in metres, for one that cannot wait as well, and what it loses for
// each of them. And how far off anybody is still looked for.
const NEAR = 42, HOT = 95, METRE = 0.8, SEES = 105;
// What it loses for every metre a second that somebody goes, while the film is to stay here, and
// what somebody gains who goes where it is going next. How far ahead one looks whether they do.
const LEAVES = 0.7, HITCH = 34, GONE = 26, AHEAD = 13;
// For how long it looks for somebody who goes there, how old a shot is by then that it leaves for
// that, and when it has been long enough on the way.
const RIDES = 70, LETS_GO = 16, WAITS = 150;
// From how far it cannot get to a train in time, and what a shot gains for every metre that it is
// nearer to that than the camera is.
const COMES_BY = 48, CLOSER = 0.8;
// How much longer a take may be for the end of what somebody says, and how long one stays after it.
const HEARS = 30, LINGERS = 1.4;
// For how long whom it is about may be out of the picture, and how often one looks.
const MISSED = 1.7, LOOKS = 0.2;
// How long the camera has been where it belongs before anybody says anything.
const SETTLED = 0.7, BEGINS = 2;
// How much of the time of a shot goes by while the camera is still on its way to it.
const EARLY = 0.35;
// No use to fly to what is nearer than this.
const NEARBY = 34;
// How far behind the shot the camera may be, and for how long, before that is no shot for it.
const LOST = 4, GIVES_UP = 0.8;
// On its way to a shot it does not give up so soon: the way waits for the camera, the more the
// further that is behind it, in metres, and it goes there after all.
const WAITS_FOR = [0.8, 3] as const, SLOWEST = 0.12, PERSISTS = 3;
// If that is no use for so many seconds it looks for another way to the same shot from where it is,
// so many times.
const STUCK = 0.5, ANEW = 3, TWIGS = 0.12;
// There may be nothing to go on with for a moment. For so many seconds it glides on and looks where
// it looked, as softly as this, and only then does it do something about it.
const PAUSES = 3, GLIDES = 0.8, HALTS = 2.5;
// With somebody's eyes, or in what they sit in: how near one has to be not to see them.
const IN = 1.5, SEATED = 0.12;
// How far past a post it keeps on its way to a shot.
const POST = 0.9;
// How much higher a pavement or a car park may lie than the land that it is laid on.
const LOW = 0.5, SKIMS = 0.05;
// For how long a view may be of an empty street.
const BARE = 4;

type Take = { rig: Rig; about?: string; age: number; since: number; leg?: Leg; legAge: number; anew: number; pushes?: boolean; soon?: Camera; roams?: boolean; rides?: boolean };
// A shot that has been tried out: it is made again when it comes on.
type Tried = { offer: Offer; salt: number; value: number };

export class StreetDirector {
  private last = -Infinity;
  private began = -Infinity;
  private end = 0;
  private take?: Take;
  // The still picture that is on, or was before the camera moved, and the one to come.
  private still?: Framing;
  private next?: Framing;
  private readonly operator = new Operator();
  private readonly guard = new Guard();
  private readonly rests = new Rests();
  readonly journey: Journey;
  private readonly scout = new Scout();
  private readonly finder: Finder;
  // Whom the camera is in, or was a moment ago.
  private inside?: string;
  private idle = 0;
  private behind = 0;
  // How far behind its way it is, and for how long there has been nothing to go on with.
  private lag = 0;
  private stuck = 0;
  private pause = 0;
  private gone = false;
  private alarm = -Infinity;
  private looked = -Infinity;
  // How many times it has chosen, and how many shots there have been, for the tools.
  private count = 0;
  takes = 0;
  private tried = 0;
  // What there is to choose from, the best first, what has been tried out of that, and whether
  // that was because of news.
  private queue: Offer[] = [];
  private list: Tried[] = [];
  private trying: Tried[] = [];
  private hot = false;
  // Whether it had better be somewhere else in this place by now.
  private hurries = false;
  // For how long whom it is about has not been in the picture, for how long all has been as it
  // should be, and when somebody was last heard.
  private missed = 0;
  private looks = 0;
  // How long there has been nobody in a view that is about nobody.
  private bare = 0;
  private glance = 0;
  private settled = 0;
  private heard = -Infinity;
  private shot = '';

  // `only` names a shot to stay with, for the tools.
  constructor(private readonly seed = 0, private readonly only?: string) {
    this.journey = new Journey(seed);
    this.finder = new Finder(seed);
  }

  // Where the film is, for the tools.
  get place() {
    const { place, to } = this.journey;
    return (place?.name ?? '') + (to ? ' > ' + to.name : '');
  }

  // `rolling` is whether pictures of a camera that moves are to be had.
  frame(seen: Stage, rolling = true): Cue {
    const { t } = seen, { operator, journey, scout } = this, gap = t - this.last, jumped = gap < 0 || gap > 1, dt = jumped ? 0 : gap;
    this.last = t;
    if (jumped) this.forget();
    const news = scout.look(seen);
    scout.shown.tick(t);
    if (!seen.space.ready() || !rolling) return this.stand(seen);
    // The first picture of all is a still one, and so is what was on while nobody could paint.
    if (!operator.seen) operator.begin({ ...(this.still ?? this.rests.next(seen.actors, this.salt())).camera });
    this.still = this.next = undefined;
    const eye = operator.seen!, stage: Stage = { ...seen, eye, near: (x, z) => !!this.only || Math.hypot(x - eye.x, z - eye.z) < SEES, rides: !!journey.to };
    const train = scout.abroad.expects(stage);
    journey.lure = train && 'station';
    journey.at(t, eye, stage.actors);
    const waits = !!train && train !== 'later' && journey.place?.name === 'station';
    if (waits) journey.linger(t, 12);
    journey.near = waits ? boards : undefined;
    // The train is nearly there, and the camera is not.
    const hurries = waits && train === 'now' && Math.hypot(eye.x - boards.x, eye.z - boards.z) > COMES_BY;

    if (stage.talking) this.heard = t;
    stage.space.trial(() => this.finder.look(stage, scout.shown, (at) => journey.holds(at), scout.paceOf));

    // Whoever is gone does not come back while it glides on.
    let picture = this.take && !this.gone ? this.film(this.take, stage, dt) : undefined;
    // They are gone, but not all of what they said has been read.
    if (!picture && this.take && this.talks(t)) picture = this.hold(stage, dt);
    const before = this.take, over = !picture || this.ends(stage, dt), soon = over || this.closing(t);
    if (hurries && !this.hot && !before!.roams && !before!.leg && !before!.rig.through?.() && !this.talks(t) && t - this.began > HASTE) this.roam(stage, boards);
    const wanted = over || this.take !== before ? undefined : news && this.interrupt(stage);
    if (wanted) this.gather(wanted, true);
    else if (!this.hot && !this.queue.length && t - this.looked > (soon ? (this.list.length ? EARLIER : AGAIN) : READY)) this.gather(this.offers(stage));
    if (this.queue.length) this.tryOut(stage, soon || this.hot ? AT_ONCE : 1);
    if (!this.queue.length && !this.list.length) this.hot = false;
    // What cannot wait is on as soon as it is known which shot of it is the best.
    if (this.list.length && (over || !this.queue.length) && (over || this.shot === 'hover' || this.hot || (soon && (this.hurries || (journey.to && !before?.rides && this.list[0].offer.rides))))) this.start(stage);
    // As long as there is something left to try it goes on with what it has.
    const goesOn = picture && (this.list.length || this.queue.length) && t < this.end + GRACE && this.behind < 2 * GIVES_UP;
    if (over && !goesOn && before && this.take === before && !before.roams && !this.inside && this.behind < GIVES_UP && this.pause < PAUSES) {
      this.pause += dt || 1e-3;
      this.gone ||= !picture;
      picture ??= this.hold(stage, dt, GLIDES);
    } else if (over && this.take === before && !goesOn && (!before?.roams || !picture || t > this.end)) this.roam(stage);
    const fresh = this.take !== before;
    if (fresh || !picture) picture = this.film(this.take!, stage, before && picture ? 0 : dt) ?? { camera: camera(eye) };
    return { moving: picture, fresh, soon: this.take?.leg && this.take.soon, shot: this.shot };
  }

  // Whether the shot is nearly over, or it had better go along with somebody now.
  private closing(t: number) {
    this.hurries = false;
    const { take, journey } = this, { near } = journey, eye = this.operator.seen!;
    if (this.talks(t) || take!.leg || take!.rig.through?.()) return false;
    if (near && t - this.began > LETS_GO && Math.hypot(eye.x - near.x, eye.z - near.z) > COMES_BY) return (this.hurries = true);
    return t > this.end - EARLIER || !!take!.roams || (!!journey.to && !take!.rides && t - this.began > LETS_GO);
  }
  private talks(t: number) {
    return t - this.heard < LINGERS;
  }

  // The still shot is on screen.
  cut(t = this.last) {
    if (!this.next) return;
    this.still = this.next;
    this.next = this.take = undefined;
    this.began = t;
    this.end = t + STAY[0] + (this.salt() % (STAY[1] * 10)) / 10;
    this.shot = 'still';
  }

  private salt(n = 0) {
    return hash(this.seed + this.count * 157 + this.tried * 3571 + n * 7919);
  }

  // Time has jumped. The camera is where it was, but whoever it was with is somewhere else.
  private forget() {
    this.take = this.next = this.inside = undefined;
    this.queue.length = this.list.length = this.trying.length = 0;
    this.finder.forget();
    this.operator.rest();
    this.scout.abroad.forget();
    this.scout.shown.forget();
    this.alarm = this.looked = this.heard = -Infinity;
    this.idle = this.behind = this.lag = this.pause = this.missed = this.settled = this.bare = 0;
    this.gone = false;
  }

  // Nobody can paint what a moving camera sees: it stays where it is. If that goes on, there is
  // nothing for it but to look at the street from somewhere else.
  private stand(stage: Stage): Cue {
    const { operator, still } = this, { t } = stage;
    this.take = undefined;
    this.queue.length = this.list.length = this.trying.length = 0;
    operator.rest();
    if (!this.next && (!still || t > this.end)) {
      const eye = operator.seen;
      this.count++;
      // From where it is the first time, and never again from there.
      this.next = !still && eye ? { camera: camera(eye) } : this.rests.next(stage.actors, this.salt());
      if (still && eye) operator.begin({ ...this.next.camera });
    }
    return { next: this.next, shot: this.shot };
  }

  // One picture of a take: where it would have the camera, and where that is by then.
  private film(take: Take, stage: Stage, dt: number): Framing | undefined {
    const { operator, guard } = this, { rig } = take;
    let { leg } = take;
    // A leg that has to wait for the camera is waited for by the shot as well, or that would go off
    // without it.
    const [near, far] = WAITS_FOR, waits = leg ? clamp(1 - (this.lag - near) / (far - near), SLOWEST) : 1;
    take.age += dt * waits * (leg ? EARLY : 1);
    const wants = rig.at(stage, take.age, dt);
    if (!wants) return;
    const there: Eye = wants.camera;
    let to = there;
    this.stuck = leg && this.lag > WAITS_FOR[0] && Math.hypot(...operator.speed) < 1 ? this.stuck + dt : 0;
    if (leg && this.stuck > STUCK && take.anew < ANEW) {
      const other = this.way(stage, rig, wants, take.about);
      this.stuck = 0;
      // The last resort: a twig or two is in the way, and it had better be out of there.
      take.pushes = take.anew++ > 0;
      if (other) {
        [take.leg, take.legAge, this.lag, this.behind] = [leg = other, 0, 0, 0];
        this.end += other.takes / 2;
        operator.another();
      }
    }
    if (leg) {
      take.legAge += dt * waits;
      to = leg.at(take.legAge, there);
      if (take.legAge >= leg.takes) take.leg = undefined;
    }
    const held = !leg && (!!wants.hide || !!rig.held?.()), { space } = stage;
    // In somebody's head, or in what they sit in, there is no room to be had.
    const own = Math.hypot(operator.seen!.x - there.x, operator.seen!.height - there.height, operator.seen!.z - there.z) < IN ? wants.hide : undefined;
    const way = leg && ((soon: number) => leg.ahead(take.legAge, there, soon));
    const eye = operator.move(guard.keep(stage, to, operator.speed, dt, held, way, rig.family === 'inside' ? rig.subject?.actor : undefined), dt, held, own || rig.through?.() ? undefined : (x, z, y, wide) => {
      const r = leg && take.pushes ? Math.min(wide, TWIGS) : wide;
      // What rides along is as low as whoever carries it has it, uphill as well.
      return y > ground(x, z, y) + (held ? SKIMS : LOW) && space.free(x, z, y, r) && !postAt(stage.actors, x, z, y, r + 0.1);
    });
    const gap = Math.hypot(eye.x - there.x, eye.height - there.height, eye.z - there.z), late = Math.hypot(eye.x - to.x, eye.z - to.z);
    this.lag = late;
    this.behind = late > LOST ? this.behind + dt / (leg ? PERSISTS : 1) : 0;
    const hide = own ?? within(stage.actors, eye), { subject } = rig;
    this.inside = hide?.key;
    // Whether whom it is about can be seen, a few times a second.
    if (subject && !own && !rig.through?.()) {
      if ((this.looks += dt) >= LOOKS) {
        this.missed = take.leg || sees(stage, eye, subject.actor, 1) ? 0 : this.missed + this.looks;
        this.looks = 0;
      }
    } else this.missed = 0;
    // And whether anybody is left in a view that is about nobody. On the platform it waits for a train.
    if (subject || rig.family === 'inside' || take.leg || take.roams || rig.through?.()) this.bare = this.glance = 0;
    else if ((this.glance += dt) >= LOOKS) {
      this.bare = livesIn(stage, eye) < 0.25 ? this.bare + this.glance : 0;
      this.glance = 0;
    }
    // Nobody begins to talk while the camera is on its way, or to one that stays behind.
    const stays = !!subject && !take.leg && !take.roams && gap < 1.2 && !this.missed && (rig.steady?.() ?? rig.family !== 'tripod') && stage.t < this.end - 1;
    this.settled = stays ? this.settled + dt : 0;
    // Somebody is about to say something: from now on it stays for that.
    if (stage.eager && this.settled > SETTLED && this.settled < SETTLED + BEGINS) this.heard = stage.t;
    return { camera: camera(eye), ready: this.settled > SETTLED, hide, about: rig.subject?.actor.key, cast: wants.cast, overlay: own && gap < SEATED ? wants.overlay : undefined };
  }

  // It comes to rest where it is, and looks where it looked.
  private hold(stage: Stage, dt: number, halts = HALTS): Framing {
    const { operator } = this, eye = operator.seen!, slow = Math.exp(-halts * dt) * dt, [vx, vy, vz] = operator.speed, [turns, tilts] = operator.spin;
    const next = operator.move({ ...eye, x: eye.x + vx * slow, z: eye.z + vz * slow, height: eye.height + vy * slow, angle: eye.angle + turns * slow, pitch: eye.pitch + tilts * slow }, dt, false, (x, z, y, r) => y > ground(x, z, y) + LOW && stage.space.free(x, z, y, r));
    return { camera: camera(next), about: this.take!.rig.subject?.actor.key, hide: within(stage.actors, next) };
  }

  // Whether it is time for something else.
  private ends(stage: Stage, dt: number) {
    const { t, eye } = stage, { take, journey } = this, subject = take!.rig.subject;
    if (take!.rig.through?.()) return false;
    // Nobody is left in the middle of a word.
    if (this.talks(t)) return t > this.end + HEARS;
    if (this.behind > GIVES_UP) return true;
    // Nor does it go with anybody to where the world ends.
    if (subject && leaving(eye!, subject)) return true;
    if (take!.leg) return false;
    if (t > this.end || this.missed > MISSED || (this.bare > BARE && t - this.began > 8 && !this.only)) return true;
    // Out of a car or of somebody's head it can only get as long as there is sky above them.
    if (subject && take!.rig.family === 'inside' && !this.sky(stage, subject)) return true;
    // They do not get on, and it wants to.
    if (journey.waited(t) > WAITS && !take!.roams && t - this.began > 12) return true;
    // Whoever is followed waits at a light. Nobody needs to see that for long.
    const waits = subject && !take!.rig.patient && subject.speed < 0.4 && take!.rig.name !== 'portrait';
    this.idle = waits ? this.idle + dt : 0;
    if (this.idle > 6 && t - this.began > 9) return true;
    // Nor does it go along with somebody out of the place that it is to stay in.
    return !!subject && !this.only && !journey.holds(eye!, 1.55) && !journey.leads(eye!, subject.speed * Math.cos(subject.angle), subject.speed * Math.sin(subject.angle));
  }

  private sky({ space }: Stage, { x, z, speed, angle, actor }: Subject) {
    return openAbove(space, x, z, land(x, z) + actor.y + tallness(actor), speed * Math.cos(angle), speed * Math.sin(angle), 1.5);
  }

  // What cannot wait for the end of the shot that is on.
  private interrupt(stage: Stage) {
    const { t } = stage, { take } = this, age = t - this.began, since = t - this.alarm, { shown } = this.scout;
    if (this.only || this.hot || age < HASTE || take?.leg || take?.rig.through?.() || this.talks(t)) return;
    const patient = age >= (take?.rig.patient && !take.roams ? LONGER : PATIENCE) && since >= QUIET;
    const hot = this.scout.urgent(stage).filter(({ hot, about, heat, rig, story }) =>
      hot && (heat >= SPECTACLE ? shown.since(rig) > ENOUGH : patient && (story ? about !== take?.about : !shown.told(about))));
    return hot.length ? this.ranked(stage, hot) : undefined;
  }

  private gather(offers: Offer[], hot = false) {
    this.queue = offers.slice(0, TRIES);
    this.trying = [];
    // Of what was ready before nothing is, once there is news.
    if (hot) this.list = [];
    this.hot = hot && offers.length > 0;
    this.looked = this.last;
    this.count++;
  }
  private offers(stage: Stage) {
    const { journey, take } = this, offers = this.scout.offers(stage);
    this.finder.offers(offers);
    const all = this.ranked(stage, offers);
    // It has seen enough here. With nobody to go along with, it flies.
    if (journey.to && !take?.roams && journey.waited(this.last) > RIDES) return all.filter(({ rides, goes }) => rides || goes);
    return all;
  }

  // What there is to see near the camera, the best first.
  private ranked(stage: Stage, offers: readonly Offer[]) {
    const { journey, only } = this, { near } = journey, { shown, paceOf } = this.scout, eye = stage.eye!, there = new Map<string, Actor>();
    for (const actor of stage.actors) if (actor.key) there.set(actor.key, actor);
    const list: { offer: Offer; score: number }[] = [];
    offers.forEach((offer, i) => {
      if (offer.rare && !only) return;
      if (only) return void (offer.rig === only && list.push({ offer, score: this.salt(i + 2) % 100 }));
      const at = whereOf(offer, there), far = at ? Math.hypot(at.x - eye.x, at.z - eye.z) : NEAR / 2, pace = paceOf(offer.about), speed = pace ? Math.hypot(pace.vx, pace.vz) : 0;
      if (far > (offer.hot ? HOT : NEAR)) return;
      const indoors = !offer.hot && !!at && (stage.left?.(offer.about) ?? Infinity) < GOING;
      let score = offer.heat + shown.bias(offer) - (indoors ? GOES_IN : 0) + (this.salt(i + 2) % 160) / 10 - METRE * far;
      if (near && at) score += CLOSER * (Math.hypot(eye.x - near.x, eye.z - near.z) - Math.max(COMES_BY / 2, Math.hypot(at.x - near.x, at.z - near.z)));
      if (offer.goes) score += journey.to ? HITCH : 0;
      else if (journey.to && at && pace && speed > 2 && offer.family !== 'tripod' && offer.family !== 'inside' && journey.leads(at, pace.vx, pace.vz)) {
        // With somebody who goes there, and who gets on.
        list.push({ offer: { ...offer, rides: true }, score: score + HITCH });
        return;
      } else if (at && !journey.holds(at)) return;
      else {
        score -= LEAVES * speed;
        if (at && pace && speed > 1.5 && offer.family !== 'tripod' && !journey.holds({ x: at.x + AHEAD * pace.vx, z: at.z + AHEAD * pace.vz }, 1.35)) score -= GONE;
      }
      list.push({ offer, score });
    });
    return list.sort((a, b) => b.score - a.score).map(({ offer, score }) => ({ ...offer, score }));
  }

  // A shot as it would begin just now, or nothing if that is no way to begin. Out in the town only
  // what is there already is looked at: the rest comes, and soon.
  private setUp(stage: Stage, offer: Offer, salt: number) {
    const make = () => {
      const rig = offer.make(salt), first = rig.at(stage, 0, 0);
      return first && sound(stage, rig, first) && !(rig.family === 'inside' && rig.subject && !this.sky(stage, rig.subject)) ? { rig, first } : undefined;
    };
    return this.only || offer.hot ? make() : stage.space.trial(make);
  }

  // What the pictures of the next few would be, and what each of them is worth.
  private tryOut(stage: Stage, count: number) {
    const { trying: list, queue, hot } = this, eye = stage.eye!;
    for (let n = 0; n < count && queue.length; n++) {
      const offer = queue.shift()!, salt = (this.tried++, this.salt(1)), made = this.setUp(stage, offer, salt);
      if (!made) continue;
      const { rig, first } = made;
      // What is far behind them may be anything.
      const { subject } = rig;
      let value = 0;
      stage.space.trial(() => (value = (offer.score ?? offer.heat) + judge(stage, rig, first.camera, !!first.hide) + (subject && !this.inside && sees(stage, eye, subject.actor, 0.95) ? HANDS_OVER : 0)));
      list.push({ offer, salt, value });
    }
    if (list.length >= ENOUGH_GOOD || (hot && list.length > 2)) queue.length = 0;
    if (!queue.length) this.list = list.sort((a, b) => b.value - a.value);
  }

  // The best one that the camera can get to.
  private start(stage: Stage) {
    const { list } = this;
    this.hot = false;
    for (let n = 0; n < AT_ONCE && list.length; n++) {
      const { offer, salt } = list.shift()!, made = this.setUp(stage, offer, salt);
      if (!made) continue;
      const { rig, first } = made;
      if ((rig.subject && leaving(stage.eye!, rig.subject)) || !this.go(stage, rig, first, offer.about, offer.hot ? HOT : NEAR)) continue;
      this.take!.rides = offer.rides || offer.goes;
      this.scout.shown.begin(offer);
      this.scout.shown.stands(first.camera);
      if (offer.hot) this.alarm = stage.t;
      list.length = this.queue.length = 0;
      return;
    }
  }

  // The way there from where the camera is just now, if there is one.
  private way(stage: Stage, { subject, family, through }: Rig, { camera: to, hide }: Framing, about?: string) {
    const { operator } = this, gaze = subject ? Math.hypot(subject.x - to.x, subject.z - to.z) : undefined, down = (family === 'inside' && !through) || !!hide, up = !!this.inside;
    // Lamps and signals are nobody's walls, nor is whoever drives there, but it goes round them as well.
    const poles = stage.actors.filter(({ kind }) => kind === 'pole'), cars = driven(stage.actors, this.scout.paceOf, family === 'inside' ? about : undefined);
    const room = { driven: cars, free: (x: number, z: number, y: number, r?: number) => stage.space.free(x, z, y, r) && !postAt(poles, x, z, y, POST) };
    const by = (ends: Parameters<typeof passage>[6]) => passage(room, operator.seen!, operator.speed, to, alongWith(subject), gaze, ends, operator.spin);
    // Into somebody's eyes from above, or else from where it is: nobody sees them from there on.
    return by({ up, down }) ?? (down ? by({ up }) : undefined);
  }

  private go(stage: Stage, rig: Rig, first: Framing, about?: string, most = Infinity, roams = false) {
    const { operator } = this, { subject } = rig, { camera: to } = first, eye = operator.seen!, far = Math.hypot(to.x - eye.x, to.z - eye.z);
    // Whoever only wants to see one kind of shot does not wait for the way there.
    const jumps = this.only && !roams, from = { ...eye };
    if (jumps && far > NEAR) operator.begin({ ...to });
    else if (far > most) return false;
    const along = alongWith(subject), leg = roams ? undefined : this.way(stage, rig, first, about);
    if (jumps && !leg) operator.begin({ ...to });
    else if (!roams && (!leg || beyond({ x: to.x + along[0] * leg!.takes, z: to.z + along[2] * leg!.takes }))) {
      if (jumps) operator.begin(from);
      return false;
    }
    if (leg && !jumps && !this.only && stage.space.trial(() => dull(stage, leg, to))) return false;
    const soon = leg && camera({ ...to, x: to.x + along[0] * leg.takes, z: to.z + along[2] * leg.takes });
    this.take = { rig, about, age: 0, since: stage.t, leg, legAge: 0, anew: 0, soon, roams };
    this.takes++;
    this.began = stage.t;
    // A shot of somebody has no end of its own, but for those that know it.
    this.end = stage.t + (leg ? leg.takes : 0) + (subject && !rig.patient ? Math.max(STICKS, MORE * rig.length) : rig.length);
    this.idle = this.behind = this.lag = this.pause = this.missed = this.settled = this.bare = 0;
    this.gone = false;
    this.shot = rig.name;
    this.guard.release();
    operator.another();
    return true;
  }

  // Nothing to follow: on to the next place, or a look around. If that was no use, it goes to
  // where most is going on.
  private roam(stage: Stage, there?: Spot) {
    const { journey, operator } = this, eye = operator.seen!, place = journey.place!, salt = this.salt(3), looked = this.shot === 'hover';
    let to: Spot | undefined = there ?? journey.to ?? (journey.holds(eye, 1.4) ? undefined : place);
    if (!to && looked) {
      to = busiest(stage.actors, place) ?? place;
      if (Math.hypot(to.x - eye.x, to.z - eye.z) < NEARBY) to = undefined;
    }
    const rig = to && !this.inside ? travel(eye, to, salt) : hover(eye, operator.speed, place, stage.space), first = rig.at(stage, 0, 0);
    if (first) this.go(stage, rig, first, undefined, Infinity, true);
  }
}

// Whether there is only a wall to look at on the way, or the ground right below.
const WAYS = [0.25, 0.45, 0.65] as const, BLANK = 0.1, STEEP = 1;
const dull = (stage: Stage, leg: Leg, to: Eye) => WAYS.some((u) => {
  const eye = leg.at(u * leg.takes, to);
  return depthOf(stage, eye) < BLANK || (eye.pitch > STEEP && to.pitch < STEEP && eye.height - land(eye.x, eye.z) < 5);
});

// Whether they take the camera with them to where the world ends.
const leaving = (eye: Eye, { speed, angle }: Subject) => beyond(eye) && beyond({ x: eye.x + 4 * speed * Math.cos(angle), z: eye.z + 4 * speed * Math.sin(angle) });
// How fast whom it is about goes.
const alongWith = (subject?: Subject): Speed => (subject ? [subject.speed * Math.cos(subject.angle), 0, subject.speed * Math.sin(subject.angle)] : [0, 0, 0]);
const camera = (eye: Eye): Camera => frame(eye).camera;

// Whether a take can begin like this: not in a wall nor in somebody's boot, and with
// something to see.
function sound({ space, actors }: Stage, rig: Rig, { camera: { x, z, height } }: Framing) {
  if (!Number.isFinite(x + z + height) || rig.blind?.()) return false;
  if (rig.family === 'inside') return true;
  return space.free(x, z, height, 0.6) && vehicle(actors, x, z, 0.3, rig.subject?.actor) + land(x, z) < height;
}
