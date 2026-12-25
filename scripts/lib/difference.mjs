// Two versions of a picture side by side, and what has changed between them.
const SHOWN = 640, GAP = 4, ROOM = 6;

// Before, now, and now again in grey with every pixel that differs in magenta and a line
// round them all, for they may be four. Small pictures are enlarged by whole pixels. Says how many differ, and where the box round
// them is.
export function difference(before, now) {
  const { width, height } = now, scale = Math.max(1, Math.floor(SHOWN / width));
  const was = new Uint32Array(before.data.buffer, before.data.byteOffset, width * height), is = new Uint32Array(now.data.buffer, now.data.byteOffset, width * height);
  const marked = new Uint32Array(is.length);
  let count = 0, west = width, east = -1, north = height, south = -1;
  for (let i = 0; i < is.length; i++) {
    const p = is[i];
    if (p !== was[i]) {
      count++;
      const x = i % width, y = Math.floor(i / width);
      west = Math.min(west, x);
      east = Math.max(east, x);
      north = Math.min(north, y);
      south = Math.max(south, y);
      marked[i] = 0xffff00ff;
    } else {
      const grey = ((p & 255) + (p >>> 8 & 255) + (p >>> 16 & 255)) / 6 | 0;
      marked[i] = (0xff000000 | grey << 16 | grey << 8 | grey) >>> 0;
    }
  }
  if (count) {
    const x0 = Math.max(0, west - ROOM), x1 = Math.min(width - 1, east + ROOM), y0 = Math.max(0, north - ROOM), y1 = Math.min(height - 1, south + ROOM);
    for (let x = x0; x <= x1; x++) marked[y0 * width + x] = marked[y1 * width + x] = 0xffff00ff;
    for (let y = y0; y <= y1; y++) marked[y * width + x0] = marked[y * width + x1] = 0xffff00ff;
  }
  const pane = width * scale, frame = { width: pane * 3 + GAP * 2, height: height * scale }, out = new Uint32Array(frame.width * frame.height).fill(0xffffffff);
  [was, is, marked].forEach((source, k) => {
    for (let y = 0; y < frame.height; y++) for (let x = 0; x < pane; x++)
      out[y * frame.width + k * (pane + GAP) + x] = source[Math.floor(y / scale) * width + Math.floor(x / scale)];
  });
  return { count, box: count ? { x: west, y: north, width: east - west + 1, height: south - north + 1 } : null, frame: { ...frame, data: new Uint8ClampedArray(out.buffer) } };
}
