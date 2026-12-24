// The motorway below the bridges: three lanes each way.
import { random, smooth, temperament, type Traveller } from './temper';

const halfPi = Math.PI / 2;

// Forecast the adjacent gap at the start and end of a lane change.
// Only the outer lane merges, so two drivers cannot claim the same gap.
export function motorway(t: number, seed: number, side: number) {
  const cars: Traveller[] = [];
  const spacing = 42;
  for (let i = 0; i < 3; i++) {
    const speed = 23.4 - i * 2.7;
    const first = Math.floor((t * speed - 205) / spacing);
    for (let n = first; n <= first + 10; n++) {
      const key = seed + n * 37 + side * 93 + i * 301;
      const headway = n * spacing + random(key) * 23;
      const d = t * speed - headway;
      const start = -125 + random(key + 1) * 128;
      const pace = random(key + 5);
      const style = temperament(pace);
      const length = style.merge;
      const truck = i === 2 && random(key + 6) < 0.31;
      let merge = !truck && i === 2 && random(key + 2) < pace + 0.13;
      if (merge) {
        const adjacent = ((start + headway) * (speed + 2.7)) / speed - start;
        const nearest = Math.floor(adjacent / spacing);
        for (let m = nearest - 1; m <= nearest + 1; m++) {
          const gap = adjacent - m * spacing - random(seed + m * 37 + side * 93 + 301) * 23;
          if (gap > -style.clearance - (1.35 * length) / speed && gap < style.clearance) merge = false;
        }
      }
      const paint = truck ? 16 : i !== 2 && random(key + 7) < 0.035 ? 17 : Math.floor(random(key + 4) * 16);
      const origin = 24.5 - side * (3.25 + 5 * i) + (random(key + 3) - 0.5) * 0.8;
      const u = merge ? Math.max(0, Math.min(1, (d - start) / length)) : 0;
      const advance = merge ? (2.7 / speed) * (length * (u ** 3 - 0.5 * u ** 4) + Math.max(0, d - start - length)) : 0;
      const slope = (30 * u * (1 - u)) / length;
      cars.push({
        x: origin + side * 5 * smooth(u),
        z: side * (d + advance),
        angle: side * halfPi - Math.atan(slope),
        style: style.name,
        paint,
      });
    }
  }
  return cars;
}
