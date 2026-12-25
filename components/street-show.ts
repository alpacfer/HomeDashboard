import { Projector } from '@/lib/street/reel';

// Puts finished pictures of the street on the screen, each when it is its turn. This runs in a
// worker (./street-screen.worker.ts), so that a picture that takes long to make does not keep
// the ones before it waiting, or on the page where there can be no worker.

// Colours, packed, and how wide they are: 640 or 320.
export type Sheet = { buffer: ArrayBuffer; width: number };
// The street, unless the last one stays on, and what is written over it if that is different.
export type Picture = { world?: Sheet; legend?: Sheet };
export type News =
  // A picture has come on, at this moment on the clock of all threads. How long a refresh of
  // the screen takes, how wide the street is, and memory that is free again.
  | { on: number; refresh: number; width?: number; back: ArrayBuffer[] }
  // Another one should be on by now, and there is none.
  | 'dry'
  // The browser had lost what was written over the street.
  | 'restored'
  // None of the pictures on their way will come on.
  | 'lost';

type Surface = HTMLCanvasElement | OffscreenCanvas;
const contextOf = (surface: Surface, alpha: boolean) => surface.getContext('2d', { alpha }) as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;

export class Show {
  private readonly projector = new Projector<Picture>();
  private request: number;
  // From the clock of the animation frames to that of all threads.
  private since?: number;

  constructor(private readonly world: Surface, private readonly glass: Surface, private readonly tell: (news: News, moved?: Transferable[]) => void) {
    this.request = requestAnimationFrame(this.turn);
    glass.addEventListener('contextrestored', this.restored);
  }

  add(picture: Picture, every: number) {
    this.projector.add(picture, every);
  }

  close() {
    cancelAnimationFrame(this.request);
    this.glass.removeEventListener('contextrestored', this.restored);
  }

  private readonly turn = (stamp: number) => {
    this.request = requestAnimationFrame(this.turn);
    const { projector } = this, picture = projector.turn(stamp);
    if (!picture) {
      if (projector.dry) this.tell('dry');
      return;
    }
    const { world, legend } = picture, back: ArrayBuffer[] = [];
    if (world) {
      // The street changes size by itself. The stylesheet stretches either one over the
      // whole screen, by two or by four.
      if (this.world.width !== world.width) {
        this.world.width = world.width;
        this.world.height = heightOf(world);
      }
      this.put(this.world, false, world, back);
    }
    if (legend) this.put(this.glass, true, legend, back);
    // Stamps count from when this thread began, and in some browsers from when the page did.
    this.since ??= performance.timeOrigin + (Math.abs(performance.now() - stamp) < 500 ? 0 : performance.now() - stamp);
    this.tell({ on: this.since + stamp, refresh: projector.refresh, width: world?.width, back }, back);
  };

  private put(surface: Surface, alpha: boolean, sheet: Sheet, back: ArrayBuffer[]) {
    contextOf(surface, alpha)?.putImageData(new ImageData(new Uint8ClampedArray(sheet.buffer), sheet.width, heightOf(sheet)), 0, 0);
    back.push(sheet.buffer);
  }

  private readonly restored = () => this.tell('restored');
}

const heightOf = ({ buffer, width }: Sheet) => buffer.byteLength / 4 / width;
