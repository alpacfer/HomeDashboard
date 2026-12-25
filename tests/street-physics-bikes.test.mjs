// How a bicycle is ridden: the tracks, two wheels that lean and roll, and what its rider
// sees and does about it. Nobody here has a timetable.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pedalled } from '../lib/street/physics/bikes/motion.ts';
import { ride } from '../lib/street/physics/bikes/pilot.ts';
import { ON, createCyclist } from '../lib/street/physics/bikes/rider.ts';
import { Riders, showRider } from '../lib/street/physics/bikes/riders.ts';
import { look } from '../lib/street/physics/bikes/sight.ts';
import { EDGE, NOSE, REAR, choices, entries, onward } from '../lib/street/physics/bikes/tracks.ts';
import { StreetPhysics } from '../lib/street/physics.ts';
import { SIGNAL_OFFSET, signal } from '../lib/street/traffic.ts';
import { SEAT } from '../lib/street/who.ts';
import { Road, abandoned, live, track } from './helpers/road.mjs';

const every = Object.values(choices).flat();
const named = (name) => every.find((c) => c.name === name).way();
const calm = { nerve: 0.5, care: 1, side: 0, cruise: 5, gap: 0.7 };
// What stands on a track: a bicycle that somebody has left there, or somebody on foot.
const standing = (kind, length, width) => (x, z) => {
  const home = { x, z, angle: 0 };
  return { key: kind + ':' + x, kind, length, width, home, ...home };
};
const left = standing('bike', 1.8, 0.54), somebody = standing('walker', 0.44, 0.5);
// How far into the lane beside them a rider can go, as on the tracks to the south and north.
const LANE = 1.5;

test('every track can be ridden from edge to edge, corners and all', () => {
  for (const line of entries) assert.ok(Math.abs(choices[line].reduce((sum, c) => sum + c.share, 0) - 1) < 1e-9);
  for (const { name, way: get } of every) {
    const way = get(), n = way.count - 1;
    for (let i = 1; i <= n; i++) {
      assert.ok(Math.abs(Math.hypot(way.x[i] - way.x[i - 1], way.z[i] - way.z[i - 1]) - way.step) < 0.05, `${name} jumps at ${i}`);
      assert.ok(Math.abs(way.bend[i]) < 0.75, `${name} is too tight at ${i}: ${way.bend[i]}`);
      assert.ok(way.pace[i] > 1, `${name} comes to a stop at ${i}`);
    }
    for (const i of [0, n]) assert.ok(Math.max(Math.abs(way.x[i]), Math.abs(way.z[i])) > 150, `${name} ends in the picture`);
    assert.ok(way.lights.length, `${name} has no lights`);
    for (const { line, clear } of way.lights) assert.ok(line < clear);
  }
  // Past the corner it is too late to turn off.
  const turned = Array.from({ length: 50 }, (_, i) => onward('south', 0, i / 50).name), late = Array.from({ length: 50 }, (_, i) => onward('south', 400, i / 50).name);
  assert.deepEqual(new Set(turned), new Set(['south', 'south-west', 'south-east']));
  assert.deepEqual(new Set(late), new Set(['south']));
});

test('a bicycle leans into a bend, and both wheels roll along it without sliding', () => {
  const road = new Road(), way = named('south-west'), light = way.lights.findLast((l) => l.line < way.ends);
  while (signal(road.time + SIGNAL_OFFSET, false).colour !== 'green') road.time += 0.1;
  const d = road.ride(way, { at: light.line - 25, speed: 4.5, mood: calm });
  let last, rolled = 0, far = 0, most = 0;
  road.run(16, () => {
    const o = d.state, x = o.x - REAR * o.c, z = o.z - REAR * o.s;
    if (last) {
      const dx = x - last.x, dz = z - last.z;
      assert.ok(Math.abs(dz * o.c - dx * o.s) < 0.012, `the back wheel slides ${Math.abs(dz * o.c - dx * o.s).toFixed(3)} m`);
      far += dx * o.c + dz * o.s;
      rolled += d.rolled - last.rolled;
      assert.ok(Math.abs(d.lean - last.lean) < 2.5 / 30, 'it is thrown over at once');
      // Turning to the right it leans to the right.
      if (d.speed > 3 && Math.abs(d.turn) > 0.5) assert.ok(d.lean * d.turn > 0, 'it leans out of the bend');
    }
    most = Math.max(most, d.lean);
    last = { x, z, rolled: d.rolled, lean: d.lean };
  });
  assert.ok(d.at > light.clear + 5, 'and is round the corner');
  assert.ok(far > 30 && Math.abs(far - rolled) < 0.1, `rolled ${rolled.toFixed(1)} m on ${far.toFixed(1)}`);
  assert.ok(most > 0.06, `leans ${most.toFixed(2)}`);
  assert.ok(!road.physics.impact);
});

test('the pedals go round while somebody pushes them, and rest level while it only rolls', () => {
  const road = new Road(), d = road.ride(track(), { mood: calm });
  road.run(8);
  assert.ok(d.speed > 4 && d.crank > 3);
  // From rest it takes a while to get there: those are legs, and no engine.
  const again = new Road(), e = again.ride(track(), { mood: calm });
  again.run(1.5);
  assert.ok(e.speed > 0.5 && e.speed < 3, `${e.speed.toFixed(1)} m/s after a second and a half`);
  d.cruise = 1.5;
  road.run(1.5);
  const { crank, rolled } = d;
  assert.ok(!d.works && Math.min(Math.abs((crank * 2) % 1), 1 - Math.abs((crank * 2) % 1)) < 0.05, 'feet level');
  road.run(0.4);
  assert.ok(d.crank === crank && d.rolled > rolled + 0.5);
  assert.ok(pedalled(d) >= 0 && pedalled(d) < 16);
});

test('a rider rides round what stands on the track, and back to where they like it', () => {
  for (const off of [0, 0.3, -0.2]) {
    const road = new Road(), way = track();
    way.over.fill(LANE);
    const d = road.ride(way, { speed: 4, seed: 3, mood: calm });
    road.things.push(left(45, 2000 + off));
    let least = Infinity;
    road.run(16, () => {
      const o = d.state;
      if (Math.abs(o.x - 45) < 0.9) least = Math.min(least, Math.abs(o.z - 2000 - off));
    });
    assert.ok(!road.physics.impact && least > 0.5 && least < 1.8, `${least.toFixed(2)} m from a bicycle at ${off}`);
    assert.ok(d.at > 60 && Math.abs(d.off) < 0.75 && d.speed > 4, `and is at ${d.at.toFixed(0)}, ${d.off.toFixed(2)}`);
  }
});

test('a rider with no way round comes to a stop before it, and goes on once it is gone', () => {
  const road = new Road(), d = road.ride(track(), { speed: 5, mood: calm });
  for (const z of [1997.8, 2002.2]) road.things.push(abandoned(45, z, 0, Math.PI / 2));
  road.run(12);
  assert.ok(Math.abs(d.speed) < 0.1 && d.at + NOSE < 44.2 && d.at > 34, `stands at ${d.at.toFixed(1)}`);
  assert.ok(d.stands > 0.9 && !road.physics.impact, 'with a foot on the ground');
  road.things.length = 0;
  assert.ok(road.run(10, () => d.at > 55));
});

test('a rider stays behind a slower one where there is no room, and passes on the left where there is', () => {
  const road = new Road(), way = track();
  const slow = road.ride(way, { key: 'slow', at: 20, off: 0.3, speed: 2.4, mood: { ...calm, cruise: 2.4, side: 0.3 } });
  const fast = road.ride(way, { key: 'fast', at: 5, speed: 6, mood: { ...calm, cruise: 6.4, nerve: 0.8 } });
  let side;
  assert.ok(road.run(25, () => {
    if (Math.abs(fast.at - slow.at) < 0.8) side = fast.off - slow.off;
    return fast.at > slow.at + 6;
  }), 'gets by');
  assert.ok(side < -0.5 && !road.physics.impact, `at ${side}`);
  // Between two kerbs there is only one way: behind them.
  const narrow = track();
  narrow.left.fill(0.05);
  narrow.right.fill(0.05);
  const lane = new Road(), first = lane.ride(narrow, { at: 20, speed: 2.4, mood: { ...calm, cruise: 2.4 } }), second = lane.ride(narrow, { at: 5, speed: 6, mood: { ...calm, cruise: 6.4 } });
  lane.run(20, () => assert.ok(second.at + NOSE < first.at + 0.1));
  assert.ok(!lane.physics.impact && Math.abs(second.speed - first.speed) < 0.4);
});

test('a wheel against the one in front is no reason to push them along, also with no room to step back', () => {
  const road = new Road(), way = track(), sits = { ...calm, dazed: 60 };
  way.left.fill(0.3);
  way.right.fill(0.1);
  const first = road.ride(way, { at: 42, off: -0.4, mood: sits }), second = road.ride(way, { at: 40.2, off: 0.05, mood: calm });
  road.ride(way, { at: 38, off: 0.05, mood: sits });
  road.run(1);
  const { x } = first.state;
  road.run(25);
  assert.ok(first.state.x < x + 0.1, `pushed on by ${first.state.x - x}`);
  assert.ok(second.pleads, 'and asks for room');
});

test('a rider who is pushed along while they stand knows where they have got to', () => {
  const road = new Road(), d = road.ride(track(), { at: 40, mood: { ...calm, dazed: 60 } });
  road.run(1);
  d.state.x += 1.5;
  road.run(1);
  assert.ok(Math.abs(d.at - 41.5) < 0.1, `at ${d.at}`);
});

test('a rider lets somebody cross, and does not wait for whoever is over already', () => {
  for (const [name, walks] of Object.entries({ over: 1.3, away: -1.3 })) {
    const road = new Road(), d = road.ride(track(), { speed: 5, mood: calm });
    // On the track when the rider would be there, or off it by then.
    road.others = (t) => [{ key: 'walker', kind: 'walker', x: 38, z: 2000 + (walks > 0 ? -7 : 0.9) + walks * t, angle: Math.sign(walks) * Math.PI / 2, length: 0.42, width: 0.51 }];
    let least = Infinity, slowest = Infinity;
    road.run(12, () => {
      const p = road.physics.states.get('walker');
      least = Math.min(least, Math.hypot(d.state.x - p.x, d.state.z - p.z));
      if (road.time > 1) slowest = Math.min(slowest, d.speed);
    });
    assert.ok(!road.physics.impact && least > 0.8, `${name}: ${least.toFixed(2)} m`);
    assert.ok(d.at > 45, name + ' and goes on');
    if (name === 'away') assert.ok(slowest > 3, `slows to ${slowest.toFixed(1)}`);
  }
});

test('a rider stops for whoever stands or turns across their way at an angle, and not only for who is square to it', () => {
  // A bus that has stopped in the middle of its turn. Its middle is well to the side and its
  // tail behind the rider, but its flank is right before the front wheel.
  for (const side of [-1, 1]) {
    const road = new Road(), d = road.ride(track(), { at: 42.3, speed: 1.7, mood: calm }), home = { x: 45, z: 2000 + 3.9 * side, angle: -side * 1.1 };
    road.things.push({ key: 'bus', kind: 'bus', length: 12, width: 2.55, home, ...home });
    road.run(2);
    assert.ok(Math.abs(d.speed) < 0.1, `does not stop for a bus on ${side}`);
    // They may step back after that and look for a way round.
    road.run(20);
    assert.ok(!road.physics.impact, `runs into a bus on ${side}`);
  }
  // A car that creeps round a corner over the track, and whoever sits in it sees nobody.
  for (const [pace, from, turn, speed] of [[1, 6, 0.95, 6], [1, 4, 0.5, 4], [1.5, 6, 0.5, 2], [2, 6, 0.5, 4]]) for (const side of [-1, 1]) {
    const road = new Road(), d = road.ride(track(), { at: 28, speed, mood: calm }), angle = side * turn, vx = pace * Math.cos(angle), vz = pace * Math.sin(angle);
    const where = (t) => ({ x: 42 + vx * t, z: 2000 - side * from + vz * t });
    road.others = (t) => [{ key: 'car', kind: 'car', ...where(t), angle, length: 4.4, width: 1.8 }];
    const past = road.run(40, () => {
      const car = road.physics.states.get('car');
      Object.assign(car, { ...where(road.time), vx, vz });
      assert.ok(car.shock < 0.02 && d.state.shock < 0.02, `runs into a car at ${pace} m/s from ${from} on ${side}`);
      return d.at > 62;
    });
    assert.ok(past, `never gets by a car at ${pace} m/s from ${from} on ${side}`);
  }
});

test('riders wait at a red light and go at the next green, but not into a junction that is full', () => {
  const green = (t) => signal(t + SIGNAL_OFFSET, false).colour === 'green';
  const when = (t, open) => {
    while (green(t) !== open) t += 1 / 30;
    return t;
  };
  const way = named('south'), { line, clear } = way.lights.at(-1), start = when(when(0, true), false) + 2, next = when(start, true);
  for (let seed = 0; seed < 5; seed++) {
    const road = new Road();
    road.time = start;
    const d = road.ride(way, { at: line - 32, speed: 5, seed });
    road.run(next - start - 0.1, () => assert.ok(d.at < line + 0.4, 'over the line'));
    assert.ok(Math.abs(d.speed) < 0.05 && line - d.at < 2 && d.waits, `stands ${(line - d.at).toFixed(1)} m before it`);
    assert.ok(road.run(14, () => d.at > clear), 'and goes at green');
  }
});

test('a blow throws a rider off their line, they sit it out, and ride on', () => {
  const road = new Road(), d = road.ride(track({ length: 300 }), { speed: 5, mood: calm });
  road.run(2);
  const o = d.state;
  o.vz += 2.2;
  o.yaw += 0.8;
  road.run(0.2);
  assert.ok(Math.abs(d.off) > 0.1, 'it goes over to the side');
  road.run(12);
  assert.ok(d.speed > 3 && Math.abs(d.off) < 0.3 && Math.abs(d.lean) < 0.05, `at ${d.off.toFixed(2)}, leaning ${d.lean.toFixed(2)}`);
});

test('whoever is thrown back comes to rest, and does not roll away', () => {
  const road = new Road(), d = road.ride(track(), { at: 40, speed: 5, mood: calm });
  road.run(1);
  d.state.vx = -2.4;
  const { at } = d;
  road.run(1.4);
  assert.ok(d.speed > -0.05 && at - d.at < 1.6, `rolls at ${d.speed.toFixed(1)} m/s, ${(at - d.at).toFixed(1)} m back`);
  road.run(8);
  assert.ok(d.speed > 3);
});

test('no two riders are alike', () => {
  const way = track(), all = Array.from({ length: 200 }, (_, i) => createCyclist('r' + i, way, i * 7919, 0));
  const cruise = all.map((d) => d.cruise).sort((a, b) => a - b);
  assert.equal(new Set(cruise.map((v) => v.toFixed(3))).size > 150, true);
  assert.ok(cruise[10] < 4.6 && cruise[190] > 6, `from ${cruise[10].toFixed(1)} to ${cruise[190].toFixed(1)} m/s`);
  assert.ok(new Set(all.map((d) => d.look)).size > 8);
  assert.ok(all.some((d) => d.foot < 0) && all.some((d) => d.foot > 0));
});

test('what is to be seen of a rider is what they do', () => {
  const d = createCyclist('r', track(), 3, 4), a = { ride: {} };
  showRider(d, a);
  assert.ok(a.step >= 0 && a.step < 16 && a.rider === d.look && a.ride.speed === d.speed);
  d.stands = 1;
  showRider(d, a);
  assert.ok([SEAT.left, SEAT.right].includes(a.step), 'a foot on the ground');
  Object.assign(d, { stands: 0, arm: -1, works: false });
  showRider(d, a);
  assert.ok(a.step === SEAT.armLeft || a.step === SEAT.armLeft + 1, 'an arm held out');
  d.afoot = true;
  showRider(d, a);
  assert.equal(a.step, undefined, 'and nobody on it');
  assert.equal(typeof ride, 'function');
  assert.equal(typeof look, 'function');
});

test('riders come in at the edges, one by one, ride through and leave, and the camera finds one of each stream', () => {
  const seen = new Map(), ids = new Set();
  let left = 0;
  live(5, 100, (fleet, t, street, i) => {
    const { riders } = street.physics;
    for (const d of riders.list) if (d.id) ids.add(d.id);
    if (i % 3) return;
    const here = new Set();
    for (const d of riders.list) {
      const o = d.state;
      if (!o || d.doing !== ON.ride || d.spot) {
        seen.delete(d.key);
        continue;
      }
      here.add(d.key);
      const last = seen.get(d.key);
      if (last) assert.ok(Math.hypot(o.x - last.x, o.z - last.z) < 1.2, d.key + ' jumps');
      seen.set(d.key, { x: o.x, z: o.z });
    }
    for (const [key, at] of seen) if (!here.has(key)) {
      left++;
      assert.ok(Math.max(Math.abs(at.x), Math.abs(at.z)) > 130, `${key} vanishes at ${at.x.toFixed(0)}, ${at.z.toFixed(0)}`);
      seen.delete(key);
    }
  });
  assert.ok(left > 4, `${left} have ridden through`);
  assert.ok(ids.size >= 3, [...ids].join());
  // A street that starts again at the same moment has the same people on its tracks.
  const who = () => {
    const riders = new Riders();
    riders.begin(1000, 4);
    return riders.list.map((d) => [d.way.name, d.at, d.look]);
  };
  assert.deepEqual(who(), who());
  assert.ok(who().length > 4 && new StreetPhysics().riders.list.length === 0);
  assert.ok(EDGE > 0.5);
});

test('whoever stands before the same thing again waits longer each time before they step back', () => {
  const road = new Road(), d = road.ride(track(), { speed: 3, mood: calm }), went = [];
  for (const z of [1997.8, 2002.2]) road.things.push(abandoned(45, z, 0, Math.PI / 2));
  let back = false;
  road.run(150, (t) => {
    if (d.back > 0 && !back) went.push(t);
    back = d.back > 0;
    assert.ok(!d.pleads, 'there is room behind, and nobody has to make any');
  });
  assert.ok(went.length > 3 && went.length < 8, `${went.length} times`);
  assert.ok(went.at(-1) - went.at(-2) > 1.5 * (went[1] - went[0]), went.map((t) => t.toFixed(0)).join());
});

test('whoever is wedged in is let out by those beside and behind, and gets round whoever stands there', () => {
  const road = new Road(), way = track();
  way.over.fill(LANE);
  road.things.push(somebody(44.5, 2000));
  const first = road.ride(way, { at: 42.4, off: -0.1, mood: calm }), beside = road.ride(way, { at: 41.2, off: 0.5, mood: calm }), last = road.ride(way, { at: 39, mood: calm });
  assert.ok(road.run(90, () => first.at > 48 && beside.at > 48 && last.at > 48), `at ${[first, beside, last].map((d) => d.at.toFixed(1))}`);
});
