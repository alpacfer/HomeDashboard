// The motorway below the bridges: three lanes each way.
import { AMBULANCE, FREIGHT } from '@/lib/street/chassis';
import { Cast } from '@/lib/street/physics';
import { CUT, MOTORWAY_LANES } from '@/lib/street/traffic';
import { car, random, smooth, temperament } from './temper';

const halfPi = Math.PI / 2;
const across = MOTORWAY_LANES[1] - MOTORWAY_LANES[0];
const spacing = 42;
// How many cars of a lane are on the map at once.
const LANE = 11;
const speedIn = (i: number) => 23.4 - i * 2.7;

// What one car is and whether it changes lane, settled when it comes into view.
// Forecast the adjacent gap at the start and end of a lane change.
// Only the outer lane merges, so two drivers cannot claim the same gap.
function draw(seed: number, side: number, i: number, n: number) {
  const speed = speedIn(i);
  const key = seed + n * 37 + side * 93 + i * 301;
  const headway = n * spacing + random(key) * 23;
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
  return {
    seed, n, headway, start, length, merge, style: style.name,
    paint: truck ? FREIGHT : i !== 2 && random(key + 7) < 0.035 ? AMBULANCE : car(random(key + 4)),
    origin: CUT.middle - side * MOTORWAY_LANES[i] + (random(key + 3) - 0.5) * 0.6,
  };
}
// One slot for every car on the map. The next to need it is the one that comes
// in as this one leaves.
const cars: ReturnType<typeof draw>[] = [];

// Places the cars of one side in `cast`.
export function motorway(t: number, seed: number, side: number, cast = new Cast()) {
  for (let i = 0; i < 3; i++) {
    const speed = speedIn(i);
    const first = Math.floor((t * speed - 205) / spacing);
    const lane = LANE * (i + (side > 0 ? 3 : 0));
    for (let n = first; n < first + LANE; n++) {
      const slot = lane + (((n % LANE) + LANE) % LANE);
      let car = cars[slot];
      if (car?.n !== n || car.seed !== seed) car = cars[slot] = draw(seed, side, i, n);
      const d = t * speed - car.headway;
      const a = cast.place();
      a.style = car.style;
      a.paint = car.paint;
      if (!car.merge) {
        a.x = car.origin;
        a.z = side * d;
        a.angle = side * halfPi;
        continue;
      }
      const { start, length } = car;
      const u = Math.max(0, Math.min(1, (d - start) / length));
      const advance = (2.7 / speed) * (length * (u ** 3 - 0.5 * u ** 4) + Math.max(0, d - start - length));
      const slope = (6 * across * u * (1 - u)) / length;
      a.x = car.origin + side * across * smooth(u);
      a.z = side * (d + advance);
      a.angle = side * halfPi - Math.atan(slope);
    }
  }
  return cast.list;
}
