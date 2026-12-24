// The fox changes behind the door, not in the open. The station is drawn
// behind her so the two little hops read as an entrance and an exit.
import { drawLine, drawText, fillEllipse, fillRect, FONT_TEXT, type Frame, type Rgb } from '@/lib/shared/pixel';
import { PALETTE as P } from '@/lib/shared/tv-art';

export const WARDROBE_STATIONS = ['phone-booth', 'oak-wardrobe', 'laundromat', 'ufo-closet', 'mimic-chest'] as const;
export type WardrobeStation = typeof WARDROBE_STATIONS[number];
const TRIM = [P.cream, P.yellow, P.petal, P.lime, P.ice, P.amber] as const;

// Moving leaves pass in front of the fox. Their colours and seams match
// the finished doors, which take over once the opening is covered.
export function drawClosingDoors(frame: Frame, x: number, y: number, station: WardrobeStation, trim: number, closure: number) {
  if (closure <= 0 || closure >= 1) return;
  const accent = TRIM[trim % TRIM.length];
  if (station === 'phone-booth') {
    const edge = x + 10 - Math.round(20 * closure);
    fillRect(frame, edge, y - 33, x + 10, y - 5, P.ink);
    fillRect(frame, edge + 1, y - 32, x + 9, y - 6, P.red);
    for (let top = y - 32; top < y - 16; top += 6) {
      fillRect(frame, edge + 2, top, x + 9, top + 5, P.navy);
      fillRect(frame, edge + 2, top, x + 9, top + 1, P.grey);
    }
    if (edge < x + 7) fillRect(frame, edge + 1, y - 19, edge + 3, y - 17, accent);
  } else if (station === 'oak-wardrobe') {
    const width = Math.round(14 * closure);
    for (const left of [x - 14, x + 14 - width]) {
      fillRect(frame, left, y - 39, left + width, y - 7, P.ink);
      fillRect(frame, left + 1, y - 38, left + width - 1, y - 7, P.wood);
      fillRect(frame, left + 2, y - 35, left + width - 2, y - 24, P.oak);
      fillRect(frame, left + 2, y - 20, left + width - 2, y - 10, P.bark);
      if (width > 5) {
        const handle = left < x ? left + width - 4 : left + 2;
        fillRect(frame, handle, y - 22, handle + 2, y - 20, accent);
      }
    }
  } else if (station === 'ufo-closet') {
    const bottom = y - 23 + Math.round(17 * closure);
    fillRect(frame, x - 10, y - 23, x + 10, bottom, P.violet);
    fillRect(frame, x - 8, y - 23, x - 6, bottom, P.lilac);
    fillRect(frame, x - 10, bottom - 1, x + 10, bottom, P.ice);
  }
}

export function drawWardrobeStation(frame: Frame, x: number, y: number, station: WardrobeStation, width: number, trim: number, closed: boolean, flash: boolean, closure = closed ? 1 : 0) {
  const edge = Math.floor(width / 2), accent = TRIM[trim % TRIM.length];
  const r = (x0: number, y0: number, x1: number, y1: number, colour: Rgb) =>
    fillRect(frame, x + x0, y + y0, x + x1, y + y1, colour);
  const e = (cx: number, cy: number, rx: number, ry: number, colour: Rgb) =>
    fillEllipse(frame, x + cx, y + cy, rx, ry, colour);
  const line = (x0: number, y0: number, x1: number, y1: number, colour: Rgb) =>
    drawLine(frame, x + x0, y + y0, x + x1, y + y1, colour);
  const sign = (word: string, left: number, top: number, colour: Rgb = accent) =>
    drawText(frame, FONT_TEXT, word, x + left, y + top, colour);

  // Shared footing and light direction: the same dark ground contact,
  // warm upper edges and cool recessed faces as the roadside props.
  r(-edge + 1, -1, edge + 4, 0, P.ink);
  if (station === 'phone-booth') {
    // Red cast-iron box, crown, long panes and a brass handle.
    r(-17, -44, 19, -3, P.ink); r(-16, -43, 18, -4, P.wine);
    r(-15, -43, 12, -5, P.red); r(-15, -41, -14, -8, P.blush);
    r(13, -42, 17, -7, P.wine); r(16, -39, 17, -10, P.night);
    r(-13, -51, 14, -44, P.ink); r(-11, -49, 12, -45, P.wine);
    r(-11, -49, 8, -47, P.red); r(-7, -52, 7, -49, P.ink);
    r(-6, -51, 5, -49, P.red); r(-6, -51, 1, -50, P.blush);
    r(-2, -48, 3, -46, accent); r(-1, -49, 2, -48, accent);
    r(-15, -43, 14, -34, P.ink); r(-14, -42, 12, -35, P.cream);
    r(-14, -35, 13, -34, P.orange); r(13, -42, 17, -35, P.wood);
    r(14, -41, 16, -40, accent); sign('TEL', -8, -42, P.wine);
    r(-11, -34, 11, -5, P.ink);
    if (closed) {
      r(-9, -32, 9, -16, P.navy);
      for (const z of [-32, -26, -20]) {
        r(-8, z, -2, z + 2, P.slate); r(1, z, 7, z + 1, P.blue);
        line(-7, z + 3, -4, z, P.grey);
      }
      r(-9, -15, 9, -7, P.wine); r(-8, -14, 7, -9, P.red);
      r(-7, -13, 6, -12, P.blush); r(5, -12, 7, -10, P.wine);
      for (const z of [-29, -23, -17]) r(-9, z, 9, z + 1, P.red);
      r(-1, -32, 1, -16, P.wine); r(6, -19, 9, -17, accent);
    } else {
      r(-9, -32, 9, -6, P.night); r(-8, -31, -6, -8, P.plum);
      r(-8, -29, -4, -23, P.slate); r(-8, -28, -6, -26, P.ice);
      r(-5, -28, -4, -23, P.ink); line(-6, -23, -5, -19, P.grey);
      r(-8, -8, 8, -6, P.slate); r(-7, -8, 3, -7, P.grey);
      r(11, -34, 17, -5, P.wine); r(13, -32, 16, -17, P.azure);
      r(13, -25, 16, -24, P.red); r(12, -16, 16, -7, P.red); r(12, -19, 14, -17, accent);
    }
    r(-edge + 2, -5, edge - 1, 0, P.ink); r(-edge + 3, -4, edge - 2, -2, P.slate);
    r(-edge + 4, -4, 8, -3, P.grey); r(edge - 7, -3, edge - 4, -2, P.night);
  } else if (station === 'oak-wardrobe') {
    // A real oak armoire, with a curved cornice, panel doors and little feet.
    r(-edge + 3, -41, edge - 3, -4, P.ink); r(-edge + 5, -40, edge - 5, -5, P.bark);
    r(-edge + 1, -43, edge - 1, -39, P.ink); r(-edge + 3, -44, edge - 3, -41, P.wood);
    r(-12, -46, 12, -43, P.bark); r(-7, -48, 7, -46, P.oak);
    r(-edge + 5, -40, edge - 5, -39, P.oak);
    r(-edge + 3, -43, 9, -42, P.tan); r(-8, -46, 5, -45, P.oak);
    r(edge - 8, -40, edge - 4, -5, P.bark); r(edge - 5, -38, edge - 4, -8, P.night);
    r(-edge + 4, -38, -edge + 5, -9, P.wood);
    r(-14, -39, 14, -7, P.ink); r(-12, -37, 12, -8, P.night);
    if (closed) {
      for (const left of [-13, 1]) {
        r(left, -38, left + 12, -7, P.wood); r(left + 1, -36, left + 11, -23, P.bark);
        r(left + 2, -35, left + 9, -24, P.oak);
        r(left + 2, -35, left + 8, -34, P.tan); r(left + 8, -34, left + 9, -25, P.wood);
        line(left + 4, -32, left + 5, -28, P.wood); line(left + 6, -30, left + 6, -26, P.tan);
        r(left + 1, -21, left + 11, -9, P.bark); r(left + 2, -20, left + 9, -11, P.wood);
        r(left + 2, -20, left + 8, -19, P.oak); line(left + 4, -17, left + 5, -13, P.bark);
      }
      r(-4, -22, -2, -20, accent); r(2, -22, 4, -20, accent);
    } else {
      r(-12, -35, 12, -34, P.grey); r(-6, -31, 5, -20, P.blue); r(-5, -30, -3, -21, P.azure);
      r(4, -31, 9, -17, P.violet); r(5, -30, 7, -19, P.lilac);
      r(-11, -12, 10, -9, P.bark); r(-11, -12, 9, -11, P.wood);
      r(-10, -16, -4, -12, P.forest); r(-10, -16, -6, -15, P.leaf);
      r(4, -15, 9, -12, P.wine); r(5, -15, 9, -14, P.magenta);
      r(-edge + 3, -37, -13, -7, P.oak); r(13, -37, edge - 3, -7, P.oak);
      r(-edge + 5, -34, -14, -11, P.wood); r(14, -34, edge - 5, -11, P.wood);
    }
    r(-edge + 4, -7, edge - 4, -4, P.wood);
    r(-edge + 5, -7, 9, -6, P.oak); r(-5, -5, 6, -4, P.bark);
    r(-edge + 5, -4, -edge + 9, 0, P.bark); r(edge - 9, -4, edge - 5, 0, P.bark);
  } else if (station === 'laundromat') {
    // A washing machine big enough for a fox: a round drum and a coin slot.
    r(-edge + 3, -38, edge - 3, -37, P.ink);
    r(-edge + 2, -37, edge - 2, -1, P.ink);
    r(-edge + 3, -36, edge - 3, -3, P.grey);
    r(-edge + 4, -36, edge - 7, -7, P.silver);
    r(edge - 7, -34, edge - 4, -5, P.slate);
    r(-edge + 4, -30, -edge + 5, -8, P.ice);
    r(-edge + 5, -35, edge - 6, -29, P.ice);
    r(-edge + 7, -34, -4, -30, P.navy); r(-edge + 6, -36, edge - 7, -35, P.white);
    r(-edge + 8, -33, -8, -32, accent); e(10, -32, 2, 2, P.slate); r(9, -33, 11, -32, accent);
    r(-edge + 5, -29, edge - 6, -28, P.grey);
    for (const vent of [-edge + 6, -edge + 9]) r(vent, -6, vent + 2, -5, P.slate);
    e(0, -17, 15, 13, P.ink); e(0, -17, 13, 11, P.slate);
    e(-1, -18, 12, 10, P.silver); e(0, -17, 11, 9, P.navy);
    r(-9, -24, -4, -23, P.ice); r(-11, -22, -9, -21, P.grey);
    if (closed) {
      e(0, -17, 10, 8, P.blue); line(-7, -18, 5, -24, P.sky); line(-6, -15, 7, -22, P.azure);
      e(3, -14, 4, 3, P.magenta); r(2, -15, 6, -13, P.pink);
      e(-3, -17, 3, 2, P.sky); r(-4, -18, -2, -17, P.ice);
      r(2, -21, 3, -20, P.ice); r(-5, -14, -4, -13, P.sky);
    } else {
      r(-8, -19, 9, -15, P.night); line(-7, -13, 7, -13, P.azure);
      e(15, -17, 4, 10, P.ink); e(15, -17, 3, 8, P.sky); r(14, -21, 15, -13, P.ice);
    }
    r(-edge + 6, -3, -edge + 10, 0, P.ink); r(edge - 10, -3, edge - 6, 0, P.ink);
  } else if (station === 'ufo-closet') {
    // A landed saucer; the gangway leads into an alien changing capsule.
    e(0, -34, 13, 12, P.ink); e(0, -34, 11, 10, P.azure);
    e(-2, -36, 7, 6, P.sky); e(-5, -39, 3, 2, P.ice);
    r(-6, -40, -4, -39, P.white); r(6, -38, 8, -33, P.blue);
    r(-2, -35, 3, -33, P.navy); r(0, -36, 2, -34, accent);
    e(0, -26, edge + 2, 10, P.ink); e(0, -27, edge, 8, P.grey);
    e(0, -29, edge - 2, 5, P.silver);
    r(-edge + 6, -31, -6, -30, P.ice); r(-edge + 4, -29, -edge + 8, -28, P.white);
    r(9, -31, 14, -30, P.grey); r(edge - 6, -27, edge, -26, P.slate);
    for (const lamp of [-15, -8, 8, 15]) {
      e(lamp, -26, 3, 2, P.slate); e(lamp, -26, 2, 1, lamp < 0 ? accent : P.pink);
      r(lamp - 1, -27, lamp + 1, -26, P.silver);
    }
    r(-12, -24, 12, -5, P.ink); r(-10, -23, 10, -6, closed ? P.violet : P.navy);
    r(-8, -23, -6, -7, closed ? P.lilac : P.blue); r(6, -23, 8, -7, P.plum);
    if (closed) { r(-1, -23, 1, -6, P.plum); r(2, -14, 5, -12, accent); }
    else { r(-3, -13, 3, -11, P.sky); r(-6, -9, 6, -8, P.ice); }
    line(-14, -20, -edge + 3, -2, P.slate); line(14, -20, edge - 3, -2, P.slate);
    r(-edge + 1, -2, -edge + 7, 0, P.ink); r(edge - 7, -2, edge - 1, 0, P.ink);
    r(-12, -6, 12, -4, P.slate); r(-15, -4, 15, -2, P.grey); r(-17, -2, 17, 0, P.slate);
    r(-12, -6, 7, -5, P.grey); r(-14, -4, 8, -3, P.silver); r(-16, -2, 9, -1, P.grey);
  } else {
    // A treasure chest that changes you instead of eating you.
    const left = -edge + 1, right = edge - 1, lid = -47 + Math.round(15 * closure);
    r(left, -19, right, -1, P.ink); r(left + 2, -18, right - 2, -3, P.bark);
    r(left + 3, -17, right - 3, -13, P.wood); r(left + 3, -10, right - 3, -7, P.oak);
    r(left + 4, -5, right - 4, -3, P.wood);
    r(right - 4, -17, right - 2, -3, P.night);
    r(left + 9, -16, -3, -15, P.oak); r(4, -10, right - 7, -9, P.tan);
    r(left + 8, -12, -6, -11, P.bark); r(-5, -5, 8, -4, P.bark);
    r(left + 5, -19, left + 8, -2, P.oak); r(right - 8, -19, right - 5, -2, P.wood);
    r(left + 5, -18, left + 6, -4, accent); r(right - 8, -17, right - 7, -4, P.amber);
    for (const px of [left + 6, right - 7]) for (const py of [-15, -6]) r(px, py, px + 1, py + 1, P.bark);
    if (!closed) {
      r(left + 2, lid + 11, right - 2, -17, P.ink); r(left + 5, lid + 12, right - 5, -19, P.wine);
      e(0, -22, 9, 4, P.magenta); e(-1, -23, 6, 2, P.pink);
      r(-3, -24, 4, -23, P.blush); r(0, -23, 1, -21, P.wine);
      for (const tooth of [-13, -7, 6, 12]) {
        r(tooth, lid + 12, tooth + 3, lid + 16, P.cream);
        r(tooth + 1, -22, tooth + 3, -19, P.cream);
      }
      e(-8, lid + 17, 3, 2, P.ink); e(8, lid + 17, 3, 2, P.ink);
      r(-9, lid + 16, -7, lid + 18, P.ice); r(7, lid + 16, 9, lid + 18, P.ice);
    }
    r(left + 1, lid + 4, right - 1, lid + 14, P.ink);
    r(left + 4, lid + 2, right - 4, lid + 6, P.wood);
    r(left + 3, lid + 6, right - 3, lid + 11, P.oak);
    r(left + 3, lid + 11, right - 3, lid + 13, P.wood);
    r(left + 6, lid + 4, left + 9, lid + 13, P.oak); r(right - 9, lid + 4, right - 6, lid + 13, P.wood);
    r(left + 6, lid + 4, left + 7, lid + 12, accent);
    r(right - 9, lid + 5, right - 8, lid + 12, P.amber);
    r(-10, lid + 6, 2, lid + 7, P.tan); r(3, lid + 9, 11, lid + 10, P.wood);
    r(left + 7, lid + 10, left + 8, lid + 11, P.bark);
    r(-4, -20, 4, -11, P.ink); r(-3, -19, 3, -13, accent); r(-1, -17, 1, -14, P.bark);
  }

  if (flash) {
    for (const [dx, dy] of [[-edge - 3, -31], [edge + 4, -24], [edge - 1, -47]]) {
      r(dx - 2, dy, dx + 3, dy + 1, accent); r(dx, dy - 1, dx + 1, dy + 2, P.white);
    }
  }
}
