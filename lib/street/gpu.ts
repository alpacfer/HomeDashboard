// The street for the graphics chip. The processor draws it in lib/street/render, where the device
// has no chip for WebGL 2; what is here turns the same street into numbers that a chip can draw 1280 x 720
// of, sixty times a second. No WebGL is in it: that is in components/street-gpu.
//
// Three threads share the work, and each loads only the parts it needs. So they import those one by one,
// and this file, which has all of them, is for the tests and the tools.
//
// The page works out where everybody is, fifteen to thirty times a second and a little ahead of time:
//   teller.ts     one moment of the street, with everything that a picture needs
//   parts.ts      everybody who moves in it, as a list of numbers
//   pose.ts       how a part of somebody is written down, and the matrix it becomes
//   wardrobe.ts   their meshes and colours, each sent the first time that somebody has it
//   pacing.ts     how many moments a second, and how large and how often a picture is drawn
//
// A worker builds the street and the town, piece by piece round the camera:
//   supply.ts     which piece is next, and what need not be kept
//   vertex.ts     faces as corners and triangles, in squares of the ground
//   paint.ts      what is painted on the ground, which is thinner than a pixel from not very far
//   coplanar.ts   faces in one plane, which would flicker through each other
//   far.ts        which of the triangles can still be seen from how far away
//   skins.ts      textures, each with its smaller copies
//   backdrop.ts   the sky and the woods all round
//   reach.ts      how near the small things are there
//
// Another worker has the chip and the screen, and draws the pictures between the moments:
//   timeline.ts   where everybody and the camera are in between
//   frame.ts      the numbers of a picture, and what of the street is in it
//   plots.ts      every square of the street, and which of them a picture needs
//   glass.ts      what is written over the street, and where there is any of it
//   runs.ts       the same in as few orders to the chip as may be
//   shower.ts     which drops and flakes are in the picture
//   stream.ts     everybody who moves in one order
//   room.ts       who has which part of a list on the chip
//   shaders/      the programs of the chip
export { panorama, TALL, WIDE, woods } from './gpu/backdrop';
export { DEEPEST, stepOf, steps } from './gpu/coplanar';
export { bandOf, BANDS, COUNTS, nearestLast, type Counts } from './gpu/far';
export { Frame, layFor, type Lay } from './gpu/frame';
export { Ladder, Moments, STEADY, STEPS } from './gpu/pacing';
export { GLASS, written } from './gpu/glass';
export { Parts } from './gpu/parts';
export { Plots, SEEN, SOLID, TOWN } from './gpu/plots';
export { BEAM, INDOORS, matrix, PART, POSE } from './gpu/pose';
export { BAND, SHARPER } from './gpu/reach';
export { Room } from './gpu/room';
export { BETWEEN, CLOSE, IDLE, NEVER, portion, runs, WANTED } from './gpu/runs';
export { AIR, END, Shower } from './gpu/shower';
export { copies, LEVELS, SIDE, Skins, STARTS, TEXEL } from './gpu/skins';
export { BITS, Stream } from './gpu/stream';
export { GROUND, LANES, moved, STACK, Supply, type Delivery, type Outlook } from './gpu/supply';
export { Teller, type Told } from './gpu/teller';
export { shortest, Timeline, type Eye, type Moment } from './gpu/timeline';
export { chunks, DYED, facing, LIT, pack, PAINT, Reaches, STRIDE, WORN, type Box, type Chunk, type Solid } from './gpu/vertex';
export { DYES, packed, ROWS, STACK as CLOTHS, Wardrobe, type Clothes } from './gpu/wardrobe';
