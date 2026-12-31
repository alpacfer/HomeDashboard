// Measure what Home TV does over time, which a screenshot cannot.
//
// `npm run shot` proves what one moment looks like. This loads a scene in a
// real rendering browser, watches the canvas for a few seconds, and reports
// how evenly it is painted and how much of it changes each time. A flicker
// shipped through a green check, a passing suite and three screenshots that
// each looked correct before this existed.
//
// Run with `npm run motion -- [options]`. The dev server must be running, the
// same as for `npm run shot`.
//
//   --scene <name>         Pin Home TV to studio, weather, week or leave.
//   --offline, --demo, --dry, --no-weather, --transit-demo, --transit, --time, --sky, --url
//                          The usual debug flags. See scripts/lib/browser.mjs.
//   --selector <css>       The canvas to watch. Default .tv-screen.
//   --seconds <n>          How long to watch. Default 4.
//   --width, --height      Viewport in CSS pixels. Default 1280 x 720.
//   --reduced-motion       Emulate prefers-reduced-motion: reduce. Then nothing
//                          may move but the clock, and anything else is a fault.
//   --wait <ms>            Settle time after load. Default 4000, and 12000 with --gpu.
//   --console              Print everything the page logged.
//   --chrome <path>        Chrome binary. Also read from $CHROME_PATH.
//
// **Cadence** counts the frames the page puts onto the canvas. Home TV paints
// eight a second (lib/tv/scenes.ts, FRAME_MS); uneven gaps mean the timer is
// bunching behind a busy page, which is what "not smooth" looks like even when
// every frame is right.
//
// **Change** is how many of the 14,400 pixels each frame alters. Pixel art
// moves in small steps: a blink is four pixels, the ticker a few hundred. A
// frame that rewrites most of the screen is a scene cut, and a scene that does
// it every frame is a strobe.
//
// It exits 1 on a fault and only on a fault: nothing painted on a visible page,
// a worst gap more than twice the median, or movement under reduced motion
// other than the clock's minute.

import { findChrome, launchChrome, noMatchMessage, openPage, pageUrl, printHelp, takeBrowserFlag, takeUrlFlag, waitForServer } from './lib/browser.mjs';

function parseArgs(argv) {
  const options = { console: false, reducedMotion: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    const next = () => { index += 1; return argv[index]; };
    const [flag, inline] = arg.includes('=') && arg.startsWith('--') && !arg.startsWith('--url') ? arg.split(/=(.*)/s) : [arg, undefined];
    const value = () => inline ?? next();
    switch (flag) {
      case '--selector': options.selector = value(); break;
      case '--seconds': options.seconds = Number(value()); break;
      default:
        // These must mean the same as they do in scripts/screenshot.mjs; the
        // URL they build is shared, in scripts/lib/browser.mjs.
        if (takeBrowserFlag(flag, options, value) || takeUrlFlag(flag, options, value, arg)) break;
        throw new Error('Unknown option ' + arg + '. See the header of scripts/measure-motion.mjs.');
    }
  }
  return options;
}

// Runs in the page: wrap putImageData so every frame is seen as it lands, and
// read the canvas back at each one. The street's canvas belongs to a worker, which
// tells the page about each picture that comes on (components/street-show.ts).
const LISTEN = `window.Worker = class extends Worker {
  constructor(...args) {
    super(...args);
    this.addEventListener('message', ({ data }) => { if (data.on && data.width) window.pictureOn?.(data.on - performance.timeOrigin); });
  }
};`;
function watcher(selector, seconds) {
  return `(async () => {
  const canvas = document.querySelector(${JSON.stringify(selector)});
  if (!canvas || !canvas.getContext) return { error: true };
  let context = null;
  try { context = canvas.getContext('2d'); } catch { /* It has been given away. */ }
  const proto = CanvasRenderingContext2D.prototype;
  const original = proto.putImageData;
  const frames = [];
  proto.putImageData = function (...args) {
    const result = original.apply(this, args);
    if (this.canvas === canvas) frames.push({ at: performance.now(), data: context.getImageData(0, 0, canvas.width, canvas.height).data });
    return result;
  };
  // The graphics chip tells nobody about its pictures, sixty a second. So the page looks at every
  // refresh, and counts what is another picture than the last. A smaller copy will do for that.
  const chip = !context && canvas.classList.contains('street-smooth');
  // The worker that has the canvas says when a picture came on. It is here a moment later.
  const copy = !context && new OffscreenCanvas(chip ? 320 : canvas.width, chip ? 180 : canvas.height).getContext('2d', { willReadFrequently: true });
  let looking = chip;
  const look = at => {
    if (!looking) return;
    copy.drawImage(canvas, 0, 0, 320, 180);
    const { data } = copy.getImageData(0, 0, 320, 180), last = frames.at(-1)?.data;
    if (!last || data.some((value, index) => value !== last[index])) frames.push({ at, data });
    requestAnimationFrame(look);
  };
  if (chip) requestAnimationFrame(look);
  window.pictureOn = context || chip ? undefined : at => requestAnimationFrame(() => {
    copy.drawImage(canvas, 0, 0, copy.canvas.width, copy.canvas.height);
    frames.push({ at, data: copy.getImageData(0, 0, copy.canvas.width, copy.canvas.height).data });
  });
  await new Promise(resolve => setTimeout(resolve, ${seconds} * 1000));
  window.pictureOn = undefined;
  looking = false;
  proto.putImageData = original;
  const gaps = frames.slice(1).map((frame, index) => frame.at - frames[index].at).sort((a, b) => a - b);
  const quantile = at => gaps.length ? gaps[Math.min(gaps.length - 1, Math.floor(gaps.length * at))] : 0;
  const changes = [];
  // The clock's region, top right, which may change once a minute even under
  // reduced motion: its digits are allowed to.
  const across = chip ? 320 : canvas.width, clock = (x, y) => x >= across - 32 && y < 18;
  // Frames that changed anything but the clock.
  let outsideClock = 0;
  for (let index = 1; index < frames.length; index += 1) {
    const a = frames[index - 1].data, b = frames[index].data;
    let changed = 0, elsewhere = false;
    for (let pixel = 0; pixel < a.length; pixel += 4) {
      if (a[pixel] === b[pixel] && a[pixel + 1] === b[pixel + 1] && a[pixel + 2] === b[pixel + 2]) continue;
      changed += 1;
      const at = pixel / 4;
      if (!clock(at % across, Math.floor(at / across))) elsewhere = true;
    }
    if (elsewhere) outsideClock += 1;
    changes.push(changed);
  }
  const sorted = [...changes].sort((a, b) => a - b);
  return {
    width: across, height: (across * 9) / 16,
    paints: frames.length,
    seconds: frames.length > 1 ? (frames[frames.length - 1].at - frames[0].at) / 1000 : 0,
    gap: { min: quantile(0), median: quantile(0.5), p90: quantile(0.9), max: gaps.length ? gaps[gaps.length - 1] : 0 },
    still: changes.filter(count => count === 0).length,
    change: { median: sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0, max: sorted.length ? sorted[sorted.length - 1] : 0 },
    outsideClock,
  };
})()`;
}

const bar = (label, value) => '  ' + label.padEnd(30) + value;

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) { await printHelp(import.meta.url); return; }
  const width = options.width ?? 1280;
  const height = options.height ?? 720;
  const seconds = options.seconds ?? 4;
  const selector = options.selector ?? '.tv-screen';
  const url = pageUrl(options);

  await waitForServer(url);
  const { devtools, close } = await launchChrome(findChrome(options.chrome), width, height, options);
  try {
    const { evaluate, logged } = await openPage(devtools, { url, width, height, reducedMotion: options.reducedMotion, wait: options.wait ?? (options.gpu ? 12000 : 4000), before: LISTEN });
    const visibility = await evaluate('document.visibilityState');
    const measured = await evaluate(watcher(selector, seconds), (seconds + 20) * 1000);
    if (measured.error) throw new Error(await noMatchMessage(evaluate, '--selector', selector));

    console.log(selector + '  ' + width + 'x' + height + '  ' + url + (options.reducedMotion ? '  (reduced motion)' : ''));
    console.log('');
    const faults = [];
    if (measured.paints < 2) {
      console.log('  no painting at all in ' + seconds + ' s; the page is ' + visibility + '.');
      if (visibility === 'visible') faults.push('nothing was painted on a visible page');
    } else {
      const fps = (measured.paints - 1) / measured.seconds;
      const evenness = measured.gap.median > 0 ? measured.gap.max / measured.gap.median : 0;
      const pixels = measured.width * measured.height;
      console.log(bar('paints', measured.paints + '  (' + fps.toFixed(1) + ' a second)'));
      console.log(bar('gap between paints', ['min', 'median', 'p90', 'max'].map(key => measured.gap[key].toFixed(1)).join(' / ') + ' ms   (min / median / p90 / max)'));
      console.log(bar('', evenness > 2 ? 'bunching: the worst gap is ' + evenness.toFixed(1) + ' times the median' : 'evenly paced'));
      console.log(bar('pixels changed a frame', measured.change.median + ' median, ' + measured.change.max + ' most, of ' + pixels));
      console.log(bar('frames that changed nothing', measured.still + ' of ' + (measured.paints - 1)));
      if (evenness > 2) faults.push('the worst gap between paints is ' + evenness.toFixed(1) + ' times the median');
      // Under reduced motion the picture may still change -- the bubble turns
      // its page every six seconds, a scene cuts -- but in discrete steps, not
      // frame after frame. One change every three seconds is a step; more is
      // movement.
      const allowed = Math.max(1, Math.floor(measured.seconds / 3));
      if (options.reducedMotion && measured.outsideClock > allowed) {
        faults.push(measured.outsideClock + ' frames changed outside the clock under reduced motion, where ' + allowed + ' would be a page turn');
      }
    }
    console.log('');
    console.log(faults.length ? faults.map(fault => '  FAULT: ' + fault + '.').join('\n') : '  No fault.');
    // The readback warning is this tool's own getImageData, not the page's.
    const problems = logged.filter(entry => ['warning', 'error', 'exception'].includes(entry.level) && !/willReadFrequently/.test(entry.text));
    if (problems.length) console.log('\n' + problems.length + ' console warning(s)/error(s)' + (options.console ? '' : ' (pass --console to see them)'));
    if (options.console) for (const entry of logged) console.log('  [' + entry.level + '] ' + entry.text);
    if (faults.length) process.exitCode = 1;
  } finally {
    await close();
  }
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
