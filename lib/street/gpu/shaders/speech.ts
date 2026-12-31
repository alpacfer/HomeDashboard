// What somebody says, laid over the picture: the box or the cloud as the page has drawn it, and
// the tail and the puffs that lead to their head. In pixels of 320 x 180, from the top left.
export const speechVertex = `#version 300 es
precision highp float;
layout(location = 0) in vec4 a_at;     // where, and where on the picture or on a puff
layout(location = 1) in vec4 a_colour; // and 0 for the picture, 1 for a plain corner, 2 for a puff
out vec2 v_to;
out vec4 v_colour;
void main() {
  v_to = a_at.zw;
  v_colour = a_colour;
  gl_Position = vec4(a_at.x / 160.0 - 1.0, 1.0 - a_at.y / 90.0, 0.0, 1.0);
}`;
export const speechFragment = `#version 300 es
precision highp float;
in vec2 v_to;
in vec4 v_colour;
uniform sampler2D u_art;
layout(location = 0) out vec4 o_colour;
void main() {
  // The letters keep their edges at any size: between two of their pixels it takes one of the screen.
  vec2 size = vec2(textureSize(u_art, 0)), at = v_to * size, wide = clamp(fwidth(at), 0.01, 1.0), p = at - 0.5, corner = floor(p);
  vec4 art = texture(u_art, (corner + clamp((p - corner - 0.5) / wide + 0.5, 0.0, 1.0) + 0.5) / size);
  float r = length(v_to), puff = clamp((1.0 - r) / max(1e-4, fwidth(r)) + 0.5, 0.0, 1.0);
  o_colour = v_colour.w < 0.5 ? art : vec4(v_colour.rgb, 1.0) * (v_colour.w > 1.5 ? puff : 1.0);
}`;
