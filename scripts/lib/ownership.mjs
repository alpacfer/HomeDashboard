// Who may write which file when several agents work at once.
//
// The table under "Working in parallel" in AGENTS.md is the only list. Every
// agent reads it, so it stays there, and everything else is read from it: the
// guard hooks refuse an area agent another area's file, `npm run agents:merged`
// sorts a branch's files by area, and `npm run check:rules` fails when the table
// no longer describes the repository. A second copy anywhere would drift, as the
// first one had: it said "these split cleanly" with 23 files in no row and one
// in two.
//
// Reads files only and starts no process, so a hook can afford to call it.
// Plain Node, no dependencies.

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

export const SECTION = 'Working in parallel';
export const REMINDER = 'scripts/hooks/split-reminder.mjs';
/** The folders where every file has an owner or is listed as shared. */
export const OWNED_FOLDERS = ['app', 'components', 'lib', 'tests'];

const section = agentsMd => new RegExp('^## ' + SECTION + '$([\\s\\S]*?)(?=^## |(?![\\s\\S]))', 'm').exec(agentsMd)?.[1] ?? '';

/** The table's rows: { area, agent, files }, with agent null for the shared row. */
export function parseAreas(agentsMd) {
  const rows = [];
  for (const line of section(agentsMd).split('\n')) {
    const cells = /^\s*\|(.*)\|\s*$/.exec(line)?.[1].split('|').map(cell => cell.trim());
    if (cells?.length !== 3 || cells[0] === 'Area' || /^:?-+:?$/.test(cells[0])) continue;
    rows.push({
      area: cells[0], agent: /^`([\w-]+)`$/.exec(cells[1])?.[1] ?? null,
      files: [...cells[2].matchAll(/`([^`]+)`/g)].map(match => match[1]),
    });
  }
  return rows;
}

/** How many agents the rules allow at once, read from "at most four". */
export function agentLimit(agentsMd) {
  const word = /\bat\s+most\s+(two|three|four|five|six)\b/.exec(section(agentsMd))?.[1];
  return word ? { two: 2, three: 3, four: 4, five: 5, six: 6 }[word] : null;
}

// `app/api/` is everything under it. A module is also its parts, which live in
// a folder of the same name beside it (AGENTS.md, "Files stay small").
const covers = (entry, file) => file === entry || file.startsWith(entry.endsWith('/') ? entry : entry.replace(/\.tsx?$/, '/'));

// The module a test is named after: `weather` is in lib/data/ or lib/shared/, or
// it is a tool in scripts/. `street-weather` is lib/street/weather.ts and
// `street` is the page's own lib/street/street.ts. More words may follow, to say
// which part: `street-weather-rounds` is the weather's too. A name with a page in
// front needs no module, so `level-bag` belongs to the level all the same.
function testedModule(name, exists) {
  const plain = ['lib/shared/' + name + '.ts', 'lib/data/' + name + '.ts', 'scripts/lib/' + name + '.mjs', 'scripts/hooks/' + name + '.mjs'].find(exists);
  if (plain) return plain;
  const [, page, rest] = /^(street|level|tv)(?:-(.+))?$/.exec(name) ?? [];
  if (!page) return null;
  const words = (rest ?? page).split('-'), at = count => 'lib/' + page + '/' + words.slice(0, count).join('-') + '.ts';
  const known = words.map((_, i) => at(words.length - i)).find(exists);
  return known ?? at(words.length);
}

/**
 * The rows that own a file: one when all is well. `table` is { rows, exists },
 * where exists says whether a path is in the same checkout. A test belongs with
 * the module it is named after unless the table names the test itself.
 */
export function rowsFor(file, { rows, exists }) {
  const holding = path => rows.filter(row => row.files.some(entry => covers(entry, path)));
  const named = holding(file);
  const test = /^tests\/([\w.-]+)\.test\.mjs$/.exec(file)?.[1];
  const tested = test && !named.length ? testedModule(test, exists) : null;
  return tested ? holding(tested) : named;
}

/**
 * Why `agent` may not write `file`, or null. Only an area agent is held to its
 * row, and only against another area's file: a shared one is the brief's to
 * give, which no hook can read, and `npm run agents:merged` catches two writers.
 */
export function foreignReason(agent, file, table) {
  const own = agent && table.rows.find(row => row.agent === agent);
  const owner = own && rowsFor(file, table).find(row => row.agent && row !== own);
  return owner ? 'owned by the ' + owner.agent + ' agent (' + owner.area + '), and you are ' + agent
    + '. Leave it as it is and put the change it needs, as a patch if you can, in your report.' : null;
}

/** The table of a checkout, or no rows when it cannot be read: a hook fails open, check:rules does not. */
export function tableOf(root) {
  let rows = [];
  try { rows = parseAreas(readFileSync(path.join(root, 'AGENTS.md'), 'utf8')); } catch { /* no rows */ }
  return { rows, exists: file => existsSync(path.join(root, file)) };
}

/** Everything the rules are checked against, as plain data a test can break. */
export function readRepository(root) {
  const text = file => readFileSync(path.join(root, file), 'utf8');
  const walk = dir => readdirSync(path.join(root, dir), { withFileTypes: true })
    .flatMap(entry => entry.isDirectory() ? walk(dir + '/' + entry.name) : dir + '/' + entry.name);
  const folder = path.join(root, '.claude/agents');
  return {
    agentsMd: text('AGENTS.md'),
    files: ['app', 'components', 'docs', 'lib', 'scripts', 'tests'].flatMap(walk).filter(file => !path.basename(file).startsWith('.')),
    definitions: Object.fromEntries((existsSync(folder) ? readdirSync(folder) : []).filter(name => name.endsWith('.md'))
      .map(name => [name.slice(0, -3), text('.claude/agents/' + name)])),
    settings: JSON.parse(text('.claude/settings.json')),
    requests: JSON.parse(text('tests/fixtures/split-requests.json')),
  };
}

/** What is wrong with the rules, as [file, message] pairs. Empty when they hold. */
export function ownershipProblems({ agentsMd, files, definitions, settings, requests }) {
  const problems = [];
  const fail = (file, message) => problems.push([file, message]);
  const areas = parseAreas(agentsMd);
  const table = { rows: areas, exists: file => files.includes(file) };
  const owners = areas.filter(row => row.agent);
  const limit = agentLimit(agentsMd);
  if (owners.length < 2 || areas.length !== owners.length + 1) {
    fail('AGENTS.md', '"' + SECTION + '" needs its ownership table: Area, Agent and Files, one row an area and one row with no agent for the shared files.');
    return problems;
  }
  if (!limit) fail('AGENTS.md', '"' + SECTION + '" no longer says "at most four" agents, or another number in words.');

  // The table and the files.
  for (const row of areas) for (const entry of row.files) {
    if (!files.some(file => entry.endsWith('/') ? file.startsWith(entry) : file === entry)) fail('AGENTS.md', 'the ownership table gives ' + row.area + ' ' + entry + ', which does not exist.');
  }
  for (const file of files) {
    const rows = rowsFor(file, table);
    if (rows.length > 1) fail(file, 'is in ' + rows.length + ' rows of the ownership table in AGENTS.md (' + rows.map(row => row.area).join(', ') + '). Two agents would both think it is theirs.');
    if (!rows.length && OWNED_FOLDERS.includes(file.split('/')[0])) {
      fail(file, 'is in no row of the ownership table in AGENTS.md. Add it to the area that changes it, or to the shared row.'
        + (file.startsWith('tests/') ? ' A test named after its module needs no entry.' : ''));
    }
  }

  // The table and the agents.
  for (const row of owners) if (!definitions[row.agent]) {
    fail('AGENTS.md', 'names the agent ' + row.agent + ' for ' + row.area + ', and .claude/agents/' + row.agent + '.md does not exist.');
  }
  for (const [name, text] of Object.entries(definitions)) {
    const file = '.claude/agents/' + name + '.md';
    const [, front = '', body = ''] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text) ?? [];
    const field = key => new RegExp('^' + key + ':\\s*(.+?)\\s*$', 'm').exec(front)?.[1];
    if (!owners.some(row => row.agent === name)) fail(file, 'has no row in the ownership table in AGENTS.md, so it owns nothing and nothing stops it.');
    if (field('name') !== name) fail(file, 'must be named ' + name + ' in its front matter: the guard hooks know an agent by that name.');
    if (!field('description')) fail(file, 'needs a description. It is all a session sees when it decides whom to ask.');
    if (field('isolation') !== 'worktree') fail(file, 'must say "isolation: worktree". Without it several agents write in one folder.');
    for (const key of ['permissionMode', 'hooks', 'omitClaudeMd']) {
      if (new RegExp('^' + key + ':', 'm').test(front)) fail(file, 'sets ' + key + '. An area agent works under the project\'s own permissions, hooks and rules.');
    }
    if (!body.includes('"' + SECTION + '"') || !body.includes('AGENTS.md')) {
      fail(file, 'must send the agent to "' + SECTION + '" in the AGENTS.md of its own worktree. The copy it is given is the lead\'s and can be older.');
    }
  }

  // The trigger.
  const wired = (settings.hooks?.UserPromptSubmit ?? []).some(entry => (entry.hooks ?? []).some(hook => hook.command?.includes(REMINDER)));
  if (!wired) fail('.claude/settings.json', 'no UserPromptSubmit hook runs ' + REMINDER + ', so nothing asks a session to decide whether to split.');
  if (settings.worktree?.baseRef !== 'head') fail('.claude/settings.json', 'worktree.baseRef must be "head", or an agent starts from the remote\'s main and not from the lead\'s commit.');

  // The example requests.
  const examples = 'tests/fixtures/split-requests.json';
  for (const { request, split, areas: wanted, why } of requests) {
    const say = message => fail(examples, JSON.stringify(request) + ' ' + message);
    if (!request || !why || typeof split !== 'boolean' || !Array.isArray(wanted)) { say('needs request, split, areas and why.'); continue; }
    for (const name of wanted) if (!owners.some(row => row.agent === name)) say('expects ' + name + ', which the ownership table does not have.');
    if (new Set(wanted).size !== wanted.length) say('names an area twice.');
    if (split && wanted.length < 2) say('is a split with fewer than two areas.');
    if (split && limit && wanted.length > limit) say('is a split over ' + wanted.length + ' areas, and the limit is ' + limit + '.');
  }
  for (const decision of [true, false]) if (!requests.some(example => example.split === decision)) fail(examples, 'has no example that ' + (decision ? 'splits' : 'stays with one agent') + '.');
  for (const row of owners) if (!requests.some(example => example.split && example.areas?.includes(row.agent))) {
    fail(examples, 'no example hands work to ' + row.agent + '.');
  }
  return problems;
}
