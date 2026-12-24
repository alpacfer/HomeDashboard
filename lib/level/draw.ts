// Every pixel of the level. One function, drawLevel, paints a 320 x 180 frame
// from a level and the facts; it is pure, so a test can draw any moment and
// read the pixels back. See docs/LEVEL.md.
//
// This file is the way in, and the drawing is in lib/level/draw/:
//
//   level              what is drawn over what: the frame from back to front
//   props              every kind of prop, joined from the lists of the files below
//   painter            what a drawing and a list of them look like, and the layers
//
//   columns            whose sky, weather and backdrop each screen column is under
//   sky, visitors      the sky; what crosses it once in a while
//   ghost-bus          the visitor that is a bus
//   backdrop           the strips far off and near, and backdrop-middle between them
//   weather            rain, snow, wind and fog
//   ground             the water and the ground, and ground-skins what it is made of
//
//   bus                the bus; bus-stop its signs and its departure scene,
//                      bus-boarding the ways on and off, bus-roof what happens up there
//   things             the creatures and things in her way
//   forecast, week     the hours' gates and weather; the week's columns
//   stations           where she changes, and where her pets come from and go
//   obstacles          the obstacles, joined from obstacles-*.ts
//
//   hero               the fox; hero-stance where she is, hero-poses, hero-tricks and
//                      hero-habits how she is drawn, hero-dress and hero-gear what she has
//   effects, hud       coins and puffs; the header and footer
//
//   maths, words, shapes, paints    what the others are built from
//
// To draw a new kind of prop, write its drawing in the file it belongs in and
// add it to the list at the top of that file.

export { crossingView } from './draw/bus-roof';
export { ROOFS } from './draw/ground-skins';
export { drawCoat, upright, wornBy } from './draw/hero-dress';
export { drawLevel } from './draw/level';
export { windDrift } from './draw/weather';
export { HUD_TEXT_HEIGHT, LIVERY, TEXT_HEIGHT, TEXT_SCALE } from './draw/words';
