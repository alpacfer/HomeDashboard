// Draws what somebody says or thinks into a picture of the street, over all that is in it. The
// box or the cloud is made once and kept, a word is added when it is spoken, and in between it
// is only copied to where their head is.
import { createFrame, drawText, fillEllipse, fillRect, textWidth, type Frame, type Rgb } from '@/lib/shared/pixel';
import { PALETTE as P } from '@/lib/shared/tv-art';
import type { Actor } from '@/lib/street/model';
import type { Camera } from '@/lib/street/render';
import { FONT_SPOKEN, ROW, layout, type Layout } from './letters';
import { headOf, placed, W, type Box } from './place';
import type { Speech } from './voices';
import { spoken, type Line } from './words';

// The colours a word can have: dark enough on white from the sofa.
const HOT: readonly Rgb[] = [P.red, P.blue, P.green, P.magenta, P.violet];
// Between the words and the edge, across and down.
const AROUND = { say: [7, 5], think: [21, 15] } as const;
// How big the puffs round a cloud are, one after the other, so that no two neighbours are alike.
const PUFFS = [8.5, 11, 7.5, 10, 9, 12, 8], ROUND = 0.86, INSIDE = 11;
// How quickly it comes after a head that bobs, and beyond how many pixels it does not follow but
// is there at once.
const FOLLOWS = 9, JUMPS = 28;

type Kept = { line: Line; kind: Speech['kind']; k: number; art: Frame; plan: Layout; width: number; height: number; count: number; hot: Rgb };

// A bubble for somebody else to draw: which one it is, where, and where it points to, in pixels of
// 320 x 180. The two colours are red, green and blue up to one.
export type Said = {
  line: number; x: number; y: number; width: number; height: number; think: boolean; tail: { x: number; y: number }; from: Box['from']; ink: number[]; white: number[];
  art?: { pixels: ArrayBufferLike; width: number; height: number };
};
// Pixels of its box to one of 320.
const SHARP = 2;

export class Bubble {
  private kept?: Kept;
  private at?: { x: number; y: number; t: number };
  // Where the bubble that is on belongs: it stays there if whoever it is about is gone.
  private box?: Box;
  private count = 0;
  private told?: { line: number; words: number };

  // `own` is whether the camera has the eyes of whoever speaks. The picture is 640 or 320 wide.
  draw(frame: Frame, camera: Camera, speech: Speech, speaker: Actor | undefined, own: boolean, t: number) {
    const k = frame.width / W, { kept, now, box } = this.follow(camera, speech, speaker, own, t, k), think = speech.kind === 'think';
    const x = Math.round(now.x * k), y = Math.round(now.y * k);
    if (think) puffs(frame, k, kept, now, box);
    lay(frame, kept.art, x, y);
    if (!think) tail(frame, k, kept, x, y, box);
  }

  // The same for whoever lays it over the picture by themselves. `art` is only there if it is another
  // one, or has another word in it.
  tell(camera: Camera, speech: Speech, speaker: Actor | undefined, own: boolean, t: number): Said {
    const { kept, now, box: { tail, from } } = this.follow(camera, speech, speaker, own, t, SHARP), { art, width, height, count } = kept;
    const fresh = this.told?.line !== this.count || this.told.words !== count;
    this.told = { line: this.count, words: count };
    return {
      line: this.count, x: now.x, y: now.y, width, height, think: speech.kind === 'think', tail: { x: tail.x, y: tail.y }, from, ink: P.ink.map((n) => n / 255), white: P.white.map((n) => n / 255),
      art: fresh ? { pixels: art.data.slice().buffer, width: art.width, height: art.height } : undefined,
    };
  }
  // Whoever has it needs all of it again.
  forget() {
    this.told = undefined;
  }

  private follow(camera: Camera, speech: Speech, speaker: Actor | undefined, own: boolean, t: number, k: number) {
    const { line, kind } = speech, kept = this.prepare(line, kind, k);
    const box = speaker || own || !this.box ? placed(kept.width, kept.height, own || !speaker ? undefined : headOf(speaker, camera), kind === 'think') : this.box;
    this.box = box;
    const { at } = this, near = at && t > at.t && t - at.t < 0.5 && Math.hypot(box.x - at.x, box.y - at.y) < JUMPS, u = near ? 1 - Math.exp(-FOLLOWS * (t - at.t)) : 1;
    const now = (this.at = { x: near ? at.x + (box.x - at.x) * u : box.x, y: near ? at.y + (box.y - at.y) * u : box.y, t });
    this.speak(kept, spoken(line, speech.age));
    return { kept, now, box };
  }

  private prepare(line: Line, kind: Speech['kind'], k: number) {
    const { kept } = this;
    if (kept && kept.line === line && kept.k === k) return kept;
    if (kept?.line !== line) {
      this.at = this.box = undefined;
      this.count++;
    }
    const plan = layout(line), [across, down] = AROUND[kind], width = plan.width + 2 * across, height = plan.rows * ROW - 2 + 2 * down;
    const art = createFrame(width * k, height * k);
    if (kind === 'think') cloud(art, width, height, k);
    else box(art, k);
    return (this.kept = { line, kind, k, art, plan, width, height, count: 0, hot: HOT[this.count % HOT.length] });
  }

  // The words that have been spoken since the last picture.
  private speak(kept: Kept, count: number) {
    const { art, plan, kind, k, hot } = kept, [across, down] = AROUND[kind];
    for (; kept.count < count; kept.count++) {
      const { word, x, row } = plan.words[kept.count];
      let left = across + x;
      for (const part of word) {
        drawText(art, FONT_SPOKEN, part.text, left * k, (down + row * ROW) * k, part.hot ? hot : P.ink, { scale: k });
        left += textWidth(FONT_SPOKEN, part.text) + 1;
      }
    }
  }
}

// A box with its corners cut, and a line round it.
function box(art: Frame, k: number) {
  const { width: w, height: h } = art;
  const fill = (inset: number, colour: Rgb) => {
    for (const [i, cut] of [2, 1].entries()) fillRect(art, inset + cut * k, inset + i * k, w - inset - cut * k, h - inset - i * k, colour);
    fillRect(art, inset, inset + 2 * k, w - inset, h - inset - 2 * k, colour);
  };
  fill(0, P.ink);
  fill(k, P.white);
}

// Puffs all round, a line round all of them, and a little shade along the bottom of each.
function cloud(art: Frame, width: number, height: number, k: number) {
  const round: [number, number, number][] = [], left = INSIDE + 1, right = width - INSIDE - 1, top = INSIDE, bottom = height - INSIDE;
  const across = Math.max(2, Math.round((right - left) / 17)), down = Math.max(1, Math.round((bottom - top) / 17));
  for (let i = 0; i <= across; i++) {
    const x = left + ((right - left) * i) / across;
    round.push([x, top + 2, PUFFS[i % 7]], [x, bottom - 2, PUFFS[(i + 3) % 7]]);
  }
  for (let i = 1; i < down; i++) {
    const y = top + ((bottom - top) * i) / down;
    round.push([left - 1, y, PUFFS[(i + 5) % 7]], [right + 1, y, PUFFS[(i + 2) % 7]]);
  }
  const fill = (grow: number, colour: Rgb, lift = 0) => {
    for (const [x, y, r] of round) {
      // Inside the picture it is made in, with the line.
      const room = Math.min(r, x - 1, width - x - 1), high = Math.min(r * ROUND, y - 1, height - y - 1);
      fillEllipse(art, x * k, (y - lift) * k, (room + grow - lift / 3) * k, (high + grow - lift / 3) * k, colour);
    }
    fillRect(art, (left - 4) * k, top * k, (right + 4) * k, (bottom - 2 * lift) * k, colour);
  };
  fill(1, P.ink);
  fill(0, P.silver);
  fill(0, P.white, 1.5);
}

// Two small ones on the way from the head up to the cloud.
function puffs(frame: Frame, k: number, { width, height }: Kept, at: { x: number; y: number }, { tail: { x, y }, from }: Box) {
  const toX = Math.max(at.x + 18, Math.min(at.x + width - 18, x + (at.x + width / 2 > x ? 9 : -9))), toY = from === 'below' ? at.y + 2 : at.y + height - 2;
  for (const [u, r] of [[0.12, 2.4], [0.6, 3.9]]) {
    const cx = (x + (toX - x) * u) * k, cy = (y + (toY - y) * u) * k;
    fillEllipse(frame, cx, cy, (r + 1) * k, (r * 0.8 + 1) * k, P.ink);
    fillEllipse(frame, cx, cy, r * k, r * 0.8 * k, P.white);
  }
}

// From the edge of a box towards whoever says it, as a wedge of rows that get shorter.
function tail(frame: Frame, k: number, { width, height }: Kept, x: number, y: number, { tail: to, from }: Box) {
  const middle = Math.round(Math.max(x + 9 * k, Math.min(x + (width - 9) * k, to.x * k))), up = from === 'below', edge = up ? y : y + height * k;
  for (let i = -1; i < 7; i++) {
    const half = 6 - Math.max(0, i), row = up ? edge - (i + 1) * k : edge + i * k;
    if (i >= 0) fillRect(frame, middle - half * k, row, middle + half * k, row + k, P.ink);
    if (half > 1) fillRect(frame, middle - (half - 1) * k, row, middle + (half - 1) * k, row + k, P.white);
  }
}

// Copies what has been drawn of `art`, and leaves out the rest.
function lay(frame: Frame, art: Frame, x: number, y: number) {
  const to = new Uint32Array(frame.data.buffer, frame.data.byteOffset, frame.width * frame.height), from = new Uint32Array(art.data.buffer);
  const left = Math.max(0, -x), right = Math.min(art.width, frame.width - x), bottom = Math.min(art.height, frame.height - y);
  for (let row = Math.max(0, -y); row < bottom; row++) {
    const a = row * art.width, b = (row + y) * frame.width + x;
    for (let i = left; i < right; i++) if (from[a + i]) to[b + i] = from[a + i];
  }
}
