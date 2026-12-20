// The pixel layer under Home TV: a framebuffer, the few shapes the scenes are
// drawn from, two bitmap fonts and ASCII sprites. Pure, so every scene can be
// drawn and checked in a test without a canvas; components/home-tv.tsx only
// copies the finished buffer onto the screen.
//
// Everything is drawn on whole pixels of a small grid (160 x 90) that the page
// scales up by a whole factor, so nothing here antialiases: a pixel is in a
// shape or it is not, decided at its centre.

export type Rgb = readonly [number, number, number];
export type Frame = { width: number; height: number; data: Uint8ClampedArray };

export function createFrame(width: number, height: number): Frame {
  return { width, height, data: new Uint8ClampedArray(width * height * 4) };
}

export function hexToRgb(hex: string): Rgb {
  const match = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!match) throw new Error('not a #rrggbb colour: ' + hex);
  const value = Number.parseInt(match[1], 16);
  return [value >> 16, (value >> 8) & 255, value & 255];
}

export function setPixel(frame: Frame, x: number, y: number, colour: Rgb) {
  if (x < 0 || y < 0 || x >= frame.width || y >= frame.height) return;
  const at = (y * frame.width + x) * 4;
  frame.data[at] = colour[0];
  frame.data[at + 1] = colour[1];
  frame.data[at + 2] = colour[2];
  frame.data[at + 3] = 255;
}

export function getPixel(frame: Frame, x: number, y: number): Rgb | null {
  if (x < 0 || y < 0 || x >= frame.width || y >= frame.height) return null;
  const at = (y * frame.width + x) * 4;
  return [frame.data[at], frame.data[at + 1], frame.data[at + 2]];
}

// Half-open, like everything here: x0 <= x < x1.
export function fillRect(frame: Frame, x0: number, y0: number, x1: number, y1: number, colour: Rgb) {
  const left = Math.max(0, Math.round(x0)), right = Math.min(frame.width, Math.round(x1));
  const top = Math.max(0, Math.round(y0)), bottom = Math.min(frame.height, Math.round(y1));
  // Already inside the frame: written straight into it, a row at a time.
  const data = frame.data, stride = frame.width * 4, r = colour[0], g = colour[1], b = colour[2];
  for (let y = top; y < bottom; y++) {
    for (let at = y * stride + left * 4, end = y * stride + right * 4; at < end; at += 4) {
      data[at] = r;
      data[at + 1] = g;
      data[at + 2] = b;
      data[at + 3] = 255;
    }
  }
}

// A pixel belongs to the ellipse when its centre does. Centres sit on .5, so an
// ellipse centred on a whole number is symmetric about a pixel edge and one
// centred on .5 about a pixel.
export function fillEllipse(frame: Frame, cx: number, cy: number, rx: number, ry: number, colour: Rgb, clip?: (x: number, y: number) => boolean) {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
      if (dx * dx + dy * dy <= 1 && (!clip || clip(x, y))) setPixel(frame, x, y, colour);
    }
  }
}

export function fillPolygon(frame: Frame, points: ReadonlyArray<readonly [number, number]>, colour: Rgb) {
  const ys = points.map(point => point[1]);
  for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) {
    const cy = y + 0.5;
    const crossings: number[] = [];
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [xi, yi] = points[i], [xj, yj] = points[j];
      if ((yi > cy) !== (yj > cy)) crossings.push(xi + ((cy - yi) / (yj - yi)) * (xj - xi));
    }
    crossings.sort((a, b) => a - b);
    for (let k = 0; k + 1 < crossings.length; k += 2) {
      for (let x = Math.ceil(crossings[k] - 0.5); x + 0.5 < crossings[k + 1]; x++) setPixel(frame, x, y, colour);
    }
  }
}

// Whether a pixel's centre is inside a polygon (even-odd). For shading a
// shape against itself: a coastline's lit edge is the shape, nudged, where it
// is still the shape.
export function insidePolygon(points: ReadonlyArray<readonly [number, number]>, x: number, y: number) {
  const px = x + 0.5, py = y + 0.5;
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i], [xj, yj] = points[j];
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// A one-pixel line, Bresenham's, so a diagonal steps cleanly with no doubled
// pixels: the pointer and the crane are drawn with it.
export function drawLine(frame: Frame, x0: number, y0: number, x1: number, y1: number, colour: Rgb) {
  let x = Math.round(x0), y = Math.round(y0);
  const tx = Math.round(x1), ty = Math.round(y1);
  const dx = Math.abs(tx - x), dy = -Math.abs(ty - y);
  const sx = x < tx ? 1 : -1, sy = y < ty ? 1 : -1;
  let error = dx + dy;
  for (;;) {
    setPixel(frame, x, y, colour);
    if (x === tx && y === ty) return;
    const twice = 2 * error;
    if (twice >= dy) { error += dy; x += sx; }
    if (twice <= dx) { error += dx; y += sy; }
  }
}

// ---------- sprites ----------

// Drawn as ASCII: each character names a colour in the legend, '.' is clear.
// `outline` adds a one-pixel ring of that colour around the drawing, so a
// sprite is authored as its fill alone and every pose gets the same outline.
export type Sprite = { width: number; height: number; originX: number; originY: number; pixels: ReadonlyArray<Rgb | null> };

export function sprite(rows: readonly string[], legend: Readonly<Record<string, Rgb>>, outline?: Rgb, edits: ReadonlyArray<readonly [number, number, string]> = []): Sprite {
  const cells = new Map<string, Rgb>();
  const put = (x: number, y: number, ch: string) => {
    if (ch === '.') { cells.delete(x + ',' + y); return; }
    const colour = legend[ch];
    if (!colour) throw new Error('sprite uses "' + ch + '", which its legend does not name');
    cells.set(x + ',' + y, colour);
  };
  rows.forEach((row, y) => [...row].forEach((ch, x) => put(x, y, ch)));
  for (const [x, y, ch] of edits) put(x, y, ch);
  if (outline) {
    for (const key of [...cells.keys()]) {
      const [x, y] = key.split(',').map(Number);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const near = (x + dx) + ',' + (y + dy);
        if (!cells.has(near)) cells.set(near, outline);
      }
    }
  }
  const xs = [...cells.keys()].map(key => Number(key.split(',')[0]));
  const ys = [...cells.keys()].map(key => Number(key.split(',')[1]));
  const minX = Math.min(...xs), minY = Math.min(...ys);
  const width = Math.max(...xs) - minX + 1, height = Math.max(...ys) - minY + 1;
  const pixels: (Rgb | null)[] = new Array(width * height).fill(null);
  for (const [key, colour] of cells) {
    const [x, y] = key.split(',').map(Number);
    pixels[(y - minY) * width + (x - minX)] = colour;
  }
  // The origin is where the authored grid's (0, 0) landed, so a pose that
  // grew an arm to the left is still placed by the same corner as the rest.
  return { width, height, originX: -minX, originY: -minY, pixels };
}

// Placed by the authored grid's top-left corner, not the outline's. `scale`
// draws every pixel as a square that many across, for an icon that has to be
// read from as far away as the words beside it.
export function drawSprite(frame: Frame, art: Sprite, x: number, y: number, scale = 1) {
  for (let j = 0; j < art.height; j++) for (let i = 0; i < art.width; i++) {
    const colour = art.pixels[j * art.width + i];
    if (!colour) continue;
    const px = x + (i - art.originX) * scale, py = y + (j - art.originY) * scale;
    if (scale === 1) setPixel(frame, px, py, colour);
    else fillRect(frame, px, py, px + scale, py + scale, colour);
  }
}

// ---------- fonts ----------

export type Font = { height: number; glyphs: Readonly<Record<string, readonly string[]>> };

// 3 x 5, uppercase: the voice of the whole display. Wider glyphs where three
// columns cannot carry the letter (M, N, W, Æ, Ø). Kept for the numbers in
// tight cells, where digits read well at this size; words use FONT_TEXT. S, 5, 8, B, 0 and O are each
// drawn differently on purpose: the ticker's 150S read as 1505 when S and 5
// were the same glyph.
export const FONT_SMALL: Font = { height: 5, glyphs: {
  A: ['###', '#.#', '###', '#.#', '#.#'], B: ['##.', '#.#', '###', '#.#', '##.'], C: ['###', '#..', '#..', '#..', '###'],
  D: ['##.', '#.#', '#.#', '#.#', '##.'], E: ['###', '#..', '##.', '#..', '###'], F: ['###', '#..', '##.', '#..', '#..'],
  G: ['###', '#..', '#.#', '#.#', '###'], H: ['#.#', '#.#', '###', '#.#', '#.#'], I: ['###', '.#.', '.#.', '.#.', '###'],
  J: ['..#', '..#', '..#', '#.#', '###'], K: ['#.#', '#.#', '##.', '#.#', '#.#'], L: ['#..', '#..', '#..', '#..', '###'],
  M: ['#...#', '##.##', '#.#.#', '#...#', '#...#'], N: ['#..#', '##.#', '#.##', '#..#', '#..#'], O: ['###', '#.#', '#.#', '#.#', '###'],
  P: ['###', '#.#', '###', '#..', '#..'], Q: ['###', '#.#', '#.#', '##.', '.##'], R: ['##.', '#.#', '##.', '#.#', '#.#'],
  S: ['.##', '#..', '.#.', '..#', '##.'], T: ['###', '.#.', '.#.', '.#.', '.#.'], U: ['#.#', '#.#', '#.#', '#.#', '###'],
  V: ['#.#', '#.#', '#.#', '#.#', '.#.'], W: ['#...#', '#...#', '#.#.#', '##.##', '#...#'], X: ['#.#', '#.#', '.#.', '#.#', '#.#'],
  Y: ['#.#', '#.#', '###', '.#.', '.#.'], Z: ['###', '..#', '.#.', '#..', '###'],
  Æ: ['.###', '#.#.', '####', '#.#.', '#.##'], Ø: ['.###', '#.##', '#..#', '##.#', '###.'], Å: ['.#.', '...', '###', '#.#', '###'],
  0: ['.#.', '#.#', '#.#', '#.#', '.#.'], 1: ['##.', '.#.', '.#.', '.#.', '###'], 2: ['###', '..#', '###', '#..', '###'],
  3: ['###', '..#', '.##', '..#', '###'], 4: ['#.#', '#.#', '###', '..#', '..#'], 5: ['###', '#..', '###', '..#', '###'],
  6: ['###', '#..', '###', '#.#', '###'], 7: ['###', '..#', '..#', '..#', '..#'], 8: ['###', '#.#', '.#.', '#.#', '###'],
  9: ['###', '#.#', '###', '..#', '###'],
  '.': ['.', '.', '.', '.', '#'], ',': ['.', '.', '.', '#', '#'], '!': ['#', '#', '#', '.', '#'], '?': ['###', '..#', '.##', '...', '.#.'],
  ':': ['.', '#', '.', '#', '.'], '-': ['..', '..', '##', '..', '..'], "'": ['#', '#', '.', '.', '.'], '/': ['..#', '..#', '.#.', '#..', '#..'],
  '°': ['##', '##', '..', '..', '..'], '*': ['..', '##', '##', '..', '..'], '+': ['...', '.#.', '###', '.#.', '...'],
  ' ': ['..', '..', '..', '..', '..'],
} };

// 5 x 7, upper case: everything that is read rather than glanced at — what
// Ramona says, the ticker, the titles, the clock. At eight screen pixels to a
// grid pixel a capital is 56 px tall, which reads from the sofa where the 3 x 5
// did not. Narrow glyphs (I, 1, punctuation) are narrow, so lines set tight.
export const FONT_TEXT: Font = { height: 7, glyphs: {
  '©': ['..###..', '.#...#.', '#.###.#', '#.#...#', '#.###.#', '.#...#.', '..###..'],
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'], B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'], D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'], F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.####'], H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['###', '.#.', '.#.', '.#.', '.#.', '.#.', '###'], J: ['..###', '...#.', '...#.', '...#.', '...#.', '#..#.', '.##..'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'], L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'], N: ['#...#', '#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'], P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'], R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'], T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'], V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '#.#.#', '.#.#.'], X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'], Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
  Æ: ['.####', '#.#..', '#.#..', '#####', '#.#..', '#.#..', '#.###'], Ø: ['.###.', '#..##', '#.#.#', '#.#.#', '#.#.#', '##..#', '.###.'],
  Å: ['..#..', '.#.#.', '..#..', '.###.', '#...#', '#####', '#...#'],
  // A narrow zero with no slash: Ø has the slash, and HILLERØD read as HILLER0D.
  0: ['.##.', '#..#', '#..#', '#..#', '#..#', '#..#', '.##.'], 1: ['.#.', '##.', '.#.', '.#.', '.#.', '.#.', '###'],
  2: ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'], 3: ['#####', '...#.', '..#..', '...#.', '....#', '#...#', '.###.'],
  4: ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'], 5: ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  6: ['..##.', '.#...', '#....', '####.', '#...#', '#...#', '.###.'], 7: ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'],
  8: ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'], 9: ['.###.', '#...#', '#...#', '.####', '....#', '...#.', '.##..'],
  '.': ['.', '.', '.', '.', '.', '.', '#'], ',': ['..', '..', '..', '..', '..', '.#', '#.'], '!': ['#', '#', '#', '#', '#', '.', '#'],
  '?': ['.###.', '#...#', '....#', '...#.', '..#..', '.....', '..#..'], ':': ['.', '.', '#', '.', '.', '#', '.'],
  '-': ['...', '...', '...', '###', '...', '...', '...'], "'": ['#', '#', '.', '.', '.', '.', '.'], '/': ['....#', '....#', '...#.', '..#..', '.#...', '#....', '#....'],
  '°': ['.#.', '#.#', '.#.', '...', '...', '...', '...'], '*': ['..', '..', '##', '##', '..', '..', '..'], '+': ['.....', '..#..', '..#..', '#####', '..#..', '..#..', '.....'],
  ' ': ['..', '..', '..', '..', '..', '..', '..'],
} };

const glyph = (font: Font, ch: string) => font.glyphs[ch] ?? font.glyphs[ch.toUpperCase()] ?? font.glyphs[' '];

export function textWidth(font: Font, text: string, scale = 1) {
  if (!text) return 0;
  return [...text].reduce((width, ch) => width + (glyph(font, ch)[0].length + 1) * scale, 0) - scale;
}

export type TextOptions = { scale?: number; shadow?: Rgb; outline?: { colour: Rgb; radius: number } };

// Returns the width drawn. A shadow is the same text one pixel down and right,
// drawn first: the bitmap equivalent of an outline that costs no extra glyphs.
export function drawText(frame: Frame, font: Font, text: string, x: number, y: number, colour: Rgb, { scale = 1, shadow, outline }: TextOptions = {}) {
  const pass = (ox: number, oy: number, ink: Rgb, pad = 0) => {
    let cx = x + ox;
    for (const ch of text) {
      const rows = glyph(font, ch);
      for (let j = 0; j < rows.length; j++) {
        const row = rows[j];
        for (let i = 0; i < row.length; i++) {
          if (row[i] !== '#') continue;
          const left = cx + i * scale, top = y + oy + j * scale;
          fillRect(frame, left - pad, top - pad, left + scale + pad, top + scale + pad + (pad ? 1 : 0), ink);
        }
      }
      cx += (rows[0].length + 1) * scale;
    }
  };
  // Expand each lit cell once, including the street labels' extra bottom pixel.
  if (outline) pass(0, 0, outline.colour, outline.radius);
  if (shadow) pass(1, 1, shadow);
  pass(0, 0, colour);
  return textWidth(font, text, scale);
}

// Greedy word wrap to a pixel width. A word wider than the line on its own is
// broken rather than allowed to run off the bubble.
export function wrapText(font: Font, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const raw of text.split(/\s+/).filter(Boolean)) {
    let word = raw;
    while (textWidth(font, word) > maxWidth) {
      let cut = word.length - 1;
      while (cut > 1 && textWidth(font, word.slice(0, cut)) > maxWidth) cut -= 1;
      if (line) { lines.push(line); line = ''; }
      lines.push(word.slice(0, cut));
      word = word.slice(cut);
    }
    const next = line ? line + ' ' + word : word;
    if (textWidth(font, next) <= maxWidth) line = next;
    else { lines.push(line); line = word; }
  }
  if (line) lines.push(line);
  return lines;
}
