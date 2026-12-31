// Water and snow on whatever is open to the sky: the sums of ../../weather/moving.ts for one pixel.
// What is as fine as sand there, one answer for every twelve centimetres, comes out of a map with
// smaller copies here, or the far end of the road would glitter.
export const SURFACE = `
uniform mediump sampler2D u_ground;
uniform mediump sampler2D u_lanes;
uniform sampler2DShadow u_over;

float luck(vec2 cell) { return fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453); }

// Rings where drops have just fallen, some in every square of the water.
float rings(vec2 at, float rain) {
  float sum = 0.0;
  for (int i = 0; i < 2; i++) {
    vec2 here = at * (i == 0 ? 2.3 : 3.7) + float(i) * 7.3, cell = floor(here);
    float beat = u_screen.w * 1.35 + luck(cell) * 17.0, since = fract(beat), turn = floor(beat);
    vec2 to = here - cell - 0.3 - 0.4 * vec2(luck(cell + turn), luck(cell - turn));
    float ring = (length(to) - since * 0.34) * 22.0;
    sum += exp(-ring * ring) * (1.0 - since) * step(luck(cell + turn * 3.0), rain);
  }
  return sum;
}

mediump vec3 weathered(mediump vec3 colour, float surface, float far) {
  if (surface < 0.5) return colour;
  bool road = surface < 1.5, paved = surface < 2.5, roof = surface > 3.5 && surface < 4.5, leaves = surface > 4.5;
  float open = leaves ? 1.0 : texture(u_over, onMap(v_at, u_overmap, vec2(0.0), -0.0) - vec3(0.0, 0.0, 0.42 / 100.0));
  vec2 edge = abs(onMap(v_at, u_overmap, vec2(0.0), 0.0).xy - 0.5);
  if (max(edge.x, edge.y) > 0.49) open = 1.0;
  mediump vec4 lie = texture(u_ground, v_at.xz / 64.0);
  float night = u_haze.w, bright = colour.r;
#ifdef WET
  if (paved) {
    float wet = u_tint.w;
    colour = mix(colour, mix(vec3(24.0, 38.0, 61.0), vec3(13.0, 20.0, 40.0), night) / 255.0, wet * 0.56 * open);
    float down = (v_at.y - u_eye.y) / far;
    float water = clamp((lie.r + wet * 0.265 - (road ? 0.764 : 0.837)) * 18.0, 0.0, 1.0) * clamp(wet * 3.5, 0.0, 1.0) * open;
    if (water > 0.0 && down < 0.0) {
      float glint = night * max(0.0, bright - 0.184) * 1.8;
      float ripple = u_horizon.w > 0.0 && far < 45.0 ? rings(v_at.xz, u_horizon.w) * 0.2 * clamp(2.0 - far / 22.0, 0.0, 1.0) : 0.0;
      colour = mix(colour, u_horizon.rgb + vec3(glint, glint * 0.65 + 0.0235, glint * 0.26 + 0.047) + ripple, water * (0.59 + 0.32 * down));
    }
  }
#endif
#ifdef WHITE
  float cover = u_poolmap.w, drift = lie.g, grain = lie.b - 0.5;
  if (leaves) {
    float dust = clamp((colour.g * (1.0 + 1.3 * night) - 0.26) / 0.2 + drift - 0.45, 0.0, 1.0) * cover;
    return mix(colour, mix(vec3(224.0, 237.0, 248.0), vec3(122.0, 151.0, 192.0), night) / 255.0, dust);
  }
  float takes = paved ? 0.54 : roof ? 1.07 : 0.78, share = 1.0;
  if (road) {
    // Wheels keep the lanes free, as far off as the map of them goes.
    float lane = texture(u_lanes, v_at.xz / 256.0).r * 4.25, off = drift - 0.5 + grain * 0.22;
    float wheels = clamp((0.33 + off * 0.13 - abs(lane - 0.76 + off * 0.29)) * 4.7, 0.0, 1.0);
    share = 1.0 - (0.75 + grain * 0.17) * mix(0.3, wheels, clamp((118.0 - far) / 20.0, 0.0, 1.0));
  }
  float white = clamp((cover * takes + drift - 0.62 + grain * 0.115) * 1.95, 0.0, 1.0) * share * clamp(cover * 4.0, 0.0, 1.0) * open;
  float more = night * max(0.0, bright - 0.141), lift = drift * 0.09 + (roof ? min(1.0, bright * 1.82) : 0.7) * 0.114;
  colour = mix(colour, mix(vec3(177.0, 192.0, 211.0), vec3(47.0, 72.0, 112.0), night) / 255.0 + lift + more * vec3(1.6, 1.0, 0.45), white);
#endif
  return colour;
}`;
