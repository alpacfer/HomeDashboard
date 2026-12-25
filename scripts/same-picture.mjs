// Whether a change left every picture alone.
//
// `npm run same` plays the three pages in Node, with no browser and no server, and
// sets what they draw against the last commit: it names the page, the run and the
// second of the first frame that differs. For moving code about: a split, a rename, a
// rewrite that should change nothing on screen. Nothing has to be saved beforehand.
// What a commit draws is worked out once and kept in .cache/same/.
//
// Of the runs that differ it also writes a picture to screenshots/same/: how that frame
// was, how it is now, and which pixels are not the same.
//
//   --against <ref>    The commit to set it against. Default: HEAD. For a whole
//                      branch, `--against origin/main`.
//   --only <page>      street, level or tv. Default: all three.
//   --save <file>      Keep the fingerprints of this run in a file instead.
//   --compare <file>   Set this run against such a file. Exits 1 on a difference, as
//                      --against does, and has no picture of what was.
//
// What is played: the street under eight skies, from two seeds and in both its
// sizes, past the minute where the visiting cars change; the level with every
// obstacle, bus, hour, week and event it can be asked for, on a dozen dates of
// the year; every scene of Home TV in every light. The runs share nothing, so as many
// are played at once as there is room for. It measures no speed: that is
// `npm run bench`.

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { printHelp } from './lib/browser.mjs';
import { HERE } from './lib/checkout.mjs';
import { difference } from './lib/difference.mjs';
import { ask, pool } from './lib/jobs.mjs';
import { png } from './lib/png.mjs';
import { commitOf, engine, versionAt } from './lib/versions.mjs';

const { values: options } = parseArgs({ options: {
  against: { type: 'string' }, save: { type: 'string' }, compare: { type: 'string' }, only: { type: 'string' },
  part: { type: 'string' }, picture: { type: 'string' }, help: { type: 'boolean', short: 'h' },
} });
if (options.help) { await printHelp(import.meta.url); process.exit(0); }

const print = (...parts) => {
  const hash = createHash('sha256');
  for (const part of parts) hash.update(typeof part === 'string' ? part : new Uint8Array(part.buffer, part.byteOffset, part.byteLength));
  return hash.digest('hex').slice(0, 10);
};
const NOON = Date.parse('2026-12-19T14:30:25Z');

// The runs of each page: a name, and what plays it and shows every frame to `see`, with
// its second and whatever else has to stay the same. Every run starts from nothing, so
// that any of them can be played by itself.
const PAGES = {
  async street() {
    const { Street, streetDemo } = await engine('street/street.ts');
    const { demoTransitData } = await engine('data/transit-demo.ts');
    const { demoWeatherHours } = await engine('data/weather-demo.ts');
    const { forecastView } = await engine('data/forecast-view.ts');
    const transit = streetDemo(demoTransitData(NOON));
    const skies = [['clear', 'day'], ['partly', 'dusk'], ['fog', 'dawn'], ['overcast', 'night'], ['heavy-rain', 'night'], ['drizzle', 'day'], ['snow', 'day'], ['sleet', 'night']];
    return skies.map(([kind, light], index) => [kind + '/' + light, (see) => {
      const weather = forecastView(demoWeatherHours(new Date(NOON), kind), new Date(NOON));
      const street = new Street(index % 2 ? 177 : 0, index % 4 < 2);
      for (let i = 0; i < 660; i++) {
        const seconds = i / 10, now = NOON + i * 100;
        const at = { seconds, now, time: now, weather, transit, light };
        if (i % 11) street.advance(at);
        else see(seconds, street.draw(at, false));
      }
    }]);
  },
  async level() {
    const { createLevel, stepLevel, WISHES, CYCLE_SECONDS, LEVEL_WIDTH, LEVEL_HEIGHT } = await engine('level/world.ts');
    const { drawLevel } = await engine('level/draw.ts');
    const { levelFacts } = await engine('level/facts.ts');
    const { demoTransitData } = await engine('data/transit-demo.ts');
    const { demoWeatherHours, demoDailyPayload } = await engine('data/weather-demo.ts');
    const { parseDailyForecast } = await engine('data/daily-forecast.ts');
    const { forecastView } = await engine('data/forecast-view.ts');
    const { createFrame } = await engine('shared/pixel.ts');
    const { LIGHTS } = await engine('shared/light.ts');
    const dates = ['01-01T12:00', '02-14T07:30', '03-29T22:15', '04-05T09:00', '06-23T21:00', '07-12T13:00', '10-04T16:42', '10-31T19:00', '12-01T08:00', '12-13T17:00', '12-24T18:00', '12-31T22:59'];
    const kinds = ['clear', 'snow', 'fog', 'heavy-rain', 'partly', 'sleet', 'cloudy'];
    const facts = dates.map((date, index) => {
      const at = new Date('2026-' + date + ':00Z'), now = at.getTime();
      const ribbon = forecastView(demoWeatherHours(at, kinds[index % kinds.length]), at).ribbon;
      // Every kind of hour the level has a look for, from frost to a hot day.
      const varied = ribbon.map((hour, i) => ({ ...hour, temperature: [-6, 1, 9, 17, 24, 31][(i + index) % 6], kind: kinds[(i + index) % kinds.length] }));
      return levelFacts({ transit: demoTransitData(now), ribbon: varied, days: parseDailyForecast(demoDailyPayload(at), at), now });
    });
    const frame = createFrame(LEVEL_WIDTH, LEVEL_HEIGHT);
    const asked = [['any', ''], ...Object.entries(WISHES).flatMap(([key, names]) => names.map(name => [key, name]))];
    return asked.map(([key, name], index) => [key + '/' + name, (see) => {
      const level = createLevel(index + 1);
      if (name) level.wish = { [key]: name };
      const fact = facts[index % facts.length], light = LIGHTS[index % LIGHTS.length];
      for (let i = 0; i < CYCLE_SECONDS * 30; i++) {
        stepLevel(level, 1 / 30, fact);
        if (i % 15) continue;
        drawLevel(frame, level, fact, { clock: '18:42', date: 'SUN 4 OCT', light });
        see(i / 30, frame, level.x + ' ' + level.y + ' ' + level.pose);
      }
    }]);
  },
  async tv() {
    const { drawTv, TV_WIDTH, TV_HEIGHT } = await engine('tv/scenes.ts');
    const { bubblePage, messages, tickerItems, tickerText } = await engine('tv/script.ts');
    const { SCENES } = await engine('shared/debug-flags.ts');
    const { LIGHTS } = await engine('shared/light.ts');
    const { forecastView } = await engine('data/forecast-view.ts');
    const { demoTransitData } = await engine('data/transit-demo.ts');
    const { demoWeatherHours, demoDailyPayload } = await engine('data/weather-demo.ts');
    const { parseDailyForecast } = await engine('data/daily-forecast.ts');
    const { createFrame } = await engine('shared/pixel.ts');
    const at = new Date(NOON), transit = demoTransitData(NOON), days = parseDailyForecast(demoDailyPayload(at), at);
    const leave = { line: '184', destination: 'Lyngby', minutes: 4 };
    return SCENES.flatMap(scene => LIGHTS.flatMap(light => ['clear', 'heavy-rain', 'snow', 'none'].map(kind => [[scene, light, kind].join('/'), (see) => {
      const view = kind === 'none' ? null : forecastView(demoWeatherHours(at, kind), at);
      for (let i = 0; i < 48; i++) {
        const now = NOON + i * 1125, elapsed = i * 625, frame = createFrame(TV_WIDTH, TV_HEIGHT);
        const said = messages(scene, { now, view, days, transit, leave });
        drawTv(frame, { now, scene, elapsed, light, view, days, weatherOffline: !view, ticker: tickerText(tickerItems(transit, now)), leave, bubble: bubblePage(said, elapsed), reducedMotion: i % 7 === 0 });
        see(elapsed / 1000, frame);
      }
    }])));
  },
};
// How many processes share the runs of a page, the dearest page first. Every street has
// one to itself, so that nothing an earlier one left behind can pass for a difference.
const PARTS = { street: 8, level: 4, tv: 1 };

if (options.part) {
  const [part, parts] = options.part.split('/').map(Number), runs = await PAGES[options.only]();
  process.stdout.write(JSON.stringify(Object.fromEntries(runs.filter((_, i) => i % parts === part).map(([name, play]) => {
    const prints = [];
    play((seconds, { data }, more = '') => prints.push([seconds, print(data, more)]));
    return [name, prints];
  }))));
} else if (options.picture) {
  // One frame, by its number and its run, as it is in the folder this was started in.
  const [, number, run] = /^(\d+):(.*)$/.exec(options.picture), [, play] = (await PAGES[options.only]()).find(([name]) => name === run);
  let at = 0;
  play((_, { width, height, data }) => {
    if (at++ === Number(number)) process.stdout.write(JSON.stringify({ width, height, data: Buffer.from(data.buffer, data.byteOffset, data.byteLength).toString('base64') }));
  });
} else {
  const pages = options.only ? [options.only] : Object.keys(PAGES);
  const unknown = pages.find(page => !PAGES[page]);
  if (unknown) throw new Error('No page called ' + unknown + '. One of: ' + Object.keys(PAGES).join(', '));
  if (options.compare && options.against) throw new Error('Either --against a commit or --compare with a file.');
  const against = options.save || options.compare ? null : options.against ?? 'HEAD', script = fileURLToPath(import.meta.url);

  // What a commit draws never changes, but what this script plays may.
  const commit = against && commitOf(against), kept = path.join(HERE, '.cache', 'same');
  const file = page => path.join(kept, commit.slice(0, 12) + '-' + page + '-' + print(readFileSync(script)) + '.json');
  const before = options.compare ? JSON.parse(readFileSync(options.compare, 'utf8')) : {};
  const missing = against ? pages.filter(page => !existsSync(file(page))) : [];
  const jobs = [];
  const add = (page, cwd, into) => {
    for (let i = 0; i < PARTS[page]; i++) jobs.push(async () => Object.assign(into[page] ??= {}, await ask(script, ['--only', page, '--part', i + '/' + PARTS[page]], { cwd })));
  };
  const played = {};
  for (const page of pages) {
    add(page, HERE, played);
    if (missing.includes(page)) add(page, versionAt(against).root, before);
  }
  await pool(jobs);
  if (missing.length) mkdirSync(kept, { recursive: true });
  for (const page of missing) writeFileSync(file(page), JSON.stringify(before[page]));
  if (against) for (const page of pages) before[page] ??= JSON.parse(readFileSync(file(page), 'utf8'));

  for (const page of pages) {
    const runs = Object.values(played[page]);
    console.log(page.padEnd(8) + runs.length + ' runs, ' + runs.flat().length + ' frames');
  }
  if (options.save) writeFileSync(options.save, JSON.stringify(played));
  if (against || options.compare) {
    let different = 0;
    const seen = [];
    for (const page of pages) for (const run of new Set([...Object.keys(before[page] ?? {}), ...Object.keys(played[page])])) {
      const was = before[page]?.[run], is = played[page][run];
      const at = !was || !is ? 0 : is.findIndex(([, hash], i) => hash !== was[i]?.[1]);
      if (was && is && at < 0 && was.length === is.length) continue;
      different++;
      if (different <= 12) console.log('  ' + page + ' ' + run + (!was ? ' is new' : !is ? ' is gone' : ' differs from ' + (is[at]?.[0] ?? 0).toFixed(1) + ' s'));
      if (against && was?.[at] && is?.[at] && seen.length < 4) seen.push({ page, run, at });
    }
    // The four first, with both versions of each at once.
    const pictures = await pool(seen.flatMap(({ page, run, at }) => [versionAt(against).root, HERE].map((cwd) => () => ask(script, ['--only', page, '--picture', at + ':' + run], { cwd }))));
    seen.forEach(({ page, run }, i) => {
      const [was, is] = pictures.slice(i * 2, i * 2 + 2).map((picture) => ({ ...picture, data: Uint8Array.from(Buffer.from(picture.data, 'base64')) }));
      const { count, box, frame } = difference(was, is), to = path.join('screenshots', 'same', (page + '-' + run).replace(/[^\w-]+/g, '-') + '.png');
      mkdirSync(path.dirname(path.join(HERE, to)), { recursive: true });
      writeFileSync(path.join(HERE, to), png(frame));
      console.log('  ' + to + ': ' + (box ? count + ' pixels, within ' + box.width + ' x ' + box.height + ' at ' + box.x + ', ' + box.y : 'the picture is the same, what was played is not'));
    });
    const what = against ? against + ' (' + commit.slice(0, 7) + ')' : options.compare;
    console.log(different ? different + ' runs differ from ' + what + '.' : 'Every picture is the same as in ' + what + '.');
    if (different) process.exitCode = 1;
  }
}
