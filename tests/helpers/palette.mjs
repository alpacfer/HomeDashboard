// Is every pixel of a picture from the palette? The one check for all three pages'
// suites. As one number a colour and not as text, and a run of one colour is looked up
// once: a frame is 57,600 pixels and the suites read thousands of frames.
import assert from 'node:assert/strict';
import { PALETTE } from '../../lib/shared/tv-art.ts';

const packed = new Set(Object.values(PALETTE).map(([r, g, b]) => (0xff000000 | b << 16 | g << 8 | r) >>> 0));

// The first pixel that is not, in words, or ''. With `holes`, a pixel that nothing was
// drawn on may stay empty: for a sprite on a sheet of its own.
export function offPalette({ data, width }, holes = false) {
  const words = new Uint32Array(data.buffer, data.byteOffset, data.length >> 2);
  let last = -1;
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    if (word === last) continue;
    if (!packed.has(word) && !(holes && word >>> 24 === 0)) return 'pixel ' + (i % width) + ',' + Math.floor(i / width) + ' is ' + [word & 255, word >>> 8 & 255, word >>> 16 & 255].join(',') + (word >>> 24 === 255 ? '' : ' alpha ' + (word >>> 24));
    last = word;
  }
  return '';
}

export function paletteOnly(frame, what, holes) {
  const off = offPalette(frame, holes);
  if (off) assert.fail(what + ': ' + off);
}
