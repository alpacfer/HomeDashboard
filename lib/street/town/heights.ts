// The heights of the net of triangles in ../land, row by row, out of ./map.
import { LOWEST, two, UNIT } from './code';
import { ground } from './map';

export function heights(count: number) {
  const list = new Float64Array(count);
  for (let i = 0; i < count; i++) list[i] = LOWEST + two(ground, i * 2) * UNIT.height;
  return list;
}
