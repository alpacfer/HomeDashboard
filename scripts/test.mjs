// The tests: all of them, or the ones that matter to what you are doing.
//
//   npm test                          All of them. What CI and `npm run check` run.
//   npm test -- --changed             Only those your uncommitted work can reach: the
//                                     tests that import a file you changed, however far
//                                     round, and those that read files or start programs.
//   npm test -- street-weather lamps  Only the files with one of these in their name.
//
//   --changed          See above.
//   --against <ref>    What --changed is measured from. Default: HEAD.
//   --grep <pattern>   Only the tests whose name matches.
//   --times            Name the dearest files and tests.
//   --at-once <n>      Test files at a time. Default: one less than the processors.
//
// Says nothing about a test that passes. A test that fails is printed with its
// assertion, and what its file wrote. How long each file took is kept in
// .cache/test-times.json, so that the next run starts with the dearest.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { run } from 'node:test';
import { parseArgs } from 'node:util';
import { printHelp } from './lib/browser.mjs';
import { HERE } from './lib/checkout.mjs';
import { ROOM } from './lib/jobs.mjs';
import { complaint, dearestFirst, reached, reader } from './lib/test-files.mjs';
import { changedSince } from './lib/versions.mjs';

const { values: options, positionals: names } = parseArgs({ allowPositionals: true, options: {
  changed: { type: 'boolean' }, against: { type: 'string' }, grep: { type: 'string' }, times: { type: 'boolean' },
  'at-once': { type: 'string' }, help: { type: 'boolean', short: 'h' },
} });
if (options.help) { await printHelp(import.meta.url); process.exit(0); }

const KEPT = path.join(HERE, '.cache', 'test-times.json');
let times = {};
try { times = JSON.parse(readFileSync(KEPT, 'utf8')); } catch { /* the first run, in no particular order */ }

const all = readdirSync(path.join(HERE, 'tests')).filter((name) => name.endsWith('.test.mjs')).map((name) => 'tests/' + name);
let files = names.length ? all.filter((file) => names.some((name) => file.includes(name.replace(/^tests\//, '')))) : all;
if (options.changed || options.against) files = reached(files, changedSince(options.against ?? 'HEAD'), reader(HERE));
if (!files.length) {
  console.log(names.length ? 'No test file is called ' + names.join(' or ') + '.' : 'Nothing that changed is reached by a test.');
  process.exit(names.length ? 1 : 0);
}

const began = performance.now(), wrote = {}, failed = [], tests = [];
const count = { pass: 0, skipped: 0 };
const events = run({
  files: dearestFirst(files, times).map((file) => path.join(HERE, file)),
  concurrency: Number(options['at-once']) || ROOM,
  ...(options.grep ? { testNamePatterns: [new RegExp(options.grep)] } : {}),
});
const seconds = (ms) => (ms / 1000).toFixed(1) + ' s';
for await (const { type, data } of events) {
  const file = data?.file ? path.relative(HERE, data.file).split(path.sep).join('/') : '';
  if (type === 'test:stderr' || type === 'test:stdout') (wrote[file] ??= []).push(data.message);
  if (!/^test:(pass|fail|complete)$/.test(type)) continue;
  // The file is a test too, once all those in it are done.
  const whole = data.nesting === 0 && data.name === data.file, { error, duration_ms: ms } = data.details;
  if (type === 'test:complete') {
    if (whole && !error && !options.grep) times[file] = Math.round(ms);
  } else if (type === 'test:fail') {
    // One that failed because of a test inside it has nothing of its own to say.
    if (error?.failureType !== 'subtestsFailed') failed.push({ file, name: whole ? 'the file itself' : data.name, line: whole ? undefined : data.line, error });
  } else if (whole) {
    // Node calls a file without a single test a success.
    if (!options.grep) failed.push({ file, name: 'the file itself', error: 'There is no test in it.' });
  } else {
    count[data.skip === undefined && data.todo === undefined ? 'pass' : 'skipped']++;
    tests.push({ file, name: data.name, ms });
  }
}

for (const { file, name, line, error } of failed) console.log('\nFAILED  ' + file + (line ? ':' + line : '') + '\n        ' + name + '\n' + complaint(error).replace(/^/gm, '  '));
for (const file of new Set(failed.map((failure) => failure.file))) if (wrote[file]) console.log('\n' + file + ' wrote:\n' + wrote[file].join('').trimEnd().replace(/^/gm, '  '));
if (options.times) {
  const list = (title, entries) => console.log('\n' + title + '\n' + entries.sort((a, b) => b[0] - a[0]).slice(0, 15).map(([ms, what]) => seconds(ms).padStart(8) + '  ' + what).join('\n'));
  list('The dearest files', files.filter((file) => times[file]).map((file) => [times[file], file]));
  list('The dearest tests', tests.map(({ file, name, ms }) => [ms, path.basename(file, '.test.mjs') + ': ' + name]));
}
console.log((failed.length ? '\n' + failed.length + ' failed, ' : '') + count.pass + ' passed' + (count.skipped ? ', ' + count.skipped + ' skipped' : '') + ' in ' + files.length + (files.length < all.length ? ' of ' + all.length : '') + ' files, ' + seconds(performance.now() - began) + '.');

mkdirSync(path.dirname(KEPT), { recursive: true });
writeFileSync(KEPT, JSON.stringify(Object.fromEntries(Object.entries(times).filter(([file]) => all.includes(file)))));
process.exitCode = failed.length ? 1 : 0;
