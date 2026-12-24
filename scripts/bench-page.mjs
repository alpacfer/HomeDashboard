// The page itself, in a Chrome slowed down to something like the TV.
//
// `npm run bench` times the drawing alone. This loads the whole page, slows the
// processor by a factor, and reports what a viewer would get: frames a second,
// the work in each, the gaps between them, and the worst frame as the street's
// own minute turns and the visiting cars change over.
//
// It watches a real minute, because the cars of the next one are planned a
// little on every frame of this one: a clock moved on to the end of the minute
// would measure all of that at once, which the display never does.
//
// The factor is a stand-in, not the stick: this computer's memory and graphics
// stay fast. Chrome slows the main thread only, so the workers that paint for a
// moving camera are slowed here: each holds its answer back, busy, for as long as
// a slower processor would have taken. Measure a built site
// (`npm run build`, then `npm start -- --port 3111`): `next dev` is slower.
//
//   --throttle <n>     Default 20. 1 is this computer's own speed.
//   --seconds <n>      How long to watch. Default 60. Under 59 leaves the
//                      minute out.
//   --url, --condition, --sky, --offline and the other debug flags, as for
//                      `npm run shot`. Default / with the demo data, clear, day.
//   --chrome <path>    Chrome binary.
//
// The street falls back to half its size when it cannot keep up, so `picture`
// says how wide it was. --url "/?quality=full" holds it at the larger one.
//
// Exits 1 if nothing was painted.

import { findChrome, launchChrome, pageUrl, printHelp, takeBrowserFlag, takeUrlFlag, waitForServer } from './lib/browser.mjs';

const options = { url: '/', demo: true, transit: 'demo', condition: 'clear', sky: 'day', throttle: 20, seconds: 60 };
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  const [flag, inline] = argv[i].startsWith('--url') ? [argv[i].slice(0, 5)] : argv[i].split(/=(.*)/s);
  const value = () => inline ?? argv[++i];
  if (flag === '--throttle') options.throttle = Number(value());
  else if (flag === '--seconds') options.seconds = Number(value());
  else if (!takeBrowserFlag(flag, options, value) && !takeUrlFlag(flag, options, value, argv[i])) throw new Error('Unknown option ' + argv[i]);
}
if (options.help) { await printHelp(import.meta.url); process.exit(0); }

// Runs before the page's own code: a stopwatch round every animation frame that
// painted.
const WATCH = `
  window.bench = { frames: [] };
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
    if (painted) window.bench.frames.push([began, performance.now() - began, document.querySelector('.tv-screen')?.width]);
  });`;
// Runs in a worker before its own code.
const slow = times => `{
  const post = self.postMessage.bind(self);
  let began = performance.now();
  self.addEventListener('message', () => { began = performance.now(); });
  self.postMessage = (message, ...rest) => {
    const until = began + (performance.now() - began) * ${times};
    while (performance.now() < until);
    if (message?.took) message.took *= ${times};
    if (message?.warm) message.warm *= ${times};
    post(message, ...rest);
  };
}`;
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
  devtools.on(({ method, params }) => {
    if (method !== 'Target.attachedToTarget' || params.targetInfo.type !== 'worker') return;
    const to = (name, more) => devtools.send(name, more, params.sessionId).catch(() => {});
    void to('Runtime.evaluate', { expression: slow(options.throttle) }).then(() => to('Runtime.runIfWaitingForDebugger'));
  });
  await send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true });
  const loaded = devtools.once('Page.loadEventFired', sessionId, 60_000);
  await send('Page.navigate', { url });
  await loaded;
  await wait(4);
  const [born, first] = await evaluate('window.bench.frames[0]') ?? [];
  await evaluate('window.bench.frames.length = 0');
  await wait(options.seconds);
  const frames = await evaluate('window.bench.frames');
  // The street's clock starts with its first frame.
  const minute = frames.filter(([began]) => Math.abs(began - born - 60_000) < 1500);
  console.log(url + '  slowed ' + options.throttle + ' times');
  if (frames.length < 2) { console.log('  nothing was painted'); process.exitCode = 1; }
  else {
    console.log('  frames a second    ' + (frames.length / options.seconds).toFixed(1));
    const sizes = Map.groupBy(frames, frame => frame[2]);
    console.log('  picture            ' + [...sizes].map(([width, some]) => width + ' wide in ' + Math.round(100 * some.length / frames.length) + '%').join(', '));
    console.log('  work in a frame    ' + spread(frames.map(frame => frame[1])));
    console.log('  between frames     ' + spread(frames.slice(1).map((frame, i) => frame[0] - frames[i][0])));
    console.log('  first frame        ' + (first ?? 0).toFixed(0) + ' ms');
    if (minute.length && options.seconds >= 59) console.log('  across a minute    ' + at(minute.map(frame => frame[1]), 1).toFixed(0) + ' ms at worst');
  }
} finally { await close(); }
