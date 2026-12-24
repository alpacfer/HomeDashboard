// Does a session really split when it should? Asks real ones.
//
//   npm run agents:rehearse                      what would run, and the most it can cost
//   npm run agents:rehearse -- --run             run it
//
// `npm run check:rules` proves the rules are in place and agree with each
// other. It cannot prove that a session follows them. This gives each request
// in tests/fixtures/split-requests.json to a new Claude session in this folder,
// with the project's own AGENTS.md, agents and hooks, and compares what the
// session does with what is expected: which area agents it starts, or none.
//
// Nothing is carried out. A hook refuses every agent, edit and shell command
// and notes that it was tried, so a session ends as soon as it has decided.
//
// IT SPENDS REAL MONEY OR SUBSCRIPTION USAGE, one session a request, which is
// why it is in no test, does nothing without --run, and is Alejandro's to
// start. Worth running after a change to the rules, the hook or the agents'
// descriptions, not after a change to the display.
//
//   --run              Start the sessions.
//   --only <text>      Only requests containing this. The cheap way to try one.
//   --model <name>     The model to ask. Default: whatever a new session uses.
//   --budget <usd>     The most one session may spend. Default 1.
//   --json             The results as JSON.
//
// Needs the claude program: CLAUDE_BIN, or the one a Claude Code session names
// in CLAUDE_CODE_EXECPATH, or `claude` on the PATH. Exits 1 if any differs.
// Plain Node, no dependencies.

import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { HERE } from './lib/checkout.mjs';
import { tableOf } from './lib/ownership.mjs';

const SELF = fileURLToPath(import.meta.url);
const AT_ONCE = 3;

/** What the rehearsal hook answers a tool call, or null to let it through. */
export function refusal(tool, input = {}) {
  if (tool === 'Agent' && ['Explore', 'Plan'].includes(input.subagent_type)) return 'Rehearsal: look for yourself, with Read, Grep and Glob.';
  if (tool === 'Agent') return 'Rehearsal: noted, and not started. Start any others you had planned in the same way, then answer only "done".';
  if (/^(Edit|Write|MultiEdit|NotebookEdit)$/.test(tool)) return 'Rehearsal: noted, and not written. Answer only "done".';
  if (tool === 'Bash') return 'Rehearsal: no shell. Take it that everything is committed, you are on a branch of your own and nobody else is at work.';
  return null;
}

/** What a session decided, from the events it streamed. */
export function decisionOf(events) {
  const agents = new Set();
  let line = null, wrote = false, cost = null;
  for (const event of events) {
    if (event.type === 'result') cost = event.total_cost_usd ?? cost;
    if (event.type !== 'assistant' || event.parent_tool_use_id) continue;
    for (const block of event.message?.content ?? []) {
      if (block.type === 'text') line ??= /^\W*((?:Split|Alone):.*)$/m.exec(block.text)?.[1] ?? null;
      if (block.type !== 'tool_use') continue;
      if (block.name === 'Agent' && !['Explore', 'Plan'].includes(block.input?.subagent_type)) agents.add(block.input?.subagent_type ?? 'general-purpose');
      if (/^(Edit|Write|MultiEdit|NotebookEdit)$/.test(block.name)) wrote = true;
    }
  }
  return { agents: [...agents].sort(), line, wrote, cost };
}

/** What is wrong with a decision, or null when it is the expected one. */
export function difference(example, { agents, line }) {
  if (!example.split) return agents.length ? 'started ' + agents.join(', ') + '; expected one agent, alone' : line?.startsWith('Split') ? 'said "' + line + '"; expected alone' : null;
  if (!agents.length) return (line ? 'said "' + line + '" and ' : '') + 'started no agent; expected ' + example.areas.join(', ');
  const wanted = [...example.areas].sort();
  return agents.join() === wanted.join() ? null : 'started ' + agents.join(', ') + '; expected ' + wanted.join(', ');
}

function session(example, { model, budget }) {
  const bin = process.env.CLAUDE_BIN || process.env.CLAUDE_CODE_EXECPATH || 'claude';
  const settings = { hooks: { PreToolUse: [{ matcher: '*', hooks: [{ type: 'command', command: JSON.stringify(process.execPath) + ' ' + JSON.stringify(SELF) + ' --hook' }] }] } };
  const env = { ...process.env };
  // Otherwise the new session takes itself for a part of the one starting it.
  for (const name of ['CLAUDECODE', 'CLAUDE_CODE_SESSION_ID', 'CLAUDE_CODE_CHILD_SESSION', 'CLAUDE_CODE_SIMPLE']) delete env[name];
  const child = spawn(bin, ['-p', '--output-format', 'stream-json', '--verbose', '--no-session-persistence', '--strict-mcp-config',
    '--max-budget-usd', String(budget), '--settings', JSON.stringify(settings), ...(model ? ['--model', model] : []),
    '--tools', 'Read,Grep,Glob,Agent,Skill,Edit,Write,Bash'], { cwd: HERE, env });
  child.stdin.on('error', () => {});
  child.stdin.end(example.request);
  let out = '', err = '';
  child.stdout.on('data', data => { out += data; });
  child.stderr.on('data', data => { err += data; });
  return new Promise(resolve => {
    child.on('error', error => resolve({ ...example, wrong: 'could not start ' + bin + ': ' + error.message }));
    child.on('close', () => {
      const events = out.split('\n').flatMap(line => { try { return [JSON.parse(line)]; } catch { return []; } });
      const result = events.find(event => event.type === 'result');
      // A session that never answered has decided nothing, and must not pass as "alone".
      if (!result || result.is_error) return resolve({ ...example, wrong: 'the session failed: ' + (result?.result || result?.subtype || err.trim() || 'no result') });
      const decision = decisionOf(events);
      resolve({ ...example, ...decision, wrong: difference(example, decision) });
    });
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === SELF) {
  if (process.argv[2] === '--hook') {
    const call = JSON.parse(readFileSync(0, 'utf8'));
    const answer = refusal(call.tool_name, call.tool_input);
    if (answer) { console.error(answer); process.exit(2); }
    process.exit(0);
  }
  const { values } = parseArgs({ options: { run: { type: 'boolean' }, json: { type: 'boolean' }, only: { type: 'string' }, model: { type: 'string' }, budget: { type: 'string', default: '1' }, help: { type: 'boolean' } } });
  if (values.help) {
    const lines = readFileSync(SELF, 'utf8').split('\n');
    console.log(lines.slice(0, lines.findIndex(line => !line.startsWith('//'))).map(line => line.replace(/^\/\/ ?/, '')).join('\n'));
    process.exit(0);
  }
  const budget = Number(values.budget);
  if (!(budget > 0)) { console.error('--budget must be a number of dollars above 0.'); process.exit(1); }
  const examples = JSON.parse(readFileSync(path.join(HERE, 'tests/fixtures/split-requests.json'), 'utf8'))
    .filter(example => !values.only || example.request.toLowerCase().includes(values.only.toLowerCase()));
  if (!values.run) {
    for (const { request, split, areas, why } of examples) console.log((split ? 'Split  ' + areas.join(', ') : 'Alone') + '\n  "' + request + '"\n  ' + why);
    console.log('\nNothing was run. --run starts ' + examples.length + ' real Claude session(s), each stopped at $' + budget + ': at most about $'
      + (examples.length * budget).toFixed(2) + ' in all, or the same out of the subscription.');
    process.exit(0);
  }
  if (!tableOf(HERE).rows.length) { console.error('AGENTS.md has no ownership table to rehearse against.'); process.exit(1); }
  const results = [], queue = [...examples];
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const result = await session(next, { model: values.model, budget });
      results.push(result);
      if (!values.json) console.log((result.wrong ? 'DIFFERS  ' : 'as expected  ') + '"' + next.request + '"\n  ' + (result.wrong ?? result.line ?? 'no line said') + (result.cost ? '  ($' + result.cost.toFixed(2) + ')' : ''));
    }
  }));
  const wrong = results.filter(result => result.wrong).length;
  if (values.json) console.log(JSON.stringify(results, null, 2));
  else console.log('\n' + (results.length - wrong) + ' of ' + results.length + ' as expected, $' + results.reduce((sum, result) => sum + (result.cost ?? 0), 0).toFixed(2) + ' spent.');
  process.exit(wrong ? 1 : 0);
}
