// Where the time of the street goes, and who throws memory away: by part of the engine, by
// function, and line by line.
//
// `npm run bench` says how much a frame costs and whether a change made it cheaper. This
// says what to change. It plays the demo in Node by the same call as the page, with V8's
// own profiler looking on.
//
//   npm run street:profile                          a clear day: what a frame is made of
//   npm run street:profile -- --worst 0.05          only the slowest frames in a hundred: what they have that others lack
//   npm run street:profile -- --lines span          the lines of one function, with what each takes
//   npm run street:profile -- --garbage             who makes the objects that have to be cleared away
//   npm run street:profile -- --scene heavy-rain/night --of plates
//
//   --scene <sky>      A condition and a light. Default: clear/day.
//   --seconds <n>      How long to play, after ten seconds to get warm. Default: 20.
//   --seed <n>         Which street. Default: 0.
//   --of <who>         page or plates. Three workers paint the block behind the
//                      actors: that is `plates`, for each plate. The rest is
//                      `page`, for each frame. Default: both.
//   --worst <share>    Count only this share of the frames of the page, the slowest.
//   --lines <name>     The source of the functions with this name, with microseconds.
//   --garbage          Bytes instead of milliseconds.
//   --top <n>          How many functions. Default: 18.
//   --shot <name>      Keep to one way of filming, as ?shot= does.
//   --half             The 320 x 180 street.
//   --at <commit>      The engine as it was then, to set beside today's.
//   --json             The numbers as JSON.
//
// Times are this computer's, and only when nothing else keeps it busy: read them as shares.
// V8 builds small functions into the ones that call them, whose time theirs then is; --lines
// says how much of it that was.
import { readFileSync } from 'node:fs';
import { Session } from 'node:inspector/promises';
import { parseArgs } from 'node:util';
import { printHelp } from './lib/browser.mjs';
import { apart, endOf, heapTree, inside, linesOf, listing, shares, slowest, treeOf, within } from './lib/profile.mjs';
import { busyNote } from './lib/quiet.mjs';
import { FPS, openStreet } from './lib/street-play.mjs';
import { engine, versionAt } from './lib/versions.mjs';

const { values } = parseArgs({ options: {
  scene: { type: 'string', default: 'clear/day' }, seconds: { type: 'string', default: '20' }, seed: { type: 'string', default: '0' },
  of: { type: 'string' }, worst: { type: 'string' }, lines: { type: 'string' }, garbage: { type: 'boolean' }, top: { type: 'string', default: '18' },
  shot: { type: 'string' }, half: { type: 'boolean' }, at: { type: 'string' }, json: { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
} });
if (values.help) { await printHelp(import.meta.url); process.exit(0); }
if (values.of && !['page', 'plates'].includes(values.of)) throw new Error('--of is page or plates.');
if (values.garbage && (values.worst || values.lines)) throw new Error('--garbage knows neither frames nor lines, only functions.');

const root = values.at && versionAt(values.at).root;
const { neighbourhood } = await engine('street/model.ts', root), { alone, PlateMaker } = await engine('street/render.ts', root);
const [weather, light] = values.scene.split('/'), WARM = 10, count = Number(values.seconds) * FPS;
let plates = 0, painting = 0;
const maker = new PlateMaker((night) => neighbourhood(night)), { make } = maker;
maker.make = function paintPlate(...order) {
  const began = clock(), plate = make.apply(maker, order);
  painting += clock() - began;
  plates++;
  return plate;
};
// The clock of the profiler, in microseconds.
const clock = () => Number(process.hrtime.bigint() / 1000n);
const play = await openStreet({ seed: Number(values.seed), weather, light, half: values.half, shot: values.shot, root, crew: () => alone(() => maker) });
for (let i = 0; i < WARM * FPS; i++) play.paint(i / FPS);

const session = new Session(), frames = [];
session.connect();
await session.post('Profiler.enable');
if (values.garbage) await session.post('HeapProfiler.startSampling', { samplingInterval: 512, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
else {
  await session.post('Profiler.setSamplingInterval', { interval: 200 });
  await session.post('Profiler.start');
}
// Something for the profiler to see at a moment that we know.
const struck = clock();
(function strikeTheClock() { while (clock() < struck + 4000); })();
plates = 0;
for (let i = WARM * FPS; i < WARM * FPS + count; i++) {
  painting = 0;
  const began = clock();
  play.paint(i / FPS);
  // A plate is made in between here, and by somebody else on the page.
  frames.push([began, clock(), painting, i / FPS]);
}
const chosen = values.worst ? slowest(frames.map(([from, to, plate, at]) => [from, to - plate, to, at]), Number(values.worst)) : undefined;
const stretches = chosen?.map(([from, , to]) => [from, to]);
const { profile } = await session.post(values.garbage ? 'HeapProfiler.stopSampling' : 'Profiler.stop');
const other = stretches && apart(profile, 'strikeTheClock', struck), chose = stretches && within(stretches);
const tree = values.garbage ? heapTree(profile.head) : treeOf(profile, chose && ((at) => chose(at - other)));

// By the function that makes them: V8 may have put the one above into its caller.
const isPlate = (node) => inside(node, 'paintPlate', 'street-profile.mjs') || inside(node, 'make', 'render/plates/plate.ts');
const isOurs = (node) => inside(node, 'paint', 'street/street.ts');
const sides = [
  { of: 'page', per: 'frame', by: chosen?.length ?? frames.length, tree: tree.filter((node) => isOurs(node) && !isPlate(node)) },
  { of: 'plates', per: 'plate', by: plates, tree: tree.filter(isPlate) },
].filter(({ of }) => (values.of ? of === values.of : !(chosen && of === 'plates')));
const busy = !values.garbage && busyNote();
if (busy) console.error(busy + '\n');
// Milliseconds, or kilobytes.
const unit = values.garbage ? 'KB' : 'ms', scale = values.garbage ? 1024 : 1000;

if (values.lines) {
  let found = false;
  for (const { per, by, tree } of sides) {
    const lines = linesOf(tree, values.lines);
    if (!lines.length) continue;
    found = true;
    for (const own of Map.groupBy(lines, ({ file, start }) => file + ':' + start).values()) {
      const [{ file, start }] = own, source = readFileSync(file, 'utf8').split('\n'), end = endOf(source, start);
      const sum = own.reduce((all, { self }) => all + self, 0) / by, at = new Map();
      let elsewhere = 0;
      for (const { line, self } of own) if (line >= start && line <= end) at.set(line, self / by);
      else elsewhere += self / by;
      console.log(`${values.lines} in ${file}:${start}: ${sum.toFixed(0)} microseconds a ${per}`);
      console.log(elsewhere >= 0.5 ? `Of these, ${elsewhere.toFixed(0)} in functions that V8 has built into it.\n` : '');
      console.log(listing(source, (line) => at.get(line) ?? 0, sum / 10).join('\n') + '\n');
    }
  }
  if (!found) {
    console.error('No time was spent in a function called ' + values.lines + '. V8 may have been too quick for it: try --seconds 60.');
    process.exitCode = 1;
  }
} else if (values.json) {
  console.log(JSON.stringify(Object.fromEntries(sides.map(({ of, by, tree }) => {
    const { total, parts, functions } = shares(tree), each = (v) => v / scale / by;
    return [of, { unit, total: each(total), parts: Object.fromEntries(parts.map(([part, v]) => [part, each(v)])), functions: functions.slice(0, Number(values.top)).map((f) => ({ ...f, self: each(f.self), total: each(f.total) })) }];
  })), null, 2));
} else for (const { of, per, by, tree } of sides) {
  const { total, parts, functions } = shares(tree), each = (v) => (v / scale / by).toFixed(values.garbage ? 1 : 3).padStart(8), share = (v) => ((100 * v) / total).toFixed(0).padStart(4) + ' %';
  console.log(`${of}: ${(total / scale / by).toFixed(2)} ${unit} a ${per}, ${by} of them, ${values.scene}${chosen && of === 'page' ? ', the slowest at ' + chosen.slice(0, 8).map((frame) => frame[3].toFixed(1)).join(', ') + ' s' : ''}\n`);
  console.log(parts.filter(([, v]) => v > total * 0.01).map(([part, v]) => each(v) + share(v) + '  ' + part).join('\n'));
  console.log('\n' + 'itself'.padStart(8) + ''.padEnd(6) + 'with all it calls'.padStart(19));
  console.log(functions.slice(0, Number(values.top)).map((f) => each(f.self) + share(f.self) + each(f.total).padStart(19) + '  ' + f.name + '  ' + f.file + ':' + f.line).join('\n') + '\n');
}
