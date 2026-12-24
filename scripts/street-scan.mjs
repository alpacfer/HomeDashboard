// Offline street fault finder. See docs/DEBUGGING.md.
import { parseArgs } from 'node:util';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Street, streetDemo } from '../lib/street/street.ts';
import { demoTransitData } from '../lib/data/transit-demo.ts';
import { demoWeatherHours } from '../lib/data/weather-demo.ts';
import { forecastView } from '../lib/data/forecast-view.ts';
import { Inspector } from './lib/street-inspector.mjs';
import { strip, measureVisibility } from './lib/street-report.mjs';

const { values } = parseArgs({ options: {
  ...Object.fromEntries(['seeds','seconds','hz','weather','out','replay','angle','fail'].map(k => [k,{type:'string'}])),
  help: { type:'boolean' }, pixels: { type:'boolean' }, report: { type:'boolean' },
}});
if (values.help) {
  console.log(`npm run street:scan -- [options]
  --seeds 0,1,8      comma-separated integer seeds (default 0)
  --seconds 120      duration per run, starting at time zero
  --hz 30,15         frame rates to check (default 30)
  --weather clear,snow,heavy-rain   conditions to check (default clear)
  --out directory    defaults to screenshots/street-scan
  --replay 42        replay case 42 from that directory as a PNG strip
  --angle 0.6        optional camera angle in radians for replay
  --pixels           measure visible pixels at entrances and exits in a second pass
  --report           rebuild the interactive report from an existing scan
  --fail jump,tunnel exit 1 if any selected unlabelled event occurs
No network or server. Every combination runs independently.`);
  process.exit(0);
}
const out = values.out ?? 'screenshots/street-scan';
const file = join(out,'events.json');
async function report(data) {
  const template = await readFile(new URL('./lib/street-report.html',import.meta.url),'utf8');
  const json = JSON.stringify({ ...data, out }).replaceAll('<','\\u003c');
  const target = join(out,'index.html');
  await writeFile(target,template.replace('/*DATA*/',() => json));
  console.log(target);
}
const epoch = Date.parse('2026-12-19T14:30:25Z');
const conditions = ['clear','snow','heavy-rain','rain','fog','sleet','drizzle','overcast','partly','cloudy'];
function scenario({seed,hz,weather}) {
  const street = new Street(seed);
  const instant = new Date(epoch);
  const forecast = forecastView(demoWeatherHours(instant,weather),instant);
  const transit = streetDemo(demoTransitData(epoch));
  return tick => {
    const seconds = tick/hz, now = epoch + seconds*1000;
    const world = street.advance({ seconds, now, time: now, transit, weather: forecast, light:'day' });
    // Read service handoffs only in Node. No diagnostic state on the TV.
    const transfers = new Set();
    for (const { loaded, target } of street.services.calls.values()) if (loaded !== undefined && target) transfers.add(target.key);
    for (const [k,v] of street.services.cleanup) if (v.carried !== undefined) transfers.add(k);
    return { ...world, transfers, forecast };
  };
}
function check(run) {
  if (!Number.isSafeInteger(run.seed) || ![15,20,30].includes(run.hz) ||
      !conditions.includes(run.weather) || !Number.isSafeInteger(run.ticks) || run.ticks < 1)
    throw Error('Invalid seed, duration, weather or rate. See --help.');
}
if (values.report) {
  await report(JSON.parse(await readFile(file,'utf8')));
} else if (values.replay !== undefined) {
  const { runs, events } = JSON.parse(await readFile(file,'utf8'));
  const id = Number(values.replay), event = events[id-1];
  if (!Number.isInteger(id) || !event) throw Error('Unknown case. See ' + file);
  const run = runs[event.run];
  check(run);
  const target = join(out,'case-' + id + '.png');
  await writeFile(target,strip(scenario(run),run,event,Number(values.angle ?? 0.6)));
  console.log(target);
} else {
  const runs = [], events = [];
  const seconds = Number(values.seconds ?? 120);
  for (const seed of (values.seeds ?? '0').split(',').map(Number))
    for (const hz of (values.hz ?? '30').split(',').map(Number))
      for (const weather of (values.weather ?? 'clear').split(',')) {
        const run = {seed,hz,weather,ticks:Math.round(seconds*hz)};
        check(run);
        const step = scenario(run), inspector = new Inspector(hz);
        for (let tick=0; tick<=run.ticks; tick++) {
          const { bodies, transfers } = step(tick);
          inspector.step(bodies,transfers);
        }
        run.observations = inspector.observations;
        if (values.pixels) measureVisibility(scenario(run),inspector.events);
        for (const event of inspector.events) {
          event.run = runs.length;
          event.peak = Number(event.peak.toFixed(3));
          events.push(event);
        }
        runs.push(run);
        console.log('seed %d · %d Hz · %s · %d frames · %d events',seed,hz,weather,run.ticks+1,inspector.events.length);
      }
  await mkdir(out,{recursive:true});
  await writeFile(file,JSON.stringify({runs,events}));
  await report({ runs, events });
  const counts = {};
  for (const e of events) if (!e.context) counts[e.type] = (counts[e.type] ?? 0)+1;
  console.log(file,counts);
  const fail = values.fail?.split(',') ?? [];
  if (fail.some(type => counts[type])) process.exitCode = 1;
}
