// Whether a change left every picture alone.
//
// `npm run same -- --save before.json` plays the three pages in Node, with no
// browser and no server, and keeps a fingerprint of what they drew. After the
// change `npm run same -- --compare before.json` plays them again and names the
// page, the run and the second of the first frame that differs. For moving code
// about: a split, a rename, a rewrite that should change nothing on screen.
//
//   --save <file>      Keep the fingerprints.
//   --compare <file>   Set this run against a saved one. Exits 1 on a difference.
//   --only <page>      street, level or tv. Default: all three, side by side.
//
// What is played: the street under eight skies, from two seeds and in both its
// sizes, past the minute where the visiting cars change; the level with every
// obstacle, bus, hour, week and event it can be asked for, on a dozen dates of
// the year; every scene of Home TV in every light. About half a minute. It
// measures no speed: that is `npm run bench`.

import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { printHelp } from './lib/browser.mjs';

const { values: options } = parseArgs({ options: {
  save: { type: 'string' }, compare: { type: 'string' }, only: { type: 'string' }, child: { type: 'boolean' }, help: { type: 'boolean' },
} });
if (options.help) { await printHelp(import.meta.url); process.exit(0); }

const print = (...parts) => {
  const hash = createHash('sha256');
  for (const part of parts) hash.update(typeof part === 'string' ? part : new Uint8Array(part.buffer, part.byteOffset, part.byteLength));
  return hash.digest('hex').slice(0, 10);
};
const NOON = Date.parse('2026-12-19T14:30:25Z');

const PAGES = {
  async street() {
    const { Street, streetDemo } = await import('../lib/street/street.ts');
    const { demoTransitData } = await import('../lib/data/transit-demo.ts');
    const { demoWeatherHours } = await import('../lib/data/weather-demo.ts');
    const { forecastView } = await import('../lib/data/forecast-view.ts');
    const runs = {}, transit = streetDemo(demoTransitData(NOON));
    const skies = [['clear', 'day'], ['partly', 'dusk'], ['fog', 'dawn'], ['overcast', 'night'], ['heavy-rain', 'night'], ['drizzle', 'day'], ['snow', 'day'], ['sleet', 'night']];
    for (const [index, [kind, light]] of skies.entries()) {
      const weather = forecastView(demoWeatherHours(new Date(NOON), kind), new Date(NOON));
      const street = new Street(index % 2 ? 177 : 0, index % 4 < 2), prints = runs[kind + '/' + light] = [];
      for (let i = 0; i < 660; i++) {
        const seconds = i / 10, now = NOON + i * 100;
        const at = { seconds, now, time: now, weather, transit, light };
        if (i % 11) street.advance(at);
        else prints.push([seconds, print(street.draw(at, false).data)]);
      }
    }
    return runs;
  },
  async level() {
    const { createLevel, stepLevel, WISHES, CYCLE_SECONDS, LEVEL_WIDTH, LEVEL_HEIGHT } = await import('../lib/level/world.ts');
    const { drawLevel } = await import('../lib/level/draw.ts');
    const { levelFacts } = await import('../lib/level/facts.ts');
    const { demoTransitData } = await import('../lib/data/transit-demo.ts');
    const { demoWeatherHours, demoDailyPayload } = await import('../lib/data/weather-demo.ts');
    const { parseDailyForecast } = await import('../lib/data/daily-forecast.ts');
    const { forecastView } = await import('../lib/data/forecast-view.ts');
    const { createFrame } = await import('../lib/shared/pixel.ts');
    const { LIGHTS } = await import('../lib/shared/light.ts');
    const dates = ['01-01T12:00', '02-14T07:30', '03-29T22:15', '04-05T09:00', '06-23T21:00', '07-12T13:00', '10-04T16:42', '10-31T19:00', '12-01T08:00', '12-13T17:00', '12-24T18:00', '12-31T22:59'];
    const kinds = ['clear', 'snow', 'fog', 'heavy-rain', 'partly', 'sleet', 'cloudy'];
    const facts = dates.map((date, index) => {
      const at = new Date('2026-' + date + ':00Z'), now = at.getTime();
      const ribbon = forecastView(demoWeatherHours(at, kinds[index % kinds.length]), at).ribbon;
      // Every kind of hour the level has a look for, from frost to a hot day.
      const varied = ribbon.map((hour, i) => ({ ...hour, temperature: [-6, 1, 9, 17, 24, 31][(i + index) % 6], kind: kinds[(i + index) % kinds.length] }));
      return levelFacts({ transit: demoTransitData(now), ribbon: varied, days: parseDailyForecast(demoDailyPayload(at), at), now });
    });
    const runs = {}, frame = createFrame(LEVEL_WIDTH, LEVEL_HEIGHT);
    const asked = [['any', ''], ...Object.entries(WISHES).flatMap(([key, names]) => names.map(name => [key, name]))];
    for (const [index, [key, name]] of asked.entries()) {
      const level = createLevel(index + 1), prints = runs[key + '/' + name] = [];
      if (name) level.wish = { [key]: name };
      const fact = facts[index % facts.length], light = LIGHTS[index % LIGHTS.length];
      for (let i = 0; i < CYCLE_SECONDS * 30; i++) {
        stepLevel(level, 1 / 30, fact);
        if (i % 15) continue;
        drawLevel(frame, level, fact, { clock: '18:42', date: 'SUN 4 OCT', light });
        prints.push([i / 30, print(frame.data, level.x + ' ' + level.y + ' ' + level.pose)]);
      }
    }
    return runs;
  },
  async tv() {
    const { drawTv, TV_WIDTH, TV_HEIGHT } = await import('../lib/tv/scenes.ts');
    const { bubblePage, messages, tickerItems, tickerText } = await import('../lib/tv/script.ts');
    const { SCENES } = await import('../lib/shared/debug-flags.ts');
    const { LIGHTS } = await import('../lib/shared/light.ts');
    const { forecastView } = await import('../lib/data/forecast-view.ts');
    const { demoTransitData } = await import('../lib/data/transit-demo.ts');
    const { demoWeatherHours, demoDailyPayload } = await import('../lib/data/weather-demo.ts');
    const { parseDailyForecast } = await import('../lib/data/daily-forecast.ts');
    const { createFrame } = await import('../lib/shared/pixel.ts');
    const runs = {}, at = new Date(NOON), transit = demoTransitData(NOON), days = parseDailyForecast(demoDailyPayload(at), at);
    const leave = { line: '184', destination: 'Lyngby', minutes: 4 };
    for (const scene of SCENES) for (const light of LIGHTS) for (const kind of ['clear', 'heavy-rain', 'snow', 'none']) {
      const prints = runs[[scene, light, kind].join('/')] = [];
      const view = kind === 'none' ? null : forecastView(demoWeatherHours(at, kind), at);
      for (let i = 0; i < 48; i++) {
        const now = NOON + i * 1125, elapsed = i * 625, frame = createFrame(TV_WIDTH, TV_HEIGHT);
        const said = messages(scene, { now, view, days, transit, leave });
        drawTv(frame, { now, scene, elapsed, light, view, days, weatherOffline: !view, ticker: tickerText(tickerItems(transit, now)), leave, bubble: bubblePage(said, elapsed), reducedMotion: i % 7 === 0 });
        prints.push([elapsed / 1000, print(frame.data)]);
      }
    }
    return runs;
  },
};

if (options.child) {
  process.stdout.write(JSON.stringify(await PAGES[options.only]()));
} else {
  const pages = options.only ? [options.only] : Object.keys(PAGES);
  const unknown = pages.find(page => !PAGES[page]);
  if (unknown) throw new Error('No page called ' + unknown + '. One of: ' + Object.keys(PAGES).join(', '));
  // Each in a process of its own: they share nothing, and it is three times as fast.
  const played = Object.fromEntries(await Promise.all(pages.map(page => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--import', 'tsx', fileURLToPath(import.meta.url), '--child', '--only', page], { stdio: ['ignore', 'pipe', 'inherit'] });
    let out = '';
    child.stdout.on('data', chunk => { out += chunk; });
    child.on('exit', code => code ? reject(new Error(page + ' did not finish')) : resolve([page, JSON.parse(out)]));
  }))));
  for (const [page, runs] of Object.entries(played)) {
    console.log(page.padEnd(8) + Object.keys(runs).length + ' runs, ' + Object.values(runs).flat().length + ' frames');
  }
  if (options.save) await writeFile(options.save, JSON.stringify(played));
  if (options.compare) {
    const before = JSON.parse(await readFile(options.compare, 'utf8'));
    let different = 0;
    for (const page of pages) for (const run of new Set([...Object.keys(before[page] ?? {}), ...Object.keys(played[page])])) {
      const was = before[page]?.[run], is = played[page][run];
      const at = !was || !is ? 0 : is.findIndex(([, hash], i) => hash !== was[i]?.[1]);
      if (was && is && at < 0 && was.length === is.length) continue;
      different++;
      if (different <= 12) console.log('  ' + page + ' ' + run + (!was ? ' is new' : !is ? ' is gone' : ' differs from ' + (is[at]?.[0] ?? 0).toFixed(1) + ' s'));
    }
    console.log(different ? different + ' runs differ.' : 'Every picture is the same.');
    if (different) process.exitCode = 1;
  }
}
