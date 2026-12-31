// Is it still one take? The camera at / never cuts: this plays it for a while and says where
// it broke that promise. No network, no server, nothing drawn: twenty minutes each of seven
// streets take about half a minute.
//
//   npm run street:take                       every street, side by side
//   npm run street:take -- --seeds 3 --list   one of them, with every place it was at
//   npm run street:take -- --against HEAD     and how it was at a commit
//
// What it counts:
//   cuts      from one frame to the next it was somewhere else, or looked another way
//   jerks     it was pushed or turned harder than anybody can hold a camera
//   through   it went through a wall, a roof, a tree, a post: through any face that is drawn
//   close     something in the picture was so near that it was cut open
//   inside    it was in a car, a bus or somebody, who was drawn all the same
//   buried    it was at the ground, or under it
//
// And whether the camera means it (scripts/lib/street-seen.mjs):
//   empty     nobody who moves is to be seen in the picture
//   turning   the picture is seen to turn, and how often a minute it turns back
//   wavers    how often a minute it pans, tilts or rises one way and back again within seconds
//   lost      the one that the shot is about is not in it
//   shots     how many seconds it usually stays with one angle, and how many are under five
//   said      how many lines of talk and thought there were, and how many could be read from
//             the first word to the last
//
//   --seeds 0,1,2,3,4,5,6   which streets
//   --minutes 20            how long each
//   --light day             day, night, dawn or dusk
//   --weather clear         a condition
//   --list                  every stay and every fault, with its second
//   --against <ref>         the same for a commit, beside it. Not its places: it had none
//   --json                  the numbers as JSON
// Exits 1 if there was a cut, or if it went through anything.
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { printHelp } from './lib/browser.mjs';
import { HERE } from './lib/checkout.mjs';
import { ask, pool } from './lib/jobs.mjs';
import { FPS, openStreet } from './lib/street-play.mjs';
import { watcher } from './lib/street-seen.mjs';
import { inside, Walls } from './lib/street-walls.mjs';
import { engine, versionAt } from './lib/versions.mjs';

const { values } = parseArgs({ options: {
  seeds: { type: 'string', default: '0,1,2,3,4,5,6' }, minutes: { type: 'string', default: '20' }, light: { type: 'string', default: 'day' }, weather: { type: 'string', default: 'clear' },
  list: { type: 'boolean' }, against: { type: 'string' }, root: { type: 'string' }, one: { type: 'boolean' }, json: { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
} });
if (values.help) { await printHelp(import.meta.url); process.exit(0); }

// In metres and radians a second, and the same a second later. What is in a car is moved by it.
const LEAPS = 45, WHIPS = 6, PUSH = 22, TWIST = 14;
const LOADER = new URL('./lib/line-by-line.mjs', import.meta.url).href;
const turn = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));

async function play() {
  const seed = Number(values.seeds), { root, light, weather } = values, { land } = await engine('street/land.ts', root), { byRailway } = await engine('street/town/rail.ts', root);
  const play = await openStreet({ seed, light, weather, root }), faults = [], stays = [], count = { cuts: 0, jerks: 0, through: 0, close: 0, inside: 0, buried: 0 };
  const frames = Number(values.minutes) * 60 * FPS, pushes = [], twists = [], speeds = [];
  const seen = await watcher({ root, fps: FPS });
  let walls, last, v, spin, own = false, stage;
  const fault = (kind, t, what = '') => {
    count[kind]++;
    const before = faults.findLast((one) => one.kind === kind);
    if (!before || t - before.to > 0.5) faults.push({ kind, t, to: t, shot: director.shot, at: [last.x, last.z, last.height].map(Math.round), what });
    else before.to = t;
  };
  const { director } = play.street.live, films = director.frame.bind(director);
  // What the director is told, which is where one finds out what is in the way.
  director.frame = (one, rolling) => films((stage = one), rolling);
  for (let i = 0; i < frames; i++) {
    const t = i / FPS, { framing, actors } = play.advance(t), { camera, hide } = framing, now = { ...camera };
    walls ??= new Walls(play.street.block);
    seen.step(t, { framing, actors, space: stage.space, shot: director.shot, view: director.take?.rig?.view?.(), voices: play.street.talks?.voices, travels: !!director.take?.leg });
    const place = director.place ?? '';
    if (stays.at(-1)?.place !== place) stays.push({ place, from: t, to: t });
    stays.at(-1).to = t;
    if (last) {
      const to = { x: (now.x - last.x) * FPS, y: (now.height - last.height) * FPS, z: (now.z - last.z) * FPS }, speed = Math.hypot(to.x, to.y, to.z), turned = { angle: turn(now.angle - last.angle) * FPS, pitch: (now.pitch - last.pitch) * FPS };
      // Straight down the picture may turn on the spot: what counts is what goes past in it.
      const level = Math.max(0.25, Math.cos(now.pitch)), whip = Math.hypot(turned.angle * level, turned.pitch), cut = speed > LEAPS || whip > WHIPS;
      if (cut) fault('cuts', t, `${speed.toFixed(0)} m/s ${whip.toFixed(1)} rad/s`);
      else {
        speeds.push(speed);
        const push = v && Math.hypot(to.x - v.x, to.y - v.y, to.z - v.z) * FPS, twist = spin && Math.hypot((turned.angle - spin.angle) * level, turned.pitch - spin.pitch) * FPS;
        if (push !== undefined && !own && !hide) {
          pushes.push(push);
          twists.push(twist);
          if (push > PUSH || twist > TWIST) fault('jerks', t, `${push.toFixed(0)} m/s2 ${twist.toFixed(1)} rad/s2`);
        }
      }
      [v, spin] = cut ? [] : [to, turned];
      const met = cut ? walls.meets(now, now) : walls.meets(last, now);
      if (met.through) fault('through', t);
      if (met.close) fault('close', t);
      const who = inside(actors, now, hide?.key);
      // A train has an inside, and what is dug out for the railway is no part of the land.
      if (who && !who.startsWith('train:')) fault('inside', t, who);
      if (now.height < land(now.x, now.z) + 0.15 && !byRailway(now.x, now.z)) fault('buried', t);
    }
    own = !!hide;
    last = now;
  }
  const at = (list, part) => list.sort((a, b) => a - b)[Math.floor(list.length * part)] ?? 0;
  return { seed, count, faults, stays, intent: seen.end(), usual: { speed: at(speeds, 0.5), fastest: at(speeds, 0.999), push: at(pushes, 0.99), twist: at(twists, 0.99) } };
}

if (values.one) process.stdout.write(JSON.stringify(await play()));
else {
  const versions = [['now', undefined]], seeds = values.seeds.split(',');
  if (values.against) versions.push([values.against.slice(0, 12), versionAt(values.against).root]);
  const jobs = versions.flatMap(([name, root]) => seeds.map((seed) => ({ name, root, seed })));
  const results = await pool(jobs.map(({ root, seed }) => () => ask(fileURLToPath(import.meta.url), [
    '--one', '--seeds', seed, '--minutes', values.minutes, '--light', values.light, '--weather', values.weather, ...(root ? ['--root', root] : []),
  ], { cwd: HERE, loader: LOADER })));
  const clock = (t) => `${String(Math.floor(t / 60)).padStart(3)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  if (values.json) console.log(JSON.stringify(jobs.map(({ name }, i) => ({ version: name, ...results[i] })), null, 2));
  else {
    const kinds = Object.keys(results[0].count);
    console.log('faults in ' + values.minutes + ' minutes: how often, and frames of it');
    console.log('street'.padEnd(20) + kinds.map((kind) => kind.padStart(12)).join('') + '     speed usual/most, push, twist');
    results.forEach(({ seed, count, faults, usual }, i) => console.log((`${seed}  ${jobs[i].name}`).padEnd(20) +
      kinds.map((kind) => (faults.filter((one) => one.kind === kind).length + ' / ' + count[kind]).padStart(12)).join('') + `     ${usual.speed.toFixed(1)}/${usual.fastest.toFixed(1)}, ${usual.push.toFixed(1)}, ${usual.twist.toFixed(1)}`));
    console.log('\nwhat there is to see     empty (longest)   turning  back/min  wavers   lost     shots, under 5 s     said, whole');
    results.forEach(({ seed, intent: { empty, spans, turning, backs, wavers, lost, shots, speech } }, i) => console.log((`${seed}  ${jobs[i].name}`).padEnd(24) +
      `${(100 * empty).toFixed(1).padStart(5)} % (${Math.max(0, ...spans.map(({ seconds }) => seconds)).toFixed(0)} s)`.padEnd(19) + `${(100 * turning).toFixed(0).padStart(5)} %${backs.toFixed(1).padStart(9)}${wavers.toFixed(1).padStart(8)}${(100 * lost).toFixed(1).padStart(8)} %${shots.usual.toFixed(1).padStart(8)} s${(100 * shots.short).toFixed(0).padStart(6)} %${String(speech.lines).padStart(12)}${String(speech.whole).padStart(6)}`));
    const now = results.slice(0, seeds.length), time = new Map();
    for (const { stays } of now) for (const { place, from, to } of stays) time.set(place, [...(time.get(place) ?? []), to - from]);
    const all = [...time.values()].flat().reduce((a, b) => a + b, 0);
    if (time.size > 1) {
      console.log('\nwhere it was, how often, for how long each time and for how much of it all');
      for (const [place, list] of [...time].sort((a, b) => b[1].reduce((x, y) => x + y) - a[1].reduce((x, y) => x + y))) {
        const sum = list.reduce((a, b) => a + b, 0);
        console.log(`${place.padEnd(20)}${String(list.length).padStart(4)}x ${(sum / list.length).toFixed(0).padStart(5)} s ${((100 * sum) / all).toFixed(0).padStart(4)} %`);
      }
    }
    if (values.list) for (const { seed, stays, faults, intent } of now) {
      console.log(`\nstreet ${seed}`);
      for (const { shot, seconds, empty, turning } of intent.by) console.log(`${shot.padEnd(14)}${seconds.toFixed(0).padStart(6)} s${(100 * empty).toFixed(0).padStart(5)} % empty${(100 * turning).toFixed(0).padStart(5)} % turning`);
      const lines = [...stays.map(({ place, from, to }) => [from, `${place} for ${(to - from).toFixed(0)} s`]), ...intent.spans.map(({ t, seconds, shot }) => [t, `    nobody to see for ${seconds.toFixed(0)} s, ${shot}`]), ...intent.speech.missed.map(({ t, seconds, ended, seen, late, shot }) => [t, `    said for ${ended.toFixed(1)} of ${seconds.toFixed(1)} s, seen ${(100 * seen).toFixed(0)} %, on the way ${(100 * late).toFixed(0)} %, ${shot}`]), ...intent.list.map(({ from, to, what }) => [from, `  ${what} for ${(to - from).toFixed(0)} s`]), ...faults.map(({ kind, t, to, shot, at, what }) => [t, `    ${kind} ${(to - t).toFixed(1)} s, ${shot}, at ${at.join(' ')} ${what}`])];
      for (const [t, line] of lines.sort((a, b) => a[0] - b[0])) console.log(clock(t) + '  ' + line);
    }
  }
  if (results.slice(0, seeds.length).some(({ count }) => count.cuts || count.through)) process.exitCode = 1;
}
