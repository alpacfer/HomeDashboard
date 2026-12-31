// Where Izzi Pizza stands, its doors and tables, and the car park behind it.

// The front stands along Lyngbyvej, seen from the pavement: it starts at the south
// corner and the shop is at the far end of it.
export const pizzaFront = { x: -11.6, z: 106.9, angle: -Math.PI / 2, length: 15.9, depth: 11.3, door: { u: 12.9 } } as const;
export const pizzaDoor = { x: pizzaFront.x, z: pizzaFront.z - pizzaFront.door.u };
export const pizzaTables = [{ x: -9.95, z: 91.4 }, { x: -9.95, z: 96.4 }] as const;
// The white door beside the shop, to the flat over it.
export const pizzaHome = { x: pizzaFront.x, z: 98 };
// The car park behind the hedges, and the bay beside the way to the shop.
export const pizzaLot = [[-30, 52.6], [-15.7, 53.4], [-21.1, 84.7], [-39.2, 79]] as const;
export const pizzaBay = { x: -23.4, z: 77.6, angle: Math.PI / 2 };
// The long shed down one side of the car park.
export const pizzaShed = { x: -35.76, z: 75.04, angle: Math.atan2(0.944, -0.329), length: 7.6, depth: 2.9 } as const;
// The cars that stand there all day, in the rows on both sides, between the bays that others
// come to: where, and which way they face.
const WEST = 0.29, EAST = 0.29 + Math.PI;
export const pizzaParked = [
  [-28.9, 57.4, WEST], [-29.8, 60.1, EAST], [-30.7, 62.8, WEST], [-32.5, 68, WEST],
  [-18.7, 56.6, EAST], [-19.6, 59.2, EAST], [-20, 61.8, WEST], [-21.75, 69.5, EAST],
] as const;
// The long roof over the bicycles, as seen from its middle post: along it to the north, and
// where there are hoops and where posts. A bicycle stands between two hoops.
export const pizzaStand = { x: -15.9, z: 78, angle: -Math.PI / 2 - 0.12, from: -3.4, to: 5.8, posts: [-3.2, 0, 2.4, 5.6], hoops: 10 } as const;
// Between which hoops there is room for whoever comes, and where one always stands. The
// places by a post are nobody's.
export const pizzaRack = { free: [0, 1, 3, 4, 6, 7, 8], at: (i: number) => -1.85 + 0.85 * i } as const;
// From the corner of the shop towards the car park: the gate, the firewood, a wall and planks.
export const pizzaYard = { x: -12.4, z: 90.6, angle: Math.atan2(-0.746, -0.666), length: 7.4 } as const;
