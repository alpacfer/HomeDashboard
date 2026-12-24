// How long to wait before asking the forecast providers again after every one
// of them has failed (components/use-provider-chain.ts).

/**
 * The wait before retry `failures` (1 for the first retry).
 *
 * Doubling from a base, capped, then spread over ±25%. The jitter is the part
 * worth keeping: the hours and the week fail together when the network does,
 * and without it both would come back in the same millisecond and fail
 * together again.
 *
 * Pass `random` to make a test deterministic; the callers leave it alone.
 */
export function retryDelay(failures: number, baseMs: number, maxMs: number, random = Math.random) {
  const attempts = Math.max(1, failures);
  const delay = Math.min(maxMs, baseMs * 2 ** (attempts - 1));
  return delay * (0.75 + random() / 2);
}
