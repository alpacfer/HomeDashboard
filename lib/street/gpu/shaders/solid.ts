// Everything that is solid: the street, the town and whoever moves in it. One pair of programs with
// what this picture needs switched on in it, because a chip this small feels every line.
import { BITS } from '../stream';
import { SURFACE } from './ground';
import { FRAGMENT, HAZE, HEIGHTS, LEAN, REACHES, SPAN, VERTEX } from './common';

export type Traits = {
  // Parts of somebody, each with a place of its own: see ../stream.
  parts?: boolean;
  // Something with holes in it, or that comes and goes. `smooth` is whether every pixel is four, so
  // that there can be a part of it.
  cut?: boolean; smooth?: boolean;
  // Paint on the ground, laid over it by how much of each pixel it covers: see ../paint.
  mark?: boolean;
  sun?: boolean; night?: boolean; wet?: boolean; white?: boolean;
};
const head = (source: string, traits: Traits) =>
  source.replace('\n', '\n' + Object.entries(traits).map(([name, on]) => (on ? '#define ' + name.toUpperCase() + '\n' : '')).join(''));

const CORNER = `
#ifdef PARTS
layout(location = 0) in highp uint a_ref;
uniform highp usampler2D u_corners;
uniform highp sampler2D u_parts;
uniform mediump sampler2D u_dyes;
#else
layout(location = 0) in vec3 a_at;
layout(location = 1) in vec2 a_uv;
layout(location = 2) in vec4 a_colour;
layout(location = 3) in vec4 a_what;
layout(location = 4) in vec4 a_fade;
layout(location = 5) in vec4 a_looks;
#endif
`;
// The thirty-two bytes of a corner, as ../vertex packs them, out of the texture of all of them.
const FETCHED = `
#ifdef PARTS
  int corner = int(a_ref & ${(1 << BITS) - 1}u), PART = int(a_ref >> ${BITS});
  ivec2 spot = ivec2((corner & 1023) * 2, corner >> 10);
  uvec4 q = texelFetch(u_corners, spot, 0), r = texelFetch(u_corners, spot + ivec2(1, 0), 0);
  vec3 a_at = uintBitsToFloat(q.xyz);
  vec2 a_uv = uintBitsToFloat(uvec2(q.w, r.x));
  uvec4 bytes = uvec4(0u, 8u, 16u, 24u);
  vec4 a_colour = vec4((uvec4(r.y) >> bytes) & 255u), a_what = vec4((uvec4(r.z) >> bytes) & 255u);
  vec4 a_fade = vec4((ivec4(int(r.w)) << ivec4(24, 16, 8, 0)) >> 24);
#endif`;

// What the two halves of a program tell each other. As much as can be is worked out for a corner and not
// for a pixel: there are ten times as many of those.
const BETWEEN = (way: 'in' | 'out') => `
flat ${way} mediump vec3 v_paint;
// Which texture, from which texel on it may be read, and how little of a pixel two texels share.
flat ${way} mediump vec3 v_skin;
${way} highp vec2 v_uv;
${way} mediump float v_haze;
#ifdef CUT
flat ${way} mediump float v_there;
#endif
#ifdef MARK
// Where it is on the mark, from -1 to 1 along it and across, and whether that runs to a point.
${way} highp vec3 v_on;
// How far it goes on beyond its start and its end.
flat ${way} mediump vec2 v_ends;
#endif
#if defined(NIGHT) || ((defined(WET) || defined(WHITE)) && !defined(PARTS))
${way} highp vec3 v_at;
#endif
#ifdef NIGHT
${way} mediump float v_above;
#endif
#ifdef SUN
${way} highp vec3 v_sun;
flat ${way} mediump vec2 v_shade;
#endif
#if (defined(WET) || defined(WHITE)) && !defined(PARTS)
flat ${way} mediump float v_surface;
#endif
`;

// Towards the sun, one metre long.
const [EAST, SOUTH] = LEAN, LONG = Math.hypot(EAST, 1, SOUTH);
// Texels of asphalt to a metre: it is nine metres wide.
const PLACES = `
const float GRAIN = 128.0 / 9.0;
const vec3 SUNWARD = vec3(${[-EAST / LONG, 1 / LONG, -SOUTH / LONG].map((n) => n.toFixed(5)).join(', ')});
void main() {${FETCHED}
  int what = int(a_what.z + 0.5);
  vec3 at = a_at;
  float above = a_what.w / 5.0 - 10.0, plain = 0.0;
  vec4 colour = a_colour / 255.0;
#ifdef PARTS
  vec4 one = texelFetch(u_parts, ivec2(0, PART), 0), two = texelFetch(u_parts, ivec2(1, PART), 0);
  vec4 three = texelFetch(u_parts, ivec2(2, PART), 0), more = texelFetch(u_parts, ivec2(3, PART), 0);
  at = vec3(dot(one, vec4(a_at, 1.0)), dot(two, vec4(a_at, 1.0)), dot(three, vec4(a_at, 1.0)));
  above = at.y - more.y;
  plain = more.z;
  if (a_colour.w > 100.0 && a_colour.w < 200.0) colour = texelFetch(u_dyes, ivec2(int(a_colour.x + 0.5), int(more.x + 0.5)), 0);
#endif
  vec3 off = at - u_eye.xyz;
#ifdef CUT
  v_there = 1.0;
  int fade = int(a_fade.w + 0.5);
  if (fade > 0) {
    vec3 middle = off + a_fade.xyz / 6.0;
    v_there = thereAt(fade, length(middle));
    // Nothing of it is drawn then.
    if (v_there <= 0.0) off = middle;
  }
#endif
#ifdef MARK
  v_on = vec3(0.0);
  v_ends = vec2(1.0);
  if (a_fade.w != 0.0) {
    // A pixel larger on every side, so that whoever it touches is asked. How many metres that is along it and
    // across is what the two ways of it look like on the screen, the other way about.
    vec3 end = a_fade.xyz / 127.0, side = a_looks.xyz / 127.0;
    vec4 on = u_view * vec4(off, 1.0), e = u_view * vec4(end, 0.0), s = u_view * vec4(side, 0.0);
    vec2 to = sign(vec2(a_fade.w, a_looks.w)), more = vec2(0.0);
    int joined = int(abs(a_fade.w) + 0.5) - 1;
    v_ends = 1.0 + 1000.0 * vec2(joined & 1, joined >> 1);
    if (on.w > 1.0) {
      vec2 ends = (e.xy * on.w - on.xy * e.w) * u_screen.xy, sides = (s.xy * on.w - on.xy * s.w) * u_screen.xy;
      more = min(vec2(length(sides), length(ends)) * 2.0 * on.w * on.w / max(abs(ends.x * sides.y - ends.y * sides.x), 1e-6), 20.0);
    }
    // Where another one goes on from here the two of them meet, and neither is any longer.
    if ((to.x < 0.0 ? v_ends.x : v_ends.y) > 1.0) more.x = 0.0;
    off += end * to.x * more.x + side * to.y * more.y;
    at = off + u_eye.xyz;
    v_on = vec3(to + to * more / max(a_uv, 1e-3), step(1.5, abs(a_looks.w)));
  }
#endif
  gl_Position = u_view * vec4(off, 1.0);
  if ((what & 8) != 0) {
    // A wire: a ribbon as wide as it is, or as wide as can be seen without a gap.
    float climb = abs(a_uv.y) - 2.0, level = sqrt(max(0.0, 1.0 - climb * climb));
    vec3 way = vec3(cos(a_uv.x) * level, climb, sin(a_uv.x) * level);
#ifdef PARTS
    way = vec3(dot(one.xyz, way), dot(two.xyz, way), dot(three.xyz, way));
#endif
    vec4 on = u_view * vec4(off + way * 0.05, 1.0);
    vec2 line = (on.xy * gl_Position.w - gl_Position.xy * on.w) * u_screen.xy;
    vec2 across = normalize(vec2(-line.y, line.x) + vec2(1e-9, 0.0));
    float wide = max(1.25, 0.032 * u_eye.w * u_screen.z / max(0.5, gl_Position.w));
    gl_Position.xy += across * sign(a_uv.y) * wide / u_screen.xy * gl_Position.w;
  }
  // Behind another face in the same plane: some millimetres farther away, and nowhere else on the
  // screen. Not more than the chip needs to tell the two apart: what lies under both of them, like the
  // road under its paint, is often only two centimetres off. Far away it can tell less. This has to
  // stay a sum of a number and so much of w: anything else is wrong in the middle of a face that
  // goes on behind the camera, and grass came up through the road.
#ifdef MARK
  // Paint is in front of what it lies on, by a little more the farther away that is.
  gl_Position.z -= 0.0001 * gl_Position.w;
#else
  gl_Position.z += float(what >> 5) * (0.0002 + 4e-7 * gl_Position.w);
#endif
  // What shines by itself knows no sun and no night, but a lamp beside it makes it brighter still. What
  // is indoors (two) knows no lamp of the street either.
  float lit = step(0.9, colour.w);
  v_paint = colour.rgb * min(1.94, a_what.y / 128.0) * mix(u_tint.rgb, vec3(1.0), lit);
  // The last row of a word is not to run over into its first.
  v_skin = (what & 16) != 0 ? vec3(a_what.x, 0.5, 0.05) : vec3(a_what.x, -32000.0, 0.55);
  v_uv = (what & 8) != 0 ? vec2(64.0) : a_uv;
#ifdef MARK
  v_skin = vec3(a_what.x, 0.5, 0.65);
  // A lane has the grain of the road that it is on.
  if (a_fade.w != 0.0) v_uv = a_what.x > 0.5 ? at.xz * GRAIN : vec2(64.0);
  if (a_fade.w != 0.0 && a_what.x > 0.5) v_skin = vec3(a_what.x, -32000.0, 0.55);
#endif
  v_haze = (gl_Position.w - u_haze.x) * u_haze.y;
#ifdef SUN
  float open = u_haze.z * (1.0 - min(1.0, max(lit, plain)));
#ifdef PARTS
  // Nobody who moves throws a shadow of this kind, and what stands loose is thin: a little higher up
  // along the ray it is out of its own.
  v_shade = vec2(open);
  v_sun = onMap(at, u_sunmap, vec2(${LEAN.join(', ')}), 0.45);
#else
  // Which way it faces. A wall that the sun only grazes would throw its shadow on itself in stripes, so
  // one asks a little in front of it, and it gets the less light the more it turns away. A wire has no
  // side.
#ifdef MARK
  vec3 face = a_fade.w != 0.0 ? vec3(0.0, 1.0, 0.0) : a_looks.xyz / 127.0;
#else
  vec3 face = a_looks.xyz / 127.0;
#endif
  face = dot(face, face) > 0.1 ? face * (dot(face, u_eye.xyz - at) < 0.0 ? -1.0 : 1.0) : SUNWARD;
  v_shade = vec2(open, open * smoothstep(0.02, 0.16, dot(face, SUNWARD)));
  v_sun = onMap(at + face * 0.14, u_sunmap, vec2(${LEAN.join(', ')}), 0.05);
#endif
#endif
#if defined(NIGHT) || ((defined(WET) || defined(WHITE)) && !defined(PARTS))
  v_at = at;
#endif
#ifdef NIGHT
  // As good as out of reach of every lamp.
  v_above = plain > 0.5 ? 1000.0 : above;
#endif
#if (defined(WET) || defined(WHITE)) && !defined(PARTS)
  v_surface = float(what & 7);
#endif
}`;

// Sixteen bits are enough for all but places. This chip does two such sums in the time of one long one.
const GIVEN = `
precision mediump float;
uniform sampler2DArray u_skins;
#ifdef SUN
uniform sampler2DShadow u_sun;
#endif
#ifdef NIGHT
uniform mediump sampler2D u_pools;
#endif
`;

const COLOURS = `
void main() {
  // Close by, a texel is many pixels wide. It keeps its colour nearly all over, and goes over to the
  // next without a step. From far away the smaller copies take care of it by themselves.
  vec2 wide = clamp(fwidth(v_uv), v_skin.z, 1.0);
  highp vec2 p = clamp(v_uv, v_skin.y, 128.0 - v_skin.y);
  vec2 off = fract(p - 0.5), on = clamp((off - 0.5) / wide + 0.5, 0.0, 1.0) - off;
  // Words are drawn out so far along a shop that the copy for how long they are has no letters left. They
  // get one that is two sizes larger.
  vec2 texel = texture(u_skins, vec3((p + on) * ${1 / 128}, v_skin.x), v_skin.z * 4.0 - 2.2).rg;
#ifdef CUT
#ifdef SMOOTH
  // Of the four parts of the pixel, so many. With none of them it is as if it were not there.
  float there = clamp((texel.g - 0.5) / max(0.08, fwidth(texel.g)) + 0.5, 0.0, 1.0) * v_there;
#else
  float there = step(0.5, texel.g * v_there);
  if (there < 0.02) discard;
#endif
#elif defined(MARK)
  // How much of the pixel lies on it: what the two of them share along it, and across. A pixel is a little
  // larger here than it is, or bars that are hardly more than one apart would still beat against them.
  highp vec2 wideness = max(vec2(length(vec2(dFdx(v_on.x), dFdy(v_on.x))), length(vec2(dFdx(v_on.y), dFdy(v_on.y)))), 1e-4) * 0.65;
  vec2 most = vec2(1.0, v_on.z > 0.5 ? clamp(0.5 - 0.5 * v_on.x, 0.0, 1.0) : 1.0);
  highp vec2 low = max(v_on.xy - wideness, -most * vec2(v_ends.x, 1.0)), high = min(v_on.xy + wideness, most * vec2(v_ends.y, 1.0));
  vec2 share = clamp((high - low) / (2.0 * wideness), 0.0, 1.0);
  float there = texel.g * share.x * share.y;
#else
  const float there = 1.0;
#endif
  vec3 colour = v_paint * min(1.94, texel.r * 1.992);
#if defined(NIGHT) || ((defined(WET) || defined(WHITE)) && !defined(PARTS))
  highp float far = 1.0 / gl_FragCoord.w;
#endif
#ifdef SUN
  vec2 rim = abs(v_sun.xy - 0.5);
  float dark = (v_shade.x - texture(u_sun, v_sun) * v_shade.y) * clamp(7.0 - 14.0 * max(rim.x, rim.y), 0.0, 1.0);
  colour -= (colour * vec3(0.44, 0.39, 0.22) - vec3(0.0235, 0.0196, 0.0353)) * dark;
#endif
#ifdef NIGHT
  float light = texture(u_pools, (v_at.xz - u_poolmap.xy) * (u_poolmap.z * 0.5) + 0.5).r * clamp(1.0 - v_above / 6.0, 0.0, 1.0) * clamp(v_above * 4.0 + 1.4, 0.0, 1.0) * clamp(2.0 - far / 85.0, 0.0, 1.0);
  colour += (colour * vec3(1.6, 0.86, 0.0) + vec3(0.114, 0.078, 0.039)) * light;
#endif
#if (defined(WET) || defined(WHITE)) && !defined(PARTS)
  if (v_surface > 0.5) colour = weathered(colour, far);
#endif
  o_colour = vec4(mix(colour, airAt(), clamp(v_haze, 0.0, 1.0)), there);
}`;

export const solidVertex = (traits: Traits) => head(VERTEX, traits) + CORNER + REACHES + HEIGHTS + BETWEEN('out') + PLACES;
export const solidFragment = (traits: Traits) =>
  head(FRAGMENT, traits) + HAZE + HEIGHTS + BETWEEN('in') + GIVEN + ((traits.wet || traits.white) && !traits.parts ? SURFACE : '') + COLOURS;

// The same for a map of how high it is, looked at along the sun or from straight above.
export const heightVertex = (cut: boolean) => head(VERTEX, { cut }) + `
layout(location = 0) in vec3 a_at;
layout(location = 1) in vec2 a_uv;
layout(location = 3) in vec4 a_what;
uniform vec4 u_map;
uniform vec2 u_lean;
out highp vec3 v_uv;
void main() {
  gl_Position = vec4((a_at.xz + u_lean * a_at.y - u_map.xy) * u_map.z, (u_map.w - a_at.y) / ${SPAN / 2}.0 - 1.0, 1.0);
  v_uv = vec3(a_uv / 128.0, a_what.x);
}`;
export const heightFragment = (cut: boolean) => head(`#version 300 es
precision highp float;
precision mediump sampler2DArray;
`, { cut }) + `
#ifdef CUT
in highp vec3 v_uv;
uniform sampler2DArray u_skins;
void main() { if (texture(u_skins, v_uv).g < 0.5) discard; }
#else
void main() {}
#endif`;
