// Rain and snow in the air: thousands of drops in a block of air of 36 metres that goes along with
// the camera and repeats, as in ../../weather/falling.ts. The chip moves each of them by itself.
import { AHEAD, AIR, END } from '../shower';
import { FRAGMENT, SPAN, VERTEX } from './common';

export const fallVertex = (flake: boolean) => VERTEX + (flake ? '#define FLAKE\n' : '') + `
layout(location = 0) in vec4 a_drop;   // where it starts, and how much faster it is than the slowest
layout(location = 1) in vec2 a_more;   // how bright it is, and its number
uniform highp sampler2D u_tops;
uniform float u_nearest;
out vec2 v_to;
out float v_share;
vec3 wrap(vec3 v) { return v - ${AIR}.0 * floor(v / ${AIR}.0 + 0.5); }
void main() {
  vec3 middle = u_eye.xyz + ${AHEAD}.0 * vec3(-u_turn.y * u_turn.z, -u_turn.w, -u_turn.x * u_turn.z);
  vec3 at = a_drop.xyz + vec3(u_wind.x, -(u_fall.x + u_fall.y * a_drop.w), u_wind.y);
#ifdef FLAKE
  at.x += 0.34 * sin(u_fall.w + a_more.y);
#endif
  at = middle + wrap(at - middle);
  vec3 off = at - u_eye.xyz;
  vec4 on = u_view * vec4(off, 1.0);
  float far = on.w;
  // Every drop has four corners in the list.
  vec2 to = vec2(float(gl_VertexID & 1), float((gl_VertexID >> 1) & 1)) * 2.0 - 1.0;
  v_to = to;
  v_share = clamp((${END}.0 - far) * 0.19, 0.0, 1.0) * clamp((far - u_nearest) * 0.6, 0.0, 1.0) * a_more.x;
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  // Most of them are not in the picture, and those are done here. A drop has its other end near by.
  if (v_share <= 0.0 || max(abs(on.x), abs(on.y)) > far * 1.2 + 1.0) return;
  vec2 over = (at.xz - u_overmap.xy) * u_overmap.z * 0.5 + 0.5;
  if (at.y < u_overmap.w - ${SPAN}.0 * textureLod(u_tops, over, 0.0).r) return;
#ifdef FLAKE
  float size = max(1.7 * u_screen.z, 0.045 * u_eye.w * u_screen.z / far);
  gl_Position = vec4(on.xy + to * size / u_screen.xy * far, on.zw);
#else
  // How far it falls while the picture is taken.
  vec3 way = vec3(u_wind.z, -(u_fall.z * (0.78 + a_drop.w / 570.0)), u_wind.w) * 0.03;
  vec4 end = u_view * vec4(off - way, 1.0);
  vec2 line = (end.xy / end.w - on.xy / far) * u_screen.xy;
  vec2 across = normalize(vec2(-line.y, line.x) + vec2(1e-6, 0.0));
  vec4 one = to.y < 0.0 ? on : end;
  float size = max(0.9 * u_screen.z, 0.007 * u_eye.w * u_screen.z / far) + 0.7;
  gl_Position = vec4(one.xy + across * to.x * size / u_screen.xy * one.w, one.zw);
#endif
}`;

export const fallFragment = (flake: boolean) => FRAGMENT + (flake ? `
in vec2 v_to;
in float v_share;
void main() {
  float k = v_share * smoothstep(1.0, 0.35, dot(v_to, v_to));
  o_colour = vec4(vec3(0.957, 0.976, 1.0) * k, k);
}` : `
in vec2 v_to;
in float v_share;
void main() {
  float k = v_share * (1.0 - abs(v_to.x)) * (0.64 - 0.36 * v_to.y) * mix(0.62, 0.5, u_haze.w);
  o_colour = vec4(vec3(0.678, 0.808, 0.937) * k, k);
}`);
