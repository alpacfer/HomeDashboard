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
