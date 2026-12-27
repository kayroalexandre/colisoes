import type { Body, Material, Scene } from '../physics/types';
import { randomScene } from './random';

interface Preset {
  name: string;
  create: () => Scene;
}

type BodySpec = Pick<Body, 'x' | 'y' | 'vx' | 'vy' | 'm' | 'r'>;

/** Sem atrito e com restituição total, para comparar com as contas do caderno. */
const IDEAL: Material = { restitution: 1, friction: 0 };

const withIds = (specs: BodySpec[]): Body[] =>
  specs.map((spec, id) => ({ ...spec, id, spin: 0, angle: 0 }));

const experiment = (name: string, ...specs: BodySpec[]): Preset => ({
  name,
  create: () => ({
    arenaRadius: 5,
    bodies: withIds(specs),
    material: { ...IDEAL },
    linesRule: false,
  }),
});

const PLAYERS = 6;
const PLAYER_RADIUS = { min: 0.26, max: 0.46 };
const TYPICAL_SPEED = 3.5;

/**
 * Todas do mesmo material: a massa cresce com o volume, então as grandes quase não se abalam e
 * as pequenas são arremessadas. A rapidez segue a distribuição de Maxwell em duas dimensões,
 * a mesma das partículas de um gás: a maioria perto da típica, algumas lentas, poucas velozes.
 */
function randomPlayer(): BodySpec {
  const r = PLAYER_RADIUS.min + Math.random() * (PLAYER_RADIUS.max - PLAYER_RADIUS.min);
  const speed = TYPICAL_SPEED * Math.sqrt(-Math.log(1 - Math.random()));
  return { x: 0, y: 0, vx: speed, vy: 0, m: (r / 0.36) ** 3, r };
}

export const PRESETS = {
  survival: {
    name: 'Últimas Linhas',
    // Tudo é sorteado com a mesma regra para todas, então nenhuma cor leva vantagem.
    create: () =>
      randomScene({
        arenaRadius: 7,
        bodies: withIds(Array.from({ length: PLAYERS }, randomPlayer)),
        material: { restitution: 0.98, friction: 0.15 },
        linesRule: true,
        shieldUntil: 5,
        closing: { after: 30, speed: 0.1, minRadius: 2.6 },
      }),
  },
  oblique: experiment(
    'Colisão Oblíqua',
    { x: -2.2, y: -0.35, vx: 3.8, vy: 1.15, m: 2, r: 0.325 },
    { x: 1.65, y: 0.9, vx: -2.1, vy: -1.4, m: 2, r: 0.325 },
  ),
  headon: experiment(
    'Frontal (m₁ = m₂)',
    { x: -2.4, y: 0, vx: 4.2, vy: 0, m: 3, r: 0.35 },
    { x: 2.2, y: 0, vx: -1.5, vy: 0, m: 3, r: 0.35 },
  ),
  heavyLight: experiment(
    'Massa 10:1',
    { x: -1.8, y: 0.25, vx: 2.4, vy: 0.6, m: 10, r: 0.525 },
    { x: 2.2, y: 0.95, vx: -3.2, vy: -1, m: 1, r: 0.21 },
  ),
  grazing: experiment(
    'Tangencial (Raspão)',
    { x: -2.4, y: -0.31, vx: 3.6, vy: 0, m: 2.5, r: 0.325 },
    { x: 2, y: 0.26, vx: -3, vy: 0, m: 2.5, r: 0.325 },
  ),
  symmetric: experiment(
    'Dança Simétrica',
    { x: -2.6, y: 0, vx: 0, vy: 3.6, m: 2, r: 0.3 },
    { x: 2.6, y: 0, vx: 0, vy: -3.6, m: 2, r: 0.3 },
  ),
} satisfies Record<string, Preset>;

export type PresetKey = keyof typeof PRESETS;

export const DEFAULT_PRESET: PresetKey = 'survival';

export function isPresetKey(value: unknown): value is PresetKey {
  return typeof value === 'string' && Object.hasOwn(PRESETS, value);
}
