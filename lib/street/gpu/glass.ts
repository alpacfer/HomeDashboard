// What is written over the street, in three bands. The browser lays all of it over every picture of the
// chip, clear or not, and on a television that is as much work as a fifth of the street. The clock is at the
// top and the buses are at the foot. Between them there is only something when the camera rides along on a
// bicycle or in a car. The heights are in app/globals.css too, by the same names.
export const GLASS = [{ name: 'top', from: 0, to: 40 }, { name: 'middle', from: 40, to: 244 }, { name: 'foot', from: 244, to: 360 }] as const;

// Whether there is anything in these rows of a picture.
export function written(buffer: ArrayBuffer, width: number, { from, to }: { from: number; to: number }): boolean {
  const pixels = new Uint32Array(buffer, from * width * 4, (to - from) * width);
  for (let i = 0; i < pixels.length; i++) if (pixels[i]) return true;
  return false;
}
