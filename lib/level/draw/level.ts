// One frame of the level, from the back to the front. What is drawn over what
// is decided here and nowhere else: a thing drawn earlier is behind.

import { drawBackdrop } from './backdrop';
import { drawArrivals } from './bus';
import { crossingView, drawBubbles, drawDark } from './bus-roof';
import { drawDepartures } from './bus-stop';
import { columns, surfaces } from './columns';
import { drawCoins, drawPuffs } from './effects';
import { drawGrounds, drawWater } from './ground';
import { drawCub, drawHero } from './hero';
import { drawGearOver, drawGearUnder } from './hero-gear';
import { eye, NO_EYE } from './hero-stance';
import { drawHud, type Hud } from './hud';
import { drawProp, drawProps } from './props';
import { drawClouds, drawFireworks, drawRainbow, drawSky, drawStars, drawSunOrMoon } from './sky';
import { atStation, drawPets } from './stations';
import { bow } from './things';
import { drawVisitor } from './visitors';
import { drawFog, drawWeather, FOG_BEHIND } from './weather';
import { cuckooOut, drawBackEvents, drawSkyEvents, drawTopEvents } from '@/lib/level/events';
import type { LevelFacts } from '@/lib/level/facts';
import { drawClosingDoors } from '@/lib/level/wardrobe';
import { BASE, CAMERA_X, doorProgress, eventNow, onTheHour, type Level } from '@/lib/level/world';
import type { Frame } from '@/lib/shared/pixel';

export function drawLevel(frame: Frame, l: Level, facts: LevelFacts, hud: Hud) {
  // Whole pixels from her, not from the origin: everything that stands still
  // moves by the same step, and what she rides does not move at all.
  // She is where she always is but for the few pixels she is eased ahead or
  // behind, and the level is placed from her.
  const hx = CAMERA_X + Math.round(l.lead) - crossingView(l);
  const at = (x: number) => Math.round(x - l.x) + hx;
  columns(l, facts, hud.light, at);
  surfaces(l, at);
  drawSky(frame);
  drawStars(frame, l.time);
  if (facts.special?.kind === 'new-years-eve' || facts.special?.kind === 'new-years-day') drawFireworks(frame, l.time);
  drawSunOrMoon(frame, facts.sky);
  for (const prop of l.props) if (prop.kind === 'rainbow') drawRainbow(frame, at(prop.x), prop.w);
  drawClouds(frame, l, facts);
  drawVisitor(frame, l);
  drawSkyEvents(frame, l, facts, hud.light);
  drawBackdrop(frame, l);
  drawWater(frame, l);
  drawBackEvents(frame, l, facts, at, hx, hud.light);
  drawFog(frame, l, FOG_BEHIND, 0);
  drawArrivals(frame, l, at);
  // On the hour every creature bows, each time the cuckoo comes out.
  bow(onTheHour(facts.clock) && cuckooOut(l.time));
  drawGrounds(frame, l, at);
  // The things she rides are drawn over the street furniture they drive past.
  // What rides on a bus's roof or flies over it is drawn over the bus; what is
  // hung across the road stands behind it.
  drawProps(frame, l, 'street', at, hx);
  drawProps(frame, l, 'ride', at, hx);
  drawProps(frame, l, 'over', at, hx);
  drawDepartures(frame, l, at);
  drawCoins(frame, l, at);
  drawPuffs(frame, l, at);
  if (eventNow(l) === 'cub' && !l.hidden) drawCub(frame, l, hx);
  drawPets(frame, l, at);
  const { actor, changing } = atStation(frame, l);
  drawGearUnder(actor, l, hx);
  drawHero(actor, l, hx, facts.outfit, facts.special);
  drawGearOver(actor, l, hx);
  if (changing) drawClosingDoors(frame, hx, BASE, changing.station, changing.trim, doorProgress(l.holdLeft));
  // She goes into the cannon behind it, and comes out of its mouth.
  for (const prop of l.props) if (prop.kind === 'barrel' && l.x > prop.x - 16 && l.x < prop.x + 9) drawProp(frame, l, prop, 'street', at, hx);
  // What she goes into or behind, over her.
  drawProps(frame, l, 'front', at, hx);
  drawBubbles(frame, l, hx);
  drawWeather(frame, l, facts);
  drawTopEvents(frame, l, facts);
  for (const prop of l.props) if (prop.kind === 'dark') drawDark(frame, l, prop, at, l.hidden ? NO_EYE : eye);
  drawHud(frame, l, facts, hud);
}
