// How the houses along the way to the Lidl look, one line for each that can be seen from the
// road: written down from Street View, standing in front of it. See docs/DETAILS.md. The map
// has where they are and how large; a house without a line here gets its looks by chance.

// What it is built of and what lies on it. `boards` after a colour: wood instead of brick.
export const stuffs = [
  'red', 'deep', 'berry', 'yellow', 'gold', 'white', 'cream', 'rose', 'ochre', 'grey', 'ash',
  'ochreboards', 'greenboards', 'brownboards', 'blackboards', 'timber',
] as const;
export type Stuff = (typeof stuffs)[number];
export const covers = ['red', 'brown', 'black', 'grey', 'flat'] as const;
export type Cover = (typeof covers)[number];
// How the roof lies: its gable at the street, its ridge along it, or a slope to every side;
// with `half` the tip of each gable is cut off by a slope. And what is hardly a house.
export const shapes = ['gable', 'halfgable', 'long', 'halflong', 'hip', 'mansard', 'flat', 'garages', 'carport', 'hut', 'fuel', 'none'] as const;
export type Shape = (typeof shapes)[number];
export const features = [
  // On the roof: with a number, how many.
  'sky', 'dormer', 'widedormer', 'gabledormer', 'panels',
  // In the wall. A cellar lifts the house by half a storey.
  'cellar', 'steps', 'round', 'oval', 'arch', 'bay', 'quoins', 'french', 'blank', 'whitetop', 'bluetop', 'timbertop', 'climbers', 'shops',
  // On the wall and beside it.
  'porch', 'gallery', 'balcony', 'wing', 'garage', 'stairs', 'left', 'mid', 'right',
] as const;
export type Feature = (typeof features)[number];
export type Portrait = { x: number; z: number; wall: Stuff; roof: Cover; shape: Shape; storeys: number; has: Partial<Record<Feature, number>> };

const lines = `
-162.6 -38.6 red brown gable 1.5 round cellar
-175 -44.3 yellow red long 1.5 sky:4 cellar
-196.2 -48.6 yellow red gable 1.5 left
-207.7 -56.3 ochreboards brown long 1 mid
-221.8 -55.5 yellow black gable 1.5 right
-245.3 -65.3 yellow flat flat 2 gallery
-256.1 -71.3 yellow flat flat 2 gallery
-267.5 -75.7 yellow flat flat 2 gallery
-333 -106.2 grey red mansard 2 shops dormer:4
-362.9 -123 rose red hip 2 sky:3 quoins french mid
-379.1 -134.2 yellow red long 1.5 sky:2
-396.3 -143.5 gold red halfgable 1.5
-441.3 -165.5 yellow black long 1.5 garage
-455.1 -177.1 ash black hip 2
-459.3 -194.8 red red halfgable 1.5 oval arch steps cellar
-468.4 -211.2 red black hip 1 cellar steps
-477.2 -234.3 red flat garages 1
-494.1 -263 white black long 1 dormer:1
-503.1 -260.1 white black gable 2
-508.9 -283.8 yellow grey hip 2
-515.5 -300.1 red black halflong 1.5 dormer:1 cellar
-521 -316.3 white black long 1.5 sky:1
-533.2 -329.2 greenboards black gable 1
-542.2 -347.4 yellow black long 1 steps
-549 -363.6 red red hip 1 mid
-557 -378.3 white red halfgable 1.5 porch
-566.5 -397.6 white black halflong 1.5 dormer:1 sky:2 right
-579.8 -417.3 white brown long 1
-586.2 -433.6 yellow flat flat 1
-591.9 -449.4 red brown hip 1.5 widedormer arch steps climbers
-603 -467.9 blackboards black long 1
-614.7 -488 white brown hip 1 steps cellar
-626.1 -514.4 white flat flat 2 garage
-629.5 -525.9 white flat garages 1
-644.8 -540 yellow red gable 1 timbertop
-651.7 -565.8 cream red long 1.5 widedormer sky:4
-664 -590.2 yellow black halflong 1.5 dormer:1

-166.8 -85 rose grey hip 1 steps
-181.9 -95.5 red red halfgable 1.5
-206.8 -97.2 berry red halfgable 1.5
-231.8 -112.3 white flat flat 1
-252.3 -116.8 yellow brown gable 2 blank stairs
-306.9 -143.4 greenboards black hut 1
-351.9 -158.1 brownboards red hut 1
-353.6 -170.8 blackboards black hut 1
-385.6 -178.7 ochreboards grey hut 1
-383.1 -189.2 brownboards black hut 1
-435.9 -246.4 white red long 1.5 mid
-441.2 -262.1 timber red gable 1.5
-457.2 -293.6 yellow black hip 1
-480.1 -329.5 red red long 1.5 dormer:2 mid
-491.9 -341.9 white black long 1.5 dormer:1
-497.8 -358.9 red red long 1.5
-499.7 -378.6 red red hip 1.5
-515.1 -391.1 red black long 1.5 sky:2
-541.7 -450 white red hip 1
-579.6 -509.3 white red hip 1.5 panels
-588.8 -545 red red long 1.5
-599.9 -559.2 red red long 1.5 gabledormer
-612.1 -561.2 white flat carport 1
-611.4 -571.3 red red long 1.5 dormer:1
-620.5 -591.4 white flat flat 2 balcony
-646 -637.5 timber red long 2
-653.5 -652.6 white black long 1.5 dormer:1
-661.8 -667.8 ash red long 1.5 dormer:1
-666.5 -685.1 red red hip 1
-677.8 -701.1 red red hip 2 dormer:2 sky:2

-853.9 -729.6 ash red halfgable 1.5 porch wing
-866.5 -743.5 ash red halfgable 1.5 wing
-872.8 -751.6 yellow flat flat 1
-876.8 -762.3 red black hip 2
-886 -780 red red halfgable 1.5 wing
-893.9 -789.8 yellow brown gable 1 whitetop
-906.1 -806.5 red brown halfgable 1.5 bay
-908.6 -823.8 red brown halfgable 1.5 cellar
-926.5 -854.3 red brown halfgable 1.5
-935.3 -868.6 red black halflong 1.5 dormer:2 sky:2
-946.2 -882.6 white red halfgable 1.5
-951.5 -894.9 red red hip 2 dormer:1
-797 -717 white black long 1
-825.9 -747.4 brownboards black gable 1
-833.6 -754.2 white red long 1 timbertop
-845.4 -777.8 red red gable 1.5 bay
-852.1 -795.4 red red long 1.5 sky:1
-858.7 -811.9 red brown halfgable 2 bay
-861 -828.8 red black gable 1 whitetop
-879.7 -846.1 white brown gable 1
-886.3 -868.2 yellow black long 1.5 dormer:2
-902.6 -885 red red gable 1.5 wing
-910.5 -898.3 deep black long 1

-722.9 -741.7 red brown hip 1.5
-685 -782.5 white flat fuel 1
-681.6 -803.8 white black long 1.5 dormer:1
-669.4 -817.4 white red halflong 1.5 widedormer
-662.6 -829.9 white black gable 1.5
-654.1 -840.3 red red halflong 1.5 gabledormer cellar
-668 -728.8 yellow flat flat 2 shops
-632.3 -798.9 yellow red long 2 shops sky:6
-615.6 -834.5 yellow red long 2 shops

-797.4 -492.4 red red mansard 1.5 dormer:3 cellar
-805.5 -480.4 gold black long 2
-785.9 -513 yellow flat flat 1
-824.5 -545.8 ash black long 1 bluetop
-836 -518 ash black gable 1
-844.5 -484.1 yellow flat flat 3 balcony
`;

const one = <T extends string>(list: readonly T[], word: string): T => {
  if (!(list as readonly string[]).includes(word)) throw Error('A portrait has an unknown word: ' + word);
  return word as T;
};
export const portraits: readonly Portrait[] = lines.trim().split(/\n+/).map((line) => {
  const [x, z, wall, roof, shape, storeys, ...rest] = line.split(' '), has: Portrait['has'] = {};
  for (const word of rest) {
    const [name, n = '1'] = word.split(':');
    has[one(features, name)] = Number(n);
  }
  return { x: Number(x), z: Number(z), wall: one(stuffs, wall), roof: one(covers, roof), shape: one(shapes, shape), storeys: Number(storeys), has };
});
// The house of the map that stands there. The two agree to a tenth of a metre.
export const portraitOf = (x: number, z: number) => portraits.find((o) => Math.abs(o.x - x) < 0.6 && Math.abs(o.z - z) < 0.6);
