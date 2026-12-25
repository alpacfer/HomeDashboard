// The places where the traffic once stood for good, each on a road of its own: a post
// before the nose, a bend that comes too fast, an exit that nobody lets anybody out of.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LANE, pave } from '../lib/street/physics/cars/ways.ts';
import { room } from '../lib/street/physics/cars/lanes.ts';
import { isFixed } from '../lib/street/physics/cars/sight.ts';
import { free } from '../lib/street/physics/cars/yards.ts';
import { strays } from '../lib/street/physics/cars/driver.ts';
import { Road, abandoned, paintOf, straight } from './helpers/road.mjs';

const calm = { nerve: 0.5, care: 1, eager: 1, forgets: false };
const post = (x, z) => ({ key: 'post:' + x + ':' + z, kind: 'pole', length: 0.1, width: 0.1, x, z, angle: 0 });
// A road from these points, one lane wide.
function lay(points, limit = 16) {
  const row = { x: [], z: [], limit: [], left: [], right: [], over: [] };
  for (const [x, z] of points) {
    row.x.push(x);
    row.z.push(z);
    row.limit.push(limit);
    row.left.push(0);
    row.right.push(0);
    row.over.push(0);
  }
  return pave('test', row, 1);
}

test('somebody in a great hurry still brakes in time for a bend', () => {
  const points = [], radius = 9;
  for (let x = 0; x < 260; x++) points.push([x, 2000]);
  for (let a = 0; a < Math.PI / 2; a += 0.1) points.push([260 + radius * Math.sin(a), 2000 + radius * (1 - Math.cos(a))]);
  for (let z = 1; z < 120; z++) points.push([260 + radius, 2000 + radius + z]);
  for (const eager of [1, 1.6]) {
    const road = new Road(), d = road.add(lay(points), { speed: 12, mood: { ...calm, eager, corner: 5, gentle: 2.4 } });
    let fastest = 0, wide = 0;
    road.run(40, () => {
      fastest = Math.max(fastest, d.speed);
      wide = Math.max(wide, Math.abs(d.off));
      return d.at > 330;
    });
    assert.ok(d.at > 330, 'and gets round it');
    assert.ok(eager === 1 || fastest > 19, `is only at ${fastest.toFixed(1)} m/s`);
    assert.ok(wide < 1.2, `eager ${eager}: ${wide.toFixed(1)} m off the lane in the bend`);
  }
});

test('with the nose against a post they back, and go by it', () => {
  const road = new Road(), d = road.add(straight({ lanes: 1 }), { at: 50, mood: calm });
  // A blow has pushed them to the edge of the lane, and there it stands.
  d.off = d.aim = 0.75;
  road.fixed.push(post(50 + d.nose + 0.35, 2001.25));
  let backed = 0, hit = 0;
  road.run(40, () => {
    backed = Math.min(backed, d.speed);
    hit = Math.max(hit, d.state.body.impactSpeed ?? 0);
    return d.at > 75;
  });
  assert.ok(d.at > 75, `still at ${d.at.toFixed(0)} after 40 s`);
  assert.ok(backed < -0.3, 'without backing');
  assert.ok(hit < 1, `hits it at ${hit.toFixed(1)}`);
  assert.ok(isFixed({ kind: 'pole' }) && isFixed({ kind: 'wall' }) && !isFixed({ kind: 'car' }) && !isFixed(undefined));
});

test('nobody stands before a post for good because it is too close to drive on, and not close enough to back', () => {
  // Pulled over to the side for a siren, with a post in front of the corner of the bumper.
  for (const nerve of [0.07, 0.5, 0.9]) for (let before = 2; before < 6; before += 0.35) {
    const road = new Road(), d = road.add(straight({ lanes: 1 }), { at: 50, mood: { ...calm, nerve } });
    d.off = d.aim = 1.4;
    road.fixed.push(post(50 + d.nose + before, 2002.1));
    assert.ok(road.run(30, () => d.at > 75), `nerve ${nerve}, post ${before.toFixed(2)} m ahead: still at ${d.at.toFixed(1)}`);
    assert.ok(!d.state.shock);
  }
});

// Beside a traffic island, off their lane, with a post right before the bonnet and perhaps
// somebody close behind. Returns when they were by, and how often they pushed against it.
function island({ off, aside, room = Infinity, before = 0.4, share = 0.5 }) {
  const road = new Road(), way = straight({ lanes: 2, over: true }), d = road.add(way, { at: 50, mood: calm });
  d.off = d.aim = off;
  road.fixed.push(post(50 + d.nose + before, 2000 + off + aside));
  if (room < Infinity) {
    const next = road.add(way, { at: 50 - d.tail - d.nose - room, mood: { ...calm, polite: 0.7 } });
    next.off = next.aim = off * share;
  }
  let when = Infinity, pushed = 0, was = 0;
  road.run(120, (t) => {
    if (d.vain > 1 && was <= 1) pushed++;
    was = d.vain;
    if (d.at > 75) when = t;
    return when < Infinity;
  });
  return { when, pushed };
}

test('a post between the corners of the bumper is seen as well, and they turn the nose away from it', () => {
  for (const off of [-2.25, 1.8]) for (const aside of [-0.3, 0, 0.1, 0.3]) for (const room of [Infinity, 2.4, 1.2]) {
    const { when, pushed } = island({ off, aside, room }), where = `${off} beside the lane, post at ${aside}, ${room} m behind`;
    assert.equal(pushed, 0, `${where}: against it ${pushed} times`);
    assert.ok(when < 40, `${where}: by it after ${when} s`);
  }
});

test('whoever lets somebody in who cannot get in makes room for them, and does not do it for ever', () => {
  // The one at the post asks for room, and the other one, a corner beside it, waits for it.
  for (const [aside, before] of [[-0.3, 0.15], [-0.1, 0.4]]) {
    const { when } = island({ off: -1.4, aside, before, room: 1.2, share: 0.3 });
    assert.ok(when < 35, `post at ${aside}: by it after ${when} s`);
  }
});

test('a wall as long as the street is no reason to back all the way down it', () => {
  const road = new Road(), d = road.add(straight({ lanes: 1, over: true }), { at: 200, mood: calm });
  road.fixed.push({ key: 'wall', kind: 'wall', length: 0.4, width: 240, x: 200 + d.nose + 4.5, z: 2000, angle: 0 });
  let least = 200;
  road.run(90, () => void (least = Math.min(least, d.at)));
  assert.ok(least > 185, `backs ${(200 - least).toFixed(0)} m`);
  assert.ok(room({ make: d.make, ahead: { who: { width: 240 } } }) < 6);
});

test('who rolls back past the beginning of their way still knows where they are', () => {
  const road = new Road(), d = road.add(straight({ lanes: 1 }), { at: 1.5, mood: calm });
  d.back = 6;
  let least = 0, behind = 0;
  road.run(30, () => {
    least = Math.min(least, d.at);
    behind = Math.min(behind, d.state.x - d.make.length / 2);
    return d.at > 60;
  });
  assert.ok(behind < -3, 'does roll back past it');
  assert.ok(least > -0.3, `at ${least.toFixed(0)} on it`);
  assert.ok(d.at > 60, `at ${d.at.toFixed(0)}`);
});

test('nobody makes way for a wreck by driving into the post of a traffic island, or into a bench', () => {
  const bench = { ...post(88, 1998.25), key: 'bench', kind: 'wall', length: 1.6, width: 0.5 };
  for (const stood of [post(88, 1998.25), bench]) {
  const road = new Road(), d = road.add(straight({ lanes: 1, over: true }), { at: 20, speed: 8, mood: { ...calm, nerve: 0.2 } });
  // It leaves room in the lane, if it were not for the post on the other side.
  road.things.push(abandoned(90, 2001.9));
  road.fixed.push(stood);
  let hit = 0;
  road.run(30, () => { hit = Math.max(hit, d.state.body.impactSpeed ?? 0); });
  assert.equal(hit, 0, stood.kind);
  }
});

test('a polite driver in a queue lets somebody out of a yard, and only once', () => {
  const across = (polite) => {
    const road = new Road(), queue = straight({ lanes: 1 });
    const first = road.add(queue, { at: 100, mood: calm });
    first.call = { at: 100, since: 0, until: 70, stay: 70 };
    const next = road.add(queue, { at: 82, speed: 3, mood: { ...calm, polite } });
    // Out of a yard and over the road, right behind the first car of the queue.
    const points = [];
    for (let z = 0; z < 80; z++) points.push([100 - first.tail - 3.5, 2030 - z]);
    const way = lay(points, 5), at = 30, line = at - 2.6;
    way.gates.push({ line, hold: line, clear: at + 3, turn: 1, way: free, side: 1, foes: [{ at, x: points[30][0], z: 2000, c: 1, s: 0, bikes: false }] });
    const out = road.add(way, { at: line - 2, mood: calm });
    out.at = line - out.nose - 0.3;
    out.stood = 6;
    let when = Infinity;
    road.run(60, (t) => {
      if (out.at - out.tail > at + 2 && when === Infinity) when = t;
    });
    return { when, gap: 100 - first.tail - (next.at + next.nose) };
  };
  const kind = across(0.9), rude = across(0.05);
  assert.ok(kind.when < 40, `out after ${kind.when} s`);
  assert.ok(kind.gap < 4.5, `and then the queue closes up again, to ${kind.gap.toFixed(1)} m`);
  assert.ok(rude.when > kind.when, 'whoever does not care drives up first');
});

test('the polite do not count the time in which there was no gap to give', () => {
  const road = new Road(), queue = straight({ lanes: 1 }), first = road.add(queue, { at: 100, mood: calm });
  // At a red light the first of them stands right before the yard, for longer than anybody
  // holds back, and the next one is polite. Those behind are not.
  first.call = { at: 100, since: 0, until: 45, stay: 45 };
  const next = road.add(queue, { at: 88, mood: { ...calm, polite: 0.8 } });
  for (const at of [79, 71, 63, 55]) road.add(queue, { at, mood: { ...calm, polite: 0 } });
  const points = [];
  for (let z = 0; z < 32; z++) points.push([101, 2030 - z]);
  for (let x = 1; x < 90; x++) points.push([101 + x, 1999]);
  const way = lay(points, 5), at = 30, line = at - 2.6;
  way.gates.push({ line, hold: line, clear: at + 3, turn: 1, way: free, side: 1, foes: [{ at, x: 101, z: 2000, c: 1, s: 0, bikes: false }] });
  const out = road.add(way, { mood: calm });
  out.at = line - out.nose - 0.3;
  road.run(120, () => out.at > at + 8);
  assert.ok(out.at > at + 8, 'is still in the yard after two minutes');
  assert.ok(next.at < 101, 'and the polite one has let them go first');
});

test('on a lane that ends they go back to the one that leads on', () => {
  const road = new Road(), d = road.add(straight({ lanes: 1, over: true }), { at: 60, lane: -LANE, mood: calm });
  road.run(25, () => d.at > 130);
  assert.ok(Math.abs(d.off) < 0.6, `at ${d.off.toFixed(1)} beside the lane`);
});

test('whoever has passed somebody on the wrong side and cannot get in again does not stay there', () => {
  // Those who come stop close before them, or leave a little more room.
  for (const gap of [2, 2.6, 3.2]) {
    // Up to the stop line beside the queue, and beyond the junction the road is full. They
    // mean to go back in, and then the others come towards them.
    const road = new Road(), way = straight({ lanes: 1, over: true }), line = 110, clear = 126;
    const other = straight({ lanes: 1, over: true, z: 2000 - LANE, back: true });
    way.gates.push({ line, hold: line, clear, turn: 0, way: { open: true, north: false }, side: 1, foes: [] });
    for (let i = 0; i < 4; i++) {
      const beyond = road.add(way, { key: 'beyond:' + i, at: clear + 24.4 - i * 7, mood: calm });
      if (!i) beyond.call = { at: beyond.at, since: 0, until: Infinity, stay: 0 };
    }
    const queue = [0, 1, 2, 3].map((i) => road.add(way, { key: 'before:' + i, at: line - 5 - i * 7.2, seed: 3 + i, mood: { ...calm, polite: 0.6 } }));
    const d = road.add(way, { key: 'stray', at: line - 5, mood: calm }), before = queue[0].at;
    d.off = d.aim = -3.3;
    d.stood = 6;
    assert.ok(strays(d) && !strays(queue[0]), 'though the lane they want is their own');
    const oncoming = [0, 1, 2].map((i) => road.add(other, { key: 'other:' + i, at: 260 - i * 9, speed: 3, seed: 20 + i, mood: { ...calm, gap } }));
    let back = Infinity;
    const by = road.run(40, (t) => {
      if (!strays(d)) back = Math.min(back, t);
      return back < Infinity && oncoming.every((o) => o.at > 400 - line + 10);
    });
    assert.ok(back < 15, `back on their own side after ${back} s, with ${gap} m between them`);
    assert.ok(by, 'and the others can go by');
    assert.ok(queue[0].at - before < 6, 'the queue has waited for the junction all the while');
  }
});

test('beside a queue, with nowhere to go, whoever is on the wrong side backs straight and stays on the road', () => {
  // The queue stands, with the next car just ahead of theirs, so there is no way in and none
  // onwards. And the one who comes towards them never moves.
  for (const between of [6, 7.4, 7.9, 8.4]) {
    const road = new Road(), way = straight({ lanes: 1, over: true }), other = straight({ lanes: 1, over: true, z: 2000 - LANE, back: true });
    const stays = (o) => (o.call = { at: o.at, since: 0, until: Infinity, stay: 0 });
    const d = road.add(way, { key: 'stray', at: 120, mood: calm });
    d.off = d.aim = -LANE;
    for (let i = 0; i < 3; i++) stays(road.add(way, { key: 'queue:' + i, at: 122.7 - i * 7, seed: 3 + i, mood: calm }));
    stays(road.add(other, { key: 'comes', at: 400 - 120 - 2 * d.nose - between, seed: 9, mood: calm }));
    let least = d.at, wide = 0;
    road.run(60, () => {
      least = Math.min(least, d.at);
      wide = Math.max(wide, Math.abs(d.off));
    });
    assert.ok(least < 116, `${between} m between them: never further back than ${least.toFixed(1)}`);
    assert.ok(wide < LANE + 0.6, `${between} m between them: ${wide.toFixed(1)} m to the side`);
  }
});

test('those in a queue make room for somebody who stands beside it on the wrong side', () => {
  const road = new Road(), way = straight({ lanes: 1, over: true }), first = road.add(way, { at: 110, mood: calm });
  first.call = { at: 110, since: 0, until: Infinity, stay: 0 };
  const next = road.add(way, { at: 96, mood: { ...calm, polite: 0.8 } }), d = road.add(way, { key: 'stray', at: 101, mood: calm });
  d.off = d.aim = -3.3;
  d.stood = 6;
  road.run(0.5);
  assert.equal(next.merging.who?.driver, d, 'they see them');
  road.run(40, () => !strays(d) && Math.abs(d.off) < 0.5);
  assert.ok(Math.abs(d.off) < 0.5 && d.at > next.at, 'and let them in before them');
});

test('whoever pulls in to a stop and gets a post before the nose backs, stops there all the same and drives on', () => {
  // Askew over both lanes and a little before the place: they were pushed out of the lane
  // at the kerb on the way here. The post stands on the pavement, and somebody close behind.
  let cases = 0;
  for (const angle of [0.35, 0.54, 0.7]) for (const off of [0.4, 1.2, 2]) for (const before of [1.2, 2.4]) for (const left of [0.8, 2.6]) {
    const road = new Road(), way = straight({ lanes: 2 }), kerb = LANE + 1.8, c = Math.cos(angle), s = Math.sin(angle);
    const d = road.add(way, { key: 'bus', at: 100, lane: LANE, paint: paintOf('freight'), mood: { ...calm, home: LANE } });
    d.off = d.aim = off;
    d.call = { at: 100 + left, since: Infinity, until: 0, stay: 5 };
    road.run(1 / 30);
    Object.assign(d.state, { angle, c, s });
    const bow = d.make.length / 2 + before, z = d.state.z + bow * s;
    // Only where the nose points at the edge of the pavement.
    if (Math.abs(z - 2000 - kerb) > d.make.width / 2) continue;
    road.fixed.push(post(d.state.x + bow * c, 2000 + kerb));
    road.add(way, { key: 'next', at: 100 - d.tail - 6, mood: calm });
    let called = Infinity, hit = 0;
    const past = road.run(120, (t) => {
      if (d.call?.since < Infinity) called = Math.min(called, t);
      hit = Math.max(hit, d.state.body.impactSpeed ?? 0);
      return d.at > 140;
    });
    const which = `${angle} ${off} ${before} ${left}`;
    assert.ok(past, `${which}: still at ${d.at.toFixed(1)}`);
    assert.ok(called < 60, `${which}: at the stop after ${called.toFixed(0)} s`);
    assert.ok(hit < 1, `${which}: hits it at ${hit.toFixed(1)}`);
    cases++;
  }
  assert.ok(cases > 8, cases + ' of them');
});

test('whoever pushes against something at the corner of the bumper that they have not seen backs away from it', () => {
  const points = [], radius = 7;
  for (let x = 0; x < 60; x++) points.push([x, 2000]);
  for (let a = 1 / radius; a < Math.PI / 2; a += 1 / radius) points.push([60 + radius * Math.sin(a), 2000 - radius * (1 - Math.cos(a))]);
  for (let z = 0; z < 60; z++) points.push([60 + radius, 2000 - radius - z]);
  // On the outside of a tight bend, where the bow goes wide.
  const road = new Road(), d = road.add(lay(points, 8), { at: 40, seed: 3, mood: calm });
  road.things.push(abandoned(65, 2001.5, 0, 1.2));
  let shoves = 0, most = 0;
  road.run(16, () => {
    shoves = d.at > 45 && d.pull > 1 && Math.abs(d.speed) < 0.6 ? shoves + 1 / 30 : 0;
    most = Math.max(most, shoves);
  });
  assert.ok(most < 2, `pushes for ${most.toFixed(1)} s`);
});
