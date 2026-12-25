// Whether this computer is quiet enough to believe a time measured on it.
import { availableParallelism, loadavg } from 'node:os';

// How many programs want a processor, for each that there is, and what to say when that is
// too many: with every processor taken a frame can take five times as long as it does.
export function busyNote(load = loadavg()[0], processors = availableParallelism()) {
  // Windows does not know, and says nought.
  if (load < processors * 0.7) return undefined;
  return `This computer is busy: ${load.toFixed(0)} programs want its ${processors} processors. Compare shares, and old with new played side by side. Do not believe a time.`;
}
