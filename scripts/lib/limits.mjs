// How big a source file may get, and the ways round that which are not allowed.
// eslint's max-lines enforces the size as a file is written (eslint.config.mjs);
// this is what a comment or a stylesheet could still slip past it.

export const MAX_LINES = 700;
// From here on scripts/check-rules.mjs says so, while there is time to split a
// file by what is in it and not by where the line falls.
export const NEARLY = 600;

// The files that were over the limit when it came in, while they are being
// split. The list only gets shorter: tests/limits.test.mjs fails on one that is
// under the limit by now, so none can stay here once it is done.
export const SPLITTING = [
  'lib/level/art.ts', 'lib/level/draw.ts', 'lib/level/obstacles.ts', 'lib/level/world.ts',
  'lib/street/model.ts', 'lib/street/physics.ts', 'lib/street/render.ts',
];

const RULES = ['max-lines', 'no-restricted-imports'];

// The comment in this source that turns off a limit, or null. A comment that
// names no rule turns off all of them.
export function limitDisabled(source) {
  for (const [comment, body] of source.matchAll(/(?:\/\*|\/\/)\s*eslint-disable(?:-next-line|-line)?\b([^\n*]*)/g)) {
    const rules = body.split('--')[0].split(',').map(rule => rule.trim()).filter(Boolean);
    if (!rules.length || rules.some(rule => RULES.includes(rule))) return comment.trim();
  }
  return source.match(/\/\*\s*eslint\s[^*]*\b(?:max-lines|no-restricted-imports)\b[^*]*/)?.[0].trim() ?? null;
}

export const lineCount = source => source.split('\n').length - (source.endsWith('\n') ? 1 : 0);
