// The lift between the platform and the hall of the station: who is in it, and its doors
// down on the platform. What it does upstairs nobody sees.
import type { Rider } from './riders';

export class Lift {
  // How far its doors are open, from 0 to 1.
  opening = 0;
  // Seconds until it is down on the platform, or 0 when it stands there.
  away = 0;
  private still = 0;
  // Those who have called it down there, and those upstairs who want to come down.
  private readonly above: Rider[] = [];

  get waiting() {
    return this.above.length;
  }
  comes(rider: Rider) {
    this.above.push(rider);
  }
  clear() {
    this.above.length = this.opening = this.away = this.still = 0;
  }

  // `inside` are those in the cage, `called` says that somebody stands before it. It gives
  // back what happened: `up` when it leaves with whoever is in it, and `down` when it has
  // come with those from above.
  step(dt: number, inside: number, called: boolean, busy: boolean): 'up' | 'down' | undefined {
    if (this.away > 0) {
      this.away = Math.max(0, this.away - dt);
      if (this.away) return undefined;
      this.still = 0;
      return this.above.length ? 'down' : undefined;
    }
    // Somebody in the way of the doors keeps them open.
    const wanted = busy || (called && inside < 2);
    if (wanted) this.still = 0;
    else this.still += dt;
    if (wanted || (this.opening > 0 && this.still < 1.6)) {
      this.opening = Math.min(1, this.opening + dt / 1.3);
      return undefined;
    }
    this.opening = Math.max(0, this.opening - dt / 1.5);
    if (this.opening > 0) return undefined;
    if (inside) {
      this.away = 11;
      return 'up';
    }
    if (this.above.length) this.away = 9;
    return undefined;
  }
  // Two at most at once: one behind the other.
  next() {
    return this.above.shift();
  }
}
