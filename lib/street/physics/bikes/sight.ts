// What a rider sees on a look at the track, a few times a second, and which line they
// choose because of it. A bicycle is narrow, so there are always several lines to take:
// behind the slow one in front or past them, round a car in the way, beside somebody at
// a light. Each is judged by how fast it lets them go, and by what it costs.
//
// Everybody near is placed on the way ahead first, so that whoever comes round the next
// corner is ahead, and somebody in the street beside is not. What they do about it is in
// ./pilot.
import { now, type ObjectState } from '../body';
import type { Crowd } from '../cars/sight';
import { locate } from '../cars/ways';
import { EDGE, NOSE, TAIL } from './tracks';
import { ON, type Cyclist } from './rider';

// Whoever matters, in flat arrays. `near` is from the front wheel to the near end of
// them and `far` to the far end, `off` is where they are to the right of the way and
// `half` how far they reach from there, and then how fast they go along it and across.
const MOST = 48;
const near = new Float64Array(MOST), far = new Float64Array(MOST), off = new Float64Array(MOST), half = new Float64Array(MOST);
const along = new Float64Array(MOST), across = new Float64Array(MOST), room = new Float64Array(MOST);
// A car or a bus that is askew to the way fills only a corner of the box that `near`, `far` and
// `half` put round it: its middle, which way it points, and half its length and width. The
// width is 0 for whoever that box is good enough for.
const middle = new Float64Array(MOST), lies = new Float64Array(MOST), leans = new Float64Array(MOST), halfLong = new Float64Array(MOST), halfWide = new Float64Array(MOST);
const who: ObjectState[] = [];
let count = 0;

// Half of the handlebar, and how much room somebody wants beside them.
const HALF = 0.27;
const SPACE = { walker: 0.3, bike: 0.12, car: 0.34, bus: 0.42, parked: 0.3, wall: 0.12, pole: 0.12 };
// How sharply they cut over to another line, in metres to the side for each one ahead:
// little in full flight, and almost on the spot when they crawl.
const slant = (v: number) => 0.3 + 0.55 * Math.max(0, 1 - v / 2.5);
// Longer than this it matters which way somebody points, unless it is along the way or straight
// across it to within a few degrees.
const LARGE = 3, SQUARE = 0.1;
// How far ahead in time they compare one line with another.
const AHEAD = 5;

// Where somebody askew begins on the strip of the way from `low` to `high`, as they are now.
// They may point either way along it, which makes no difference to what they cover.
function begins(i: number, low: number, high: number) {
  const flip = lies[i] < 0 ? -1 : 1, c = lies[i] * flip, s = leans[i] * flip, long = halfLong[i], wide = halfWide[i], side = s < 0 ? -1 : 1;
  // The corner that is nearest, or as near to it as the strip and they themselves reach.
  const y = Math.max(low - off[i], -half[i], Math.min(high - off[i], half[i], side * wide * c - long * s));
  return middle[i] + Math.max((-long - y * s) / c, (y * c - side * wide) / s);
}
// How far it is to somebody askew for whoever takes the strip from `low` to `high`, with `beam`
// to spare on either side, and to where they are past them. Under 0 they are only beside.
const span = { first: 0, last: 0 };
function measure(i: number, low: number, high: number, beam: number, crosses: boolean) {
  let here = begins(i, low - beam, high + beam);
  // Too close beside the wheel to feel at ease is not in front of it, but whoever the
  // handlebar would run into is.
  if (here < 0 && low - HALF < off[i] + half[i] && high + HALF > off[i] - half[i]) here = begins(i, low - HALF, high + HALF);
  // `near` was put right for a wheel that touches them.
  span.first = here = Math.max(near[i], here);
  span.last = far[i];
  if (!crosses) return;
  // They sweep over what lies before their tail, the way they point. What is behind it they
  // have left already.
  const tail = halfLong[i] * Math.abs(leans[i]), from = Math.max(low - beam - off[i], across[i] > 0 ? -tail : -Infinity), to = Math.min(high + beam - off[i], across[i] > 0 ? Infinity : tail);
  if (from > to) return;
  const slope = lies[i] / leans[i], wide = halfWide[i] / Math.abs(leans[i]);
  span.first = Math.min(here, middle[i] + Math.min(from * slope, to * slope) - wide);
  span.last = middle[i] + Math.max(from * slope, to * slope) + wide;
  // Whoever is in front now is not beside, wherever they go from there.
  if (span.first < 0 && here >= 0) span.first = 0;
}

function gather(o: ObjectState, d: Cyclist, crowd: Crowd) {
  const { way } = d, v = Math.abs(d.speed), { c, s } = o, light = way.lights[d.light];
  // As far as it takes to stop, and right over a junction when they come to one.
  const range = Math.max(13 + 3 * v + (v * v) / 3, light && light.line - d.at < 12 ? light.clear - d.at + 6 : 0);
  count = 0;
  d.full = d.begged = false;
  const end = (crowd.north ? o.z : o.x) + range + 0.01;
  for (let i = crowd.from(end - 2 * range); i < crowd.count && count < MOST && crowd.edge[i] < end; i++) {
    const dx = crowd.x[i] - o.x, dz = crowd.z[i] - o.z;
    if (dx > range || dx < -range || dz > range || dz < -range) continue;
    const b = crowd.who[i], ahead = dx * c + dz * s;
    // In the stand they stand closer than anybody rides, and the way in between them is found.
    if (d.spot?.things && d.doing !== ON.ride && b.cyclist?.cycle && b.cyclist.doing === ON.away) continue;
    if (b === o || ahead < -26 || b.ownerOf === d.key || b.lift > 1.2) continue;
    // Those who come from behind matter if they are fast.
    if (ahead < -4 && (b.kind === 'walker' || b.vx * c + b.vz * s < v)) continue;
    const p = locate(way, crowd.x[i], crowd.z[i], d.at + ahead);
    if (Math.abs(p.off) > 13) continue;
    const k = Math.max(0, Math.min(way.count - 1, Math.round(p.at / way.step))), u = way.c[k], w = way.s[k];
    const alike = Math.abs(b.c * u + b.s * w), askew = Math.abs(b.s * u - b.c * w), long = (alike * b.length + askew * b.width) / 2;
    const n = count++;
    who[n] = b;
    off[n] = p.off;
    half[n] = (askew * b.length + alike * b.width) / 2;
    near[n] = p.at - long - d.at - NOSE;
    far[n] = near[n] + 2 * long;
    along[n] = b.vx * u + b.vz * w;
    across[n] = b.vz * u - b.vx * w;
    halfWide[n] = 0;
    if (b.length > LARGE && alike > SQUARE && askew > SQUARE) {
      middle[n] = p.at - d.at - NOSE;
      lies[n] = b.c * u + b.s * w;
      leans[n] = b.s * u - b.c * w;
      halfLong[n] = b.length / 2;
      halfWide[n] = b.width / 2;
    }
    // A wheel that touches theirs is still behind them and not beside them.
    if (near[n] < 0 && near[n] > -0.35 && Math.abs(p.off - d.off) < half[n] + HALF - 0.04) near[n] = 0;
    // Whoever has to back out does not mean only the one who is dead behind them.
    if (b.cyclist?.pleads && near[n] > -1.4 && near[n] < 1.6 && Math.abs(p.off - d.off) < 0.9) d.begged = true;
    room[n] = SPACE[b.kind] * (d.stuck > 4 ? 0.4 : 1);
    // Whoever is off the track, and does not come onto it, is none of their business.
    if (Math.abs(p.off) - half[n] > 3 && across[n] * p.off > -0.25) count--;
    else if (light && !light.box && along[n] < 0.8 && Math.abs(p.off) < half[n] + 0.4) {
      const at = near[n] + d.at;
      if (at > light.line + 1.5 && at < light.clear + 0.4) d.full = true;
    }
  }
  who.length = count;
}

// How the line that ends up `line` to the right of the way looks: how much room there is
// on it, and what for. One for whoever asks last.
const view = { value: 0, room: Infinity, pace: 0, who: undefined as ObjectState | undefined, halt: Infinity, held: undefined as ObjectState | undefined };
const reach = (d: Cyclist, line: number, ahead: number) => {
  const over = line - d.off, most = slant(Math.abs(d.speed)) * Math.max(0, ahead);
  return d.off + Math.max(-most, Math.min(most, over));
};
function judge(d: Cyclist, line: number) {
  const v = Math.max(0, d.speed), brake = 1.5 * d.gentle;
  view.room = view.halt = Infinity;
  view.pace = 0;
  view.who = view.held = undefined;
  let cost = 0, speed = d.cruise;
  for (let i = 0; i < count; i++) {
    // Where the bicycle will be from side to side while it is level with them.
    const from = reach(d, line, near[i]), to = reach(d, line, far[i] + NOSE + TAIL), low = Math.min(from, to), high = Math.max(from, to);
    const wide = half[i] + HALF + room[i];
    const crosses = Math.abs(across[i]) > 0.35 && Math.abs(across[i]) > 0.7 * Math.abs(along[i]);
    let first = near[i], last = far[i];
    // Those who cross are looked at before they get there as well.
    if (halfWide[i] && (crosses || (low - off[i] < wide && off[i] - high < wide))) {
      measure(i, low, high, HALF + room[i], crosses);
      first = span.first;
      last = span.last;
    }
    if (first < 0) {
      // Level with them, or ahead of them. Nobody is squeezed off the track.
      if (Math.abs(line - off[i]) > wide || Math.abs(line - d.off) < 0.12) continue;
      const beside = far[i] > -NOSE - TAIL, faster = along[i] - v;
      if (beside ? (line - d.off) * (off[i] - d.off) > 0 : faster > 0.3 && (-far[i] - NOSE - TAIL) / faster < (who[i].kind === 'bike' ? 1.6 : 3.4)) cost += 6;
      continue;
    }
    if (crosses) {
      // When they come onto that line and when they are off it, against when the bicycle
      // gets there and is past.
      const pace = Math.max(v, 1.6), a = (low - wide - off[i]) / across[i], b = (high + wide - off[i]) / across[i];
      const spare = 0.35 + 0.35 * d.care;
      if (Math.max(a, b) < first / pace - spare || Math.min(a, b) > (last + NOSE + TAIL) / pace + spare) continue;
      if (first < view.halt) {
        view.halt = first;
        view.held = who[i];
      }
      speed = Math.min(speed, Math.sqrt(2 * brake * Math.max(0, first - 0.8)));
      continue;
    }
    // Somebody who eases over, off the pavement and onto the track or round something, is
    // where they will be by then.
    const over = Math.abs(across[i]) > 0.15 ? across[i] * Math.min(1.8, first / Math.max(1, v - along[i])) : 0;
    if (low - Math.max(off[i], off[i] + over) > wide || Math.min(off[i], off[i] + over) - high > wide) {
      // Past them, and on the wrong side if that is to the right of them.
      if (along[i] > 0.8 && line > off[i] && far[i] < 9 && who[i].kind === 'bike') cost += 0.8;
      continue;
    }
    // Somebody who comes the other way uses up the room as well.
    const goes = along[i], left = Math.max(0, first - d.gap);
    speed = Math.min(speed, Math.max(0, goes) + Math.min(Math.sqrt(2 * brake * left), left / AHEAD) - (goes < -0.3 ? 1 : 0));
    if (first < view.room) {
      view.room = first;
      view.pace = goes;
      view.who = who[i];
    }
  }
  if (d.line < 60) speed = Math.min(speed, Math.sqrt(2 * brake * Math.max(0, d.line)) + 0.4);
  const beyond = Math.max(0, -EDGE - line);
  view.value = speed - cost - 0.55 * Math.abs(line - home(d)) - (beyond ? 1.1 + 1.3 * beyond : 0);
  return view.value;
}
// To the right for a siren, and else where they like it.
const home = (d: Cyclist) => (d.siren > 0 ? EDGE : d.side);

// The lines that somebody can take, from the kerb to as far into the lane as is allowed.
const lines = [EDGE, 0.5, 0.3, 0.1, -0.16, -0.42, -EDGE, -0.9, -1.2, -1.5, -1.9, -2.35];
export function look(o: ObjectState, d: Cyclist, crowd: Crowd) {
  gather(o, d, crowd);
  const { way } = d, i = Math.max(0, Math.min(way.count - 1, Math.round((d.at + NOSE + 2) / way.step)));
  // Whoever gets nowhere for long takes more of the road than they should.
  const right = way.right[i], left = -way.left[i] - way.over[i] - (d.stuck > 6 && way.over[i] ? 0.9 : 0);
  let lane = Math.max(left, Math.min(right, d.lane)), best = judge(d, lane) + 0.4;
  const back = Math.max(left, Math.min(right, home(d)));
  if (judge(d, back) > best) {
    lane = back;
    best = view.value;
  }
  for (let k = 0; k < lines.length; k++) {
    if (lines[k] > right + 0.01 || lines[k] < left - 0.01) continue;
    if (judge(d, lines[k]) <= best) continue;
    lane = lines[k];
    best = view.value;
  }
  d.lane = lane;
  judge(d, lane);
  d.room = view.room;
  d.pace = view.pace;
  d.who = view.who;
  d.halt = view.halt;
  d.held = view.held;
  for (let k = 0; k < crowd.loud.length; k++) hear(o, d, crowd.loud[k]);
}

// A siren in the same street: over to the kerb, and slowly.
function hear(o: ObjectState, d: Cyclist, b: ObjectState) {
  const dx = b.x - o.x, dz = b.z - o.z;
  if (!b.urgent || dx * dx + dz * dz > 1600 || Math.abs(dz * o.c - dx * o.s) > 9) return;
  if (b.vx * dx + b.vz * dz < 1) d.siren = 1.4;
}

// Whether there is room behind to push it back a little.
export function clearBehind(o: ObjectState, d: Cyclist, crowd: Crowd) {
  for (let i = 0; i < crowd.count; i++) {
    const b = crowd.who[i];
    if (b === o || b.ownerOf === d.key) continue;
    const dx = crowd.x[i] - o.x, dz = crowd.z[i] - o.z, ahead = dx * o.c + dz * o.s, side = dz * o.c - dx * o.s;
    const alike = Math.abs(b.c * o.c + b.s * o.s), askew = Math.abs(b.s * o.c - b.c * o.s);
    if (ahead < 0 && -ahead < o.length / 2 + (alike * b.length + askew * b.width) / 2 + 0.45 && Math.abs(side) < 0.3 + (askew * b.length + alike * b.width) / 2) return false;
  }
  return true;
}
// Seconds since the last frame that count for a look which is `d.next` away.
export const due = (d: Cyclist) => (d.next -= now.dt) <= 0;
