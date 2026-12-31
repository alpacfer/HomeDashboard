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
// stay fast. Chrome slows the main thread only, so the workers are slowed here: each
// is busy for as long as a slower processor would have been. With --gpu the graphics chip
// draws, and what is measured is everything around it: whether the street is worked out in
// time, and what the worker with the screen does for a picture. How long the chip
// itself takes only the television can say (docs/DEPLOYMENT.md). Measure a built site
// (`npm run build`, then `npm start -- --port 3111`): `next dev` is slower.
//
//   --throttle <n>     Default 20. 1 is this computer's own speed.
//   --seconds <n>      How long to watch. Default 60. Under 59 leaves the
//                      minute out.
//   --warm <n>         First run so many seconds at full speed. Default 30. A browser
//                      compiles what has run for a while, and slowed 20 times a minute is
//                      three seconds of work: without this it is mostly code that has only
//                      just been loaded, where the display has been on for days. 0 to see
//                      how a page begins.
//   --url, --condition, --sky, --offline and the other debug flags, as for
//                      `npm run shot`. Default / with the demo data, clear, day.
//   --chrome <path>    Chrome binary.
//
// The street falls back to half its size when it cannot keep up, so `picture`
// says how wide it was. --url "/?quality=full" holds it at the larger one, but for the
// plates of a moving camera: those get smaller when the workers are late, and `plates`
// says what they took. The two lines by five seconds and `slowest` say when it was, in
// seconds since the first frame.
//
// Exits 1 if nothing was painted.

import { findChrome, launchChrome, pageUrl, printHelp, takeBrowserFlag, takeUrlFlag, waitForServer } from './lib/browser.mjs';

const options = { url: '/', demo: true, transit: 'demo', condition: 'clear', sky: 'day', throttle: 20, seconds: 60, warm: 30 };
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  const [flag, inline] = argv[i].startsWith('--url') ? [argv[i].slice(0, 5)] : argv[i].split(/=(.*)/s);
  const value = () => inline ?? argv[++i];
  if (flag === '--throttle') options.throttle = Number(value());
  else if (flag === '--seconds') options.seconds = Number(value());
  else if (flag === '--warm') options.warm = Number(value());
  else if (!takeBrowserFlag(flag, options, value) && !takeUrlFlag(flag, options, value, argv[i])) throw new Error('Unknown option ' + argv[i]);
}
if (options.help) { await printHelp(import.meta.url); process.exit(0); }

// Runs before the page's own code: what the workers send. The one that has the screen says
// when a picture came on and how wide it is, and before it made pictures ahead the page
// painted them itself.
const WATCH = `
  window.bench = { frames: [], plates: [], made: [], chip: [] };
  let painted = false;
  window.Worker = class extends Worker {
    postMessage(message, ...rest) {
      if (message.picture || message.told) painted = true;
      super.postMessage(message, ...rest);
    }
    constructor(...args) {
      super(...args);
      this.addEventListener('message', ({ data }) => {
        if (data.on && data.width) window.bench.frames.push([data.on - performance.timeOrigin, 0, data.width]);
        if (data.stats) window.bench.chip.push([data.stamp - performance.timeOrigin, data.stats]);
        if (data.took) window.bench.plates.push([performance.now(), data.took, data.buffer.byteLength > 1e6 ? 640 : 320]);
      });
    }
  };
  const own = Object.getOwnPropertyDescriptor(MessagePort.prototype, 'onmessage');
  Object.defineProperty(MessagePort.prototype, 'onmessage', { ...own, set(callback) {
    own.set.call(this, event => {
      painted = false;
      const began = performance.now();
      callback.call(this, event);
      if (painted) window.bench.made.push([began, performance.now() - began]);
    });
  } });
  for (const name of ['putImageData', 'drawImage']) {
    const paint = CanvasRenderingContext2D.prototype[name];
    CanvasRenderingContext2D.prototype[name] = function (...args) { painted = true; return paint.apply(this, args); };
  }
  const request = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = callback => request(stamp => {
    painted = false;
    const began = performance.now();
    callback(stamp);
    if (!painted) return;
    window.bench.made.push([began, performance.now() - began]);
    window.bench.frames.push([began, 0, document.querySelector('.tv-screen')?.width]);
  });`;
// Runs in a worker before its own code.
const slow = times => `{
  self.slowness = ${times};
  const post = self.postMessage.bind(self), hold = began => {
    const until = began + (performance.now() - began) * self.slowness;
    while (performance.now() < until);
  };
  let began = performance.now(), drawing = false;
  self.addEventListener('message', () => { began = performance.now(); });
  // Whoever has the screen works when the screen asks, and whoever builds for them when they do.
  const request = self.requestAnimationFrame?.bind(self);
  if (request) self.requestAnimationFrame = callback => request(stamp => {
    const began = performance.now();
    drawing = true;
    callback(stamp);
    drawing = false;
    hold(began);
  });
  const own = Object.getOwnPropertyDescriptor(MessagePort.prototype, 'onmessage');
  Object.defineProperty(MessagePort.prototype, 'onmessage', { ...own, set(callback) {
    own.set.call(this, event => {
      const began = performance.now();
      callback.call(this, event);
      hold(began);
    });
  } });
  self.postMessage = (message, ...rest) => {
    if (drawing) return post(message, ...rest);
    hold(began);
    if (message?.took) message.took *= self.slowness;
    if (message?.warm) message.warm *= ${options.throttle};
    post(message, ...rest);
  };
}`;
const wait = seconds => new Promise(resolve => setTimeout(resolve, seconds * 1000));
const at = (values, share) => values.toSorted((a, b) => a - b)[Math.min(values.length - 1, Math.floor(values.length * share))] ?? 0;
const spread = values => [0.5, 0.95, 1].map(share => at(values, share).toFixed(1)).join(' / ') + ' ms   (usual / p95 / worst)';

const url = pageUrl(options);
await waitForServer(url);
const { devtools, close } = await launchChrome(findChrome(options.chrome), 1280, 720, options);
try {
  const { targetId } = await devtools.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await devtools.send('Target.attachToTarget', { targetId, flatten: true });
  const send = (method, params) => devtools.send(method, params, sessionId, 60_000);
  const evaluate = async expression => (await send('Runtime.evaluate', { expression, returnByValue: true })).result.value;
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: WATCH });
  const workers = [], brake = async rate => {
    await send('Emulation.setCPUThrottlingRate', { rate });
    for (const sessionId of workers) await devtools.send('Runtime.evaluate', { expression: 'self.slowness = ' + rate }, sessionId).catch(() => {});
  };
  await brake(options.warm ? 1 : options.throttle);
  devtools.on(({ method, params }) => {
    if (method !== 'Target.attachedToTarget' || params.targetInfo.type !== 'worker') return;
    workers.push(params.sessionId);
    const to = (name, more) => devtools.send(name, more, params.sessionId).catch(() => {});
    void to('Runtime.evaluate', { expression: slow(options.warm ? 1 : options.throttle) }).then(() => to('Runtime.runIfWaitingForDebugger'));
  });
  await send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true });
  const loaded = devtools.once('Page.loadEventFired', sessionId, 60_000);
  await send('Page.navigate', { url });
  await loaded;
  await wait(4);
  const [born, first] = await evaluate('window.bench.frames[0]') ?? [];
  if (options.warm) {
    await wait(options.warm);
    // In steps, and with time to settle. All at once would leave the workers with a pile of
    // late plates, which no device has, and they would keep to small ones for a minute.
    for (let step = 1; step <= 8; step++) {
      await brake(options.throttle ** (step / 8));
      await wait(1);
    }
    await wait(4);
  }
  await evaluate('for (const list of Object.values(window.bench)) list.length = 0');
  await wait(options.seconds);
  const { frames, plates, made, chip } = await evaluate('window.bench');
  // The street's clock starts with its first frame.
  const minute = made.filter(([began]) => Math.abs(began - born - 60_000) < 1500);
  console.log(url + '  slowed ' + options.throttle + ' times');
  if (chip.length) {
    const sum = key => chip.reduce((total, [, stats]) => total + stats[key], 0), sizes = Map.groupBy(chip, ([, { width, rate }]) => width + ' wide at ' + rate);
    console.log('  frames a second    ' + (sum('pictures') / options.seconds).toFixed(1) + '   by the graphics chip');
    console.log('  picture            ' + [...sizes].map(([size, some]) => size + ' in ' + Math.round(100 * some.length / chip.length) + '%').join(', '));
    console.log('  a moment, page     ' + spread(made.map(picture => picture[1])) + ', ' + (made.length / options.seconds).toFixed(0) + ' a second');
    console.log('  a picture, worker  ' + (sum('work') / sum('pictures') * options.throttle).toFixed(1) + ' ms on average');
    console.log('  longest gaps       ' + spread(chip.map(([, stats]) => stats.gap)));
    const fives = Map.groupBy(chip, ([stamp]) => Math.floor((stamp - chip[0][0]) / 5000));
    console.log('  by five seconds    ' + [...fives.values()].map(some => (some.reduce((total, [, stats]) => total + stats.pictures, 0) / 5).toFixed(0).padStart(3)).join(' ') + '  frames a second');
    console.log('  slowest moments    ' + made.toSorted((a, b) => b[1] - a[1]).slice(0, 8).sort((a, b) => a[0] - b[0]).map(([began, took]) => (began / 1000).toFixed(1) + ' s ' + took.toFixed(0) + ' ms').join(', '));
  } else if (frames.length < 2) { console.log('  nothing was painted'); process.exitCode = 1; }
  else {
    console.log('  frames a second    ' + (frames.length / options.seconds).toFixed(1));
    const sizes = Map.groupBy(frames, frame => frame[2]);
    console.log('  picture            ' + [...sizes].map(([width, some]) => width + ' wide in ' + Math.round(100 * some.length / frames.length) + '%').join(', '));
    console.log('  work in a frame    ' + spread(made.map(picture => picture[1])));
    console.log('  between frames     ' + spread(frames.slice(1).map((frame, i) => frame[0] - frames[i][0])));
    console.log('  first frame        ' + (first ?? 0).toFixed(0) + ' ms');
    for (const [size, some] of Map.groupBy(plates, plate => plate[2]))
      console.log('  plates ' + size + '         ' + spread(some.map(plate => plate[1])));
    const fives = Map.groupBy(frames, ([began]) => Math.floor((began - frames[0][0]) / 5000));
    console.log('  by five seconds    ' + [...fives.values()].map(some => (some.length / 5).toFixed(0).padStart(3)).join(' ') + '  frames a second');
    console.log('                     ' + [...fives.values()].map(some => Math.round(100 * some.filter(frame => frame[2] === 640).length / some.length).toString().padStart(3)).join(' ') + '  % at 640');
    const slowest = made.toSorted((a, b) => b[1] - a[1]).slice(0, 8).sort((a, b) => a[0] - b[0]);
    console.log('  slowest            ' + slowest.map(([began, took]) => ((began - born) / 1000).toFixed(1) + ' s ' + took.toFixed(0) + ' ms').join(', '));
    if (minute.length && options.seconds >= 59) console.log('  across a minute    ' + at(minute.map(picture => picture[1]), 1).toFixed(0) + ' ms at worst');
  }
} finally { await close(); }
