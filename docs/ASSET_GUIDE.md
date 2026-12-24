# Drawing assets for the running level

Draw for the fox on the main dashboard (`/`), not for a standalone sprite sheet. The level is 320 × 180 logical pixels: one pixel of trim becomes four on a 1280 × 720 screen. Judge the prop beside the fox and nearby street furniture before judging a close-up. The separate [Home TV scene](HOME_TV.md) uses a smaller grid.

## Start with a silhouette

1. Pick two references from [the level art](../lib/level/art.ts): the fox for scale and an existing prop for detail density. For an interactive structure, also look at [the wardrobe stations](../lib/level/wardrobe.ts).
2. Draw a flat silhouette first. Give it one identifying feature that survives without lettering or colour: the telephone booth's crown, the armoire's cornice, or the washer's circular drum. Leave room for the fox where she enters.
3. Put the feet, plinth or wheels on the ground line. Keep that anchor fixed across all animation frames. Use a mostly one-pixel outer contour in `ink` (#1b1630); save interior ink for deep openings or gaps between parts. A black grid around every panel flattens the object.

## Turn the shape into a material

Use named colours from [the shared palette](../lib/shared/tv-art.ts). For recolourable sprites, follow `RAMPS` in [lib/level/art/things.ts](../lib/level/art/things.ts): `a` = shade, `b` = base, `c` = light. Keep the main face one broad colour. Light the top and left edge, show a narrower darker right face and place the deepest shade beneath overhangs or inside recesses.

| Surface | A useful ramp | Where to spend detail |
| --- | --- | --- |
| Oak | `bark → wood → oak` | Put two or three short, offset grain strokes on one panel; leave the adjacent panel quiet. |
| Painted metal | `wine → red → orange` | Light the top lip; repeat a small rim or hinge, not scattered scratches. |
| Glass | `navy → blue → azure` | Group one reflection toward the upper left. Reserve `sky` or `ice` for its brightest edge. |
| Recess or doorway | `ink → night → plum` | Frame a broad dark opening with a narrow lit jamb. Make it readable against both day and night skies. |

Texture belongs in connected clusters. If single bright pixels compete with the hero's face, remove them. Give a prop one accent (a brass handle, a lamp or a dial); don't highlight every edge equally.

## Put it in the renderer

- **Small fixed sprite:** use the ASCII rows and legend pattern in `lib/level/art/creatures.ts` or `lib/level/art/furniture.ts`. A dot is transparent. The sprite helper can add the outer outline; don't draw a second one by hand.
- **Large or moving structure:** draw in local whole-pixel coordinates relative to the anchor, as in `lib/level/wardrobe.ts`. The [pixel helpers](../lib/shared/pixel.ts) draw directly into the framebuffer. Rectangle bounds are half-open: `fillRect(frame, x, y, x + 3, y + 1, colour)` draws a three-pixel highlight.
- **Animation:** change only the pieces that move. For a wardrobe, keep the casing still, swing or close the door, hide the outfit swap, then reveal the new silhouette. Check [the scene renderer](../lib/level/draw.ts) for what belongs behind or in front of the fox. Keep random choices out of the paint step so textures don't flicker between frames.

## Review it in context

From the repository root with dependencies installed, render the actual scene. These examples show a station through its interaction and familiar props against a night sky:

```sh
npm run strip -- --feature wardrobe --wish phone-booth --at 1.1 --every 18 --frames 3 --out /tmp/wardrobe.png
npm run strip -- --gallery --only beams,bus --sky night --out /tmp/reference-night.png
```

Swap `phone-booth` for another station ID and repeat the **same** scene with `--sky night`. See [the screenshot and filmstrip recipes](DEBUGGING.md) for full-dashboard captures.

Before asking for approval, show both a normal dashboard screenshot and a crop or strip. At normal size, can someone name the object without its label? At the entrance, do the fox's feet meet the threshold? With the door shut, is the fox really hidden? On exit, is the outfit change readable without a flash? Fix any drift, floating feet or lost outlines in the art before increasing contrast everywhere. Run `npm run check` after the visual review.
