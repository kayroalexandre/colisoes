import type { Scene } from '../physics/types';

export interface Preset extends Scene {
  name: string;
}

export const PRESETS = {
  oblique: {
    name: 'Colisão Oblíqua',
    arenaRadius: 5,
    bodies: [
      { x: -2.2, y: -0.35, vx: 3.8, vy: 1.15, m: 2, r: 0.325 },
      { x: 1.65, y: 0.9, vx: -2.1, vy: -1.4, m: 2, r: 0.325 },
    ],
  },
  headon: {
    name: 'Frontal (m₁ = m₂)',
    arenaRadius: 5,
    bodies: [
      { x: -2.4, y: 0, vx: 4.2, vy: 0, m: 3, r: 0.35 },
      { x: 2.2, y: 0, vx: -1.5, vy: 0, m: 3, r: 0.35 },
    ],
  },
  heavyLight: {
    name: 'Massa 10:1',
    arenaRadius: 5,
    bodies: [
      { x: -1.8, y: 0.25, vx: 2.4, vy: 0.6, m: 10, r: 0.525 },
      { x: 2.2, y: 0.95, vx: -3.2, vy: -1, m: 1, r: 0.21 },
    ],
  },
  grazing: {
    name: 'Tangencial (Raspão)',
    arenaRadius: 5,
    bodies: [
      { x: -2.4, y: -0.31, vx: 3.6, vy: 0, m: 2.5, r: 0.325 },
      { x: 2, y: 0.26, vx: -3, vy: 0, m: 2.5, r: 0.325 },
    ],
  },
  symmetric: {
    name: 'Dança Simétrica',
    arenaRadius: 5,
    bodies: [
      { x: -2.6, y: 0, vx: 0, vy: 3.6, m: 2, r: 0.3 },
      { x: 2.6, y: 0, vx: 0, vy: -3.6, m: 2, r: 0.3 },
    ],
  },
} satisfies Record<string, Preset>;

export type PresetKey = keyof typeof PRESETS;

export const DEFAULT_PRESET: PresetKey = 'oblique';

export function isPresetKey(value: unknown): value is PresetKey {
  return typeof value === 'string' && Object.hasOwn(PRESETS, value);
}
