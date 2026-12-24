import test from 'node:test';
import assert from 'node:assert/strict';
import { Inspector } from '../scripts/lib/street-inspector.mjs';
import { Street } from '../lib/street/street.ts';

function body(key, kind, x, z = 0, angle = 0) {
  return { key, kind, x, z, angle, length: 0.44, width: 0.5 };
}

test('independent collision checks group a sustained intrusion even when the solver skips that pair', () => {
  const scan = new Inspector(30);
  const wall = { ...body('a', 'wall', 0, 0, Math.PI/2), length: 6, width: 0.2 };
  const person = body('b', 'walker', 0.2, 2);
  scan.step([wall, person]);
  person.x = 0;
  scan.step([person, wall]);
  person.x = -0.15;
  scan.step([person, wall]);
  person.x = -0.6;
  scan.step([person, wall]);
  const hits = scan.events.filter(e => e.type === 'overlap');
  assert.equal(hits.length, 1);
  assert.deepEqual([hits[0].start, hits[0].tick, hits[0].end], [0,1,2]);
  assert.equal(hits[0].before[1].x, 0.2);
  assert.equal(hits[0].actors[1].x, 0);
  assert.ok(Math.abs(hits[0].peak-0.32)<1e-8);
});

test('swept checks catch a skipped pole but ignore a separated deck and a teleport', () => {
  const pole = { ...body('pole','pole',0), width: 0.1, length: 0.1 };
  for (const [end,lift,expected] of [[0.45,0,'tunnel'],[0.45,10,null],[50,0,'jump']]) {
    const scan = new Inspector(15);
    scan.step([pole,{...body('moving','bike',-0.45), lift}]);
    scan.step([pole,{...body('moving','bike',end), lift}]);
    assert.deepEqual(scan.events.map(e=>e.type), expected ? [expected] : []);
  }
});

test('a bus door only accounts for its own passenger, and a tow can retire a car one tick early', () => {
  const scan = new Inspector(30);
  const bus = { ...body('bus:test','bus',0), length: 12, width: 2.7 };
  scan.step([body('bus:test:1','walker',4.94,1.3), body('bus:other:2','walker',4.94,1.3),
    bus, body('car','car',12)],new Set(['car']));
  scan.step([bus]);
  const exits = scan.events.filter(e=>e.type==='vanish');
  assert.deepEqual(exits.map(e=>e.context), ['bus door','','handoff']);
  assert.ok(exits.every(e=>e.tick===1));
});

test('reports invalid poses, duplicated keys and walking over the cut away from a bridge', () => {
  const scan = new Inspector(20);
  scan.step([body('a','walker',25,-40),body('b','walker',25,-93),
    body('b','walker',25,-93),body('bad','car',NaN)]);
  assert.deepEqual(scan.events.map(e=>e.type).sort(), ['duplicate','invalid','unsupported']);
});

test('the offline simulation exposes unrendered walls and is deterministic under observation', () => {
  function run() {
    const street = new Street(8), scan = new Inspector(15);
    for(let i=0;i<5;i++){
      const { bodies, actors } = street.advance({ time: 0, now: i*1000/15, seconds: i/15,
        weather: null, transit: null, light:'day' });
      assert.ok(bodies.some(b=>b.kind==='wall' && !actors.includes(b)));
      scan.step(bodies);
    }
    return scan.events;
  }
  assert.deepEqual(run(),run());
});
