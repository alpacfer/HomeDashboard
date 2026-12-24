// The limits that keep files small and pages apart. A limit is only worth
// having if it cannot be got round quietly, so this holds the rules themselves:
// that they apply to every source file there is, that this repository's own
// eslint refuses what they are for, and that turning one off is noticed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { ESLint } from 'eslint';
import { cycles, importsOf } from '../scripts/lib/imports.mjs';
import { limitDisabled, lineCount, MAX_LINES, NEARLY, SPLITTING } from '../scripts/lib/limits.mjs';

const eslint = new ESLint();
const refusals = async (filePath, source) => (await eslint.lintText(source, { filePath }))[0].messages.map(message => message.ruleId);
const lines = count => Array.from({ length: count }, (_, i) => 'export const n' + i + ' = ' + i + ';').join('\n') + '\n';

test('a file past the limit is refused wherever it is, and one at the limit is not', async () => {
  assert.equal(MAX_LINES, 700);
  assert.ok(NEARLY < MAX_LINES);
  for (const file of ['lib/street/x.ts', 'lib/level/world/x.ts', 'components/x.tsx', 'app/x.ts', 'scripts/x.mjs', 'scripts/lib/x.mjs', 'tests/x.test.mjs']) {
    assert.ok((await refusals(file, lines(MAX_LINES + 1))).includes('max-lines'), file);
    assert.ok(!(await refusals(file, lines(MAX_LINES))).includes('max-lines'), file);
  }
});

test('no source file has a limit of its own, but for those still being split', async () => {
  const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', 'app', 'components', 'lib', 'scripts', 'tests'], { encoding: 'utf8' }).trim().split('\n').filter(file => /\.(ts|tsx|mjs)$/.test(file));
  assert.ok(files.length > 150);
  for (const file of SPLITTING) {
    assert.ok(lineCount(readFileSync(file, 'utf8')) > MAX_LINES, file + ' is under the limit now. Take it out of SPLITTING in scripts/lib/limits.mjs');
  }
  for (const file of files.filter(file => !SPLITTING.includes(file))) {
    const [severity, { max } = {}] = (await eslint.calculateConfigForFile(file)).rules['max-lines'] ?? [];
    assert.deepEqual([severity, max], [2, MAX_LINES], file + ' is let off in eslint.config.mjs. Split it instead');
  }
});

test('a page cannot import another page, and what they share cannot import a page', async () => {
  const bring = target => "import * as x from '" + target + "';\nexport const y = x;\n";
  for (const [file, target] of [
    ['lib/street/x.ts', '@/lib/level/world'], ['lib/street/model/x.ts', '@/lib/tv/script'], ['lib/level/x.ts', '@/lib/street/street'],
    ['lib/level/draw/x.ts', '../../street/street'], ['lib/tv/x.ts', '@/lib/level/art'], ['lib/data/x.ts', '@/lib/street/street'], ['lib/shared/x.ts', '@/lib/tv/script'],
    ['lib/street/x.ts', '@/lib/level/world/bus'], ['lib/street/x.ts', 'react'], ['lib/level/draw/x.ts', '@/components/level-game'],
  ]) assert.ok((await refusals(file, bring(target))).includes('no-restricted-imports'), file + ' importing ' + target);
  for (const [file, target] of [
    ['lib/street/x.ts', '@/lib/shared/pixel'], ['lib/level/world/x.ts', '@/lib/data/transit'], ['lib/street/model/x.ts', '@/lib/street/render'], ['lib/tv/x.ts', './script'], ['lib/data/x.ts', '@/lib/shared/light'],
  ]) assert.deepEqual(await refusals(file, bring(target)), [], file + ' importing ' + target);
});

test('a comment that turns a limit off is found, and one about another rule is not', () => {
  for (const comment of [
    '/* eslint-disable max-lines */', '/* eslint-disable */', '// eslint-disable-next-line no-restricted-imports', '/* eslint-disable max-lines -- generated */',
    '/* eslint-disable react-hooks/exhaustive-deps, max-lines */', '/* eslint max-lines: off */', '/* eslint max-lines: ["error", 9000] */', 'x(); // eslint-disable-line',
  ]) assert.ok(limitDisabled('const a = 1;\n' + comment + '\n'), comment);
  for (const comment of ['// eslint-disable-next-line react-hooks/exhaustive-deps', '/* eslint-disable react-hooks/exhaustive-deps -- once */', '// max-lines is 700', '']) {
    assert.equal(limitDisabled('const a = 1;\n' + comment + '\n'), null, comment);
  }
  assert.equal(lineCount('a\nb\n'), 2);
  assert.equal(lineCount('a\nb'), 2);
});

test('modules that load each other in a ring are found, however far round, and types do not count', () => {
  const files = {
    'lib/a': "import { b } from './b';", 'lib/b': "import { c } from '@/lib/c';\nimport { d } from './d';",
    'lib/c': "export { a } from './a';", 'lib/d': "import type { a } from './a';\nimport { type b, type c } from './b';", 'lib/e': "import { a } from './a';\nimport react from 'react';",
  };
  const graph = types => new Map(Object.entries(files).map(([file, source]) => [file, importsOf(file + '.ts', source, { types })]));
  assert.deepEqual(cycles(graph(false)), [['lib/a', 'lib/b', 'lib/c']]);
  assert.deepEqual(cycles(graph(true)), [['lib/a', 'lib/b', 'lib/c', 'lib/d']]);
  assert.deepEqual(importsOf('lib/a.ts', "import {\n  one,\n  type Two,\n} from './b';"), ['lib/b']);
  assert.deepEqual(cycles(new Map([['x', ['y']], ['y', []]])), []);
});
