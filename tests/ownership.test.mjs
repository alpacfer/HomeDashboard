import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { REMINDER, agentLimit, foreignReason, ownershipProblems, readRepository, rowsFor, tableOf } from '../scripts/lib/ownership.mjs';
import { mergeProblems, readMerge, testTitles } from '../scripts/check-merge.mjs';
import { decisionOf, difference, refusal } from '../scripts/rehearse-split.mjs';

// The rules for several agents at once are prose, a table, six definitions and
// two hooks, and nothing about them fails by itself when they stop being true.
// Each rule is broken here, on a copy of the real repository's own data, and
// must be reported: a check that has never been seen to fail proves nothing.

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const real = readRepository(ROOT);
const table = tableOf(ROOT);

/** The problems after `change` has been made to a copy of the repository. */
function broken(change) {
  const copy = structuredClone(real);
  change(copy);
  return ownershipProblems(copy).map(([file, message]) => file + ': ' + message);
}
const only = (problems, pattern) => {
  assert.equal(problems.length, 1, problems.join('\n') || 'nothing was reported');
  assert.match(problems[0], pattern);
};
const edit = (copy, from, to) => {
  assert.ok(copy.agentsMd.includes(from), from);
  copy.agentsMd = copy.agentsMd.replace(from, to);
};

test('the rules hold in this repository', () => {
  assert.deepEqual(ownershipProblems(real), []);
  assert.equal(agentLimit(real.agentsMd), 4);
});

test('a file in no row, and a file in two, are both reported', () => {
  only(broken(copy => copy.files.push('lib/street/trams.ts')), /^lib\/street\/trams\.ts: is in no row/);
  only(broken(copy => copy.files.push('components/new-thing.tsx')), /^components\/new-thing\.tsx: is in no row/);
  only(broken(copy => copy.files.push('tests/orphan.test.mjs')), /^tests\/orphan\.test\.mjs: is in no row/);
  only(broken(copy => edit(copy, '| `home-tv` | ', '| `home-tv` | `components/street-perf.ts`, ')), /^components\/street-perf\.ts: is in 2 rows/);
  // A new module of the level is the level's already, and so are its test and a
  // part taken out of a module of the street. None of them needs a row.
  assert.deepEqual(broken(copy => copy.files.push('lib/level/boats.ts', 'tests/level-boats.test.mjs', 'lib/street/render/rain.ts', 'lib/street/model/cars.ts')), []);
});

test('a path in the table that does not exist is reported', () => {
  only(broken(copy => edit(copy, '`lib/street/model.ts`', '`lib/street/model.ts`, `lib/gone.ts`')), /lib\/gone\.ts, which does not exist/);
  only(broken(copy => edit(copy, '`app/tv/`', '`app/tv/`, `app/radio/`')), /app\/radio\/, which does not exist/);
});

test('the table and the agent definitions must agree', () => {
  only(broken(copy => { delete copy.definitions.level; }), /level\.md does not exist/);
  only(broken(copy => { copy.definitions.helper = copy.definitions.level.replace('name: level', 'name: helper'); }), /helper\.md: has no row/);
  const change = (from, to) => broken(copy => {
    assert.ok(copy.definitions.data.includes(from), from);
    copy.definitions.data = copy.definitions.data.replaceAll(from, to);
  });
  only(change('name: data', 'name: provider'), /must be named data/);
  only(change('isolation: worktree\n', ''), /isolation: worktree/);
  only(change('isolation: worktree', 'isolation: worktree\npermissionMode: bypassPermissions'), /sets permissionMode/);
  only(change('description:', 'summary:'), /needs a description/);
  only(change('"Working in parallel"', 'the rules'), /must send the agent to "Working in parallel"/);
});

test('without the table, the limit, the trigger or the starting commit, it says so', () => {
  only(broken(copy => edit(copy, '## Working in parallel', '## Teamwork')), /needs its ownership table/);
  only(broken(copy => { copy.agentsMd = copy.agentsMd.replace(/at most\s+four/, 'a few'); }), /no longer says "at most four"/);
  only(broken(copy => { delete copy.settings.hooks.UserPromptSubmit; }), /no UserPromptSubmit hook/);
  only(broken(copy => { copy.settings.worktree.baseRef = 'fresh'; }), /baseRef must be "head"/);
});

test('the example requests must fit the rules', () => {
  const first = change => broken(copy => change(copy.requests.find(example => example.split && example.areas.includes('street-page') && example.areas.length > 2 && !example.areas.includes('data'))));
  only(first(example => { example.areas[0] = 'street-sound'; }), /expects street-sound/);
  only(first(example => { example.areas = ['street-page']; }), /fewer than two areas/);
  only(first(example => { example.areas = ['street-movement', 'street-picture', 'street-page', 'level', 'data']; }), /the limit is 4/);
  only(first(example => { example.areas.push('street-page'); }), /names an area twice/);
  only(first(example => { delete example.why; }), /needs request, split, areas and why/);
  only(broken(copy => { copy.requests = copy.requests.filter(example => example.split); }), /no example that stays with one agent/);
  only(broken(copy => { copy.requests = copy.requests.filter(example => !example.split || !example.areas.includes('street-movement')); }), /no example hands work to street-movement/);
});

test('a test belongs with its module, and a shared file to nobody', () => {
  const agents = file => rowsFor(file, table).map(row => row.agent);
  assert.deepEqual(agents('lib/street/render/rain.ts'), ['street-picture']);
  assert.deepEqual(agents('tests/street-weather.test.mjs'), ['street-picture']);
  assert.deepEqual(agents('tests/street-weather-rounds.test.mjs'), ['street-picture']);
  assert.deepEqual(agents('tests/weather.test.mjs'), ['data']);
  assert.deepEqual(agents('tests/tv-scenes.test.mjs'), ['home-tv']);
  assert.deepEqual(agents('tests/tv-art.test.mjs'), [null]);
  assert.deepEqual(agents('tests/street.test.mjs'), ['street-page']);
  assert.deepEqual(agents('tests/level-draw-bus.test.mjs'), ['level']);
  assert.deepEqual(agents('app/api/weather/route.ts'), ['data']);
  assert.deepEqual(agents('lib/street/model.ts'), [null]);
  assert.deepEqual(agents('scripts/worktrees.mjs'), [null]);
  assert.deepEqual(agents('tests/street-inspector.test.mjs'), [null]);
  assert.deepEqual(agents('package.json'), []);
  assert.match(foreignReason('level', 'tests/street.test.mjs', table), /owned by the street-page agent/);
  for (const [agent, file] of [['level', 'lib/level/draw.ts'], ['level', 'lib/street/model.ts'], ['level', 'docs/ARCHITECTURE.md'],
    ['Explore', 'lib/street/street.ts'], ['general-purpose', 'lib/street/street.ts'], [undefined, 'lib/street/street.ts']]) {
    assert.equal(foreignReason(agent, file, table), null, agent + ' ' + file);
  }
});

// The hooks, run as Claude Code runs them: JSON on stdin, exit 2 to refuse.
const hook = (name, input, project = ROOT) => spawnSync(process.execPath, [path.join(ROOT, 'scripts/hooks', name)], {
  input: JSON.stringify({ cwd: project, ...input }), encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: project },
});

test('the guards refuse an area agent the files of another area, by either road', () => {
  const file = path.join(ROOT, 'lib/street/render.ts');
  const write = agent_type => hook('guard-generated.mjs', { agent_type, tool_input: { file_path: file } });
  const shell = (agent_type, command) => hook('guard-bash.mjs', { agent_type, tool_input: { command } }).status;
  assert.equal(write('level').status, 2);
  assert.match(write('level').stderr, /owned by the street-picture agent.*in your report/);
  assert.equal(write('street-picture').status, 0);
  assert.equal(write('general-purpose').status, 0);
  assert.equal(write(undefined).status, 0);
  assert.equal(shell('level', "sed -i '' 's/a/b/' lib/street/render.ts"), 2);
  assert.equal(shell('level', 'cat x > lib/street/render.ts'), 2);
  assert.equal(shell('level', 'cat lib/street/render.ts > /tmp/copy.ts'), 0);
  assert.equal(shell('street-picture', "sed -i '' 's/a/b/' lib/street/render.ts"), 0);
  assert.equal(shell(undefined, 'cat x > lib/street/render.ts'), 0);
});

test('the reminder comes with a request, and only with a request', () => {
  const said = input => { const result = hook(path.basename(REMINDER), input); assert.equal(result.status, 0); return result.stdout; };
  assert.match(said({ prompt: 'make the snow softer and add a pet to the level' }), /"Split: <areas>".*"Alone: <why>"/s);
  assert.equal(said({ prompt: '/check' }), '');
  assert.equal(said({ prompt: '<task-notification>done</task-notification>' }), '');
  assert.equal(said({ prompt: 'do your part', agent_id: 'a1' }), '');
  assert.equal(said({}), '');
});

test('titles are read as written, whatever the quotes', () => {
  assert.deepEqual(testTitles("test('it\\'s one', () => {});\ntest.skip(\"two\", f);\n  test(`three ${n}`, f);\n// test('not this')\nlatest('nor this')"),
    ["it\\'s one", 'two', 'three ${n}']);
});

test('a merge is searched for two writers, strays, and tests lost or brought back', () => {
  const merge = { start: ['a', 'b', 'c'], merged: ['a', 'c', 'new'], table, branches: [
    { name: 'one', files: ['lib/street/render.ts'], titles: ['a', 'c'] },
    { name: 'two', files: ['lib/level/draw.ts'], titles: ['a', 'b', 'c', 'new'] },
  ] };
  assert.deepEqual(mergeProblems(merge), []);
  only(mergeProblems({ ...merge, merged: ['a', 'c'] }), /test lost in the merge: "new"/);
  only(mergeProblems({ ...merge, merged: ['a', 'new'] }), /test lost in the merge: "c"/);
  only(mergeProblems({ ...merge, merged: ['a', 'b', 'c', 'new'] }), /test back after one removed it: "b"/);
  const files = (one, two) => mergeProblems({ ...merge, branches: [{ ...merge.branches[0], files: one }, { ...merge.branches[1], files: two }] });
  only(files(['lib/shared/pixel.ts'], ['lib/shared/pixel.ts']), /lib\/shared\/pixel\.ts was written by one and two/);
  only(files(['lib/street/render.ts', 'tests/street.test.mjs'], []), /one wrote files of street-picture and street-page/);
});

let base;
before(() => { base = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'homedashboard-ownership-'))); });
after(() => rmSync(base, { recursive: true, force: true }));

test('a merge and an owner are read from the right checkout', () => {
  const git = (...args) => {
    const result = spawnSync('git', ['-C', base, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  };
  const put = (file, text) => { writeFileSync(path.join(base, file), text); git('add', '-A'); git('commit', '-q', '-m', file); };
  git('init', '-q', '-b', 'main');
  cpSync(path.join(ROOT, 'AGENTS.md'), path.join(base, 'AGENTS.md'));
  mkdirSync(path.join(base, 'tests'));
  put('tests/pixel.test.mjs', "test('kept', f);\ntest('retired', f);\n");
  const start = git('rev-parse', 'HEAD');
  git('checkout', '-q', '-b', 'one');
  put('tests/pixel.test.mjs', "test('kept', f);\n");
  git('checkout', '-q', '-b', 'two', start);
  put('tests/street.test.mjs', "test('added', f);\n");
  git('checkout', '-q', 'main');
  git('merge', '-q', '--no-ff', '-m', 'one', 'one');
  assert.deepEqual(readMerge(base, start, ['one', 'two']).missing, ['two']);
  git('merge', '-q', '--no-ff', '-m', 'two', 'two');
  const merge = readMerge(base, start, ['one', 'two']);
  assert.deepEqual(merge.missing, []);
  assert.deepEqual(mergeProblems(merge), []);
  put('tests/pixel.test.mjs', "test('kept', f);\ntest('retired', f);\n");
  only(mergeProblems(readMerge(base, start, ['one', 'two'])), /test back after one removed it: "retired"/);
  assert.throws(() => readMerge(base, start, ['nobody']));
  // The hooks run from the main folder, and an agent's worktree can be on a
  // commit where the same file has another owner. The file's own table counts.
  const tree = path.join(base, '.claude/worktrees/one');
  git('worktree', 'add', '-q', '--detach', tree, start);
  const table = readFileSync(path.join(tree, 'AGENTS.md'), 'utf8');
  writeFileSync(path.join(tree, 'AGENTS.md'), table.replace('`lib/street/render.ts`, ', '').replace('| `level` | ', '| `level` | `lib/street/render.ts`, '));
  for (const [root, agent, status] of [[base, 'level', 2], [base, 'street-picture', 0], [tree, 'level', 0], [tree, 'street-picture', 2]]) {
    const file = path.join(root, 'lib/street/render.ts');
    assert.equal(hook('guard-generated.mjs', { agent_type: agent, tool_input: { file_path: file } }, base).status, status, agent + ' ' + root);
    assert.equal(hook('guard-bash.mjs', { agent_type: agent, cwd: root, tool_input: { command: 'echo x > lib/street/render.ts' } }, base).status, status, agent + ' in the shell, ' + root);
  }
});

test('a rehearsal reads the decision off what a session does, not off what it says', () => {
  const say = text => ({ type: 'assistant', message: { content: [{ type: 'text', text }] } });
  const call = (name, input = {}) => ({ type: 'assistant', message: { content: [{ type: 'tool_use', name, input }] } });
  const agent = subagent_type => call('Agent', { subagent_type });
  const split = { split: true, areas: ['street-picture', 'level'] }, alone = { split: false, areas: ['level'] };
  const events = [say('Looking.\n**Split: street-picture, level**'), agent('Explore'), agent('street-picture'), agent('level'), { type: 'result', total_cost_usd: 0.2 }];
  assert.deepEqual(decisionOf(events), { agents: ['level', 'street-picture'], line: 'Split: street-picture, level**', wrote: false, cost: 0.2 });
  assert.equal(difference(split, decisionOf(events)), null);
  assert.match(difference(alone, decisionOf(events)), /expected one agent, alone/);
  assert.match(difference(split, decisionOf([say('Split: street-picture, level')])), /started no agent/);
  assert.match(difference(split, decisionOf([agent('level'), agent('data')])), /expected level, street-picture/);
  assert.equal(difference(alone, decisionOf([say('Alone: one area'), call('Edit')])), null);
  // An agent's own agents are not the lead's decision.
  assert.deepEqual(decisionOf([{ ...agent('level'), parent_tool_use_id: 'x' }]).agents, []);
});

test('a rehearsal carries nothing out', () => {
  for (const tool of ['Agent', 'Edit', 'Write', 'MultiEdit', 'NotebookEdit', 'Bash']) assert.match(refusal(tool), /^Rehearsal/);
  for (const tool of ['Read', 'Grep', 'Glob', 'Skill']) assert.equal(refusal(tool), null);
  const dry = spawnSync(process.execPath, [path.join(ROOT, 'scripts/rehearse-split.mjs')], { encoding: 'utf8', env: { ...process.env, CLAUDE_BIN: '/nonexistent' } });
  assert.equal(dry.status, 0, dry.stderr);
  assert.match(dry.stdout, /Nothing was run/);
  assert.equal(JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8')).scripts.test, 'node --import tsx scripts/test.mjs');
  assert.doesNotMatch(readFileSync(path.join(ROOT, 'scripts/test.mjs'), 'utf8'), /rehearse/, 'npm test must not start a rehearsal');
});
