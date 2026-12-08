// The fox changes behind the door, not in the open. The station is drawn
// behind her so the two little hops read as an entrance and an exit.
import { drawLine, drawText, fillEllipse, fillRect, FONT_TEXT, type Frame, type Rgb } from './pixel';
import { PALETTE as P } from './tv-art';

export const WARDROBE_STATIONS = ['phone-booth', 'oak-wardrobe', 'laundromat', 'ufo-closet', 'mimic-chest'] as const;
export type WardrobeStation = typeof WARDROBE_STATIONS[number];
const TRIM = [P.cream, P.yellow, P.petal, P.lime, P.ice, P.amber] as const;

export function drawWardrobeStation(frame: Frame, x: number, y: number, station: WardrobeStation, width: number, trim: number, closed: boolean, flash: boolean) {
  const edge = Math.floor(width / 2), accent = TRIM[trim % TRIM.length];
  const r = (x0: number, y0: number, x1: number, y1: number, colour: Rgb) =>
    fillRect(frame, x + x0, y + y0, x + x1, y + y1, colour);
  const e = (cx: number, cy: number, rx: number, ry: number, colour: Rgb) =>
    fillEllipse(frame, x + cx, y + cy, rx, ry, colour);
  const line = (x0: number, y0: number, x1: number, y1: number, colour: Rgb) =>
    drawLine(frame, x + x0, y + y0, x + x1, y + y1, colour);
  const sign = (word: string, left: number, top: number, colour: Rgb = accent) =>
    drawText(frame, FONT_TEXT, word, x + left, y + top, colour);

  if (station === 'phone-booth') {
    // Red cast-iron box, crown, long panes and a brass handle.
    r(-17, -45, 17, -3, P.ink); r(-15, -44, 15, -4, P.wine);
    r(-14, -43, 13, -5, P.red); r(-13, -50, 13, -44, P.ink);
    r(-10, -48, 10, -44, P.red); r(-7, -50, 7, -47, P.red);
    r(-2, -48, 3, -46, accent); r(-1, -49, 2, -48, accent);
    r(-16, -43, 16, -34, P.ink); r(-14, -42, 14, -35, P.cream);
    sign('TEL', -8, -42, P.wine);
    r(-11, -34, 11, -5, P.ink);
    if (closed) {
      r(-9, -32, 9, -16, P.navy);
      r(-9, -15, 9, -7, P.wine); r(-8, -14, 8, -9, P.red);
      for (const z of [-29, -23, -17]) r(-9, z, 9, z + 1, P.red);
      r(-1, -32, 1, -16, P.wine); r(6, -19, 9, -17, accent);
    } else {
      r(-9, -32, 9, -6, P.night); r(-8, -31, -6, -8, P.plum);
      r(-8, -29, -4, -23, P.slate); r(-8, -28, -6, -26, P.ice);
      r(11, -34, 17, -5, P.wine); r(13, -32, 16, -17, P.azure);
      r(13, -25, 16, -24, P.red); r(12, -16, 16, -7, P.red); r(12, -19, 14, -17, accent);
    }
    r(-edge + 2, -5, edge - 2, 0, P.ink); r(-edge + 4, -4, edge - 4, -2, P.slate);
  } else if (station === 'oak-wardrobe') {
    // A real oak armoire, with a curved cornice, panel doors and little feet.
    r(-edge + 3, -41, edge - 3, -4, P.ink); r(-edge + 5, -40, edge - 5, -5, P.bark);
    r(-edge + 1, -43, edge - 1, -39, P.ink); r(-edge + 3, -44, edge - 3, -41, P.wood);
    r(-12, -46, 12, -43, P.bark); r(-7, -48, 7, -46, P.oak);
    r(-edge + 5, -40, edge - 5, -39, P.oak);
    r(-14, -39, 14, -7, P.ink); r(-12, -37, 12, -8, P.night);
    if (closed) {
      for (const left of [-13, 1]) {
        r(left, -38, left + 12, -7, P.wood); r(left + 1, -36, left + 11, -23, P.bark);
        r(left + 2, -35, left + 9, -24, P.oak);
        r(left + 1, -21, left + 11, -9, P.bark); r(left + 2, -20, left + 9, -11, P.wood);
      }
      r(-4, -22, -2, -20, accent); r(2, -22, 4, -20, accent);
    } else {
      r(-12, -35, 12, -34, P.grey); r(-6, -31, 5, -20, P.blue); r(-5, -30, -3, -21, P.azure);
      r(4, -31, 9, -17, P.violet); r(5, -30, 7, -19, P.lilac);
      r(-edge + 3, -37, -13, -7, P.oak); r(13, -37, edge - 3, -7, P.oak);
      r(-edge + 5, -34, -14, -11, P.wood); r(14, -34, edge - 5, -11, P.wood);
    }
    r(-edge + 4, -7, edge - 4, -4, P.wood);
    r(-edge + 5, -4, -edge + 9, 0, P.bark); r(edge - 9, -4, edge - 5, 0, P.bark);
  } else if (station === 'laundromat') {
    // A washing machine big enough for a fox: a round drum and a coin slot.
    r(-edge + 2, -38, edge - 2, -1, P.ink);
    r(-edge + 4, -37, edge - 4, -3, P.grey);
    r(-edge + 5, -36, edge - 6, -7, P.silver);
    r(-edge + 5, -35, edge - 6, -29, P.ice);
    r(-edge + 7, -34, -4, -30, P.navy); r(-edge + 6, -36, edge - 7, -35, P.white);
    r(-edge + 8, -33, -8, -32, accent); e(10, -32, 2, 2, P.slate); r(9, -33, 11, -32, accent);
    e(0, -17, 15, 13, P.ink); e(0, -17, 13, 11, P.slate); e(0, -17, 11, 9, P.navy);
    if (closed) {
      e(0, -17, 10, 8, P.blue); line(-7, -18, 5, -24, P.sky); line(-6, -15, 7, -22, P.azure);
      e(3, -14, 4, 3, P.pink); e(-3, -17, 3, 2, P.ice);
    } else {
      r(-8, -19, 9, -15, P.night); line(-7, -13, 7, -13, P.azure);
      e(15, -17, 4, 10, P.ink); e(15, -17, 3, 8, P.sky); r(14, -21, 15, -13, P.ice);
    }
    r(-edge + 6, -3, -edge + 10, 0, P.ink); r(edge - 10, -3, edge - 6, 0, P.ink);
  } else if (station === 'ufo-closet') {
    // A landed saucer; the gangway leads into an alien changing capsule.
    e(0, -34, 13, 12, P.ink); e(0, -34, 11, 10, P.azure);
    e(-2, -36, 7, 6, P.sky); e(-5, -39, 3, 2, P.ice); r(0, -36, 2, -34, accent);
    e(0, -26, edge + 2, 10, P.ink); e(0, -27, edge, 8, P.grey);
    e(0, -29, edge - 2, 5, P.silver);
    for (const lamp of [-15, -8, 8, 15]) e(lamp, -26, 2, 1, lamp < 0 ? accent : P.pink);
    r(-12, -24, 12, -5, P.ink); r(-10, -23, 10, -6, closed ? P.violet : P.navy);
    r(-8, -23, -6, -7, closed ? P.lilac : P.blue); r(6, -23, 8, -7, P.plum);
    if (closed) { r(-1, -23, 1, -6, P.plum); r(2, -14, 5, -12, accent); }
    else { r(-3, -13, 3, -11, P.sky); r(-6, -9, 6, -8, P.ice); }
    line(-14, -20, -edge + 3, -2, P.slate); line(14, -20, edge - 3, -2, P.slate);
    r(-edge + 1, -2, -edge + 7, 0, P.ink); r(edge - 7, -2, edge - 1, 0, P.ink);
    r(-12, -6, 12, -4, P.slate); r(-15, -4, 15, -2, P.grey); r(-17, -2, 17, 0, P.silver);
  } else {
    // A treasure chest that changes you instead of eating you.
    const left = -edge + 1, right = edge - 1, lid = closed ? -32 : -47;
    r(left, -19, right, -1, P.ink); r(left + 2, -18, right - 2, -3, P.bark);
    r(left + 3, -17, right - 3, -13, P.wood); r(left + 3, -10, right - 3, -7, P.oak);
    r(left + 4, -5, right - 4, -3, P.wood);
    r(left + 5, -19, left + 8, -2, accent); r(right - 8, -19, right - 5, -2, accent);
    if (!closed) {
      r(left + 2, lid + 11, right - 2, -17, P.ink); r(left + 5, lid + 12, right - 5, -19, P.wine);
      e(0, -22, 9, 4, P.pink); r(-3, -23, 5, -21, P.blush);
      for (const tooth of [-13, -7, 6, 12]) {
        r(tooth, lid + 12, tooth + 3, lid + 16, P.cream);
        r(tooth + 1, -22, tooth + 3, -19, P.cream);
      }
      e(-8, -30, 3, 2, P.ink); e(8, -30, 3, 2, P.ink);
      r(-9, -31, -7, -29, P.ice); r(7, -31, 9, -29, P.ice);
    }
    r(left + 1, lid + 4, right - 1, lid + 14, P.ink);
    r(left + 4, lid + 2, right - 4, lid + 6, P.wood);
    r(left + 3, lid + 6, right - 3, lid + 11, P.oak);
    r(left + 3, lid + 11, right - 3, lid + 13, P.wood);
    r(left + 6, lid + 4, left + 9, lid + 13, accent); r(right - 9, lid + 4, right - 6, lid + 13, accent);
    r(-4, -20, 4, -11, P.ink); r(-3, -19, 3, -13, accent); r(-1, -17, 1, -14, P.bark);
  }

  if (flash) {
    for (const [dx, dy] of [[-edge - 3, -31], [edge + 4, -24], [edge - 1, -47]]) {
      r(dx - 2, dy, dx + 3, dy + 1, accent); r(dx, dy - 2, dx + 1, dy + 3, P.white);
    }
  }
}
