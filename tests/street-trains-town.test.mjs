// The trains and the town, joined by the door of the station: whoever comes up from a train
// walks out into the town, and whoever goes in there comes down to the platform.
import assert from 'node:assert/strict';
import test from 'node:test';
import { populationOf, railwayOf, traffic, watched } from '../lib/street/model.ts';
import { DO } from '../lib/street/people/person.ts';
import { StreetPhysics } from '../lib/street/physics.ts';
import { spotAt, stationDoor } from '../lib/street/town/rail.ts';

const START = Date.UTC(2026, 2, 10, 15, 0), at = spotAt(930, 0);
// `seconds` of the street with a camera at the platform, and what `each` makes of a frame.
function play(planner, from, seconds, each) {
  for (let t = from; t < from + seconds; t += 0.1) {
    const actors = traffic(t, [], false, 3, START + t * 1000, planner);
    watched(planner, actors, false, at, at);
    each?.(actors, t);
  }
}

test('passengers come out of the station and are the same ones that were on the train', () => {
  const planner = new StreetPhysics(), came = new Set();
  play(planner, 0, 0.2);
  const { folk } = populationOf(planner), railway = railwayOf(planner), bring = folk.bring.bind(folk);
  folk.bring = (gate, who) => {
    const p = bring(gate, who);
    if (p && who !== undefined && gate === 'station') {
      came.add(who);
      assert.equal(p.who, who);
      assert.ok(Math.hypot(p.x - stationDoor.x, p.z - stationDoor.z) < 3, 'they come out of the door');
    }
    return p;
  };
  play(planner, 0.2, 900);
  assert.ok(railway.station.count.alighted > 3, 'a train has called');
  assert.ok(came.size > 2, `${came.size} came out into the town`);
  assert.ok(railway.station.out.length <= 12);
});

test('nobody is lost while the town is full: they wait in the hall', () => {
  const planner = new StreetPhysics();
  play(planner, 0, 0.2);
  const { folk } = populationOf(planner), { out } = railwayOf(planner).station;
  // None of them to be had for ten seconds.
  for (const p of folk.list) [p.state, p.until] = [DO.away, 10];
  out.push(5, 9);
  play(planner, 0.2, 8);
  assert.deepEqual(out.slice(0, 2), [5, 9]);
  play(planner, 8.2, 3);
  assert.ok(!out.includes(5) && !out.includes(9));
  for (const who of [5, 9]) assert.ok(folk.list.some((p) => p.who === who && p.state !== DO.away));
});

test('whoever goes in at the door comes down to the platform', () => {
  const planner = new StreetPhysics();
  play(planner, 0, 1);
  const { folk } = populationOf(planner), railway = railwayOf(planner);
  // Someone who is not at the station yet.
  const who = Array.from({ length: 48 }, (_, i) => i).find((i) => !railway.station.riders.some((p) => p.who === i));
  folk.gone(who, folk.list[0]);
  let seen = false;
  play(planner, 1, 90, () => (seen ||= railway.station.riders.some((p) => p.who === who && p.zone === 'platform')));
  assert.ok(seen);
});
