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

const ms = (value: number) => value.toFixed(1);
const yes = (value: boolean) => (value ? 'yes' : 'no');
const deviceText = (device: Device) => [
  browserName(device.agent),
  device.width + ' x ' + device.height + ' at ' + Number(device.ratio.toFixed(3)) + 'x, ' + (device.cores || 'unknown') + ' cores',
  'WebGL ' + yes(device.webgl) + ', WebGL 2 ' + yes(device.webgl2) + ', OffscreenCanvas ' + yes(device.offscreen),
  device.gpu || 'GPU not named',
];

// The same where the graphics chip draws. The page only works out moments, and the worker that has
// the chip says every now and then how many pictures it has shown since the last time.
type Shown = { stamp: number; pictures: number; late?: number; gap: number; work: number };
export class ChipMeter {
  private readonly moments: { stamp: number; took: number }[] = [];
  private readonly seen: Shown[] = [];

  made(stamp: number, took: number) {
    forget(this.moments, stamp);
    this.moments.push({ stamp, took });
  }
  on(stamp: number, { pictures, late, gap, work }: Omit<Shown, 'stamp'>) {
    forget(this.seen, stamp);
    this.seen.push({ stamp, pictures, late, gap, work });
  }

  read() {
    const { moments, seen } = this, later = seen.slice(1), span = later.length ? seen[seen.length - 1].stamp - seen[0].stamp : 0;
    const pictures = later.reduce((sum, one) => sum + one.pictures, 0);
    return {
      fps: span ? (pictures * 1000) / span : 0,
      late: later.reduce((sum, { late = 0 }) => sum + late, 0), pictures,
      gap: Math.max(0, ...later.map(({ gap }) => gap)),
      picture: pictures ? later.reduce((sum, { work }) => sum + work, 0) / pictures : 0,
      usual: middle(moments.map(({ took }) => took)),
      worst: Math.max(0, ...moments.map(({ took }) => took)),
    };
  }
}

export function chipText(
  reading: ReturnType<ChipMeter['read']>, chip: { width: number; height: number; rate: number; refresh: number; draws: number; corners: number; triangles: number; smooth: number; busy?: number; trial?: readonly { size: string; took: number }[] }, moments: number, device: Device,
) {
  return [
    ms(reading.fps) + ' frames a second, aiming for ' + chip.rate + ' on a ' + Math.round(1000 / chip.refresh) + ' Hz screen',
    'street ' + chip.width + ' x ' + chip.height + ' by the graphics chip, ' + chip.smooth + ' samples a pixel',
    reading.late + ' of ' + reading.pictures + ' pictures late, longest gap ' + Math.round(reading.gap) + ' ms, a picture takes the worker ' + ms(reading.picture),
    'moments ' + moments + ' a second, ' + ms(reading.usual) + ' ms usual, ' + ms(reading.worst) + ' worst',
    // How much of the time for a picture it takes as it plays, with whatever the browser does on it.
    'chip busy ' + (chip.busy === undefined ? '...' : ms(chip.busy)) + ' of ' + Math.round(1000 / chip.rate) + ' ms',
    // The chip by itself, whatever the screen shows: each size, and then each part of the largest.
    ...(chip.trial ? [chip.trial.slice(0, 4), chip.trial.slice(4)].map((some, i) => (i ? 'of it ' : 'chip ') + some.map(({ size, took }) => size + ': ' + ms(took)).join(', ') + ' ms') : ['chip is timed after twenty seconds']),
    chip.draws + ' pieces of ' + Math.round(chip.triangles / 1000) + ' thousand triangles in the picture, ' + Math.round(chip.corners / 1000) + ' thousand corners on the chip',
    ...deviceText(device),
  ].join('\n');
}

// Who paints for a camera that moves: how many, how long they take, how often they are
// late, and whether they paint half the size.
export type Painters = { hands: number; zoom: 1 | 2; takes: number; late: number };

export function perfText(
  reading: ReturnType<StreetMeter['read']>, pace: { rate: number; hertz: number }, device: Device,
  picture: { width: number; height: number }, painters?: Painters,
) {
  return [
    ms(reading.fps) + ' frames a second, aiming for ' + Math.round(pace.rate) + ' on a ' + Math.round(pace.hertz) + ' Hz screen',
    'street ' + picture.width + ' x ' + picture.height,
    'work   ' + ms(reading.usual) + ' ms usual, ' + ms(reading.worst) + ' worst, longest gap ' + Math.round(reading.gap),
    'of it  simulation ' + ms(reading.simulation) + ', drawing ' + ms(reading.drawing) + ', handing over ' + ms(reading.handover),
    painters
      ? 'plates ' + painters.hands + ' workers, ' + ms(painters.takes) + ' ms each at ' + (painters.zoom === 1 ? 'full' : 'half') + ' size, ' + Math.round(painters.late * 100) + '% late'
      : 'plates none: still shots only',
    ...deviceText(device),
  ].join('\n');
}
