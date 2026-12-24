// The places where the traffic once stood for good, each on a road of its own: a post
// before the nose, a bend that comes too fast, an exit that nobody lets anybody out of.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LANE, pave } from '../lib/street/physics/cars/ways.ts';
import { isFixed } from '../lib/street/physics/cars/sight.ts';
import { free } from '../lib/street/physics/cars/yards.ts';
import { Road, abandoned, straight } from './helpers/road.mjs';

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

test('nobody makes way for a wreck by driving into the post of a traffic island', () => {
  const road = new Road(), d = road.add(straight({ lanes: 1, over: true }), { at: 20, speed: 8, mood: { ...calm, nerve: 0.2 } });
  // It leaves room in the lane, if it were not for the post on the other side.
  road.things.push(abandoned(90, 2001.9));
  road.fixed.push(post(88, 1998.25));
  let hit = 0;
  road.run(30, () => { hit = Math.max(hit, d.state.body.impactSpeed ?? 0); });
  assert.equal(hit, 0);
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

test('on a lane that ends they go back to the one that leads on', () => {
  const road = new Road(), d = road.add(straight({ lanes: 1, over: true }), { at: 60, lane: -LANE, mood: calm });
  road.run(25, () => d.at > 130);
  assert.ok(Math.abs(d.off) < 0.6, `at ${d.off.toFixed(1)} beside the lane`);
});
