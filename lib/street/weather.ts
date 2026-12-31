// The weather of the street, on the ground and in the air. This is the way in,
// and the parts are in ./weather/:
//
//   air.ts      the colour of the sky and of the haze
//   climate.ts  how wet and how white the street is, from forecast to forecast
//   surface.ts  what weather settles on, and what a pass over the picture gets
//   maps.ts     where water gathers and where snow drifts
//   lanes.ts    where the wheels go on the roads of the town
//   terrain.ts  the lie of the land those two are read from
//   ground.ts   water, ripples and snow on the block, and the lamps in the wet road
//   moving.ts   the same ground under a camera that moves, afresh in every frame
//   rounds.ts   which rows of that ground to paint or ruffle again in a frame
//   falling.ts  rain and snow in the air
//   volume.ts   where every drop starts, and which of them can be in view
//   colour.ts   the arithmetic the passes over the pixels share
//
// The order they are painted in, and what is kept between frames, is decided in
// lib/street/render/view.ts.
export { atmosphere, type Air } from './weather/air';
export { GroundWeather, type Climate } from './weather/climate';
export {
  FOLIAGE, GRASS, MAP_SIZE, overhead, PAVEMENT, ROAD, ROOF, SHELTER_SCALE, type WeatherBuffer,
} from './weather/surface';
export { laneAt, mapCell, pools, SurfaceMaps } from './weather/maps';
export { Exposed, lampReflections, paintGround, paintRipples, paintSurfaces } from './weather/ground';
export { paintMoving, RIPPLE, WET_NIGHT } from './weather/moving';
export { APART, Rounds } from './weather/rounds';
export { precipitation } from './weather/falling';
export { swarm } from './weather/volume';
