// The header and the footer.

import { degrees, HUD_TEXT_HEIGHT, liveryOf, small, smallWide } from './words';
import { footerCells, type LevelFacts, type Tone } from '@/lib/level/facts';
import { CYCLE_SECONDS, FOOTER_TOP, HUD_HEIGHT, LEVEL_HEIGHT, LEVEL_WIDTH as W, loopSeconds, type Level } from '@/lib/level/world';
import type { Light } from '@/lib/shared/light';
import { drawSprite, fillRect, type Frame, type Rgb } from '@/lib/shared/pixel';
import { conditionIcon, ICONS, PALETTE as P } from '@/lib/shared/tv-art';

export type Hud = { clock: string; date: string; light: Light };

const TONES: Record<Tone, Rgb> = { time: P.amber, later: P.lilac, good: P.lime, late: P.orange, bad: P.red, none: P.grey };
const FOOTER_ROW = 9;

export function drawHud(frame: Frame, l: Level, facts: LevelFacts, hud: Hud) {
  fillRect(frame, 0, 0, W, HUD_HEIGHT, P.ink);
  fillRect(frame, 0, HUD_HEIGHT - 1, W, HUD_HEIGHT, P.plum);
  small(frame, hud.clock, 4, 2, P.white);
  // On a holiday the date takes turns with its name.
  const naming = facts.special !== null && !facts.special.season && Math.floor(l.time / 4) % 2 === 1;
  const date = naming && facts.special ? facts.special.label : hud.date;
  small(frame, date, (W - smallWide(date)) / 2, 2, naming ? P.yellow : P.lilac);
  if (facts.temperature !== null) {
    const temperature = degrees(facts.temperature), x = W - 4 - smallWide(temperature);
    small(frame, temperature, x, 2, P.amber);
    drawSprite(frame, ICONS[conditionIcon(facts.kind, hud.light === 'night')], x - 10, 2);
  }
  fillRect(frame, 0, FOOTER_TOP, W, LEVEL_HEIGHT, P.ink);
  fillRect(frame, 0, FOOTER_TOP, W, FOOTER_TOP + 1, P.plum);
  // Four cells, two by two, all there all the time: a name on the left of
  // each and, from the right, as many of its times as there is room for.
  footerCells(facts).forEach((cell, index) => {
    const left = 4 + (index % 2) * (W / 2), y = FOOTER_TOP + 2 + Math.floor(index / 2) * FOOTER_ROW;
    small(frame, cell.label, left, y, P.white);
    // A bus's line has its colour beside its name, the one on its bus.
    if (index < facts.boards.length) fillRect(frame, left - 3, y, left - 1, y + HUD_TEXT_HEIGHT, liveryOf(index));
    const room = W / 2 - 8 - smallWide(cell.label) - 6;
    let fit = 0, used = 0;
    for (const value of cell.values) {
      const needs = smallWide(value.text) + (fit ? 6 : 0);
      if (used + needs > room) break;
      used += needs;
      fit += 1;
    }
    let x = left + W / 2 - 8 - used;
    for (const value of cell.values.slice(0, fit)) x += small(frame, value.text, x, y, TONES[value.tone]) + 6;
  });
  // How far round the minute it is.
  fillRect(frame, 0, LEVEL_HEIGHT - 1, W, LEVEL_HEIGHT, P.plum);
  fillRect(frame, 0, LEVEL_HEIGHT - 1, Math.round(W * loopSeconds(l) / CYCLE_SECONDS), LEVEL_HEIGHT, P.pink);
}
