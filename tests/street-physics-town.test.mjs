// The ways through the town, and what those who drive there do about one another and about
// people on foot. How the 164 gets on is in street-physics-coaches.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { paths } from '../lib/street/town/creek.ts';
import { chassis, makes } from '../lib/street/chassis.ts';
import { choices as tracks } from '../lib/street/physics/bikes/tracks.ts';
import { outward, inward, townStops } from '../lib/street/physics/bikes/town.ts';
import { corner } from '../lib/street/physics/bikes/corner.ts';
import { Commuters, TOWN_CARS } from '../lib/street/physics/cars/commuters.ts';
import { joins, trails } from '../lib/street/physics/cars/joins.ts';
import { Draft } from '../lib/street/physics/cars/network.ts';
import { givesWay, line } from '../lib/street/physics/cars/zebras.ts';
import { reaches, townWay } from '../lib/street/physics/cars/town.ts';
import { found, locate } from '../lib/street/physics/cars/ways.ts';
import { SIGNAL_OFFSET } from '../lib/street/traffic.ts';
import { townSignal } from '../lib/street/traffic/lights.ts';
import { along, floor, gapAt, halfAt, nearest, parked, parkedPose, roads, TRACK, zebras } from '../lib/street/town.ts';
import { Road, live } from './helpers/road.mjs';

const routes = ['avenue-north', 'avenue-south', 'avenue-allé', 'north-avenue', 'south-avenue', 'allé-avenue', 'north-south', 'north-allé', 'south-north', 'allé-north', 'south-allé', 'allé-south'];
const steady = { nerve: 0.5, care: 1, eager: 1, fails: Infinity };
// How deep a place is inside an island in the middle of a road.
const inIsland = (x, z) => Math.max(...Object.values(roads).map((road) => {
  const { d, off } = nearest(road, x, z);
  return d < road.trim[0] || d > road.length - road.trim[1] || gapAt(road, d) < 0.4 ? -9 : gapAt(road, d) - Math.abs(off);
}));
const cars = parked.map((p) => ({ ...parkedPose(p), length: makes[p.make].length / 2, width: makes[p.make].width / 2 }));
const inParked = (x, z) => cars.some((p) => {
  const c = Math.cos(p.angle), s = Math.sin(p.angle), dx = x - p.x, dz = z - p.z;
  return Math.abs(dx * c + dz * s) < p.length && Math.abs(dz * c - dx * s) < p.width;
});

test('every way through the town is one line, without a jump or a kink, from edge to edge', () => {
  for (const name of routes) {
    const way = townWay(name);
    assert.ok(way.town && way.count > 500, name);
    for (let i = 1; i < way.count; i++) {
      assert.ok(Math.abs(Math.hypot(way.x[i] - way.x[i - 1], way.z[i] - way.z[i - 1]) - way.step) < 0.1, `${name} at ${i}`);
      assert.ok(Math.abs(way.bend[i]) < 1 / 6, `${name} turns too sharply at ${i}`);
    }
    // Those out of the square begin beside the road there, and those into it end there.
    for (const [end, where] of [[0, name.split('-')[0]], [way.count - 1, name.split('-')[1]]]) {
      const x = way.x[end], z = way.z[end], road = roads[where];
      if (where === 'avenue') assert.ok(x > -260 && x < -70, `${name}: ${x}`);
      else assert.ok(road.length - nearest(road, x, z).d < 2, `${name} ends inside the map`);
    }
  }
});

test('a car on any of them has asphalt below it, and touches no island and nobody who is parked', () => {
  const { length, width, rear } = chassis(0);
  for (const name of routes) {
    const way = townWay(name);
    for (let i = 4; i < way.count - 4; i++) {
      if (way.x[i] > -176) continue;
      for (const u of [-length / 2 + rear, rear, length / 2 + rear]) for (const v of [-width / 2, width / 2]) {
        const x = way.x[i] + u * way.c[i] - v * way.s[i], z = way.z[i] + u * way.s[i] + v * way.c[i];
        assert.ok(inIsland(x, z) < -0.1 && !inParked(x, z), `${name} at ${x.toFixed(1)}, ${z.toFixed(1)}`);
        assert.ok(floor(x, z) < 0.05, `${name} is over the kerb at ${x.toFixed(1)}, ${z.toFixed(1)}`);
      }
    }
  }
});

test('whoever turns left waits where nobody who comes the other way touches them', () => {
  for (const [turner, comers] of [['north-avenue', ['south-north', 'allé-north']], ['allé-avenue', ['south-allé']], ['allé-north', ['south-allé']]]) {
    const way = townWay(turner), gate = way.gates[0], i = Math.floor(gate.hold);
    assert.ok(gate.turn < 0 && gate.foes.length && gate.hold > gate.line + 5, `${turner}: ${gate.hold - gate.line}`);
    for (const comer of comers) {
      const other = townWay(comer);
      let least = Infinity;
      for (let k = 0; k < other.count; k++) least = Math.min(least, Math.hypot(other.x[k] - way.x[i], other.z[k] - way.z[i]));
      assert.ok(least > 2.6 && least < 6, `${turner} and ${comer}: ${least.toFixed(1)} m`);
    }
  }
});

// The first moment from `t` on at which that light is what it should be.
const when = (crossing, road, colour, t = 0) => {
  while (townSignal(crossing, road, t + SIGNAL_OFFSET) !== colour) t += 1 / 30;
  return t;
};

test('they stop at red, and turn left only when nobody comes the other way', () => {
  const way = townWay('avenue-south'), gate = way.gates[0], red = when('station', 'avenue', 'red', when('station', 'avenue', 'green')) + 1;
  const road = new Road();
  road.time = red;
  const d = road.add(way, { at: gate.line - 80, speed: 11, mood: steady });
  const green = when('station', 'avenue', 'green', red);
  road.run(green - red, () => assert.ok(d.at + d.nose < gate.line + 0.3, 'over the line'));
  assert.ok(d.stood > 1);
  assert.ok(road.run(14, () => d.at > gate.clear), 'and goes at green');

  for (const seed of [1, 2, 3]) {
    const again = new Road(), left = townWay('north-avenue'), over = townWay('south-north'), start = when('station', 'north', 'green') + 2;
    again.time = start;
    const turns = again.add(left, { at: left.gates[0].line - 25, speed: 8, seed, mood: steady });
    const comes = again.add(over, { key: 'comes', at: over.gates[1].line - 32, speed: 11, seed: seed + 5, mood: steady });
    let first;
    again.run(24, () => {
      if (!first && comes.at > over.gates[1].clear) first = comes;
      if (!first && turns.at > left.gates[0].clear) first = turns;
      assert.ok(!again.physics.impact, 'they touch');
    });
    assert.equal(first, comes, `seed ${seed}`);
    assert.ok(turns.at > left.gates[0].clear, 'and then it is their turn');
  }
});

test('whoever still waits in the middle when the light has changed is let out first', () => {
  for (const [turner, other, side] of [['north-avenue', 'avenue-allé', 'avenue'], ['allé-north', 'north-south', 'bridge']]) {
    const road = new Road(), left = townWay(turner), over = townWay(other), k = side === 'avenue' ? 0 : 1, crossing = side === 'avenue' ? 'station' : 'lidl';
    road.time = when(crossing, side, 'green', when(crossing, side, 'red')) - 1;
    const turns = road.add(left, { at: left.gates[0].hold - 0.5 - 3, speed: 0, mood: steady }), comes = road.add(over, { key: 'comes', at: over.gates[k].line - 5, speed: 0, seed: 3, mood: steady });
    comes.gate = k;
    turns.going = true;
    let first;
    road.run(16, () => {
      assert.ok(!road.physics.impact, 'they touch');
      if (!first && comes.at + comes.nose > over.gates[k].line + 1) first = comes;
      if (!first && turns.at > left.gates[0].clear) first = turns;
    });
    assert.equal(first, turns, turner);
    assert.ok(comes.at > over.gates[k].line + 8, 'and then the others go');
  }
});

test('drivers let people over the zebras of Ellegårdsvej, and drive on behind them', () => {
  const way = townWay('avenue-north'), at = zebras[1], p = along(roads.avenue, at, 0), here = reaches(way, p.x, p.z);
  const half = halfAt(roads.avenue, at) + TRACK;
  for (const from of [-1, 1]) {
    const road = new Road(), d = road.add(way, { at: here - 60, speed: 11, mood: steady });
    let off = from * (half + 0.5), goes = false, over = 0, least = Infinity;
    const walker = { key: 'person:1', kind: 'walker', length: 0.44, width: 0.5, angle: p.angle - (from * Math.PI) / 2 };
    // They step out once somebody has slowed down for them.
    road.others = () => {
      goes ||= d.speed < 4;
      if (goes && -from * off < half + 0.6) off -= (from * 1.3) / 30;
      else if (goes) over ||= road.time;
      const c = Math.cos(p.angle), s = Math.sin(p.angle);
      return [Object.assign(walker, { x: p.x - off * s, z: p.z + off * c })];
    };
    road.run(30, () => {
      if (Math.abs(off) < halfAt(roads.avenue, at)) least = Math.min(least, Math.hypot(d.state.x - walker.x, d.state.z - walker.z));
      return over && d.at > here + 20;
    });
    assert.ok(over, 'they get to the other side');
    assert.ok(least > 2 && !road.physics.impact, `${least.toFixed(1)} m`);
    assert.ok(d.at > here + 20, 'and the driver goes on');
  }
});

test('nobody stops for somebody who only walks by, or who is over already', () => {
  const way = townWay('avenue-north'), zebra = way.zebras.find((z) => z.asked), d = { way, speed: 8, at: 0, nerve: 0.5, make: chassis(0) };
  const crowd = (over, face, vx = 0) => {
    const x = zebra.x + over * zebra.c, z = zebra.z + over * zebra.s;
    return { count: 1, x: [x], z: [z], who: [{ kind: 'walker', x, z, c: face * zebra.c, s: face * zebra.s, vx: vx * zebra.c, vz: vx * zebra.s }] };
  };
  const out = zebra.half + 0.6;
  // Somebody at the kerb who looks across, and somebody there who looks the other way.
  assert.ok(givesWay(d, crowd(-out, 1), zebra.line - 20));
  assert.equal(line.gap, 20);
  assert.ok(!givesWay(d, crowd(-out, -1), zebra.line - 20));
  // On the road: towards the car, and away from it.
  assert.ok(givesWay(d, crowd(zebra.aside - 3, 1, 1.4), zebra.line - 20));
  assert.ok(!givesWay(d, crowd(zebra.aside + 3, 1, 1.4), zebra.line - 20));
  // Too late to stop, and too far away to think of it.
  assert.ok(!givesWay(d, crowd(-out, 1), zebra.line - 3));
  assert.ok(!givesWay(d, crowd(-out, 1), zebra.line - 60));
});

test('where two ways become one, whoever is there later follows the other', () => {
  const one = townWay('south-avenue'), two = townWay('avenue-south'), road = new Road();
  const three = townWay('north-avenue');
  // Both come into the avenue behind the crossing: one from the bridge and one from the north.
  const spot = along(roads.avenue, roads.avenue.length - roads.avenue.trim[1] - 14, 0), at = [one, three].map((way) => reaches(way, spot.x, spot.z));
  const a = road.add(one, { key: 'a', at: at[0] - 27, speed: 6, mood: steady }), b = road.add(three, { key: 'b', at: at[1] - 21, speed: 6, mood: steady });
  road.run(0.1);
  const seen = (d, { state: o }) => {
    locate(d.way, o.x, o.z, reaches(d.way, o.x, o.z));
    return joins(d, o, found.at, found.off, d.at + d.nose);
  };
  assert.ok(seen(a, b) && !seen(b, a), 'one of them follows, and not both');
  // Nobody follows whoever drives the other way.
  const c = road.add(two, { key: 'c', at: reaches(two, spot.x, spot.z) - 10, speed: 6, mood: steady });
  road.run(0.1);
  assert.ok(!seen(a, c) && !seen(c, a));
  // Nor lets anybody out who drives straight on, or is not on the crossing yet.
  const gate = one.gates[1];
  for (const { state } of [a, c]) assert.ok(!trails(gate, state));
});

test('the cycle tracks go on out there, beside the road and round both corners', () => {
  for (const [name, list] of [['west', tracks.west], ['east', tracks.east]]) {
    const way = list[0].way(), out = name === 'west';
    assert.ok(out ? way.ends < way.count * way.step - 900 : way.begins > 900, name);
    let on = 0;
    for (let i = 1; i < way.count; i++) {
      assert.ok(Math.abs(Math.hypot(way.x[i] - way.x[i - 1], way.z[i] - way.z[i - 1]) - way.step) < 0.08, `${name} at ${i}`);
      if (way.x[i] > -190) continue;
      const height = floor(way.x[i], way.z[i]);
      assert.ok(height > 0.05 && height < 0.12, `${name}: ${height} at ${way.x[i].toFixed(0)}, ${way.z[i].toFixed(0)}`);
      on++;
    }
    assert.ok(on > 1800);
    assert.equal(way.lights.filter((l) => l.way.crossing).length, out ? 1 : 2);
  }
  assert.equal(townStops.length, 3);
  for (const lay of [outward, inward]) {
    const draft = new Draft();
    lay(draft, 0.5, 5, 0.4);
    assert.ok(draft.row.x.length > 2000 && draft.row.right.every((v) => v === 0.4 || v === 0));
  }
  // Two straight lines at a right angle, each seen from a place short of the corner.
  const at = (x, z, angle) => (d, p) => Object.assign(p, { x: x + d * Math.cos(angle), z: z + d * Math.sin(angle), angle });
  const { on, off, turn } = corner(at(0, 0, 0), 2, at(10, -5, Math.PI / 2), 1);
  assert.ok(Math.abs(on - 10) < 1e-9 && Math.abs(off - 5) < 1e-9 && Math.abs(turn - Math.PI / 2) < 1e-9);
});

test('cars come in at all three ends, and no more of them than there may be', () => {
  const commuters = new Commuters(), from = new Set();
  commuters.begin(0, 4);
  for (let t = 0; t < 600; t += 1 / 30) {
    const d = commuters.arrive(t, 4, 0, () => 200);
    if (!d) continue;
    from.add(d.way.name.split('-')[0]);
    assert.ok(d.at < 1 && d.way.town && d.fails === Infinity);
  }
  assert.deepEqual([...from].sort(), ['allé', 'north', 'south']);
  for (let t = 600; t < 700; t += 1 / 30) assert.ok(!commuters.arrive(t, 4, TOWN_CARS, () => 200));
});

// Everybody at once. That nobody comes from nowhere or goes there, that nobody drives through
// anybody, and that it all keeps moving.
test('five minutes of traffic in the town', () => {
  const ends = ['north', 'south', 'allé'].map((name) => along(roads[name], roads[name].length, 0));
  // Bicycles go along the creek too, and out of the town at either end of that.
  ends.push(...[paths.bikeNorth.line[0], paths.bikeSouth.line.at(-1)].map(([x, z]) => ({ x, z })));
  const edge = ({ x, z }) => x > -176 || (x > -261 && z < -129) || ends.some((e) => Math.hypot(e.x - x, e.z - z) < 14);
  const last = new Map(), names = new Set();
  const say = (what, { key, x, z }, t) => assert.fail(`${key} ${what} at ${x.toFixed(0)}, ${z.toFixed(0)} after ${t.toFixed(1)} s`);
  let most = 0, stood = 0;
  live(2, 300, (fleet, t, street, i) => {
    if (i < 30) return;
    let out = 0;
    for (const o of street.physics.road) {
      // The road over the motorway to the north goes on for a bit there too.
      if (o.x > -170 || (o.x > -260 && o.z < -130) || (o.kind !== 'car' && o.kind !== 'bus' && o.kind !== 'bike')) continue;
      // Somebody's own car or bicycle, in front of their house or at the Lidl, stands as long as
      // they like.
      if (o.driver?.visit?.stands || (o.cyclist?.cycle && o.cyclist.afoot)) {
        last.set(o.key, { key: o.key, x: o.x, z: o.z, still: 0, i });
        continue;
      }
      if (o.kind === 'car') out++;
      let was = last.get(o.key);
      if (!was) {
        if (i > 30 && !edge(o)) say('comes from nowhere', o, t);
        last.set(o.key, (was = { key: o.key, x: o.x, z: o.z, still: 0, i }));
        names.add(o.key);
      }
      if (Math.abs(o.x - was.x) + Math.abs(o.z - was.z) > 0.9) say('jumps', o, t);
      if (o.shock > 0.5) say('is hit', o, t);
      was.still = Math.abs(o.vx) + Math.abs(o.vz) < 0.2 ? was.still + 1 / 30 : 0;
      stood = Math.max(stood, was.still);
      was.x = o.x;
      was.z = o.z;
      was.i = i;
    }
    most = Math.max(most, out);
    for (const was of last.values()) if (was.i < i) {
      if (!edge(was)) say('is gone', was, t);
      last.delete(was.key);
    }
  });
  assert.ok(names.size > 45 && most <= TOWN_CARS + 12, `${names.size} have been there, ${most} cars at once`);
  assert.ok(stood < 100, `somebody stood for ${stood.toFixed(0)} s`);
});
