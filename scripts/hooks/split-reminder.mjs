// Claude Code UserPromptSubmit hook: puts the decision to split in front of the
// session with every request. Wired in .claude/settings.json.
//
// The rule is in AGENTS.md, which every session loads and which is more than
// three hundred lines long; by the tenth request it is a long way up, and the
// Agent tool's own advice is not to start agents unasked. What this prints is
// added to the context beside the request, where the decision is made. It only
// reminds: it never blocks, and it does not guess the answer from the words.
//
// Silent for a slash command, which brings its own procedure, for messages the
// app writes itself (they open with a tag), and inside a subagent.

import { readFileSync } from 'node:fs';

let input = {};
try { input = JSON.parse(readFileSync(0, 'utf8')); } catch { process.exit(0); }
const prompt = String(input.prompt ?? '').trim();
if (!prompt || input.agent_id || /^(\/|<[a-z])/i.test(prompt)) process.exit(0);

console.log('Rule of this repository (AGENTS.md, "Working in parallel"): if this asks for a change, decide before the first edit'
  + ' and say which in one line. "Split: <areas>" when it has parts in two or more areas of the ownership table that can be'
  + ' finished and checked apart: then follow /split now, without asking. "Alone: <why>" when it is one area, one file, a'
  + ' small fix or a rename across several, or parts that need each other. A question or a go-ahead for work already decided needs neither line.');
