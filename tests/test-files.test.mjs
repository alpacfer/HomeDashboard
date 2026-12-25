// Which tests scripts/test.mjs runs, and in what order. To leave out one that a change
// can break is worse than to run them all, so whatever is unclear is run.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { HERE } from '../scripts/lib/checkout.mjs';
import { complaint, dearestFirst, reached, reader } from '../scripts/lib/test-files.mjs';

const files = {
  'tests/a.test.mjs': "import { one } from '../lib/one.ts';\n",
  'tests/b.test.mjs': "import { two } from '../lib/two.ts';\nimport { help } from './helpers/help.mjs';\n",
  'tests/reads.test.mjs': "import { readFileSync } from 'node:fs';\n",
  'tests/helpers/help.mjs': "import '@/lib/side';\nimport type { Kind } from '../../lib/kind';\n",
  'lib/one.ts': "import { deep } from './deep';\nimport { ring } from '@/lib/ring';\n",
  'lib/two.ts': "import type { Deep } from './deep';\nexport const two = 2;\n",
  'lib/deep.ts': 'export const deep = 1;\n',
  'lib/ring.ts': "export { one } from './one';\n",
};
const tests = Object.keys(files).filter((file) => file.endsWith('.test.mjs')), read = (file) => files[file];
const hit = (...changed) => reached(tests, changed, read);

test('a change reaches the tests that import it, however far round, and not the others', () => {
  const calm = { ...files, 'tests/helpers/help.mjs': "import { x } from '@/lib/side';\n" }, reach = (...changed) => reached(tests, changed, (file) => calm[file]);
  assert.deepEqual(reach('lib/deep.ts'), ['tests/a.test.mjs', 'tests/reads.test.mjs']);
  assert.deepEqual(reach('lib/two.ts'), ['tests/b.test.mjs', 'tests/reads.test.mjs']);
  assert.deepEqual(reach('lib/ring.ts'), ['tests/a.test.mjs', 'tests/reads.test.mjs']);
  assert.deepEqual(reach('tests/helpers/help.mjs', 'docs/x.md'), ['tests/b.test.mjs', 'tests/reads.test.mjs']);
  assert.deepEqual(reach('tests/a.test.mjs'), ['tests/a.test.mjs', 'tests/reads.test.mjs']);
  // A file that is gone still counts.
  assert.deepEqual(reach('lib/side.ts'), ['tests/b.test.mjs', 'tests/reads.test.mjs']);
});

test('what cannot be told from the imports is run, and a change to how things run reaches all', () => {
  // An import for its effect alone is not one that is followed.
  assert.ok(hit('docs/x.md').includes('tests/b.test.mjs'));
  for (const file of ['package.json', 'tsconfig.json', 'scripts/test.mjs']) assert.deepEqual(hit(file), tests);
});

test('in this repository a change to the level leaves the tests of the street alone, and the other way round', () => {
  const all = readdirSync(path.join(HERE, 'tests')).filter((name) => name.endsWith('.test.mjs')).map((name) => 'tests/' + name);
  const level = reached(all, ['lib/level/world.ts'], reader(HERE)), street = reached(all, ['lib/street/physics/sweep.ts'], reader(HERE));
  assert.ok(level.includes('tests/level-bag.test.mjs') && !level.includes('tests/street-people.test.mjs'));
  assert.ok(street.includes('tests/street-people.test.mjs') && !street.includes('tests/level-bag.test.mjs'));
  assert.equal(reached(all, ['lib/shared/pixel.ts'], reader(HERE)).length > 40, true);
});

test('the dearest file starts first, and one that nobody has timed before all', () => {
  assert.deepEqual(dearestFirst(['a', 'b', 'c', 'd'], { a: 5, b: 900, d: 40 }), ['c', 'b', 'd', 'a']);
  assert.deepEqual(dearestFirst(['b', 'a'], {}), ['a', 'b']);
});

test('a failure is told without the inside of the runner', () => {
  const cause = Object.assign(new Error('1 is not 2'), { stack: 'Error: 1 is not 2\n    at there (file:///x/tests/a.test.mjs:3:1)\n    at Test.run (node:internal/test_runner/test:1)' });
  assert.equal(complaint({ cause }), 'Error: 1 is not 2\n    at there (file:///x/tests/a.test.mjs:3:1)');
  assert.equal(complaint('There is no test in it.'), 'There is no test in it.');
  assert.equal(complaint({ cause: { message: 'odd' } }), 'odd');
});
