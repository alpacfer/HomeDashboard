// Room in one long list on the graphics chip that many things share, so that all of them can be
// drawn in one go. Whoever is done gives their piece back, and the next one that fits takes it.
export class Room {
  // The pieces that are free, from the front to the back.
  private free: { at: number; size: number }[];
  used = 0;

  constructor(readonly size: number) {
    this.free = [{ at: 0, size }];
  }

  // Where a piece of this size starts, or nothing if there is none so large.
  take(size: number): number | undefined {
    if (!size) return 0;
    let best: { at: number; size: number } | undefined;
    // The smallest that will do. The large ones are for what comes later.
    for (const piece of this.free) if (piece.size >= size && (!best || piece.size < best.size)) best = piece;
    if (!best) return undefined;
    const { at } = best;
    best.at += size;
    best.size -= size;
    if (!best.size) this.free.splice(this.free.indexOf(best), 1);
    this.used += size;
    return at;
  }

  give(at: number, size: number) {
    if (!size) return;
    this.used -= size;
    let i = 0;
    while (i < this.free.length && this.free[i].at < at) i++;
    const before = this.free[i - 1], after = this.free[i];
    const joins = before && before.at + before.size === at, meets = after && at + size === after.at;
    if (joins && meets) {
      before.size += size + after.size;
      this.free.splice(i, 1);
    } else if (joins) before.size += size;
    else if (meets) {
      after.at = at;
      after.size += size;
    } else this.free.splice(i, 0, { at, size });
  }
}
