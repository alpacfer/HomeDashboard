// What every program on the graphics chip begins with, and the numbers of a picture that all of
// them read. The order of those is that of `FrameBlock` in ../frame.
import { BAND, SHARPER } from '../reach';

// How the ground slides under the rays of the sun, for every metre up: LEAN_X and LEAN_Z of
// ../../render/shadows. A map of heights holds a hundred metres, from its top down.
export const LEAN = [1.25, 0.43] as const, SPAN = 100;

export const FRAME = `
layout(std140) uniform Frame {
  mat4 u_view;
  vec4 u_eye;      // x, height, z, focal length in pixels of 640
  vec4 u_screen;   // width, height, pixels to one of 640, seconds
  vec4 u_haze;     // where it begins, how much of it a metre adds, how much sun, night
  vec4 u_horizon;  // its colour, and how hard it rains
  vec4 u_tint;     // the colour of the light, and how wet it is
  vec4 u_sunmap;   // the middle of the map of shadows, one over half its width, its top
  vec4 u_overmap;  // the same of the map of what keeps off the rain
  vec4 u_poolmap;  // the same of the light of the lamps, and how white it is
  vec4 u_turn;     // cosine and sine of the angle of the camera and of its pitch
  vec4 u_sky;      // the column that it looks at, the row of the horizon, the sun: across and up
  vec4 u_fall;     // how far all drops have fallen, and the faster ones more; how fast they do
  vec4 u_wind;     // how far the wind has carried them, and how fast
  vec4 u_top;      // the colour of the sky up high
  vec4 u_air;      // how much of that the haze has: so much for every line up, and at the lowest
};`;

export const VERTEX = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
${FRAME}
`;
export const FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
precision mediump sampler2DArray;
precision highp sampler2DShadow;
${FRAME}
layout(location = 0) out vec4 o_colour;
`;

// How much of the light of a place is lost on the way through the haze, and what one sees instead: the
// sky behind it. A tower in the haze goes over into that, and does not stand before it like a card.
export const HAZE = `
float hazeAt(float far) { return clamp((far - u_haze.x) * u_haze.y, 0.0, 1.0); }
mediump vec3 airAt() { return mix(u_horizon.rgb, u_top.rgb, clamp(gl_FragCoord.y * u_air.x + u_air.y, 0.0, 1.0)); }`;

// Where a place is in one of the maps of heights, and how high that is there.
export const HEIGHTS = `
vec3 onMap(vec3 at, vec4 map, vec2 lean, float slack) {
  return vec3((at.xz + lean * at.y - map.xy) * map.z * 0.5 + 0.5, (map.w - at.y - slack) / ${SPAN}.0);
}`;

// What comes and goes with distance: how much of it is there. Something that takes the place of
// another waits until that has all gone out from in front of it, so that one never sees through both.
export const REACHES = `
uniform highp vec2 u_reaches[126];
float thereAt(int n, float away) {
  vec2 reach = u_reaches[n] * ${SHARPER.toFixed(2)};
  return clamp((reach.y - away) / (reach.y * ${BAND}), 0.0, 1.0) * step(reach.x * ${(1 - BAND).toFixed(3)}, away);
}`;
