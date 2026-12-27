/** Piloto: imagina puxar para alguns lados, avança cada futuro e fica com o que a rede prefere. */
import type { Point } from '../physics/types';
import type { World } from '../physics/world';
import { winChances, type Brain } from './brain';

export type Level = 'easy' | 'normal' | 'hard';

interface Skill {
  /** Direções avaliadas a cada decisão */
  directions: number;
  /** Quanto tempo à frente imagina (s) */
  foresight: number;
  /** Tempo entre decisões (s) */
  reaction: number;
  /** Chance de agir por reflexo, sem pensar */
  mistakes: number;
}

export const SKILLS: Readonly<Record<Level, Skill>> = {
  easy: { directions: 4, foresight: 0.6, reaction: 1.4, mistakes: 0.6 },
  normal: { directions: 6, foresight: 0.9, reaction: 0.8, mistakes: 0.2 },
  hard: { directions: 8, foresight: 1.3, reaction: 0.45, mistakes: 0 },
};

interface Control {
  /** Quanto tempo o fôlego permite puxar (s) */
  hold: number;
  pull: (world: World, id: number, direction: Point, dt: number) => void;
}

/** Ganho mínimo de chance que vale gastar fôlego. */
const WORTH_IT = 0.01;
/** Ao imaginar, a força é aplicada em passos mais largos que os do jogo (s) */
const IMAGINED_STEP = 0.15;

const unit = (angle: number): Point => ({ x: Math.cos(angle), y: Math.sin(angle) });

/**
 * Direção em que vale puxar, ou `null` para seguir na inércia. Pausa após cada futuro
 * imaginado, para a conta ser dividida entre vários quadros sem engasgar a tela.
 */
export function* choosePull(
  world: World,
  id: number,
  skill: Skill,
  { hold, pull }: Control,
  brain?: Brain,
): Generator<undefined, Point | null, undefined> {
  const start = Math.random() * Math.PI * 2;
  if (Math.random() < skill.mistakes) return Math.random() < 0.5 ? unit(start) : null;

  const present = world.fork();
  const outlook = (direction: Point | null) => {
    const future = present.fork();
    let pulled = 0;
    while (direction && pulled < hold - 1e-9) {
      const dt = Math.min(IMAGINED_STEP, hold - pulled);
      pull(future, id, direction, dt);
      future.step(dt, () => {});
      pulled += dt;
    }
    if (skill.foresight > pulled) future.step(skill.foresight - pulled, () => {});
    return winChances(future, brain).get(id) ?? 0;
  };
  let best: Point | null = null;
  let bestChance = outlook(null) + WORTH_IT;
  for (let i = 0; i < skill.directions; i++) {
    const direction = unit(start + (i / skill.directions) * Math.PI * 2);
    yield;
    const chance = outlook(direction);
    if (chance > bestChance) {
      best = direction;
      bestChance = chance;
    }
  }
  return best;
}
