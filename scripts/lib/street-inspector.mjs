// Independent post-solver checks. No solver contact flags or camera culling.
import { places } from '../../lib/street/people.ts';
import { visits } from '../../lib/street/plan.ts';
import { pizzaDoor } from '../../lib/street/pizza.ts';
import { ENTRY, EXIT } from '../../lib/street/platform.ts';
import { along, centres, roads } from '../../lib/street/town.ts';
import { CROSS, CUT, JOIN, NORTH } from '../../lib/street/traffic.ts';

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function fromCrossing(p) { return Math.min(...Object.values(centres).map(c => distance(p, c))); }
// Where somebody may come from or go to: the inside of a door, and the far end of a road.
const doors = [...visits.filter(v => !v.bay), pizzaDoor,
  ...places.filter(p => p.kind === 'door').map(p => ({ x: p.inX, z: p.inZ }))];
const ends = places.filter(p => p.kind === 'edge');
// Where the roads out in the town leave the map: at the end that is no crossing.
const exits = [roads.north, roads.south, roads['allé']].map(road => [along(road, 0, 0), along(road, road.length, 0)]
  .sort((a, b) => fromCrossing(b) - fromCrossing(a))[0]);
// And where the road over the other bridge does.
exits.push({ x: -221, z: -169 });
const seats = places.filter(p => p.inX !== p.x || p.inZ !== p.z).filter(p => p.kind !== 'door');
const fixed = a => a.kind === 'wall' || a.kind === 'pole';
const height = { wall: 8, pole: 8, crate: 0.85, car: 1.65, parked: 1.65, walker: 1.75, bus: 3.3, bike: 1.8 };
const speedLimit = { walker: 6, bike: 14, car: 36, parked: 14, bus: 26, pole: 0, wall: 0, crate: 34 };
const round = x => Math.round(x * 1000) / 1000;
const pose = a => ({ key: a.key, kind: a.kind, x: round(a.x), z: round(a.z), angle: round(a.angle),
  length: a.length, width: a.width, lift: round(a.lift), intent: a.intent, action: a.action });

function snapshot(b) {
  const { key, kind, x, z, angle, length, width, lift = 0, ownerOf, intent, action } = b;
  return { key, kind, x, z, angle, length, width, lift, ownerOf, intent, action,
    c: Math.cos(angle), s: Math.sin(angle), radius: Math.hypot(length, width) / 2 };
}

function span(a, u, v) {
  return (a.length * Math.abs(a.c * u + a.s * v) + a.width * Math.abs(a.s * u - a.c * v)) / 2;
}

function penetration(a, b) {
  if (a.lift + height[a.kind] <= b.lift || b.lift + height[b.kind] <= a.lift) return -Infinity;
  let depth = Infinity;
  for (const axis of [a, b]) {
    const { c, s } = axis;
    const dx = a.x - b.x, dz = a.z - b.z;
    depth = Math.min(depth, span(a,c,s) + span(b,c,s) - Math.abs(dx*c + dz*s),
      span(a,-s,c) + span(b,-s,c) - Math.abs(dz*c - dx*s));
    if (depth <= 0) break;
  }
  return depth;
}

function between(p, a, t) {
  const angle = p.angle + t * Math.atan2(Math.sin(a.angle - p.angle), Math.cos(a.angle - p.angle));
  return { ...a, x: p.x + (a.x-p.x)*t, z: p.z + (a.z-p.z)*t,
    c: Math.cos(angle), s: Math.sin(angle), lift: p.lift + (a.lift-p.lift)*t };
}

// Endpoints can both be clear even when a cyclist crosses a pole in a
// single tick. Subdivide relative travel including the swing of corners.
function sweptDepth(a, b, p, q) {
  const travel = Math.hypot(a.x-p.x-b.x+q.x, a.z-p.z-b.z+q.z)
    + a.radius * Math.hypot(a.c-p.c, a.s-p.s) + b.radius * Math.hypot(b.c-q.c, b.s-q.s)
    + Math.abs(a.lift-p.lift-b.lift+q.lift);
  if (travel < 0.12 || distance(a,b) > a.radius+b.radius+travel || penetration(p,q) > 0) return 0;
  let peak = 0;
  const steps = Math.min(256, Math.ceil(travel/0.08));
  for (let i=1; i<steps; i++) peak = Math.max(peak, penetration(between(p,a,i/steps), between(q,b,i/steps)));
  return peak;
}

function atBusDoor(person, bus) {
  if (person.kind !== 'walker' || bus.kind !== 'bus') return false;
  const dx = person.x-bus.x, dz = person.z-bus.z;
  const along = dx*bus.c + dz*bus.s, side = dz*bus.c - dx*bus.s;
  return side > 0.5 && side < 2 && Math.min(Math.abs(along-ENTRY), Math.abs(along-EXIT)) < 0.85;
}

function transition(a, frame, transfers) {
  if (transfers.has(a.key)) return 'handoff';
  // Ellegårdsvej goes on into the town, and only its other roads end at the edge of the map.
  if (a.x < JOIN) {
    if (a.kind !== 'walker' && exits.some(e => distance(a,e) < 26)) return 'boundary';
  } else if (Math.abs(a.x-CUT.middle) > 195 || Math.abs(a.z) > 185 || Math.hypot(a.x-CUT.middle,a.z) > 210) return 'boundary';
  if (a.kind === 'walker') {
    for (const bus of frame.values()) if (atBusDoor(a, bus)) return 'bus door';
    if (ends.some(e => distance(a,e) < 3)) return 'end of the road';
    // Out of the seat of a car or the saddle of a bicycle, and back into it.
    const owner = frame.get(a.ownerOf);
    if (owner && distance(a, owner) < owner.radius + 0.6) return 'owner';
    if (doors.some(d => distance(a,d) < 1.3)) return 'door';
  }
  return '';
}

export class Inspector {
  previous = new Map();
  events = [];
  active = new Map();
  previousTransfers = new Set();
  frames = 0;
  observations = 0;
  constructor(hz) { this.hz = hz; }

  step(bodies, transfers = new Set()) {
    const tick = this.frames++;
    const previous = this.previous, current = new Map(), active = new Map();
    const record = (type, a, b, value = 0, context = '') => {
      if (b && b.key < a.key) [a,b] = [b,a];
      const id = JSON.stringify([type,a.key,b?.key,context]);
      const event = this.active.get(id) ?? { type, start: tick, context, peak: -1 };
      if (event.peak < 0) this.events.push(event);
      event.end = tick;
      if (value > event.peak) {
        event.peak = value;
        event.tick = tick;
        const pair = b ? [a,b] : [a];
        event.actors = pair.map(pose);
        event.before = pair.map(o => previous.has(o.key) ? pose(previous.get(o.key)) : null);
      }
      active.set(id,event);
    };
    const sweep = [], jumps = new Set();
    for (const body of bodies) {
      this.observations++;
      const a = snapshot(body);
      if (current.has(a.key)) record('duplicate', a);
      if (![a.x,a.z,a.angle,a.lift,a.width,a.length].every(Number.isFinite) || a.length <= 0 || a.width <= 0) {
        record('invalid', a);
        continue;
      }
      current.set(a.key,a);
      const old = previous.get(a.key);
      if (old && distance(old,a) > 0.25 + speedLimit[a.kind]/this.hz) {
        record('jump',a,null,distance(old,a));
        jumps.add(a.key);
      }
      if (!fixed(a) && a.x > CUT.west && a.x < CUT.east && Math.abs(a.z) < 250 && a.lift < 0.1 &&
          Math.abs(a.z-NORTH) > 7.4 && Math.abs(a.z*Math.cos(CROSS)-a.x*Math.sin(CROSS)) > 10.7)
        record('unsupported',a);
      if (old && old.kind !== a.kind) record('identity',a);
      const p = jumps.has(a.key) ? a : old ?? a;
      const r = Math.max(p.radius,a.radius);
      sweep.push({ a, min: Math.min(p.x,a.x)-r, max: Math.max(p.x,a.x)+r,
        low: Math.min(p.z,a.z)-r, high: Math.max(p.z,a.z)+r });
    }
    if (tick) for (const a of current.values()) {
      if (!previous.has(a.key)) record('appear',a,null,0,transition(a,current,transfers));
    }
    for (const a of previous.values()) {
      if (!current.has(a.key)) record('vanish',a,null,0,
        this.previousTransfers.has(a.key) ? 'handoff' : transition(a,previous,transfers));
    }
    sweep.sort((a,b) => a.min-b.min);
    for (let i=0; i<sweep.length; i++) {
      const first = sweep[i], a = first.a;
      for (let j=i+1; j<sweep.length && sweep[j].min <= first.max; j++) {
        const second = sweep[j], b = second.a;
        if (second.low > first.high || first.low > second.high || a.key === b.key || (fixed(a) && fixed(b))) continue;
        const depth = penetration(a,b);
        if (depth <= 0 && (jumps.has(a.key) || jumps.has(b.key))) continue;
        const walker = a.kind === 'walker' ? a : b.kind === 'walker' ? b : null;
        const context = atBusDoor(a,b) || atBusDoor(b,a) ? 'bus door'
          : a.ownerOf === b.key || b.ownerOf === a.key ? 'owner'
          : walker && (a.kind === 'wall' || b.kind === 'wall') &&
            doors.some(d => distance(walker,d) < 1.3) ? 'near doorway'
          : walker && seats.some(s => Math.hypot(walker.x-s.inX, walker.z-s.inZ) < 0.7) ? 'seat'
          : a.kind === 'walker' && b.kind === 'walker' ? 'crowd' : '';
        if (depth > 0.08) record('overlap',a,b,depth,context);
        else if (depth <= 0) {
          const p = previous.get(a.key), q = previous.get(b.key);
          if (!p || !q) continue;
          const peak = sweptDepth(a,b,p,q);
          if (peak > 0.08) record('tunnel',a,b,peak,context);
        }
      }
    }
    this.previous = current;
    this.previousTransfers = new Set(transfers);
    this.active = active;
  }
}
