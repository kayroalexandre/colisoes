/**
 * O cérebro do jogo: uma rede pequena, treinada em milhares de partidas nesta mesma física
 * (`npm run train`), que estima a chance de cada esfera vencer. Roda no aparelho, sem internet.
 */
import type { World } from '../physics/world';
import { describeBodies } from './features';
import { forward, softmax, type Layer } from './network';
import trained from './weights.json';

export type Brain = readonly Layer[];

export const TRAINED_BRAIN: Brain = trained;

/** Chance de vitória de cada esfera em jogo, por id. */
export function winChances(world: World, brain: Brain = TRAINED_BRAIN): Map<number, number> {
  const chances = softmax(describeBodies(world).map((features) => forward(brain, features)));
  return new Map(world.bodies.map((b, i) => [b.id, chances[i] ?? 0]));
}
