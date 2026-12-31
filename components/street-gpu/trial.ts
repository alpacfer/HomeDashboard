import { STEPS } from '@/lib/street/gpu/pacing';
import type { Told } from '@/lib/street/gpu/teller';
import type { Timeline } from '@/lib/street/gpu/timeline';
import type { Painter, Share, Surface } from './painter';

// How long the graphics chip takes for a picture, in milliseconds. Only for ?perf=1: a screen shows
// no more than sixty a second, so from those alone nobody can tell a chip that has just managed from
// one with time to spare. The same picture is drawn some times in a row, and then waited for. The street stands
// still for that, for a second on a stick.
const WARM = 2, TIMES = 8;
// What of a picture is left out in turn, to see what it costs.
const SHARES: readonly Share[] = ['street', 'holes', 'people', 'sky', 'air'];
export type Trial = { size: string; took: number }[];

export function tryChip(painter: Painter, world: Surface, told: Told, { eye, parts, count }: Timeline<Told>, stamp: number): Trial {
  const trial: Trial = [], sizes = STEPS.filter(({ width, rate }) => rate === 30 && [1280, 960, 640].includes(width));
  const time = (size: string, width: number, height: number, maps = false) => {
    world.width = width;
    world.height = height;
    const draw = (times: number) => {
      const began = performance.now();
      for (let i = 0; i < times; i++) {
        if (maps) painter.redraw();
        painter.draw(told, eye, parts, count, width, height, stamp);
      }
      painter.wait();
      return (performance.now() - began) / times;
    };
    draw(WARM);
    trial.push({ size, took: draw(TIMES) });
  };
  for (const { width, height } of sizes) time(String(width), width, height);
  // What drawing the shadows anew adds, which happens every twelve metres.
  const { width, height } = sizes[sizes.length - 1];
  time('shadows', width, height, true);
  trial[trial.length - 1].took = Math.max(0, trial[trial.length - 1].took - trial[trial.length - 2].took);
  // And what each part of the largest takes. Whatever is behind it is drawn instead, so they do not add up.
  const [{ width: wide, height: high }] = sizes, [{ took: all }] = trial;
  for (const share of SHARES) {
    painter.without = share;
    time(share, wide, high);
    painter.without = undefined;
    trial[trial.length - 1].took = Math.max(0, all - trial[trial.length - 1].took);
  }
  return trial;
}
