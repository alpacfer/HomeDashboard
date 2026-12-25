// The arithmetic and the words of the ?perf=1 panel. Pure, and loaded only
// with that flag: components/street-perf.ts reads the device and shows this.

const WINDOW_MS = 5000;

type Sample = { stamp: number; simulation: number; drawing: number; handover: number; work: number };
// Drop what no longer counts.
const forget = (stamps: { stamp: number }[], now: number) => {
  while (stamps.length && stamps[0].stamp < now - WINDOW_MS) stamps.shift();
};

const middle = (values: number[]) => values.sort((a, b) => a - b)[values.length >> 1] ?? 0;

// The last few seconds: the pictures that were made, in milliseconds of script, and those
// that came on the screen. They are made ahead, so the two do not go together.
export class StreetMeter {
  private readonly frames: Sample[] = [];
  private readonly seen: { stamp: number }[] = [];

  // The four moments of making one: begun, simulated, drawn, handed over.
  add(began: number, simulated: number, drawn: number, done: number) {
    forget(this.frames, began);
    this.frames.push({
      stamp: began, simulation: simulated - began, drawing: drawn - simulated, handover: done - drawn, work: done - began,
    });
  }

  // One has come on.
  on(stamp: number) {
    forget(this.seen, stamp);
    this.seen.push({ stamp });
  }

  read() {
    const { frames, seen } = this;
    const span = seen.length > 1 ? seen[seen.length - 1].stamp - seen[0].stamp : 0;
    const gaps = seen.slice(1).map(({ stamp }, i) => stamp - seen[i].stamp);
    return {
      fps: span ? ((seen.length - 1) * 1000) / span : 0,
      gap: Math.max(0, ...gaps),
      usual: middle(frames.map((frame) => frame.work)),
      worst: Math.max(0, ...frames.map((frame) => frame.work)),
      simulation: middle(frames.map((frame) => frame.simulation)),
      drawing: middle(frames.map((frame) => frame.drawing)),
      handover: middle(frames.map((frame) => frame.handover)),
    };
  }
}

export type Device = {
  agent: string;
  width: number;
  height: number;
  ratio: number;
  cores: number;
  webgl: boolean;
  webgl2: boolean;
  offscreen: boolean;
  gpu: string;
};

// Silk says "Silk/112.5.1 like Chrome/112.0.5615.213", and names the stick
// ("AFTSSS") when it is not pretending to be a desktop.
export function browserName(agent: string) {
  const chromium = /Chrom(?:e|ium)\/([\d.]+)/.exec(agent)?.[1];
  const silk = /Silk\/([\d.]+)/.exec(agent)?.[1];
  const model = /\bAFT\w+/.exec(agent)?.[0];
  return ['Chromium ' + (chromium ?? 'unknown'), silk && 'Silk ' + silk, model].filter(Boolean).join('  ');
}

// Who paints for a camera that moves: how many, how long they take, how often they are
// late, and whether they paint half the size.
export type Painters = { hands: number; zoom: 1 | 2; takes: number; late: number };

export function perfText(
  reading: ReturnType<StreetMeter['read']>, pace: { rate: number; hertz: number }, device: Device,
  picture: { width: number; height: number }, painters?: Painters,
) {
  const ms = (value: number) => value.toFixed(1);
  const yes = (value: boolean) => (value ? 'yes' : 'no');
  return [
    ms(reading.fps) + ' frames a second, aiming for ' + Math.round(pace.rate) + ' on a ' + Math.round(pace.hertz) + ' Hz screen',
    'street ' + picture.width + ' x ' + picture.height,
    'work   ' + ms(reading.usual) + ' ms usual, ' + ms(reading.worst) + ' worst, longest gap ' + Math.round(reading.gap),
    'of it  simulation ' + ms(reading.simulation) + ', drawing ' + ms(reading.drawing) + ', handing over ' + ms(reading.handover),
    painters
      ? 'plates ' + painters.hands + ' workers, ' + ms(painters.takes) + ' ms each at ' + (painters.zoom === 1 ? 'full' : 'half') + ' size, ' + Math.round(painters.late * 100) + '% late'
      : 'plates none: still shots only',
    browserName(device.agent),
    device.width + ' x ' + device.height + ' at ' + Number(device.ratio.toFixed(3)) + 'x, ' + (device.cores || 'unknown') + ' cores',
    'WebGL ' + yes(device.webgl) + ', WebGL 2 ' + yes(device.webgl2) + ', OffscreenCanvas ' + yes(device.offscreen),
    device.gpu || 'GPU not named',
  ].join('\n');
}
