// What is behind it all: the panorama (../backdrop), the woods on the horizon, and the sun or the
// moon with its rays. It is a row of upright strips. How far round the panorama a pixel looks is not in step with
// how far across the picture it is, but within a strip as narrow as this nobody could tell.
import { HIGHEST } from '../../render/skyline';
import { FRAGMENT, VERTEX } from './common';

export const STRIPS = 32;
export const skyVertex = VERTEX + `
// In pixels of 640 x 360 from the middle, upward; and where that is in the panorama, in its own pixels.
out highp vec2 v_at;
out highp vec2 v_look;
void main() {
  vec2 corner = vec2(float(gl_VertexID >> 1) / ${STRIPS / 2}.0, float(gl_VertexID & 1) * 2.0) - 1.0;
  v_at = corner * 0.5 * u_screen.xy / u_screen.z;
  v_look = vec2(u_sky.x - atan(v_at.x / u_eye.w) * 325.949, v_at.y - u_sky.y);
  gl_Position = vec4(corner, 1.0, 1.0);
}`;

export const skyFragment = FRAGMENT + `
in highp vec2 v_at;
in highp vec2 v_look;
uniform sampler2D u_panorama;
uniform mediump sampler2D u_woods;
void main() {
  vec2 at = v_at;
  float up = v_look.y, across = v_look.x;
  vec3 colour = textureLod(u_panorama, vec2((across + 0.5) / 2048.0, (max(up, 0.0) + 0.5) / 176.0), 0.0).rgb;
  float scale = u_eye.w / 386.0, night = u_haze.w;
  // Most of the sky is higher than any tree.
  if (up < ${HIGHEST}.0 * scale + 1.0) {
    vec4 wood = textureLod(u_woods, vec2((across + 0.5) / 2048.0, 0.5), 0.0);
    vec2 high = wood.rg * ${HIGHEST}.0 * scale;
    vec3 body = mix(vec3(58.0, 84.0, 74.0), vec3(16.0, 24.0, 46.0), night) / 255.0;
    float farther = clamp(high.x - up + 0.5, 0.0, 1.0), nearer = clamp(high.y - up + 0.5, 0.0, 1.0);
    colour = mix(colour, mix(u_horizon.rgb, body, 0.13 * (1.0 + night)), farther);
    // Its foot is lost in the haze.
    float foot = clamp(1.0 + up / 30.0, 0.0, 1.0);
    colour = mix(colour, mix(u_horizon.rgb, body, 0.24 * (1.0 + night) * foot * sqrt(foot)), nearer);
    colour = mix(colour, mix(u_horizon.rgb, vec3(0.84, 0.667, 0.376), 0.55), night * step(0.5, wood.b) * clamp(1.0 - abs(up - 1.6 * scale), 0.0, 1.0));
  }
  if (u_haze.z > 0.0 && u_sky.z > -900.0) {
    vec2 to = at - vec2(u_sky.z, u_sky.y + u_sky.w);
    float r = dot(to, to);
    if (r < 9216.0) {
      float lobes = 0.0;
      if (night < 0.5 && u_haze.z > 0.6 && r > 150.0) {
        float two = (to.x * to.x - to.y * to.y) / r, four = 2.0 * two * two - 1.0;
        lobes = pow(max(0.0, four * (4.0 * four * four - 3.0)), 6.0) * 0.22;
      }
      float glow = 1.0 - sqrt(r) / 96.0, disc = clamp((14.3 - sqrt(r)) * u_screen.z + 0.5, 0.0, 1.0);
      colour = mix(colour, vec3(1.0, 0.98, mix(0.75, 1.0, night)), u_haze.z * mix((0.78 + lobes) * glow * glow, 1.0, disc));
    }
  }
  // Half a step of noise, or a sky this wide would show its bands.
  colour += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
  o_colour = vec4(colour, 1.0);
}`;
