// The small letters, and where a line breaks. Capitals shout, and nobody in the street does. They
// are as big as those of FONT_TEXT, and g, j, p, q and y go two rows below the line.
import { FONT_TEXT, textWidth, type Font } from '@/lib/shared/pixel';
import type { Line, Part } from './words';

const small: Record<string, string> = {
  a: '...../...../.###./....#/.####/#...#/.####', b: '#..../#..../####./#...#/#...#/#...#/####.', c: '..../..../.###/#.../#.../#.../.###',
  d: '....#/....#/.####/#...#/#...#/#...#/.####', e: '...../...../.###./#...#/#####/#..../.###.', f: '..##/.#../###./.#../.#../.#../.#..',
  g: '...../...../.####/#...#/#...#/#...#/.####/....#/.###.', h: '#..../#..../####./#...#/#...#/#...#/#...#', i: '#/./#/#/#/#/#',
  j: '..#/.../..#/..#/..#/..#/..#/..#/##.', k: '#.../#.../#..#/#.#./##../#.#./#..#', l: '#./#./#./#./#./#./.#', m: '...../...../##.#./#.#.#/#.#.#/#.#.#/#.#.#',
  n: '...../...../####./#...#/#...#/#...#/#...#', o: '...../...../.###./#...#/#...#/#...#/.###.', p: '...../...../####./#...#/#...#/#...#/####./#..../#....',
  q: '...../...../.####/#...#/#...#/#...#/.####/....#/....#', r: '..../..../#.##/##../#.../#.../#...', s: '..../..../.###/#.../.##./...#/###.',
  t: '.#../.#../###./.#../.#../.#../..##', u: '...../...../#...#/#...#/#...#/#...#/.####', v: '...../...../#...#/#...#/#...#/.#.#./..#..',
  w: '...../...../#...#/#.#.#/#.#.#/#.#.#/.#.#.', x: '...../...../#...#/.#.#./..#../.#.#./#...#', y: '...../...../#...#/#...#/#...#/#...#/.####/....#/.###.',
  z: '..../..../####/...#/.##./#.../####', æ: '......./......./.##.##./...#..#/.######/#..#.../.##.##.', ø: '...../...../.####/#..##/#.#.#/##..#/####.', å: '..#../...../.###./....#/.####/#...#/.####',
};
const { glyphs } = FONT_TEXT;
// The digits and signs are those of the other font, and what is not in here is not drawn.
export const FONT_SPOKEN: Font = {
  height: 7,
  glyphs: {
    ...Object.fromEntries([...'0123456789.,!?:-\''].map((sign) => [sign, glyphs[sign]])),
    ...Object.fromEntries(Object.entries(small).map(([letter, rows]) => [letter, rows.split('/')])),
    ' ': Array<string>(7).fill('...'),
  },
};
export const knows = (text: string) => [...text].every((letter) => letter in FONT_SPOKEN.glyphs);

// From the top of one row to that of the next, and between two words.
export const ROW = 11, SPACE = 5;
// How wide a row may be, and how many there may be. In pixels of 320 x 180, which are the dots
// the letters are made of.
export const WIDEST = 132, ROWS = 4;

const widthOf = (word: readonly Part[]) => textWidth(FONT_SPOKEN, word.map((part) => part.text).join(''));
export type Placed = { word: readonly Part[]; x: number; row: number };
export type Layout = { words: Placed[]; width: number; rows: number };

// Breaks a line so that its rows are about as long as each other: as narrow as it can be with as
// few rows as it must have. All of it is laid out before the first word comes.
export function layout({ words }: Line): Layout {
  const widths = words.map(widthOf);
  const rowsAt = (most: number) => {
    const rows: number[][] = [];
    let x = Infinity;
    for (const [i, width] of widths.entries()) {
      if (x + width > most) {
        rows.push([]);
        x = 0;
      }
      rows[rows.length - 1].push(i);
      x += width + SPACE;
    }
    return rows;
  };
  const count = rowsAt(WIDEST).length;
  let most = Math.max(...widths);
  while (most < WIDEST && rowsAt(most).length > count) most++;
  const rows = rowsAt(most), long = rows.map((row) => row.reduce((sum, i) => sum + widths[i] + SPACE, -SPACE)), width = Math.max(...long);
  return {
    width, rows: rows.length,
    words: rows.flatMap((row, r) => {
      let x = (width - long[r]) >> 1;
      return row.map((i) => {
        const placed = { word: words[i], x, row: r };
        x += widths[i] + SPACE;
        return placed;
      });
    }),
  };
}
