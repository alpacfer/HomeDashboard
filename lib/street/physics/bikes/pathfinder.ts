// How a rider finds the way to a place beside the track, and out again. There are no
// ways laid out for that. They look at what is there now, the walls and posts and also
// the bicycles and people that stand about, think of a bend that would take them there,
// and ride the first one that the whole bicycle fits through. If something has been put
// in the way since, they think again from where they are.
import { now, type ObjectState } from '../body';
import type { Crowd } from '../cars/sight';
import { Draft } from '../cars/network';
import type { Pose } from '@/lib/street/traffic';
import { chance, type Cyclist } from './rider';
import { passing, type Spot } from './parking';
import { NOSE, REAR, STEP, choices, lay, type Track } from './tracks';

// What stands near enough to matter: its middle, the way it lies, and half its size.
const MOST = 96;
const bx = new Float64Array(MOST), bz = new Float64Array(MOST), bc = new Float64Array(MOST), bs = new Float64Array(MOST);
const bl = new Float64Array(MOST), bw = new Float64Array(MOST);
let blocks = 0;
function note(o: ObjectState, x: number, z: number, reach: number) {
  if (Math.hypot(o.x - x, o.z - z) < reach + o.radius) stands(o, o.c, o.s);
}
function stands(o: { x: number; z: number; length: number; width: number }, c: number, s: number) {
  if (blocks >= MOST) return;
  bx[blocks] = o.x;
  bz[blocks] = o.z;
  bc[blocks] = c;
  bs[blocks] = s;
  bl[blocks] = o.length / 2;
  bw[blocks++] = o.width / 2;
}
function look(d: Cyclist, o: ObjectState, { x, z, things }: Spot, crowd: Crowd) {
  blocks = 0;
  const { solid } = crowd;
  for (let i = 0; i < solid.length; i++) note(solid[i], x, z, 16);
  if (things) for (const b of things) stands(b, Math.cos(b.angle), Math.sin(b.angle));
  for (let i = 0; i < crowd.count; i++) {
    const b = crowd.who[i];
    // Whoever moves is gone by then, or is given way to on the way.
    if (b !== o && b.ownerOf !== d.key && Math.abs(b.vx) + Math.abs(b.vz) < 0.3) note(b, x, z, 16);
  }
}

// How much room there is beside the middle of the bicycle when the back wheel is here.
const AT = [-0.3, 0.2, 0.7, 1.15, NOSE - 0.06];
function room(x: number, z: number, c: number, s: number) {
  let least = 9;
  for (let i = 0; i < blocks; i++) {
    const ox = x - bx[i], oz = z - bz[i];
    if (Math.abs(ox) + Math.abs(oz) > bl[i] + bw[i] + 5) continue;
    for (let k = 0; k < AT.length; k++) {
      const dx = ox + AT[k] * c, dz = oz + AT[k] * s;
      const u = Math.abs(dx * bc[i] + dz * bs[i]) - bl[i], v = Math.abs(dz * bc[i] - dx * bs[i]) - bw[i];
      const gap = u <= 0 || v <= 0 ? Math.max(u, v) : Math.sqrt(u * u + v * v);
      if (gap < least) least = gap;
    }
  }
  return least;
}

// A bend from one place and heading to another, as points of the back wheel, and how
// much room there is at each.
const LONGEST = 96;
const px = new Float64Array(LONGEST), pz = new Float64Array(LONGEST), free = new Float64Array(LONGEST);
let points = 0;
// The sharpest that somebody rides at a crawl, and backs with both feet on the ground, as
// one part in so many metres; and half of a handlebar with a little to spare.
const RIDES = 0.6, BACKS = 0.75, HALF = 0.3;
// They look for a bend with room to spare first, and squeeze through where there is none.
// Only then do they think of one over a high kerb.
const ROOMY = [0.42, HALF, HALF];
// On the way there nobody rides that near to a post: a hand's breadth is what they steer by.
const PASSES = 0.38, ENDS = 5;
let half = HALF, high = true;
function dare(k: number) {
  half = ROOMY[k];
  high = k > 1;
}
// Up a low kerb they ride, if they come to it at a crawl and not too much from the side, or
// the front wheel would slip along it. A high one they keep away from while they can.
const KERB = 0.03, HIGH = 0.1, ACROSS = 0.45;
function rides() {
  let last = now.surface(px[0], pz[0]);
  for (let i = 1; i < points; i++) {
    const height = now.surface(px[i], pz[i]), up = Math.abs(height - last);
    last = height;
    if (up < KERB) continue;
    if (up > HIGH) return false;
    // Which way it is highest from here is straight at it.
    const x = (px[i] + px[i - 1]) / 2, z = (pz[i] + pz[i - 1]) / 2, dx = px[i] - px[i - 1], dz = pz[i] - pz[i - 1];
    const u = now.surface(x + SIDE, z) - now.surface(x - SIDE, z), v = now.surface(x, z + SIDE) - now.surface(x, z - SIDE), steep = Math.hypot(u, v);
    if (steep > 0 && Math.abs(u * dx + v * dz) < ACROSS * steep * Math.hypot(dx, dz)) return false;
  }
  return true;
}
const SIDE = 0.35;
// `lead` and `tail` say how long it keeps the first heading, and how early it takes on
// the last one, as shares of the distance. `gear` is -1 for backing. Returns whether the
// bicycle gets through.
function bend(a: Pose, b: Pose, lead: number, tail: number, gear: 1 | -1) {
  const far = Math.hypot(b.x - a.x, b.z - a.z);
  const x1 = a.x + gear * lead * far * Math.cos(a.angle), z1 = a.z + gear * lead * far * Math.sin(a.angle);
  const x2 = b.x - gear * tail * far * Math.cos(b.angle), z2 = b.z - gear * tail * far * Math.sin(b.angle);
  const count = Math.min(LONGEST - 1, Math.ceil(far / 0.3) + 4), sharp = gear > 0 ? RIDES : BACKS;
  points = 0;
  for (let i = 0; i <= count; i++) {
    const t = i / count, r = 1 - t;
    const k0 = r * r * r, k1 = 3 * r * r * t, k2 = 3 * r * t * t, k3 = t * t * t;
    px[i] = k0 * a.x + k1 * x1 + k2 * x2 + k3 * b.x;
    pz[i] = k0 * a.z + k1 * z1 + k2 * z2 + k3 * b.z;
    // How the curve goes there, and how fast that changes.
    const vx = 3 * (r * r * (x1 - a.x) + 2 * r * t * (x2 - x1) + t * t * (b.x - x2));
    const vz = 3 * (r * r * (z1 - a.z) + 2 * r * t * (z2 - z1) + t * t * (b.z - z2));
    const wx = 6 * (r * (x2 - 2 * x1 + a.x) + t * (b.x - 2 * x2 + x1)), wz = 6 * (r * (z2 - 2 * z1 + a.z) + t * (b.z - 2 * z2 + z1));
    const v = Math.hypot(vx, vz);
    if (v < 1e-3 || Math.abs(vx * wz - vz * wx) > sharp * v * v * v) return false;
    if ((free[i] = room(px[i], pz[i], (gear * vx) / v, (gear * vz) / v)) < (i < ENDS || i > count - ENDS ? half : Math.max(half, PASSES))) return false;
  }
  points = count + 1;
  return high || rides();
}
const CALMLY = 2.1, SLOWLY = 1.6, BUMP = 1.15;
// Put the bend that has just been found into a way. To either side of it there is as much
// room as there is, up to half a metre.
function keep(draft: Draft, limit: number) {
  for (let i = 0; i < points; i++) {
    const side = Math.max(0, Math.min(0.5, free[i] - HALF - 0.05));
    // The kerb is at one wheel and then at the other.
    let up = 0;
    for (let k = Math.max(1, i - 1); k <= Math.min(points - 1, i + 4); k++) up = Math.max(up, Math.abs(now.surface(px[k], pz[k]) - now.surface(px[k - 1], pz[k - 1])));
    draft.add(px[i], pz[i], up > KERB ? Math.min(limit, BUMP) : limit, side, side);
  }
}

const from: Pose = { x: 0, z: 0, angle: 0 }, to: Pose = { x: 0, z: 0, angle: 0 };
// The back wheel on a way, `off` metres to the right of it.
function on(way: Track, at: number, off: number, out: Pose) {
  const i = Math.max(0, Math.min(way.count - 1, Math.round(at / STEP)));
  out.x = way.x[i] - off * way.s[i];
  out.z = way.z[i] + off * way.c[i];
  out.angle = Math.atan2(way.s[i], way.c[i]);
  return out;
}
// Where the back wheel comes to a stop of a bicycle that is left there, or `short` of it.
function hub(spot: Spot, short: number, out: Pose) {
  out.angle = spot.angle;
  out.x = spot.stopX - (REAR + short) * Math.cos(spot.angle);
  out.z = spot.stopZ - (REAR + short) * Math.sin(spot.angle);
  return out;
}

// The bends that somebody thinks of: how many metres before the place they leave the
// track, and how round it is. Whoever is in a hurry cuts it finer.
const LONG = [9, 7.6, 6.4, 5.4, 4.5, 3.7, 3, 2.4], ROUND = [0.42, 0.55, 0.34, 0.68];
// How far before the place somebody begins to look for the way there.
export const begins = (d: Cyclist) => 11.5 + 0.35 * Math.max(0, d.speed);

// A way from the track, or from wherever they are, to where they want to leave it.
// `ends` is where on it the back wheel stops.
export const found = { ends: 0 };
// `astray` is for whoever has left the track already.
export function wayIn(d: Cyclist, o: ObjectState, spot: Spot, crowd: Crowd, astray = false): Track | undefined {
  look(d, o, spot, crowd);
  hub(spot, 0.7, to);
  const { way } = d, pass = astray ? -1 : passing(way, spot), first = d.at + 0.4 + 0.25 * Math.max(0, d.speed), whim = Math.floor(chance(d) * 2) + (d.nerve > 0.6 ? 1 : 0);
  for (let k = 0; k < ROOMY.length * LONG.length; k++) {
    dare(Math.floor(k / LONG.length));
    const starts = pass >= 0 ? pass - LONG[(k + whim) % LONG.length] : first;
    if (starts < first - 1e-6) continue;
    on(way, starts, d.off, from);
    for (let n = 0; n < ROUND.length; n++) {
      if (!bend(from, to, ROUND[n], ROUND[(n + k) % ROUND.length], 1)) continue;
      const draft = new Draft();
      for (let at = d.at - 1; at < starts; at += STEP) {
        const p = on(way, at, d.off, from);
        draft.add(p.x, p.z, 4, 0.25, 0.25);
      }
      keep(draft, CALMLY);
      // On into the place, and a little further for whoever looks ahead.
      for (const more of [-0.35, 0, 0.8]) {
        const p = hub(spot, -more, from);
        draft.add(p.x, p.z, CALMLY);
      }
      const into = lay('to ' + spot.kind + spot.index, draft);
      found.ends = (into.count - 1) * STEP - 0.8;
      return into;
    }
    // From where they are there is one beginning and no other.
    if (pass < 0) k += LONG.length - 1;
  }
  return undefined;
}

// Out again and onto the track, forwards if that goes, and otherwise backwards first.
const OUT = [8, 10, 6.5, 12, 14, 5];
function forwards(track: Track, start: Pose, pass: number) {
  for (let k = 0; k < ROOMY.length * OUT.length; k++) {
    dare(Math.floor(k / OUT.length));
    // The third time round it is the bends of the second again.
    const shape = k < 2 * OUT.length ? k : k - OUT.length;
    const joins = pass + OUT[k % OUT.length];
    on(track, joins, 0, to);
    for (let n = 0; n < ROUND.length; n++) if (bend(start, to, ROUND[n], ROUND[(n + shape) % ROUND.length], 1)) return joins;
  }
  return -1;
}
function join(track: Track, at: number, spot: Spot) {
  const draft = new Draft();
  keep(draft, CALMLY);
  for (let more = STEP; more <= 5; more += STEP) {
    const p = on(track, at + more, 0, from);
    draft.add(p.x, p.z, 4, 0.25, 0.25);
  }
  return lay('from ' + spot.kind + spot.index, draft);
}
const start: Pose = { x: 0, z: 0, angle: 0 }, back: Pose = { x: 0, z: 0, angle: 0 };
export function wayOut(d: Cyclist, o: ObjectState, spot: Spot, crowd: Crowd): Track[] | undefined {
  const track = d.plan ?? choices[spot.line][0].way(), pass = passing(track, spot);
  look(d, o, spot, crowd);
  start.x = o.x - REAR * o.c;
  start.z = o.z - REAR * o.s;
  start.angle = o.angle;
  let joins = forwards(track, start, pass);
  if (joins >= 0) return [join(track, joins, spot)];
  // The tail goes round to where they came from, as far as there is room for it.
  on(track, pass, 0, to);
  const over = Math.atan2(Math.sin(to.angle - start.angle), Math.cos(to.angle - start.angle));
  for (let k = 0; k < 9; k++) {
    const turn = over * [0.75, 0.45, 1][k % 3], far = 2.6 + 0.9 * Math.floor(k / 3), mean = start.angle + turn * 0.4;
    back.x = start.x - far * Math.cos(mean);
    back.z = start.z - far * Math.sin(mean);
    back.angle = start.angle + turn;
    dare(2);
    if (!bend(start, back, 0.4, 0.4, -1)) continue;
    joins = forwards(track, back, pass);
    if (joins < 0) continue;
    const last = join(track, joins, spot), draft = new Draft();
    // It was written over by the bend after it.
    dare(2);
    if (!bend(start, back, 0.4, 0.4, -1)) continue;
    keep(draft, SLOWLY);
    return [lay('back from ' + spot.kind + spot.index, draft, -1), last];
  }
  return undefined;
}
