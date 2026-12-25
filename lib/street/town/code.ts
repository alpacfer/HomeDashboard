// How the numbers of ./map are written down: two signs of 88 for each, so from 0 to 7743.
// A list of houses is a fifth as long that way as in digits, and is read in no time.
const FIRST = 35, SKIP = [39, 92, 96];
export const SIGNS = Array.from({ length: 91 }, (_, i) => String.fromCharCode(FIRST + i)).filter((c) => !SKIP.includes(c.charCodeAt(0)));
export const BASE = SIGNS.length;
const value = new Uint8Array(128);
SIGNS.forEach((c, i) => (value[c.charCodeAt(0)] = i));

export const one = (text: string, at: number) => value[text.charCodeAt(at)];
export const two = (text: string, at: number) => value[text.charCodeAt(at)] * BASE + value[text.charCodeAt(at + 1)];

// In which steps each kind of number is written.
export const UNIT = { place: 0.05, size: 0.1, angle: (2 * Math.PI) / 7000, height: 0.01, deep: 0.25 } as const;
// The ground is written in heights above this.
export const LOWEST = -30;
