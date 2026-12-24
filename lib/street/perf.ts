// The arithmetic and the words of the ?perf=1 panel. Pure, and loaded only
// with that flag: components/street-perf.ts reads the device and shows this.

const WINDOW_MS = 5000;

type Sample = { stamp: number; simulation: number; drawing: number; handover: number; work: number };

const middle = (values: number[]) => values.sort((a, b) => a - b)[values.length >> 1] ?? 0;

// The last few seconds of frames, in milliseconds of script.
export class StreetMeter {
  private frames: Sample[] = [];

  // The four moments of one frame: begun, simulated, drawn, handed over.
  add(stamp: number, began: number, simulated: number, drawn: number, done: number) {
    while (this.frames.length && this.frames[0].stamp < stamp - WINDOW_MS) this.frames.shift();
    this.frames.push({
      stamp, simulation: simulated - began, drawing: drawn - simulated, handover: done - drawn, work: done - began,
    });
  }

  read() {
    const { frames } = this;
    const span = frames.length > 1 ? frames[frames.length - 1].stamp - frames[0].stamp : 0;
    const gaps = frames.slice(1).map((frame, i) => frame.stamp - frames[i].stamp);
    return {
      fps: span ? ((frames.length - 1) * 1000) / span : 0,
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
