// The page itself, in a Chrome slowed down to something like the TV.
//
// `npm run bench` times the drawing alone. This loads the whole page, slows the
// processor by a factor, and reports what a viewer would get: frames a second,
// the work in each, the gaps between them, and the worst frame across a minute
// boundary, where the visiting cars are planned.
//
// The factor is a stand-in, not the stick: Chrome slows the main thread only,
// and this computer's memory and graphics stay fast. Measure a built site
// (`npm run build`, then `npm start -- --port 3111`): `next dev` is slower.
//
//   --throttle <n>     Default 20. 1 is this computer's own speed.
//   --seconds <n>      How long to watch. Default 8.
//   --url, --condition, --sky, --offline and the other debug flags, as for
//                      `npm run shot`. Default / with the demo data, clear, day.
//   --chrome <path>    Chrome binary.
//
// Exits 1 if nothing was painted.

import { findChrome, launchChrome, pageUrl, printHelp, takeBrowserFlag, takeUrlFlag, waitForServer } from './lib/browser.mjs';

const options = { url: '/', demo: true, transit: 'demo', condition: 'clear', sky: 'day', throttle: 20, seconds: 8 };
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  const [flag, inline] = argv[i].startsWith('--url') ? [argv[i].slice(0, 5)] : argv[i].split(/=(.*)/s);
  const value = () => inline ?? argv[++i];
  if (flag === '--throttle') options.throttle = Number(value());
  else if (flag === '--seconds') options.seconds = Number(value());
  else if (!takeBrowserFlag(flag, options, value) && !takeUrlFlag(flag, options, value, argv[i])) throw new Error('Unknown option ' + argv[i]);
}
if (options.help) { await printHelp(import.meta.url); process.exit(0); }

// Runs before the page's own code: a clock that can be moved on to the next
// minute, and a stopwatch round every animation frame that painted.
const WATCH = `
  window.bench = { frames: [], ahead: 0 };
  const now = Date.now.bind(Date);
  Date.now = () => now() + window.bench.ahead;
  let painted = false;
  for (const name of ['putImageData', 'drawImage']) {
    const paint = CanvasRenderingContext2D.prototype[name];
    CanvasRenderingContext2D.prototype[name] = function (...args) { painted = true; return paint.apply(this, args); };
  }
  const request = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = callback => request(stamp => {
    painted = false;
    const began = performance.now();
    callback(stamp);
    if (painted) window.bench.frames.push([began, performance.now() - began]);
  });`;
const wait = seconds => new Promise(resolve => setTimeout(resolve, seconds * 1000));
const at = (values, share) => values.toSorted((a, b) => a - b)[Math.min(values.length - 1, Math.floor(values.length * share))] ?? 0;
const spread = values => [0.5, 0.95, 1].map(share => at(values, share).toFixed(1)).join(' / ') + ' ms   (usual / p95 / worst)';

const url = pageUrl(options);
await waitForServer(url);
const { devtools, close } = await launchChrome(findChrome(options.chrome), 1280, 720);
try {
  const { targetId } = await devtools.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await devtools.send('Target.attachToTarget', { targetId, flatten: true });
  const send = (method, params) => devtools.send(method, params, sessionId, 60_000);
  const evaluate = async expression => (await send('Runtime.evaluate', { expression, returnByValue: true })).result.value;
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: WATCH });
  await send('Emulation.setCPUThrottlingRate', { rate: options.throttle });
  const loaded = devtools.once('Page.loadEventFired', sessionId, 60_000);
  await send('Page.navigate', { url });
  await loaded;
  await wait(4);
  const first = await evaluate('window.bench.frames[0]?.[1]');
  await evaluate('window.bench.frames.length = 0');
  await wait(options.seconds);
  const frames = await evaluate('window.bench.frames');
  // To two seconds before the next minute of the street's own clock.
  await evaluate('window.bench.ahead += 58000 - performance.now() % 60000; window.bench.frames.length = 0');
  await wait(5);
  const minute = (await evaluate('window.bench.frames')).slice(3);
  console.log(url + '  slowed ' + options.throttle + ' times');
  if (frames.length < 2) { console.log('  nothing was painted'); process.exitCode = 1; }
  else {
    console.log('  frames a second    ' + (frames.length / options.seconds).toFixed(1));
    console.log('  work in a frame    ' + spread(frames.map(frame => frame[1])));
    console.log('  between frames     ' + spread(frames.slice(1).map((frame, i) => frame[0] - frames[i][0])));
    console.log('  first frame        ' + (first ?? 0).toFixed(0) + ' ms');
    console.log('  across a minute    ' + at(minute.map(frame => frame[1]), 1).toFixed(0) + ' ms at worst');
  }
} finally { await close(); }
