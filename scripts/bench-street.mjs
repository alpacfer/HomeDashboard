// How long the street takes, and whether it is still the same street.
//
// `npm run bench` plays half a minute of the demo under five skies, in Node, with no
// browser and no server, by the same call as the page. It says for each what a frame
// costs, and how that is shared out between moving everybody, choosing the camera and
// drawing. With `--against HEAD` it does so for the last commit as well, side by side,
// and says how much faster or slower each part has become. Nothing has to be saved
// before the change.
//
// Every run is played three times, and a frame counts with the best of its three. The
// same second of the same street is the same work every time, so what differs between
// them is whatever else the computer was doing. Old and new are set against each other
// frame by frame, and the change is that of the usual frame: 2 per cent is noise.
//
// The times are this computer's, which is many times faster than the TV, so read
// them as before and after, never as a frame rate. `npm run bench:page` is the whole
// page in a slowed-down Chrome.
//
//   --against <ref>    Set it against a commit: HEAD, origin/main. Exits 1 if a
//                      picture differs, naming the scene and the second: an
//                      optimisation must leave every pixel alone.
//   --only <text>      Only the scenes whose name contains this: rain, night, clear.
//   --seconds <n>      How long to play. Default: 30, past the minute where the
//                      visiting cars change, 10 seconds in.
//   --half             The 320 x 180 street of a device that falls behind.
//   --slow             The ten slowest frames of every scene, and what they did.
//   --save <file>      Keep the numbers, and --compare <file> to set a later run
//                      against them. For two computers, or two states of a tree.
//   --json             The numbers as JSON.
//
// While the camera moves, the block behind the actors is painted by workers in the page.
// Here that happens in between and is timed by itself: `plate` is the usual one, and two
// workers have 66 ms for each.

import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { best, compare, summary } from './lib/bench.mjs';
import { printHelp } from './lib/browser.mjs';
import { HERE } from './lib/checkout.mjs';
import { ask, pool } from './lib/jobs.mjs';
import { commitOf, engine, versionAt } from './lib/versions.mjs';

const { values } = parseArgs({ options: {
  against: { type: 'string' }, save: { type: 'string' }, compare: { type: 'string' }, only: { type: 'string', default: '' },
  seconds: { type: 'string', default: '30' }, half: { type: 'boolean' }, slow: { type: 'boolean' }, json: { type: 'boolean' },
  scene: { type: 'string' }, help: { type: 'boolean', short: 'h' },
} });
if (values.help) { await printHelp(import.meta.url); process.exit(0); }

const FPS = 30, PLAYS = 3, EVERY = 15;
const START = Date.parse('2026-12-19T14:30:50Z');
const SCENES = [['clear', 'day'], ['partly', 'dusk'], ['clear', 'night'], ['heavy-rain', 'night'], ['snow', 'day']];

// Play one scene `PLAYS` times over. For every frame the milliseconds of each part, a
// list for each time it was played.
async function play(condition, light, seconds, half) {
  const { neighbourhood } = await engine('street/model.ts');
  const { alone, PlateMaker } = await engine('street/render.ts');
  const { Street, streetDemo } = await engine('street/street.ts');
  const { demoTransitData } = await engine('data/transit-demo.ts');
  const { demoWeatherHours } = await engine('data/weather-demo.ts');
  const { forecastView } = await engine('data/forecast-view.ts');
  const weather = forecastView(demoWeatherHours(new Date(START), condition), new Date(START));
  const transit = streetDemo(demoTransitData(START));
  const plays = [], prints = [];
  let thrown = 0;
  for (let round = 0; round < PLAYS; round++) {
    let drawing = 0, painting = 0, simulated = 0;
    const timed = (work, add) => (...args) => {
      const began = performance.now(), result = work(...args);
      add(performance.now() - began);
      return result;
    };
    const maker = new PlateMaker((night) => neighbourhood(night));
    maker.make = timed(maker.make.bind(maker), (spent) => { painting += spent; });
    const street = new Street(0, !half, false, { crew: alone(() => maker) }), { view } = street;
    for (const name of ['follow', 'film', 'show', 'ready']) view[name] = timed(view[name].bind(view), (spent) => { drawing += spent; });
    const frames = { simulation: [], camera: [], drawing: [], plate: [] };
    let words = '', heap = process.memoryUsage().heapUsed;
    thrown = 0;
    for (let i = 0; i < seconds * FPS; i++) {
      const at = i / FPS, now = START + at * 1000;
      drawing = painting = 0;
      const began = performance.now();
      const { world, instruments } = street.paint({ seconds: at, now, time: now, weather, transit, light }, false, () => { simulated = performance.now(); });
      const spent = performance.now() - simulated;
      frames.simulation.push(simulated - began);
      frames.drawing.push(drawing);
      frames.camera.push(Math.max(0, spent - drawing - painting));
      frames.plate.push(painting);
      const used = process.memoryUsage().heapUsed;
      if (used > heap) thrown += used - heap;
      // Fingerprints only the first time round: they push the street out of the cache.
      if (!round) {
        if (instruments) words = createHash('sha1').update(instruments.data).digest('hex');
        if (i % EVERY === 0) prints.push(world ? createHash('sha1').update(world.data).update(words).digest('hex').slice(0, 12) : '');
      }
      heap = process.memoryUsage().heapUsed;
    }
    plays.push(frames);
  }
  return { ...best(plays), prints, garbageKb: thrown / (seconds * FPS) / 1024 };
}

if (values.scene) {
  const [condition, light] = values.scene.split('/');
  process.stdout.write(JSON.stringify(await play(condition, light, Number(values.seconds), values.half)));
} else {
  const scenes = SCENES.map((scene) => scene.join('/')).filter((name) => name.includes(values.only));
  if (!scenes.length) throw new Error('No scene has ' + values.only + ' in its name. They are ' + SCENES.map((scene) => scene.join('/')).join(', ') + '.');
  if (values.against && values.compare) throw new Error('Either --against a commit or --compare with a file.');
  const script = fileURLToPath(import.meta.url), more = ['--seconds', values.seconds, ...(values.half ? ['--half'] : [])];
  const at = (cwd) => (scene) => () => ask(script, ['--scene', scene, ...more], { cwd });
  const old = values.against && versionAt(values.against).root;
  // Two at a time: with more, they would wait for each other's memory. Old and new of a
  // scene are played at the same moment, so that whatever is going on hits both.
  const results = await pool(scenes.flatMap((scene) => (old ? [at(HERE)(scene), at(old)(scene)] : [at(HERE)(scene)])), 2);
  const after = {}, before = values.compare ? JSON.parse(readFileSync(values.compare, 'utf8')) : {};
  for (const [i, scene] of scenes.entries()) {
    after[scene] = results[old ? 2 * i : i];
    if (old) before[scene] = results[2 * i + 1];
  }
  if (values.save) writeFileSync(values.save, JSON.stringify(after));

  const compared = scenes.map((scene) => [scene, summary(after[scene]), before[scene] && compare(before[scene], after[scene])]);
  if (values.json) console.log(JSON.stringify(Object.fromEntries(compared.map(([scene, now, change]) => [scene, { ...now, change }])), null, 2));
  else {
    const COLUMNS = [['usual', 'usual ms'], ['p95', 'p95 ms'], ['worst', 'worst ms'], ['simulation', 'moving'], ['camera', 'camera'], ['drawing', 'drawing'], ['plate', 'plate ms'], ['garbageKb', 'KB thrown']];
    const wide = compared.some(([, , change]) => change) ? 15 : 11;
    console.log(''.padEnd(18) + COLUMNS.map(([, title]) => title.padStart(wide)).join(''));
    for (const [scene, now, change] of compared) {
      console.log(scene.padEnd(18) + COLUMNS.map(([key]) => {
        const by = change?.[key];
        return (now[key].toFixed(key === 'garbageKb' ? 0 : 2) + (by === undefined ? '' : ' ' + (by > 0 ? '+' : '') + (by * 100).toFixed(0) + '%')).padStart(wide);
      }).join(''));
      if (values.slow) for (const { i, all, ...parts } of now.slow)
        console.log('    ' + all.toFixed(1).padStart(6) + ' ms at ' + (i / FPS).toFixed(2).padStart(5) + ' s: ' + Object.entries(parts).map(([part, ms]) => part + ' ' + ms.toFixed(1)).join(', '));
    }
  }
  for (const [scene, , change] of compared) {
    if (!change || change.changed < 0) continue;
    process.exitCode = 1;
    console.error('  PICTURE CHANGED: ' + scene + ' first differs at ' + (change.changed * EVERY / FPS).toFixed(1) + ' s.');
  }
  if (compared.some(([, , change]) => change) && !process.exitCode)
    console.error('Every sampled frame is the same as in ' + (old ? values.against + ' (' + commitOf(values.against).slice(0, 7) + ')' : values.compare) + '.');
}
