// The lamps and headlights of a night: the light on the ground as a map, the halo of a bulb, its
// streak on a wet road, and the fan ahead of a car. All but the first are added to the picture.
import { FRAGMENT, HAZE, HEIGHTS, VERTEX } from './common';

// Four corners of a square, from -1 to 1.
const SQUARE = `vec2 square() { return vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0; }`;

export const poolVertex = VERTEX + `
layout(location = 0) in vec3 a_lamp;
uniform vec4 u_map;
out vec2 v_to;
${SQUARE}
void main() {
  v_to = square();
  gl_Position = vec4((a_lamp.xz + v_to * 12.5 - u_map.xy) * u_map.z, 0.0, 1.0);
}`;
export const poolFragment = `#version 300 es
precision mediump float;
in vec2 v_to;
layout(location = 0) out vec4 o_colour;
void main() {
  float weight = max(0.0, 1.0 - dot(v_to, v_to));
  o_colour = vec4(weight * weight * weight * 0.843);
}`;

export const haloVertex = VERTEX + `
layout(location = 0) in vec3 a_lamp;
uniform float u_end;
out vec2 v_to;
out float v_share;
${SQUARE}
void main() {
  v_to = square();
  vec4 on = u_view * vec4(a_lamp - u_eye.xyz, 1.0);
  float far = on.w, radius = min(46.0, 4.0 + 450.0 / max(far, 1.0));
  // As if it hung a little nearer, so that the bulb itself is not in front of it.
  vec4 front = u_view * vec4((a_lamp - u_eye.xyz) * max(0.2, 1.0 - 0.9 / max(far, 1.0)), 1.0);
  v_share = clamp((u_end - far) / 60.0, 0.0, 1.0);
  gl_Position = far < 0.65 || v_share <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(front.xy + v_to * radius * vec2(1.0 / 320.0, 1.0 / 180.0) * front.w, front.zw);
}`;
export const haloFragment = FRAGMENT + `
in vec2 v_to;
in float v_share;
void main() {
  float r = dot(v_to, v_to), left = max(0.0, 1.0 - r);
  o_colour = vec4(vec3(0.655, 0.443, 0.176) * v_share * left * left * left / (1.0 + 12.0 * r), 0.0);
}`;

// A lamp in the wet road: a mirror would show it as far below the road as it hangs above, and a rough
// one draws that out towards the camera. It lies on the road, so whatever stands there hides it.
export const streakVertex = VERTEX + `
layout(location = 0) in vec3 a_lamp;
out vec2 v_to;
out highp vec3 v_at;
out float v_share;
${SQUARE}
void main() {
  v_to = square();
  float ground = a_lamp.y - 7.56, high = u_eye.y - ground - 0.12;
  vec2 along = a_lamp.xz - u_eye.xz;
  float away = length(along), share = clamp(high / (high + 7.44), 0.0, 1.0), at = away * share;
  float far = max(1.0, away), span = min(65.0, 12.0 + 1200.0 / far) / u_eye.w, wide = min(12.0, 2.0 + 164.0 / far) / u_eye.w;
  // How far down one looks there, and at both ends of the streak.
  float down = high / max(at, 0.1), to = high / max(0.02, down - v_to.y * span);
  vec2 way = along / max(away, 0.1);
  vec2 on = u_eye.xz + way * min(to, away * 0.98) + vec2(-way.y, way.x) * v_to.x * wide * at;
  v_at = vec3(on.x, ground + 0.12, on.y);
  v_share = high < 0.5 || away < 2.0 || away > 76.0 ? 0.0 : u_tint.w * (1.0 - away / 115.0);
  vec3 off = v_at - u_eye.xyz;
  gl_Position = v_share <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : u_view * vec4(off * (1.0 - 0.06 / max(0.3, high)) , 1.0);
}`;
export const streakFragment = FRAGMENT + HEIGHTS + `
in vec2 v_to;
in highp vec3 v_at;
in float v_share;
uniform mediump sampler2D u_ground;
uniform sampler2DShadow u_over;
void main() {
  float wet = u_tint.w, fall = 1.0 - abs(v_to.y), open = texture(u_over, onMap(v_at, u_overmap, vec2(0.0), -0.4));
  float water = clamp((texture(u_ground, v_at.xz / 64.0).r + wet * 0.265 - 0.78) * 18.0, 0.0, 1.0);
  float rough = 0.75 + 0.25 * sin(v_at.x * 9.0 + v_at.z * 7.0);
  float k = clamp(1.0 - abs(v_to.x) / (0.37 + 0.63 * fall), 0.0, 1.0) * fall * fall * v_share * (0.25 + 0.72 * water) * open * rough;
  o_colour = vec4(vec3(1.0, 0.749, 0.388) * k, k);
}`;

// The fan of a car's headlights, eleven metres long. It is drawn once for each car.
export const beamVertex = VERTEX + `
uniform highp sampler2D u_parts;
uniform int u_first;
out vec2 v_to;
out float v_share;
void main() {
  int row = u_first + gl_InstanceID;
  vec4 one = texelFetch(u_parts, ivec2(0, row), 0), two = texelFetch(u_parts, ivec2(1, row), 0), three = texelFetch(u_parts, ivec2(2, row), 0);
  float nose = texelFetch(u_parts, ivec2(3, row), 0).x;
  float ahead = float(gl_VertexID >> 1) * 11.0, side = float(gl_VertexID & 1) * 2.0 - 1.0;
  vec4 own = vec4(nose + ahead, 0.16, side * (0.85 + ahead * 0.2), 1.0);
  vec3 off = vec3(dot(one, own), dot(two, own), dot(three, own)) - u_eye.xyz;
  // A little nearer than the road that it lies on.
  off *= 1.0 - 0.012;
  gl_Position = u_view * vec4(off, 1.0);
  v_to = vec2(ahead, side * (0.85 + ahead * 0.2));
  v_share = clamp((95.0 - length(off)) / 40.0, 0.0, 1.0);
}`;
export const beamFragment = FRAGMENT + HAZE + `
in vec2 v_to;
in float v_share;
void main() {
  float off = v_to.y / (0.85 + v_to.x * 0.2), fall = 1.0 - v_to.x / 11.0;
  float light = v_share * fall * fall * min(1.0, 0.35 + v_to.x) * min(1.0, (1.0 - off * off) * 1.6) * (1.0 - hazeAt(1.0 / gl_FragCoord.w));
  o_colour = vec4(vec3(0.36, 0.30, 0.15) * light, 0.0);
}`;
