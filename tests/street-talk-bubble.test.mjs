import test from 'node:test';
import assert from 'node:assert/strict';
import { frame, look } from '../lib/street/camera/stage.ts';
import { createFrame } from '../lib/shared/pixel.ts';
import { PALETTE } from '../lib/shared/tv-art.ts';
import { Bubble } from '../lib/street/talk/bubble.ts';
import { H, W, headOf, placed, unreadable } from '../lib/street/talk/place.ts';
import { lineOf } from '../lib/street/talk/words.ts';

// A camera at the height of somebody's eyes that looks north, and somebody so far ahead of it.
const camera = { x: 0, z: 0, height: 1.7, c: 1, s: 0, pitch: 0, tele: 1 };
const somebody = (far, x = 0) => ({ key: 'person:0', kind: 'walker', x, z: -far, y: 0, look: 0, step: 0 });
const speech = (kind, age = 60) => ({ who: 'person:0', kind, age, line: lineOf('there used to be a *sea* here. now there is a lidl.') });
const draw = (kind, { far = 6, x = 0, own = false, k = 2, age, bubble = new Bubble(), t = 1 } = {}) => {
  const picture = createFrame(W * k, H * k);
  bubble.draw(picture, camera, speech(kind, age), somebody(far, x), own, t);
  return picture;
};
const painted = ({ data, width }) => {
  const on = [];
  for (let i = 3; i < data.length; i += 4) if (data[i]) on.push([((i - 3) / 4) % width, Math.floor((i - 3) / 4 / width)]);
  return on;
};
const middle = (on) => on.reduce((sum, [x]) => sum + x, 0) / on.length;

test('a bubble is over their head, all of it in the picture, and clear of the clock and the buses', () => {
  for (const kind of ['say', 'think']) for (const x of [-2.5, 0, 2.5]) {
    const on = painted(draw(kind, { x })), rows = on.map(([, y]) => y), head = headOf(somebody(6, x), camera);
    assert.ok(on.length > 2000);
    assert.ok(Math.min(...rows) >= 10 && Math.max(...rows) <= 2 * (head.y + 12), kind);
    assert.ok(on.every(([px]) => px > 8 && px < 2 * W - 8));
    if (x) assert.equal(Math.sign(middle(on) - W), Math.sign(x), 'on the other side from whoever says it');
  }
});

test('face to face the bubble is under the chin, and what they say themselves is low down', () => {
  // As the shot for it is taken: see rigs/talk.ts.
  const head = headOf(somebody(1.75), frame(look({ x: 0, z: 0, y: 1.6 }, { x: 0, z: -1.75, y: 1.45 })).camera), box = placed(100, 30, head, false);
  assert.equal(box.from, 'below');
  assert.ok(box.y > head.y + 0.3 * head.size, 'over the face');
  const own = placed(100, 30, undefined, false);
  assert.ok(own.y + 15 > H / 2 && own.y + 30 <= 128);
});

test('somebody far away does not begin, unless the lens brings them near', () => {
  assert.ok(unreadable(somebody(60), camera) && !unreadable(somebody(60), { ...camera, tele: 4 }));
});

test('whatever has been begun is in the picture as a whole, wherever they have got to', () => {
  for (const think of [true, false]) for (const [width, height] of [[60, 20], [170, 60]])
    for (const x of [-400, -20, 0, 90, 160, 250, 330, 900]) for (const y of [-300, -5, 20, 60, 100, 150, 700]) for (const far of [-30, 0.2, 1, 4, 15, 60]) {
      const box = placed(width, height, { x, y, far, size: 193 / Math.max(0.1, far) }, think);
      assert.ok(box.x >= 0 && box.x + width <= W && box.y >= 0 && box.y + height <= 132, JSON.stringify([x, y, far, box]));
    }
});

test('only colours of the palette, and the same bubble at both sizes', () => {
  const all = new Set(Object.values(PALETTE).map(String));
  for (const kind of ['say', 'think']) {
    const large = painted(draw(kind)), small = painted(draw(kind, { k: 1 })), { data } = draw(kind);
    for (let i = 0; i < data.length; i += 4) if (data[i + 3]) assert.ok(all.has(String([...data.subarray(i, i + 3)])), data.subarray(i, i + 3) + '');
    assert.ok(Math.abs(large.length / 4 / small.length - 1) < 0.06, `${large.length} and ${small.length}`);
  }
});

test('the words come one by one into a bubble that has its size from the start', () => {
  const bubble = new Bubble(), line = speech('say').line, ink = [];
  for (const age of [0, 0.6, 9]) {
    const picture = createFrame(2 * W, 2 * H);
    bubble.draw(picture, camera, { who: 'person:0', kind: 'say', age, line }, somebody(6), false, 1 + age / 100);
    const { data } = picture;
    let dark = 0;
    for (let i = 0; i < data.length; i += 4) dark += data[i + 3] && data[i] < 60 ? 1 : 0;
    ink.push([painted(picture).length, dark]);
  }
  assert.equal(new Set(ink.map(([size]) => size)).size, 1);
  assert.ok(ink[0][1] < ink[1][1] && ink[1][1] < ink[2][1]);
});

test('it follows a head that bobs without trembling, and is there at once after a cut', () => {
  const bubble = new Bubble(), { line } = speech('say');
  const at = (x, t) => {
    const picture = createFrame(2 * W, 2 * H);
    bubble.draw(picture, camera, { who: 'person:0', kind: 'say', age: 9, line }, somebody(6, x), false, t);
    return Math.min(...painted(picture).map(([px]) => px));
  };
  const first = at(0, 1), next = at(0.3, 1 + 1 / 30), cut = at(-2, 1 + 2 / 30), fresh = new Bubble();
  assert.ok(next > first && next - first < 20);
  const picture = createFrame(2 * W, 2 * H);
  fresh.draw(picture, camera, { who: 'person:0', kind: 'say', age: 9, line }, somebody(6, -2), false, 1);
  assert.equal(cut, Math.min(...painted(picture).map(([px]) => px)));
});

test('a cloud never covers the face it comes from', () => {
  for (const far of [1.6, 2.2, 3, 4, 6, 9]) for (const x of [-0.9, -0.3, 0, 0.3, 0.9]) for (const height of [30, 60]) {
    const head = headOf(somebody(far, x), camera), box = placed(170, height, head, true);
    if (!box) continue;
    const left = head.x - 0.12 * head.size, right = head.x + 0.12 * head.size, top = head.y + 0.05 * head.size, chin = head.y + 0.3 * head.size;
    // Unless there is no room for it above the buses.
    if (chin + height > 128) continue;
    assert.ok(box.x > right || box.x + 170 < left || box.y + height < top + 2 || box.y > chin, `${far} m, ${x}: ${JSON.stringify(box)}`);
  }
});
