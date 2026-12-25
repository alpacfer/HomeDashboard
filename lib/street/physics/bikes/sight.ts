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
const who: ObjectState[] = [];
let count = 0;

// Half of the handlebar, and how much room somebody wants beside them.
const HALF = 0.27;
const SPACE = { walker: 0.3, bike: 0.12, car: 0.34, bus: 0.42, parked: 0.3, wall: 0.12, pole: 0.12 };
// How sharply they cut over to another line, in metres to the side for each one ahead:
// little in full flight, and almost on the spot when they crawl.
const slant = (v: number) => 0.3 + 0.55 * Math.max(0, 1 - v / 2.5);
// How far ahead in time they compare one line with another.
const AHEAD = 5;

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
    if (near[i] < 0) {
      // Level with them, or ahead of them. Nobody is squeezed off the track.
      if (Math.abs(line - off[i]) > wide || Math.abs(line - d.off) < 0.12) continue;
      const beside = far[i] > -NOSE - TAIL, faster = along[i] - v;
      if (beside ? (line - d.off) * (off[i] - d.off) > 0 : faster > 0.3 && (-far[i] - NOSE - TAIL) / faster < (who[i].kind === 'bike' ? 1.6 : 3.4)) cost += 6;
      continue;
    }
    const crosses = Math.abs(across[i]) > 0.35 && Math.abs(across[i]) > 0.7 * Math.abs(along[i]);
    if (crosses) {
      // When they come onto that line and when they are off it, against when the bicycle
      // gets there and is past.
      const pace = Math.max(v, 1.6), a = (low - wide - off[i]) / across[i], b = (high + wide - off[i]) / across[i];
      const spare = 0.35 + 0.35 * d.care;
      if (Math.max(a, b) < near[i] / pace - spare || Math.min(a, b) > (far[i] + NOSE + TAIL) / pace + spare) continue;
      if (near[i] < view.halt) {
        view.halt = near[i];
        view.held = who[i];
      }
      speed = Math.min(speed, Math.sqrt(2 * brake * Math.max(0, near[i] - 0.8)));
      continue;
    }
    // Somebody who eases over, off the pavement and onto the track or round something, is
    // where they will be by then.
    const over = Math.abs(across[i]) > 0.15 ? across[i] * Math.min(1.8, near[i] / Math.max(1, v - along[i])) : 0;
    const first = Math.min(off[i], off[i] + over), last = Math.max(off[i], off[i] + over);
    if (low - last > wide || first - high > wide) {
      // Past them, and on the wrong side if that is to the right of them.
      if (along[i] > 0.8 && line > off[i] && far[i] < 9 && who[i].kind === 'bike') cost += 0.8;
      continue;
    }
    // Somebody who comes the other way uses up the room as well.
    const goes = along[i], left = Math.max(0, near[i] - d.gap);
    speed = Math.min(speed, Math.max(0, goes) + Math.min(Math.sqrt(2 * brake * left), left / AHEAD) - (goes < -0.3 ? 1 : 0));
    if (near[i] < view.room) {
      view.room = near[i];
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
