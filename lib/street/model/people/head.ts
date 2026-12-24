// Heads: hair, what is worn over it, and faces. Each is drawn around the middle of
// the chin, in the size of an adult's, by whoever puts it on a pair of shoulders.

import type { Model } from '@/lib/street/render';
import { dark } from '../materials';
import { BAND, HAIR, HAT, SKIN, TOP, TRIM, block, front, tube } from './shape';

export type Hair = 'none' | 'ring' | 'cropped' | 'short' | 'quiff' | 'mop' | 'bob' | 'long' | 'ponytail' | 'pigtails' | 'bun' | 'topknot' |
  'curly' | 'afro';
export type Hat = 'cap' | 'backwards' | 'flatcap' | 'beanie' | 'pompom' | 'beret' | 'hood' | 'headscarf' | 'sunhat' | 'helmet' | 'headphones';
export type Feature = 'glasses' | 'shades' | 'beard' | 'moustache';

export function skull(m: Model, features: readonly Feature[]) {
  m.box(-0.14, 0, -0.14, 0.28, 0.325, 0.28, SKIN);
  const shades = features.includes('shades'), glasses = features.includes('glasses');
  if (!shades) for (const s of [-1, 1]) {
    front(m, glasses ? 0.162 : 0.147, 0.145, s * 0.068 - 0.021, 0.052, 0.042, dark);
    if (glasses) front(m, 0.159, 0.122, s * 0.068 - 0.05, 0.098, 0.1, 0xc3d2d8);
  }
  // Round to the ears, so that they show from the side as well.
  if (shades || glasses) m.box(0, shades ? 0.13 : 0.165, -0.151, 0.156, shades ? 0.075 : 0.026, 0.302, dark);
  if (features.includes('beard')) m.box(-0.03, -0.045, -0.15, 0.19, 0.145, 0.3, HAIR);
  if (features.includes('moustache')) front(m, 0.149, 0.075, -0.085, 0.045, 0.17, HAIR);
}

// Under a hat only what comes out below it is drawn.
export function hair(m: Model, kind: Hair, covered: boolean) {
  const top = (h = 0.363, x = -0.175) => {
    if (!covered) m.box(x, 0.245, -0.16, 0.15 - x, h - 0.245, 0.32, HAIR);
  };
  const nape = (low = 0.095) => m.box(-0.18, low, -0.15, 0.085, 0.25 - low, 0.3, HAIR);
  switch (kind) {
    case 'none': return;
    case 'ring': return m.box(-0.165, 0.07, -0.153, 0.2, 0.15, 0.306, HAIR);
    case 'cropped': return covered ? undefined : m.box(-0.152, 0.2, -0.15, 0.262, 0.15, 0.3, HAIR);
    case 'short':
      top();
      return nape();
    case 'quiff':
      nape(0.13);
      if (!covered) block(m, [0.03, 0.43, 0.13, 0.13], [-0.01, 0.235, 0.165, 0.158], HAIR);
      return;
    case 'mop': return m.box(-0.18, 0.14, -0.17, 0.27, covered ? 0.1 : 0.235, 0.34, HAIR);
    case 'bob':
      top(0.37, -0.18);
      return m.box(-0.19, 0.01, -0.178, 0.21, 0.245, 0.356, HAIR);
    case 'long':
      top(0.37, -0.18);
      return m.box(-0.2, -0.2, -0.175, 0.17, 0.455, 0.35, HAIR);
    case 'ponytail':
      top();
      nape(0.15);
      return tube(m, [-0.16, 0.27, 0.05, 0.055], [-0.27, -0.12, 0.03, 0.035], HAIR, { lids: 1 });
    case 'pigtails':
      top();
      nape(0.12);
      for (const s of [-1, 1]) tube(m, [-0.04, 0.17, 0.05, 0.04, s * 0.18], [-0.06, -0.11, 0.035, 0.03, s * 0.21], HAIR);
      return;
    case 'bun':
      top();
      nape();
      if (!covered) m.box(-0.29, 0.16, -0.09, 0.15, 0.17, 0.18, HAIR);
      return;
    case 'topknot':
      top();
      nape(0.13);
      if (!covered) m.box(-0.14, 0.36, -0.075, 0.15, 0.12, 0.15, HAIR);
      return;
    case 'curly':
      m.box(-0.21, 0.02, -0.19, 0.22, 0.3, 0.38, HAIR);
      if (!covered) block(m, [-0.03, 0.42, 0.14, 0.15], [-0.03, 0.24, 0.19, 0.195], HAIR);
      return;
    case 'afro':
      if (covered) return nape();
      block(m, [-0.05, 0.33, 0.2, 0.235], [-0.07, 0.07, 0.13, 0.19], HAIR);
      block(m, [-0.04, 0.5, 0.12, 0.14], [-0.03, 0.27, 0.205, 0.235], HAIR);
  }
}

// `room` is half the depth of the chest that a headscarf lies on.
export function headwear(m: Model, kind: Hat, room: number) {
  switch (kind) {
    case 'cap':
    case 'backwards': {
      const s = kind === 'cap' ? 1 : -1;
      block(m, [-0.015, 0.385, 0.142, 0.14], [-0.01, 0.235, 0.168, 0.162], HAT);
      m.box(s > 0 ? 0.13 : -0.31, 0.235, -0.125, 0.18, 0.032, 0.25, BAND);
      return;
    }
    case 'flatcap': return block(m, [-0.02, 0.37, 0.145, 0.145], [0.025, 0.24, 0.21, 0.175], HAT);
    case 'beanie':
    case 'pompom':
      block(m, [-0.015, 0.44, 0.115, 0.115], [-0.01, 0.285, 0.168, 0.168], HAT);
      block(m, [-0.01, 0.29, 0.172, 0.172], [-0.01, 0.2, 0.172, 0.172], BAND);
      if (kind === 'pompom') m.box(-0.075, 0.43, -0.06, 0.12, 0.11, 0.12, BAND);
      return;
    case 'beret': return block(m, [-0.03, 0.385, 0.15, 0.15, 0.02], [-0.02, 0.27, 0.19, 0.19, 0.02], HAT);
    // It comes forward round the face, and belongs to what they have on.
    case 'hood':
      block(m, [-0.05, 0.39, 0.14, 0.13], [-0.05, 0.19, 0.2, 0.19], TOP);
      block(m, [-0.08, 0.2, 0.17, 0.19], [-0.08, -0.07, 0.17, 0.2], TOP, { lids: 0 });
      return;
    case 'headscarf':
      block(m, [-0.01, 0.37, 0.145, 0.145], [-0.01, 0.235, 0.168, 0.164], HAT);
      m.box(-0.18, -0.02, -0.164, 0.23, 0.26, 0.328, HAT);
      block(m, [-0.01, 0.02, room - 0.02, 0.17], [-0.01, -0.15, room, Math.max(0.2, room)], HAT);
      return;
    case 'sunhat':
      m.box(-0.31, 0.235, -0.3, 0.61, 0.028, 0.6, HAT);
      block(m, [-0.02, 0.41, 0.13, 0.13], [-0.01, 0.25, 0.165, 0.165], BAND);
      return;
    case 'helmet':
      block(m, [-0.02, 0.41, 0.135, 0.12], [-0.005, 0.225, 0.19, 0.168], HAT);
      block(m, [-0.02, 0.425, 0.142, 0.03], [-0.005, 0.225, 0.2, 0.045], BAND);
      return;
    case 'headphones':
      m.box(-0.045, 0.1, -0.19, 0.1, 0.14, 0.38, HAT);
      m.box(-0.025, 0.2, -0.178, 0.055, 0.2, 0.356, BAND);
  }
}

// What lies round the neck, below the chin.
export function hoodDown(m: Model, fur: boolean) {
  block(m, [-0.17, 0.09, 0.09, 0.15], [-0.17, -0.14, 0.1, 0.17], fur ? TRIM : TOP);
}
export const collar = (m: Model, colour: number) => block(m, [-0.01, 0.055, 0.13, 0.15], [-0.01, -0.04, 0.16, 0.18], colour, { lids: 0 });
