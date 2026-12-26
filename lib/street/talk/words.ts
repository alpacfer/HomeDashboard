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
const WORD = 0.12, LETTER = 0.021, COMMA = 0.18, STOP = 0.45, DOTS = 0.8;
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
// sofa. An answer comes a little sooner, or it is no answer, but nobody is cut short by one.
export function lasts(line: Line, answered = false) {
  const said = line.words.reduce((sum, word) => sum + timeOf(word), 0);
  return said + (answered ? 1.3 + 0.034 * line.length : 2 + 0.045 * line.length);
}
