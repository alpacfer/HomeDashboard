// Would a slower device keep up? How many pictures a second, and how sharp.
//
// `npm run street:device` plays a minute of the street as the page does, on devices that
// are 10, 15, 20, 25 and 30 times slower than this computer, and says for each how many
// pictures a second a viewer gets and for how much of the time the picture is the full
// 640 x 360. No browser and no server: see ./lib/device.mjs. So the answer does not depend
// on what else this computer is doing, which `npm run bench:page` cannot say.
//
// Read it from the left: how much slower a device may be before it falls behind. How much
// slower the Fire TV is nobody has measured. /?perf=1 on the TV says what a picture and a
// plate take there: the column with about the same numbers in the second table is the TV.
//
//   --against <ref>    The same for a commit, below it: HEAD, origin/main.
//   --slower <list>    Default 10,15,20,25,30.
//   --scene <list>     Default clear/day,heavy-rain/night.
//   --seed <n>         Another street. Default 0, the one of the demo.
//   --seconds <n>      Default 60, after ten that do not count.
//   --hands <n>        Workers that paint plates. Default 3, as on four processors.
//   --browser <ms>     What the browser itself takes of the page's thread for each picture.
//                      A guess. Default 2.
//   --json             The numbers as JSON.
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { printHelp } from './lib/browser.mjs';
import { HERE } from './lib/checkout.mjs';
import { fastest, onDevice, stopwatch, verdict } from './lib/device.mjs';
import { ask, pool, ROOM } from './lib/jobs.mjs';
import { openStreet } from './lib/street-play.mjs';
import { engine, versionAt } from './lib/versions.mjs';

const { values } = parseArgs({ options: {
  against: { type: 'string' }, slower: { type: 'string', default: '10,15,20,25,30' }, scene: { type: 'string', default: 'clear/day,heavy-rain/night' },
  seed: { type: 'string', default: '0' }, seconds: { type: 'string', default: '60' }, hands: { type: 'string', default: '3' }, browser: { type: 'string', default: '2' },
  json: { type: 'boolean' }, one: { type: 'boolean' }, root: { type: 'string' }, best: { type: 'string' }, help: { type: 'boolean', short: 'h' },
} });
if (values.help) { await printHelp(import.meta.url); process.exit(0); }
const SKIP = 10, LOADER = new URL('./lib/line-by-line.mjs', import.meta.url).href;

async function play(slower, seconds, seed, time) {
  const { root } = values, [weather, light] = values.scene.split('/');
  const { neighbourhood } = await engine('street/model.ts', root), { Crew, PlateMaker } = await engine('street/render.ts', root);
  const { StreetCadence } = await engine('street/pace.ts', root);
  // A version from before it made pictures ahead has none of these.
  const { Projector, Reel } = await engine('street/reel.ts', root).catch(() => ({}));
  const makers = Array.from({ length: Number(values.hands) }, () => new PlateMaker((night) => neighbourhood(night)));
  const open = (crew) => openStreet({ weather, light, seed, root, crew: () => crew });
  return onDevice({ Crew, StreetCadence, Projector, Reel }, { slower, seconds, makers, open, time, browser: Number(values.browser) });
}

if (values.one) {
  const watch = stopwatch(Number(values.best)), slower = Number(values.slower), seconds = SKIP + Number(values.seconds), seed = Number(values.seed);
  // Code that has only just been loaded is slow, and the display's has run for days: once
  // on a fast device, and once on one that needs the small picture.
  for (const pace of [1, 60]) await play(pace, 12, seed + 1, watch.time);
  process.stdout.write(JSON.stringify(verdict(await play(slower, seconds, seed, watch.time), seconds, SKIP)));
} else {
  const best = fastest(), list = (text) => text.split(','), versions = [['now', undefined]];
  if (values.against) versions.push([values.against.slice(0, 12), versionAt(values.against).root]);
  const jobs = list(values.scene).flatMap((scene) => versions.flatMap(([name, root]) => list(values.slower).map((slower) => ({ scene, name, slower, root }))));
  // Not all processors: they share their memory, and that no clock can take out again.
  const results = await pool(jobs.map(({ scene, slower, root }) => () => ask(fileURLToPath(import.meta.url), [
    '--one', '--scene', scene, '--slower', slower, '--best', String(best), '--seed', values.seed, '--seconds', values.seconds, '--hands', values.hands, '--browser', values.browser,
    ...(root ? ['--root', root] : []),
  ], { cwd: HERE, loader: LOADER })), Math.min(4, ROOM));
  if (values.json) console.log(JSON.stringify(jobs.map(({ scene, name, slower }, i) => ({ scene, version: name, slower: Number(slower), ...results[i] })), null, 2));
  else {
    const table = (title, cell) => {
      console.log(title);
      console.log('times slower'.padEnd(34) + list(values.slower).map((slower) => slower.padStart(11)).join(''));
      for (const scene of list(values.scene)) for (const [name] of versions) {
        const row = results.filter((_, i) => jobs[i].scene === scene && jobs[i].name === name);
        console.log((scene + (versions.length > 1 ? '  ' + name : '')).padEnd(34) + row.map((result) => cell(result).padStart(11)).join(''));
      }
    };
    table('pictures a second, and how much of the time at 640 x 360', ({ rate, full }) => rate.toFixed(1) + ' ' + (full * 100).toFixed(0).padStart(3) + '%');
    table('\nwhat `work` and `plates` of /?perf=1 would say there, in milliseconds: a picture / a full plate, or a small one if there was none',
      ({ usual, plate, small }) => usual.toFixed(0) + ' / ' + (plate ? plate.toFixed(0) : '(' + small.toFixed(0) + ')'));
  }
}
