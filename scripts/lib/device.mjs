// A device that is slower than this computer, played on a clock of its own.
//
// The street is painted for real, and what each frame and each plate cost is multiplied.
// The page's own pacing (lib/street/pace.ts) and its own crew then live with that: which
// refresh of the screen a frame makes, which plate is late, when the picture is made
// smaller. Nothing waits, so a minute of the street takes ten seconds. How often a picture
// comes is nearly the same every time, however busy this computer is. How much of the time it
// is large is not, on a device that can only just do it: one cut more or less is a fifth of a
// minute. Ask with more than one `--seed` there, and with nothing else running.
//
// Left out is what a page shares its processors with. `browser` is a guess at that.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import path from 'node:path';
import { HERE } from './checkout.mjs';

// Something that always takes as long, and that a slower core is slower at by as much as it is
// at the street: a few rows of texture behind a depth test, and a crowd that looks at each
// other. Arithmetic alone is not: there a slow core of a Mac loses half as much.
function yardstick() {
  const depth = new Float32Array(1 << 18), pixels = new Uint32Array(1 << 18), texels = new Uint8Array(1 << 14).map((_, i) => i * 7);
  const crowd = Array.from({ length: 400 }, (_, i) => ({ x: (i * 3.7) % 91, z: (i * 7.1) % 83, vx: 0.1, vz: 0.2, kind: i % 3 ? 'car' : 'bus', r: 1 + (i % 4) }));
  let turn = 0, sum = 0;
  return () => {
    turn = (turn + 1) % 16;
    for (let y = 0; y < 60; y++) {
      let i = y * 4096 + turn * 61, u = y * 37, v = y * 91, near = 1 + turn;
      for (const end = i + 600; i < end; i++, near += 0.001, u += 311, v += 177) {
        if (near <= depth[i] - 14) continue;
        pixels[i] = 0xff000000 | (texels[((v >> 5) & 0x3f80) | ((u >> 6) & 127)] * 257);
        depth[i] = near;
      }
    }
    for (let i = 0; i < crowd.length; i += 24) for (let j = 0, p = crowd[i]; j < crowd.length; j++) {
      const o = crowd[j], dx = o.x - p.x, dz = o.z - p.z;
      if (o === p || (Math.abs(dx) > 30 && o.kind === 'car')) continue;
      const far = Math.hypot(dx, dz);
      sum += far < o.r + 2 ? Math.atan2(dz, dx) * o.vx : far > 20 ? 1 : o.vz / far;
    }
    return sum;
  };
}

// Times a piece of work by what the thread spent on it, as if this processor were at its
// best: a laptop moves a program between fast and slow cores, and that is a factor of two.
// `best` is what the yardstick takes on a fast one.
export function stopwatch(best = Infinity) {
  const measure = yardstick(), lately = [], EVERY = 3;
  const spent = (since) => {
    const { user, system } = process.threadCpuUsage(since);
    return (user + system) / 1000;
  };
  let speed = 1, asked = 0;
  const probe = () => {
    const began = process.threadCpuUsage();
    measure();
    lately.push(spent(began));
    if (lately.length > 9) lately.shift();
    const now = lately.toSorted((a, b) => a - b)[lately.length >> 1];
    if (now < best) best = now;
    speed = best / now;
  };
  // The first ones are slow, because the code is new.
  for (let i = 0; i < 1500; i++) probe();
  return {
    // To hand to another process.
    get best() { return best; },
    time(work) {
      if (asked++ % EVERY === 0) probe();
      const began = process.threadCpuUsage(), result = work();
      return { result, ms: spent(began) * speed };
    },
  };
}

// What the yardstick takes on the fastest core of this computer: the least that has ever been
// seen here, since a run may never get one.
export function fastest(file = path.join(HERE, '.cache', 'yardstick.json')) {
  const processor = cpus()[0]?.model ?? '';
  let kept;
  try { kept = JSON.parse(readFileSync(file, 'utf8')); } catch { /* The first time here. */ }
  const { best } = stopwatch(kept?.processor === processor && kept.best > 0 ? kept.best : Infinity);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify({ processor, best }));
  return best;
}

// The page for so many seconds, on a device this many times slower with so many workers.
// Returns every picture that came on screen: when, how wide, and the work it was.
//   parts    { Crew, StreetCadence, Projector, Reel } of the version of the engine to play.
//            Without the last two it made each picture at the moment it was needed.
//   makers   what each worker paints plates with
//   open     (crew) => the street, as { street, paint(seconds) }
//   time     from a stopwatch
export async function onDevice(parts, { slower, seconds, makers, open, time, refresh = 1000 / 60, browser = 2 }) {
  const cadence = new parts.StreetCadence(null), asked = [], answers = [], free = makers.map(() => 0);
  const crew = new parts.Crew(makers.map((maker, hand) => {
    const ask = (work, answer) => asked.push({ hand, work, answer });
    return {
      warm: (light) => ask(() => maker.warm(light), (took) => crew.ready(hand, took * slower)),
      make: (order, buffer) => ask(() => maker.make(order, buffer), (_, took) => crew.delivered(hand, order.id, buffer, took)),
      soon: (place, number) => ask(() => maker.prepare(place), (all) => crew.prepared(hand, number, all)),
    };
  }));
  const { street, paint } = await open(crew), pictures = [], plates = [];
  // What the page has been sent by now.
  const read = (now) => {
    answers.sort((a, b) => a.at - b.at);
    while (answers.length && answers[0].at <= now) answers.shift().say();
  };
  // One picture for this moment, begun at `now`. The workers begin on what they were sent,
  // each when it is done with the last.
  const make = (moment, now) => {
    street.resize?.(cadence.full);
    const { result: { world }, ms } = time(() => paint(moment / 1000)), work = ms * slower;
    for (const { hand, work, answer } of asked.splice(0)) {
      const { result, ms } = time(work), took = ms * slower, at = (free[hand] = Math.max(free[hand], now) + took);
      answers.push({ at, say: () => answer(result, took) });
      if (result?.order) plates.push({ at, zoom: result.order.zoom, took });
    }
    if (world) cadence.record(work, world.width === 640);
    return { wide: world?.width, work };
  };

  const at = { slower, seconds, refresh, browser, cadence, street, answers, read, make, pictures };
  if (parts.Reel) ahead(new parts.Reel(), new parts.Projector(), at);
  else inTime(at);
  return { pictures, plates };
}

// Every picture at the refresh it is for, by the thread that also shows it.
function inTime({ seconds, refresh, browser, cadence, read, make, pictures }) {
  // When the page has nothing to do any more.
  let idle = 0;
  for (let tick = 0; tick * refresh < seconds * 1000; tick++) {
    const stamp = tick * refresh;
    if (stamp < idle) continue;
    read(stamp);
    if (!cadence.due(stamp, false)) continue;
    const { wide, work } = make(stamp, stamp);
    idle = stamp + work + browser;
    if (wide) pictures.push({ at: stamp, wide, work });
  }
}

// Some in hand, and somebody else to show them: what components/street-dashboard.tsx does.
function ahead(reel, projector, { seconds, refresh, browser, cadence, street, answers, read, make, pictures }) {
  const coming = [];
  let idle = 0, starved = false;
  // All that the page does before `until`.
  const work = (until) => {
    while (idle < until) {
      read(idle);
      const moment = reel.next(idle, cadence.stays, cadence.beat);
      if (moment !== undefined && (starved || !street.waits(moment / 1000))) {
        starved = false;
        const picture = make(moment, idle), every = cadence.stays;
        idle += picture.work + browser;
        reel.add(moment);
        coming.push({ at: idle, every, picture });
      } else idle = Math.min(until, answers[0]?.at ?? Infinity);
    }
  };
  for (let tick = 0; tick * refresh < seconds * 1000; tick++) {
    const stamp = tick * refresh;
    work(stamp);
    while (coming.length && coming[0].at <= stamp) {
      const { every, picture } = coming.shift();
      projector.add(picture, every);
    }
    const on = projector.turn(stamp);
    if (on) {
      if (on.wide) pictures.push({ at: stamp, wide: on.wide, work: on.work });
      // The page hears of it as soon as it listens.
      answers.push({ at: stamp, say: () => { reel.on(stamp); cadence.heard(projector.refresh); cadence.shown(stamp, false, reel.waiting); } });
    } else if (projector.dry) answers.push({ at: stamp, say: () => { starved = true; } });
  }
}

const part = (values, share) => values.toSorted((a, b) => a - b)[Math.min(values.length - 1, Math.floor(values.length * share))] ?? 0;

// What a viewer had of it, after the first `skip` seconds: pictures a second, how much of the
// time at the full size, and how long one in a hundred stayed on at least. And what the device
// was at: the usual picture and one in twenty, and the usual plate of either size, in its own
// milliseconds.
export function verdict({ pictures, plates }, seconds, skip) {
  const on = pictures.filter(({ at }) => at >= skip * 1000), end = seconds * 1000, long = on.map(({ at }, i) => (on[i + 1]?.at ?? end) - at);
  const sharp = on.reduce((sum, { wide }, i) => sum + (wide === 640 ? long[i] : 0), 0), works = on.map(({ work }) => work);
  const took = (zoom) => part(plates.filter((plate) => plate.at >= skip * 1000 && plate.zoom === zoom).map((plate) => plate.took), 0.5);
  return { rate: on.length / (seconds - skip), full: sharp / (end - skip * 1000), longest: part(long, 0.99), usual: part(works, 0.5), work: part(works, 0.95), plate: took(1), small: took(2) };
}
