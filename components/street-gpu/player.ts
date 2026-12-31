import { GLASS } from '@/lib/street/gpu/glass';
import { Ladder, STEADY, STEPS } from '@/lib/street/gpu/pacing';
import type { Delivery, Outlook } from '@/lib/street/gpu/supply';
import type { Told } from '@/lib/street/gpu/teller';
import { Timeline } from '@/lib/street/gpu/timeline';
import { Gauge } from './gauge';
import { contextOf, Painter, type Surface } from './painter';
import { tryChip, type Trial } from './trial';

// Plays the street on the screen: at every refresh it asks the timeline where everybody is by then
// and has that drawn. This runs in a worker (../street-gpu.worker.ts), so nothing that the page
// does can hold it up, and the moments it plays are made some way ahead.

export type Stats = { pictures: number; late: number; gap: number; work: number; width: number; height: number; rate: number; refresh: number; draws: number; corners: number; triangles: number; smooth: number; busy?: number; trial?: Trial };
export type News =
  // The clock of the timeline, at this moment on the clock of all threads.
  | { t: number; stamp: number; stats?: Stats }
  // The browser has taken the graphics chip away, or there never was one.
  | 'lost';
export type Options = { most: number; least: number; steady: boolean; perf: boolean };

// The builder is told where the camera is going so often, and the page how it goes.
const LOOK = 400, TELL = 40;
// With the panel of numbers on, the chip is timed so long after the first picture, once.
const TRIAL = 20_000;
// What has been built is put on the chip in portions of so many corners a picture.
const PORTION = 5000;

export class Player {
  private readonly painter: Painter;
  private readonly timeline = new Timeline<Told>();
  private readonly ladder: Ladder;
  private readonly gauge: Gauge;
  private request: number;
  private since?: number;
  private readonly parcels: Delivery[] = [];
  private newest?: Told;
  private on?: Told;
  private looked = -Infinity;
  private told = -Infinity;
  private last = 0;
  private lates = 0;
  private began?: number;
  private trial?: Trial;
  private readonly stats = { pictures: 0, late: 0, gap: 0, work: 0 };

  constructor(private readonly world: Surface, private readonly glass: readonly Surface[], private readonly builder: MessagePort, private readonly tell: (news: News) => void, private readonly options: Options) {
    const gl = contextOf(world, { failIfMajorPerformanceCaveat: !options.steady });
    if (!gl) throw new Error('[street] no WebGL 2');
    this.painter = new Painter(gl);
    this.ladder = new Ladder(STEADY, options.least, options.most);
    this.gauge = new Gauge(gl, (took) => this.ladder.took(took));
    builder.onmessage = ({ data }: MessageEvent<Delivery>) => this.parcels.push(data);
    world.addEventListener('webglcontextlost', this.lost);
    this.request = requestAnimationFrame(this.turn);
  }

  add(told: Told) {
    this.newest = told;
    this.timeline.add(told);
    // Clothes are put on the chip long before anybody is seen in them.
    if (told.clothes) this.painter.dress(told.clothes);
  }

  close() {
    cancelAnimationFrame(this.request);
    this.gauge.close();
    this.world.removeEventListener('webglcontextlost', this.lost);
    this.builder.close();
  }

  private readonly lost = () => {
    this.close();
    this.tell('lost');
  };

  private unpack() {
    const { parcels, painter } = this;
    let room = painter.town.ready ? PORTION : Infinity;
    while (parcels.length && room > 0) {
      const one = parcels.shift()!;
      painter.take(one);
      room -= one.piece?.chunks.reduce((sum, { corners }) => sum + corners, 0) ?? (one.sky || one.ground ? PORTION : 0);
      this.builder.postMessage('took');
    }
  }

  private look(stamp: number) {
    const { newest } = this;
    if (!newest || stamp - this.looked < LOOK) return;
    this.looked = stamp;
    const { eye: [x, , z], light, kind, climate } = newest;
    this.builder.postMessage({ x, z, light, kind, wet: climate.wet > 0 || climate.rain > 0, white: climate.cover > 0 || climate.snow > 0 } satisfies Outlook);
  }

  private readonly turn = (stamp: number) => {
    this.request = requestAnimationFrame(this.turn);
    const { ladder, painter, timeline, stats } = this;
    this.look(stamp);
    if (!ladder.turn(stamp)) return;
    const began = performance.now();
    this.unpack();
    // Nothing moves on until there is something to see.
    if (!painter.town.ready) return;
    const told = timeline.turn(stamp);
    if (!told) return;
    this.began ??= stamp;
    if (this.options.perf && !this.trial && stamp - this.began > TRIAL) this.trial = tryChip(painter, this.world, told, timeline, stamp);
    const { width, height, rate } = ladder.step, { world } = this;
    if (world.width !== width) {
      world.width = width;
      world.height = height;
    }
    painter.draw(told, timeline.eye, timeline.parts, timeline.count, width, height, stamp, timeline.share);
    this.gauge.picture(began);
    if (told !== this.on) {
      this.on = told;
      if (told.legend) this.write(told.legend);
    }
    stats.pictures++;
    stats.late += ladder.lates - this.lates;
    this.lates = ladder.lates;
    if (this.last) stats.gap = Math.max(stats.gap, stamp - this.last);
    this.last = stamp;
    stats.work += performance.now() - began;
    if (stamp - this.told < TELL) return;
    this.told = stamp;
    // Stamps count from when this thread began, and in some browsers from when the page did.
    this.since ??= performance.timeOrigin + (Math.abs(performance.now() - stamp) < 500 ? 0 : performance.now() - stamp);
    this.tell({ t: timeline.t, stamp: this.since + stamp, stats: { ...stats, width, height, rate, refresh: ladder.refresh, draws: painter.orders, corners: painter.corners, triangles: painter.triangles, smooth: painter.samples, busy: ladder.busy, trial: this.trial } });
    stats.pictures = stats.late = stats.gap = stats.work = 0;
  };

  private write({ buffer, width }: NonNullable<Told['legend']>) {
    const image = new ImageData(new Uint8ClampedArray(buffer), width, buffer.byteLength / 4 / width);
    GLASS.forEach(({ from }, i) => {
      const context = this.glass[i].getContext('2d') as OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D | null;
      context?.putImageData(image, 0, -from);
    });
  }
}
export const LAST = STEPS.length - 1;
