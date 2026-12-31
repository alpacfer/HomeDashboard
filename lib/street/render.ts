// The street's software renderer: 640 x 360, or 320 x 180 on a device that falls
// behind, into a plain typed array. This is the way in, and the parts are in
// ./render/:
//
//   mesh.ts      faces, textures, and the `Model` that builds them
//   lens.ts      the size of the picture and the camera; the travelling orbit
//   raster.ts    a face onto the pixels: clipping, triangles, haze, depth
//   block.ts     what stands still: road heights, culling, drawn once per shot
//   actors.ts    what moves: placed, turned down early, drawn every frame
//   pack.ts      the mesh of an actor in groups that share corners, worked out once
//   shut.ts      which faces of it nobody ever sees from behind
//   reach.ts     whom the sun or the lamps make no difference to, who is not asked about it
//   still.ts     actors at rest: drawn once and kept until one of them moves
//   sky.ts       behind it all: the panorama of clouds, the stars, the sun
//   shadows.ts   the height map, and the sunlight pass that reads it
//   tops.ts      how high it gets in every eight by eight cells of such a map
//   lamps.ts     the street lamps: their pools of light and their halos
//   beams.ts     what the headlights of a vehicle light up on the road
//   shot.ts      the block from one camera, in layers: on screen, or for the next cut
//   view.ts      StreetView, which runs all of these in order
//
// The square is one mesh and always there. For the town beyond it:
//
//   afar.ts      which parts of it a picture needs, and having them ready in time
//   parts.ts     those parts: built and packed in small steps, and forgotten again
//   pages.ts     maps of its shadows, its shelter and its lamps, as far as somebody looks
//   sight.ts     what a camera takes in
//   needs.ts     how far one can see, and what a picture from somewhere needs
//   paint.ts     a part of it into a still shot
//   fades.ts     things that come in when a camera is near, dot by dot
//
// and, for a camera that moves, where nothing can be kept from the frame before, in
// ./render/plates/:
//
//   plate.ts     a plate: the block, lit and wet, for one picture; and who makes them
//   packed.ts    the block in typed arrays, front to back, as the makers want it
//   groups.ts    which faces of it are in the picture and not hidden
//   spans.ts     one face onto the pixels, sixteen of them at a time
//   batches.ts   the square and the parts of the town that a plate is painted from
//   light.ts     the sun and the lamps on it, face by face where that will do
//   over.ts      the actors in front of a plate
//   crew.ts      plates made ahead, side by side, and shown when they are due
//
// Rain, snow and wet ground are lib/street/weather.ts.
export { WIDTH, HEIGHT, FOCAL, orbit, type Camera } from './render/lens';
export { cutAway, Model, solid, texture, type Beyond, type Face, type Ground, type Instance, type Layer, type Mesh, type Point, type Texture, type Vertex } from './render/mesh';
export { roadSurface } from './render/block';
export { hull } from './render/shut';
export { Afar, outskirts } from './render/afar';
export { FINE, NOTHING, ORIGIN, PAGE, Pages } from './render/pages';
export { Parts } from './render/parts';
export { ALL, shown, type Fade } from './render/fades';
export type { Packed } from './render/plates/packed';
export { StreetView } from './render/view';
export { lie, settle } from './render/tilt';
export { ridges, HIGHEST, ROUND } from './render/skyline';
export { hazeEnd } from './render/needs';
export { PlateMaker, type Order, type Soon } from './render/plates/plate';
export { alone, Crew, type Hand } from './render/plates/crew';
