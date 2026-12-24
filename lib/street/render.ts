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
//   still.ts     actors at rest: drawn once and kept until one of them moves
//   sky.ts       behind it all: the panorama of clouds, the stars, the sun
//   shadows.ts   the height map, and the sunlight pass that reads it
//   lamps.ts     the street lamps: their pools of light and their halos
//   beams.ts     what the headlights of a vehicle light up on the road
//   shot.ts      the block from one camera, in layers: on screen, or for the next cut
//   view.ts      StreetView, which runs all of these in order
//
// Rain, snow and wet ground are lib/street/weather.ts.
export { WIDTH, HEIGHT, orbit } from './render/lens';
export { Model, solid, texture, type Instance, type Mesh, type Point, type Texture } from './render/mesh';
export { roadSurface } from './render/block';
export { StreetView } from './render/view';
