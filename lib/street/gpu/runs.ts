// Which pieces of a long list are drawn, in as few orders as may be. Each order to draw costs the
// processor beside the chip some hundredths of a millisecond on a stick, and there were five hundred of them
// in a picture. So the pieces are looked at in the order in which they lie in the list, and what lies
// between two that are wanted is drawn along with them if it is not much. Not more than that: with a thousand
// triangles for every gap a picture had twice as many as anybody saw.

// Where something is: which list, from where on, and how many corners of triangles.
export type Span = { readonly page: number; readonly from: number; readonly many: number };
// Not wanted, but it does no harm. Wanted. Or not to be drawn at all.
export const IDLE = 0, WANTED = 1, NEVER = 2;
// So much may lie between two that are drawn together, at the least and at the most: a hundred triangles
// or a thousand.
export const CLOSE = 300, BETWEEN = 3000;

// `spans` has page, from and many of every piece, `shown` how much of it is wanted from its beginning,
// `order` says how they lie one behind the other, page by page, and `states` whether each is wanted at all. What
// nobody has any more must be nothing by then: it may be drawn too.
export function runs(spans: Int32Array, shown: Int32Array, order: Uint16Array, states: Uint8Array, put: (page: number, from: number, many: number) => void, between = BETWEEN) {
  let page = -1, start = 0, end = 0;
  for (let n = 0; n < order.length; n++) {
    const i = order[n], state = states[i];
    if (state === IDLE || (state === WANTED && !shown[i])) continue;
    const at = i * 3, from = spans[at + 1];
    // As far as here, and no farther.
    if (end > start && (state === NEVER || spans[at] !== page || from - end > between)) {
      put(page, start, end - start);
      start = end = 0;
    }
    if (state === NEVER) continue;
    if (end === start) start = from;
    page = spans[at];
    end = from + shown[i];
  }
  if (end > start) put(page, start, end - start);
}

// A part of some orders that are drawn one after the other: `many` corners of triangles from the one numbered `from` on. What
// is too much for one picture is drawn in several. The offsets are in bytes, four to a corner.
export function portion(pages: Int32Array, counts: Int32Array, offsets: Int32Array, draws: number, from: number, many: number, put: (page: number, from: number, many: number) => void) {
  for (let i = 0, first = 0; i < draws && first < from + many; first += counts[i++]) {
    const start = Math.max(0, from - first), end = Math.min(counts[i], from + many - first);
    if (end > start) put(pages[i], offsets[i] / 4 + start, end - start);
  }
}
