// What she takes and what she holds: a coin and an umbrella.

import { sprite } from '@/lib/shared/pixel';
import { PALETTE } from '@/lib/shared/tv-art';

const P = PALETTE;

const COIN_LEGEND = { y: P.yellow, m: P.cream, o: P.amber };
// A coin turning: face on, three-quarters, edge on.
export const COIN = [
  sprite(['.yyyy.', 'ymmyyo', 'ymyyyo', 'yyyyyo', 'yyyyoo', '.oooo.'], COIN_LEGEND, P.ink),
  sprite(['.yyy.', 'ymyyo', 'ymyyo', 'yyyyo', 'yyyoo', '.ooo.'], COIN_LEGEND, P.ink),
  sprite(['.y.', 'ymo', 'ymo', 'yyo', 'yyo', '.o.'], COIN_LEGEND, P.ink),
] as const;

const UMBRELLA_LEGEND = { r: P.red, w: P.white, p: P.wine, s: P.slate };
export const UMBRELLA = sprite([
  '.....rrwwwrr.....',
  '...rrrrwwwrrrr...',
  '.rrrrrrwwwrrrrrr.',
  'rrrrrrwwwwwrrrrrr',
  'rprrprwwpwwrprrpr',
  '........s........',
  '........s........',
  '........s........',
  '........s........',
  '........s........',
], UMBRELLA_LEGEND, P.ink);
// The umbrella's handle, and so the hand that holds it, from its top-left.
export const UMBRELLA_GRIP = [8, 10] as const;
