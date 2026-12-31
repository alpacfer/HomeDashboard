import type { GL } from './chip';

// How long the graphics chip is busy with a picture, asked now and then while the street plays. The chip
// works on its own, and nobody is told when it is done, so a mark goes in behind the picture and is looked at until
// the chip has come past it. What is in front of the picture counts too: the browser has the same chip.

// One picture in so many is timed. After so many milliseconds it is no longer worth waiting for.
const EVERY = 8, LOST = 250;

export class Gauge {
  private mark?: WebGLSync;
  private timer = 0;
  private began = 0;
  private count = 0;
  private usual = 8;

  constructor(private readonly gl: GL, private readonly tell: (milliseconds: number) => void) {}

  // A picture has just been told to the chip. It was begun at `began`.
  picture(began: number) {
    if (++this.count % EVERY || this.mark) return;
    const { gl } = this, mark = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!mark) return;
    gl.flush();
    this.mark = mark;
    this.began = began;
    this.timer = self.setTimeout(this.look, Math.max(1, this.usual * 0.7));
  }

  close() {
    self.clearTimeout(this.timer);
    if (this.mark) this.gl.deleteSync(this.mark);
    this.mark = undefined;
  }

  private readonly look = () => {
    const { gl, mark } = this, took = performance.now() - this.began;
    if (!mark || gl.isContextLost()) return this.close();
    const done = gl.getSyncParameter(mark, gl.SYNC_STATUS) === gl.SIGNALED;
    if (!done && took < LOST) {
      this.timer = self.setTimeout(this.look, 1);
      return;
    }
    this.close();
    this.usual += (took - this.usual) / 4;
    this.tell(took);
  };
}
