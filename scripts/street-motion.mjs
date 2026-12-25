// How the street moves, by the numbers. See docs/DEBUGGING.md.
//
// street:scan finds what is in the wrong place. This finds what is in the right
// place and gets there wrongly: feet that slide, a car that stops dead, somebody
// who trembles. It plays the simulation in Node and looks at each road user from
// one frame to the next, after the physics.
import { fork } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { parseArgs } from 'node:util';
import { Street, streetDemo } from '../lib/street/street.ts';
import { junctions, zebra } from '../lib/street/traffic.ts';
import { POSE, loadOf } from '../lib/street/who.ts';
import { demoTransitData } from '../lib/data/transit-demo.ts';
import { demoWeatherHours } from '../lib/data/weather-demo.ts';
import { forecastView } from '../lib/data/forecast-view.ts';

const { values } = parseArgs({ options: {
  seeds: { type: 'string', default: '0,8,177' }, seconds: { type: 'string', default: '300' },
  weather: { type: 'string', default: 'clear' }, examples: { type: 'string', default: '4' },
  census: { type: 'boolean' }, camera: { type: 'boolean' }, time: { type: 'string', default: '15:30' }, save: { type: 'string' }, compare: { type: 'string' }, help: { type: 'boolean' },
} });
if (values.help) {
  console.log(`npm run street:motion -- [options]
  --seeds 0,8,177    comma-separated integer seeds
  --seconds 300      duration per seed, from time zero, at 30 frames a second
  --weather clear    a condition, as in ?condition=
  --examples 4       how many cases of each fault to name: seed@second key (x,z)
  --census           only the traffic: the cars every ten minutes, and every jam with
                     how long it lasted. Use --seconds 7200. Jams are part of the
                     street, and all of them must clear by themselves: exits 1 when
                     somebody has stood in one place for ten minutes.
  --camera           only whoever the camera sees or has nearly in the picture, as on the
                     television. Without it nobody films, and everybody has all of the
                     physics on every frame (lib/street/physics/watch.ts)
  --time 15:30       when the run begins, in Copenhagen
  --save before.json     keep the counts
  --compare before.json  print the counts beside those kept
Counts are frames, or cases where the name says so. No network or server.`);
  process.exit(0);
}
const HZ = 30, seconds = Number(values.seconds), room = Number(values.examples);
const seeds = values.seeds.split(',').map(Number);
if (!seeds.every(Number.isSafeInteger) || !(seconds > 0)) throw Error('Invalid seeds or seconds. See --help.');

if (!/^\d\d:\d\d$/.test(values.time)) throw Error('--time is HH:MM.');
const epoch = Date.parse(`2026-12-19T${values.time}:25+01:00`);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const counts = {}, examples = {}, samples = {};
const fault = (name, where) => {
  counts[name] = (counts[name] ?? 0) + 1;
  const list = (examples[name] ??= []);
  // One line for each road user, not one for each frame of the same case.
  if (list.length < room && !list.some((e) => e.split(' ')[1] === where.split(' ')[1])) list.push(where);
};
// How often each value was seen, to a hundredth.
const sample = (name, value) => {
  const bins = (samples[name] ??= {}), bin = Math.round(value * 100);
  bins[bin] = (bins[bin] ?? 0) + 1;
};
// The pictures of a walk, with empty hands or with something carried. Whoever carries
// something stands in the middle of a stride, and that is one picture that stays.
const walking = (step) => step < POSE.stand || loadOf(step) > 0 || (step >= POSE.umbrella && step < POSE.shelter);
const marches = (step, last) => step < POSE.stand || (walking(step) && step !== last);

function look(a, p, seconds, seed) {
  const dx = a.x - p.x, dz = a.z - p.z, v = Math.hypot(dx, dz) * HZ, turn = wrap(a.angle - p.angle) * HZ;
  const q = { x: a.x, z: a.z, angle: a.angle, step: a.step, kind: a.kind, since: p.since, v, turn,
    still: v < 0.05 ? p.still + 1 / HZ : 0, flips: p.flips, flipped: p.flipped, push: p.push };
  if (seconds - p.since <= 0.2) return q;
  const at = `${seed}@${seconds.toFixed(2)} ${a.key} (${a.x.toFixed(1)},${a.z.toFixed(1)})`;
  const kind = a.service ? 'service ' + a.kind : a.kind, change = (v - p.v) * HZ;
  const c = Math.cos(a.angle), s = Math.sin(a.angle), side = Math.abs(dz * c - dx * s) * HZ, ahead = (dx * c + dz * s) * HZ;
  const hit = (a.shock ?? 0) > 0.01 || a.lift;
  sample(kind + ' change of speed, m/s2', Math.abs(change));
  sample(kind + ' turn, rad/s', Math.abs(turn));
  // Speeding up and slowing down by turns, several times a second.
  const push = Math.abs(change) > 2 ? Math.sign(change) : 0;
  if (push && push !== q.push) {
    if (seconds - q.flipped < 0.4) q.flips++;
    else q.flips = 0;
    q.flipped = seconds;
    q.push = push;
    if (q.flips >= 4) fault(kind + ' trembles', at);
  }
  if (Math.abs(turn - p.turn) > 3 && turn * p.turn < 0 && Math.abs(turn) > 1.5) fault(kind + ' shakes its heading', at);
  if (hit) return q;
  if (a.kind === 'walker') {
    if (Math.abs(change) > 12) fault('walker speed jumps (> 12 m/s2)', at + ` ${p.v.toFixed(2)} -> ${v.toFixed(2)}`);
    if (a.step !== undefined) {
      if (marches(a.step, p.step) && v < 0.15 && q.still > 0.3) fault('walker marches on the spot', at);
      if (!walking(a.step) && v > 0.45) fault('walker glides while standing', at + ' at ' + v.toFixed(2));
    }
    // One goes backwards onto a bench.
    if (a.guided && ahead < 0) return q;
    if (v > 0.5 && ahead < 0) fault('walker walks backwards', at);
    else if (v > 0.5 && side > 0.7 * v) fault('walker slides sideways', at);
    return q;
  }
  if (!['car', 'bus', 'bike'].includes(a.kind)) return q;
  if (Math.abs(change) > 9) fault(kind + ' speed jumps (> 9 m/s2)', at + ` ${p.v.toFixed(2)} -> ${v.toFixed(2)} ${a.reaction ?? ''}`);
  if (Math.abs(turn) > 2.2) fault(kind + ' spins (> 2.2 rad/s)', at + ' ' + turn.toFixed(1));
  if (v > 0.8 && side > 0.3 * v) fault(kind + ' slips sideways', at + ` ${side.toFixed(2)} of ${v.toFixed(2)}`);
  // A bicycle that nobody sits on has been left there, and so has a car in a bay.
  const left = a.kind === 'bike' ? a.step === undefined : a.driver?.visit?.stands;
  if (a.kind !== 'bus' && !a.disabled && !left && q.still > 45 && p.still <= 45) fault(kind + ' stands for 45 s (cases)', at);
  if (a.kind === 'car' && q.still > 5 && p.still <= 5) for (const j of junctions) for (const arm of [-1, 1])
    if (Math.abs(a.x - j.x) < 6 && Math.abs(zebra(j, arm, a.x - j.x, 0).z - a.z) < 2.4) fault(kind + ' stops on a zebra (cases)', at);
  return q;
}

function play(seed) {
  // With a camera whoever is out of the picture moves in turns: a jam must clear like that too.
  const street = new Street(seed, true, !values.camera && !values.census), weather = forecastView(demoWeatherHours(new Date(epoch), values.weather), new Date(epoch));
  const cars = [], traffic = watch();
  let transit, slot = -1, last = new Map();
  for (let i = 0; i < seconds * HZ; i++) {
    const t = i / HZ, now = epoch + t * 1000;
    if (slot !== Math.floor(t / 120)) transit = streetDemo(demoTransitData(epoch + (slot = Math.floor(t / 120)) * 120000));
    const { actors } = street.advance({ seconds: t, now, time: now, weather, transit, light: 'day' }), next = new Map();
    const hidden = values.camera && new Set(street.physics.traffic.filter((o) => !o.watched).map((o) => o.key));
    if (values.census) {
      if (i % (600 * HZ) === 0 || i === seconds * HZ - 1) cars.push(actors.filter((a) => a.kind === 'car').length);
      if (i % HZ === 0) traffic.look(actors, t, parked(street));
      continue;
    }
    for (const a of actors) {
      if (!a.key || !['walker', 'car', 'bus', 'bike'].includes(a.kind) || (hidden && hidden.has(a.key))) continue;
      const p = last.get(a.key);
      next.set(a.key, p ? look(a, p, t, seed) :
        { x: a.x, z: a.z, angle: a.angle, step: a.step, kind: a.kind, since: t, v: 0, turn: 0, still: 0, flips: 0, flipped: -9, push: 0 });
    }
    last = next;
  }
  return { counts, examples, samples, cars, traffic: traffic.done(seconds) };
}

// Those who have got to where they were going, and stand in a bay or at a pump.
const parked = ({ physics }) => new Set(physics.fleet.drivers.filter(({ call, make }) => call?.since < Infinity && make.length < 9).map(({ key }) => key));

// Who stands where, once a second. Longer than a whole round of the lights is more
// than waiting for green, and five of those at once are a jam.
function watch() {
  const ROUND = 75, MANY = 5, FOR_EVER = 600;
  let standing = new Map(), jam;
  const jams = [], stuck = new Map(), longest = { seconds: 0 };
  const close = (t) => {
    if (jam && jam.most >= MANY) jams.push({ ...jam, until: t });
    jam = undefined;
  };
  return {
    look(actors, t, parked) {
      const now = new Map();
      let held = 0, x = 0, z = 0;
      for (const a of actors) {
        // The car outside the pizzeria is parked for good.
        if ((a.kind !== 'car' && a.kind !== 'bus') || !a.key || a.key === 'pizza-parked' || parked.has(a.key)) continue;
        let s = standing.get(a.key);
        if (!s || Math.hypot(a.x - s.x, a.z - s.z) > 1) s = { x: a.x, z: a.z, since: t };
        now.set(a.key, s);
        const waited = t - s.since;
        if (waited > longest.seconds) Object.assign(longest, { seconds: waited, key: a.key, at: s.since, x: s.x, z: s.z });
        if (waited >= FOR_EVER) stuck.set(a.key, s);
        if (waited < ROUND) continue;
        held++;
        x += a.x;
        z += a.z;
      }
      standing = now;
      if (held && !jam) jam = { from: t, most: 0 };
      if (!held) close(t);
      else if (held > jam.most) Object.assign(jam, { most: held, x: x / held, z: z / held });
    },
    done(t) {
      const open = jam && jam.most >= MANY;
      close(t);
      return { jams, open, longest, stuck: [...stuck] };
    },
  };
}

// Each seed is a street of its own, so they are played side by side, a process
// each, on no more than half of the machine.
if (process.send) {
  process.send(play(seeds[0]), () => process.exit(0));
  await new Promise(() => {});
}
const one = (seed) => new Promise((resolve, reject) => {
  const child = fork(process.argv[1], [...process.argv.slice(2), '--seeds', String(seed)]);
  let result;
  child.on('message', (m) => (result = m));
  child.on('exit', (code) => (result ? resolve(result) : reject(Error(`seed ${seed} stopped with ${code}`))));
});
const queue = [...seeds.entries()], results = [];
await Promise.all(Array.from({ length: Math.max(1, availableParallelism() >> 1) }, async () => {
  for (let next = queue.shift(); next; next = queue.shift()) results[next[0]] = await one(next[1]);
}));
if (values.census) {
  const place = ({ x, z }) => `(${x.toFixed(0)},${z.toFixed(0)})`, clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  let faults = 0;
  results.forEach(({ cars, traffic: { jams, open, longest, stuck } }, i) => {
    console.log(`seed ${seeds[i]} from ${values.time}, cars every ten minutes: ${cars.join(' ')}`);
    const jammed = jams.reduce((sum, j) => sum + j.until - j.from, 0) / seconds;
    console.log(`  ${jams.length} jams, ${Math.round(100 * jammed)} % of the time${jams.length ? ':' : ''} ${jams.map((j) => `${clock(j.from)}-${clock(j.until)} ${j.most} held at ${place(j)}`).join(', ')}${open ? ' and the last goes on' : ''}`);
    if (longest.key) console.log(`  longest standstill ${longest.seconds} s, ${longest.key} at ${place(longest)} from ${clock(longest.at)}`);
    for (const [key, s] of stuck) console.log(`  STUCK ${key} at ${place(s)} from ${clock(s.since)}`);
    faults += stuck.length;
  });
  process.exit(faults ? 1 : 0);
}
for (const r of results) {
  for (const [name, n] of Object.entries(r.counts)) counts[name] = (counts[name] ?? 0) + n;
  for (const [name, bins] of Object.entries(r.samples)) {
    const all = (samples[name] ??= {});
    for (const [bin, n] of Object.entries(bins)) all[bin] = (all[bin] ?? 0) + n;
  }
}
for (let i = 0; i < room; i++) for (const r of results) for (const [name, list] of Object.entries(r.examples)) {
  const all = (examples[name] ??= []);
  if (list[i] && all.length < room) all.push(list[i]);
}

function at(bins, q) {
  const list = Object.entries(bins).map(([bin, n]) => [bin / 100, n]).sort((a, b) => a[0] - b[0]);
  let left = q * list.reduce((sum, [, n]) => sum + n, 0);
  for (const [value, n] of list) if ((left -= n) <= 0) return value.toFixed(2);
  return list.at(-1)[0].toFixed(2);
}
for (const [name, list] of Object.entries(samples).sort()) {
  console.log(name.padEnd(36), 'median', at(list, 0.5).padStart(6), ' 99 %', at(list, 0.99).padStart(6), ' 99.9 %', at(list, 0.999).padStart(6), ' most', at(list, 1).padStart(7));
}
const before = values.compare ? JSON.parse(readFileSync(values.compare, 'utf8')) : undefined;
console.log();
for (const name of [...new Set([...Object.keys(before ?? {}), ...Object.keys(counts)])].sort((a, b) => (counts[b] ?? 0) - (counts[a] ?? 0))) {
  console.log(String(counts[name] ?? 0).padStart(7), before ? ('was ' + (before[name] ?? 0)).padEnd(12) : '', name);
  for (const e of examples[name] ?? []) console.log('                  ' + e);
}
if (values.save) writeFileSync(values.save, JSON.stringify(counts, null, 2) + '\n');
