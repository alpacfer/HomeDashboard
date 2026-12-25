// A line in words, how fast they come, and how long it stays.

// What stands between two stars has a colour. A word may be part of the one and part of the other.
export type Part = { text: string; hot: boolean };
export type Line = { words: readonly (readonly Part[])[]; length: number };

export function lineOf(text: string): Line {
  let hot = false;
  const words = text.split(' ').map((word) => {
    const parts: Part[] = [];
    for (const [i, piece] of word.split('*').entries()) {
      if (i) hot = !hot;
      if (piece) parts.push({ text: piece, hot });
    }
    return parts;
  });
  return { words, length: text.replaceAll('*', '').length };
}

// One word after the other, at the pace of somebody who is sure of it: a breath at a comma, and
// a longer one at a full stop, where whatever is odd about it can sink in.
const WORD = 0.1, LETTER = 0.018, COMMA = 0.16, STOP = 0.42, DOTS = 0.8;
const timeOf = (word: readonly Part[]) => {
  const text = word.map((part) => part.text).join('');
  return WORD + LETTER * text.length + (text.startsWith('...') ? DOTS : /[.?!:]$/.test(text) ? STOP : text.endsWith(',') ? COMMA : 0);
};
// How many of its words are there after `age` seconds.
export function spoken({ words }: Line, age: number) {
  let count = 0;
  for (let at = 0; count < words.length && at <= age; count++) at += timeOf(words[count]);
  return count;
}
// How long it is on: until all of it is there, and then long enough to be read once more from the
// sofa. An answer comes sooner, or it is no answer.
export function lasts(line: Line, answered = false) {
  const said = line.words.reduce((sum, word) => sum + timeOf(word), 0);
  return said + (answered ? 0.85 + 0.022 * line.length : 1.7 + 0.04 * line.length);
}
