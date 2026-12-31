// Check what a screenshot shows but nobody notices, across every scene at once.
//
// `npm run shot` proves what a moment looks like, and `npm run motion` proves
// what it does over time. Neither says whether the picture is *correct*. Home
// TV is one canvas, so what can go wrong is about the canvas: scaled by a
// fraction so its pixels come out uneven, smoothed instead of crisp, not
// filling the screen, a pixel never painted, a colour that is not in the
// palette. Every one is mechanical, and every one is
// invisible in a PNG unless you are already looking for it.
//
// This loads each state in a real rendering browser and asks the page about
// itself. Text out, so a whole matrix costs less to read than one screenshot,
// and one Chrome launch for all of it.
//
// Run with `npm run audit -- [options]`. The dev server must be running, the
// same as for `npm run shot`.
//
//   --scene <name>         Audit one state from the matrix below, not all of
//                          them. Repeatable.
//   --shots                Also write a PNG per state under screenshots/audit/,
//                          from the same page loads.
//   --json                 Print the findings as one JSON document instead of
//                          the columns: { states, seconds, counts, ok,
//                          results: [{ scene, why, url, problems, console,
//                          shot? }] }. Every problem keeps its level, kind and
//                          detail. Exit code is unchanged: 1 on any error.
//   --all                  Report notes as well as warnings and errors.
//   --url <url>            Page to audit. Default /tv on this checkout's server
//   --offline, --demo, --dry, --no-weather, --transit-demo, --transit, --time, --sky
//                          The usual debug flags. Given any of them, the audit
//                          checks that one state instead of the matrix (with
//                          --scene naming the matrix row it starts from).
//   --width, --height      Viewport in CSS pixels. Default 1280 x 720, the
//                          Fire TV's, and the only size the scale is checked at.
//   --wait <ms>            Settle time after load. Default 2500, and 9000 with --gpu,
//                          where the street is built first.
//   --console              Print everything each page logged.
//   --chrome <path>        Chrome binary. Also read from $CHROME_PATH.
//
// Exit code is 1 if anything is reported at error level, so this can gate a
// change the way the other checks do.

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findChrome, launchChrome, openPage, pageUrl, printHelp, takeBrowserFlag, takeUrlFlag, waitForServer } from './lib/browser.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// The states worth checking, and why each one is here rather than another.
// Every one is ?weather=off, demo, dry or none, so an audit spends no quota,
// and pinned to a time and a scene so two runs see the same thing.
const MATRIX = [
  { name: 'studio', why: 'the default scene, with every departure state at once', args: { scene: 'studio', offline: true, transit: 'demo', time: '18:42' } },
  { name: 'studio-day', why: 'the window in daylight, its lightest sky', args: { scene: 'studio', offline: true, transit: 'demo', time: '12:30', sky: 'day' } },
  { name: 'studio-night', why: 'the window at night, its darkest', args: { scene: 'studio', offline: true, transit: 'demo', time: '02:10', sky: 'night' } },
  // The refusal is the point of this state, so the console lines it causes
  // are expected rather than faults.
  { name: 'studio-blind', why: 'no forecast and no departures: the snow on the monitor, the ticker off the air', args: { scene: 'studio', noWeather: true, transit: 'down', time: '18:42' },
    expected: /demo=down|\[transit\] refresh failed: HTTP 503/ },
  { name: 'weather', why: 'the weather wall with rain on its way', args: { scene: 'weather', demo: true, transit: 'demo', time: '18:42' } },
  { name: 'weather-dry', why: 'the weather wall with nothing coming: the sun on the map', args: { scene: 'weather', dry: true, transit: 'demo', time: '18:42' } },
  { name: 'week', why: 'the seven days, and the pointer at the warmest', args: { scene: 'week', demo: true, transit: 'demo', time: '18:42' } },
  { name: 'leave', why: 'LEAVE NOW, the segment a due bus puts on air', args: { scene: 'leave', offline: true, transit: 'demo', time: '08:10' } },
  { name: 'reduced', why: 'the studio for a viewer who asked for reduced motion', args: { scene: 'studio', offline: true, transit: 'demo', time: '18:42' }, reducedMotion: true },
];

// Every colour the scenes may use, read from the palette itself so the two
// cannot disagree. A colour off it is an antialiased edge, a smoothed scale or
// a hex typed straight into a scene.
async function palette() {
  const source = await readFile(path.join(ROOT, 'lib/shared/tv-art.ts'), 'utf8');
  const block = /export const PALETTE = \{([\s\S]*?)\} as const/.exec(source)?.[1] ?? '';
  const colours = [...block.matchAll(/'#([0-9a-f]{6})'/gi)].map(match => match[1].toLowerCase());
  if (colours.length < 8) throw new Error('could not read the palette from lib/shared/tv-art.ts; its shape has changed under this script');
  return colours;
}

function parseArgs(argv) {
  const options = { scenes: [], console: false, shots: false, all: false, json: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    const next = () => { index += 1; return argv[index]; };
    const [flag, inline] = arg.includes('=') && arg.startsWith('--') && !arg.startsWith('--url') ? arg.split(/=(.*)/s) : [arg, undefined];
    const value = () => inline ?? next();
    switch (flag) {
      case '--shots': options.shots = true; break;
      case '--all': options.all = true; break;
      case '--json': options.json = true; break;
      // Here --scene picks rows of the matrix, and is repeatable.
      case '--scene': {
        const name = value();
        if (!MATRIX.some(scene => scene.name === name)) throw new Error('--scene ' + name + ' is not in the matrix. Known: ' + MATRIX.map(scene => scene.name).join(', ') + '.');
        options.scenes.push(name);
        break;
      }
      default:
        if (takeBrowserFlag(flag, options, value) || takeUrlFlag(flag, options, value, arg)) break;
        throw new Error('Unknown option ' + arg + '. See the header of scripts/audit-ui.mjs.');
    }
  }
  return options;
}

// Runs in the page. Everything is measured, nothing is judged here, so the
// thresholds live in one place below.
const INSPECT = `(() => {
  const canvas = document.querySelector('.tv-screen');
  if (!canvas) return { missing: true };
  const read = canvas => {
    const box = canvas.getBoundingClientRect();
    // A copy: the canvases of the street belong to a worker, and only their picture is here.
    const copy = new OffscreenCanvas(canvas.width, canvas.height).getContext('2d');
    copy.drawImage(canvas, 0, 0);
    const data = copy.getImageData(0, 0, canvas.width, canvas.height).data;
    const colours = {};
    let transparent = 0, tinted = 0;
    for (let at = 0; at < data.length; at += 4) {
      if (data[at + 3] !== 255) {
        transparent += 1;
        if (data[at + 3] && (data[at] || data[at + 1] || data[at + 2])) tinted += 1;
        continue;
      }
      const hex = ((data[at] << 16) | (data[at + 1] << 8) | data[at + 2]).toString(16).padStart(6, '0');
      colours[hex] = (colours[hex] || 0) + 1;
    }
    return {
      width: canvas.width, height: canvas.height,
      box: { left: box.left, top: box.top, width: box.width, height: box.height },
      viewport: { width: innerWidth, height: innerHeight },
      rendering: getComputedStyle(canvas).imageRendering,
      smooth: canvas.classList.contains('street-smooth'),
      label: canvas.getAttribute('aria-label') || '',
      transparent, tinted, colours,
    };
  };
  // Over the graphics chip the instruments are three bands, one under the other. Each has to be in its place for
  // all of them together to be the whole screen, and what is hidden is clear.
  const bands = [...document.querySelectorAll('.street-instruments')].map(band => read(band));
  const over = bands.length > 1 ? bands.reduce((all, band) => ({
    ...band, height: all.height + band.height, box: { ...all.box, height: all.box.height + (Math.abs(all.box.top + all.box.height - band.box.top) < 1 ? band.box.height : NaN) },
    transparent: all.transparent + band.transparent, tinted: all.tinted + band.tinted,
    colours: Object.fromEntries([...Object.keys(all.colours), ...Object.keys(band.colours)].map(hex => [hex, (all.colours[hex] || 0) + (band.colours[hex] || 0)])),
  })) : bands[0];
  return { ...read(canvas), over };
})()`;

function judge(facts, colours, options) {
  const problems = [];
  const add = (level, kind, detail) => problems.push({ level, kind, detail });
  if (facts.missing) { add('error', 'missing', 'no .tv-screen canvas on the page'); return problems; }
  // The street page is two canvases: the street, and the instruments on a
  // clear layer over it. The layer may use the palette and the street's own
  // five bits a channel, which is what the board's shade leaves of the glyph
  // under it. Its half-clear pixels may only be black.
  if (options.street && !facts.over) add('error', 'missing', 'no .street-instruments canvas on the page');
  if (facts.over) {
    for (const problem of judge(facts.over, colours, { ...options, street: false, level: false, layer: true })) {
      problems.push({ ...problem, detail: 'instruments: ' + problem.detail });
    }
  }
  // The street falls back to half its size on a machine that cannot keep up,
  // unless ?quality= holds it at one of the two.
  // The graphics chip draws every pixel of the screen, and less only when it is late. Its edges are
  // smooth and it has every colour there is, so that much is not looked at.
  const chip = !options.layer && facts.smooth;
  const sizes = options.layer ? [640] : chip ? [1280, 1120, 960, 800, 640] : options.street ? ({ full: [640], half: [320] }[options.quality] ?? [640, 320]) : [options.level ? 320 : 160];
  if (!sizes.includes(facts.width) || facts.height !== facts.width * 9 / 16) {
    add('error', 'grid', 'the canvas is ' + facts.width + ' x ' + facts.height + ', expected ' + sizes.map(size => size + ' x ' + size * 9 / 16).join(' or '));
  }
  if (options.street) add('note', 'size', 'the street is ' + facts.width + ' x ' + facts.height);
  const sx = facts.box.width / facts.width, sy = facts.box.height / facts.height;
  if (options.width === 1280 && options.height === 720 && !chip) {
    if (!Number.isFinite(sy) || Math.abs(sx - Math.round(sx)) > 0.01 || Math.abs(sy - Math.round(sy)) > 0.01 || Math.abs(sx - sy) > 0.01) {
      add('error', 'scale', 'drawn at ' + sx.toFixed(3) + ' x ' + sy.toFixed(3) + ': not one whole factor, so pixels come out uneven');
    }
  }
  // Full screen: the picture is the whole viewport, with no border left over.
  if (Math.abs(facts.box.width - facts.viewport.width) > 1 || Math.abs(facts.box.height - facts.viewport.height) > 1 || facts.box.left || facts.box.top) {
    add('error', 'fill', 'the canvas is ' + Math.round(facts.box.width) + ' x ' + Math.round(facts.box.height) + ' at ' + Math.round(facts.box.left) + ', ' + Math.round(facts.box.top) + ' in a ' + facts.viewport.width + ' x ' + facts.viewport.height + ' viewport, not the whole screen');
  }
  if (!chip && facts.rendering !== 'pixelated' && facts.rendering !== 'crisp-edges') add('error', 'smoothing', 'image-rendering is ' + facts.rendering + ', so the scale-up blurs every pixel');
  if (options.layer) {
    if (facts.tinted) add('error', 'palette', facts.tinted + ' half-clear pixels are not plain black shading');
  } else if (facts.transparent) add('error', 'unpainted', facts.transparent + ' pixels were never painted; a canvas shows the last scene through them');
  const off = Object.keys(facts.colours).filter(hex =>
    !chip && !colours.includes(hex) && !((options.street || options.layer) && (Number.parseInt(hex,16) & 0x070707) === 0));
  if (off.length) add('error', 'palette', off.length + ' colours off the palette: ' + off.slice(0, 6).map(hex => '#' + hex + ' (' + facts.colours[hex] + ' px)').join(', '));
  const used = Object.keys(facts.colours).length;
  if (used < (options.layer ? 3 : 6)) add('error', 'blank', 'only ' + used + ' colours on screen; the scene did not draw');
  if (options.layer) return problems;
  if (options.level || options.street ? !facts.label.trim() : !facts.label.startsWith('Home TV')) add('warning', 'label', 'the canvas has no spoken summary for a screen reader');
  add('note', 'colours', used + (chip ? ' colours, by the graphics chip' : ' of ' + (colours.length + (options.street ? 32768 : 0)) + ' palette colours in use'));
  return problems;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) { await printHelp(import.meta.url); return; }
  const width = options.width ?? 1280;
  const height = options.height ?? 720;
  const colours = await palette();
  let states = options.scenes.length ? MATRIX.filter(scene => options.scenes.includes(scene.name)) : MATRIX;
  // Debug flags on the command line make a one-off state out of the first row
  // chosen (or the studio): the flags given win over the row's own.
  const custom = ['offline', 'demo', 'dry', 'noWeather', 'transit', 'time', 'sky', 'condition'].filter(key => options[key] !== undefined);
  if (custom.length) {
    const from = states[0];
    const args = { ...from.args };
    for (const key of custom) args[key] = options[key];
    states = [{ name: from.name + '+flags', why: 'the flags given: ' + custom.join(', '), args, reducedMotion: options.reducedMotion }];
  }
  const started = Date.now();
  const results = [];
  await waitForServer(pageUrl({ url: options.url }));
  const { devtools, close } = await launchChrome(findChrome(options.chrome), width, height, options);
  try {
    for (const state of states) {
      const url = pageUrl({ url: options.url, ...state.args });
      const { send, evaluate, logged } = await openPage(devtools, { url, width, height, reducedMotion: !!state.reducedMotion, wait: options.wait ?? (options.gpu ? 9000 : 2500) });
      const route = new URL(url).pathname;
      const problems = judge(await evaluate(INSPECT), colours, { width, height, level: route === '/level', street: route === '/', quality: new URL(url).searchParams.get('quality') });
      for (const entry of logged) {
        if (state.expected?.test(entry.text)) problems.push({ level: 'note', kind: 'console', detail: 'expected: ' + entry.text });
        else if (entry.level === 'error' || entry.level === 'exception') problems.push({ level: 'error', kind: 'console', detail: entry.text });
        else if (entry.level === 'warning') problems.push({ level: 'warning', kind: 'console', detail: entry.text });
      }
      const result = { scene: state.name, why: state.why, url, problems, console: options.console ? logged : undefined };
      if (options.shots) {
        await mkdir(path.join(ROOT, 'screenshots/audit'), { recursive: true });
        const { data } = await send('Page.captureScreenshot', { format: 'png' });
        result.shot = 'screenshots/audit/' + state.name + '.png';
        await writeFile(path.join(ROOT, result.shot), Buffer.from(data, 'base64'));
      }
      results.push(result);
    }
  } finally {
    await close();
  }
  const counts = { error: 0, warning: 0, note: 0 };
  for (const result of results) for (const problem of result.problems) counts[problem.level] += 1;
  const seconds = (Date.now() - started) / 1000;
  if (options.json) {
    console.log(JSON.stringify({ states: results.length, seconds, counts, ok: counts.error === 0, results }, null, 2));
  } else {
    for (const result of results) {
      const shown = result.problems.filter(problem => options.all || problem.level !== 'note');
      console.log(result.scene.padEnd(14) + (shown.length ? '' : 'ok') + '  ' + result.why);
      for (const problem of shown) console.log('  ' + problem.level.padEnd(8) + problem.kind.padEnd(11) + problem.detail);
      if (result.shot) console.log('  ' + result.shot);
      if (options.console) for (const entry of result.console ?? []) console.log('  [' + entry.level + '] ' + entry.text);
    }
    console.log('\n' + results.length + ' states in ' + seconds.toFixed(1) + ' s: ' + counts.error + ' error(s), ' + counts.warning + ' warning(s).');
  }
  if (counts.error) process.exitCode = 1;
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
